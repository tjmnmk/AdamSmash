import { TIMER_CHOICES, bedtime } from './bedtime.js';
import { allPictures, readGameData } from './game-data.js';
import { GuestCounter } from './guests.js';
import { HeldKeys } from './held-keys.js';
import { setUpInstall } from './install.js';
import { issueLink, readInstances } from './instances.js';
import { Background, photoCredit } from './photos.js';
import { Sound, wordClip } from './sound.js';
import { Stage } from './stage.js';
import { ScreenLight } from './wake-lock.js';
import { Words, pick } from './words.js';

/** @typedef {import('./game-data.js').Lang} Lang */
/** @typedef {import('./game-data.js').Reaction} Reaction */
/** @typedef {import('./stage.js').Content} Content */
/** @typedef {import('./words.js').Input} Input */

/** Keep in step with the transition of #exit in style.css. */
const EXIT_HOLD = 2000;

/**
 * @template {Element} T
 * @param {string} selector
 * @param {new () => T} type
 * @returns {T}
 */
function find(selector, type) {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing element: ${selector}`);
  return element;
}

const startScreen = find('#start', HTMLElement);
const playButton = find('#play', HTMLButtonElement);
const exitButton = find('#exit', HTMLButtonElement);
const volumeInput = find('#volume', HTMLInputElement);
const voiceInput = find('#voice', HTMLInputElement);
const nightInput = find('#night', HTMLInputElement);
const timerSelect = find('#timer', HTMLSelectElement);
const canvas = find('#stage', HTMLCanvasElement);

const stage = new Stage(canvas);
const sound = new Sound();
const heldKeys = new HeldKeys();
const screenLight = new ScreenLight();
const background = new Background(
  [...document.querySelectorAll('img')].filter((image) => image.classList.contains('photo')),
  find('#photo-name', HTMLElement),
  find('#photo-credit', HTMLElement),
);

/** The contents of game.json, replaced as soon as it is loaded. */
let game = readGameData({}).data;
let words = new Words(game.words);
let guests = new GuestCounter([]);

/** @type {Lang} */
let lang = 'en';
let playing = false;
let asleep = false;
let startedAt = 0;
/** @type {Record<Lang, Record<string, string>>} */
let texts = { cs: {}, en: {} };
/** @type {unknown} */
let instances = [];

/* ---------- Settings ---------- */

/** Storage may be blocked by the browser; the game then forgets the settings. */
const settings = {
  /** @param {string} key */
  get(key) {
    try {
      return localStorage.getItem(`adamsmash.${key}`);
    } catch {
      return null;
    }
  },
  /** @param {string} key @param {string} value */
  set(key, value) {
    try {
      localStorage.setItem(`adamsmash.${key}`, value);
    } catch {
      // Nothing to do.
    }
  },
};

/** @returns {Lang} */
function initialLang() {
  const saved = settings.get('lang');
  if (saved === 'cs' || saved === 'en') return saved;
  return navigator.language.toLowerCase().startsWith('cs') ? 'cs' : 'en';
}

/** @param {string} key */
const text = (key) => texts[lang][key] ?? '';

/** @param {Lang} newLang */
function setLang(newLang) {
  lang = newLang;
  document.documentElement.lang = lang;
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = text(element.getAttribute('data-i18n') ?? '');
  }
  exitButton.setAttribute('aria-label', text('exit'));
  for (const radio of document.querySelectorAll('input[name="lang"]')) {
    if (radio instanceof HTMLInputElement) radio.checked = radio.value === lang;
  }
  for (const option of timerSelect.options) {
    const minutes = Number(option.value);
    option.textContent = minutes === 0 ? text('timerOff') : `${minutes} ${text('timerMinutes')}`;
  }
  // Without recordings the choice would do nothing.
  find('.voice', HTMLElement).hidden = sound.clips[lang].size === 0;
  background.setLang(lang, text('photoLabel'));
  renderInstances();
  renderCredits();
}

/* ---------- Start screen ---------- */

/** @param {string} url */
function externalLink(url) {
  const link = document.createElement('a');
  link.href = url;
  link.textContent = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

/** @param {string} label @param {string} value */
function line(label, value) {
  const element = document.createElement('div');
  element.textContent = `${label}: ${value}`;
  return element;
}

function renderInstances() {
  const known = readInstances(instances, lang);
  find('#instances-empty', HTMLElement).hidden = known.length > 0;
  find('#instances-list', HTMLElement).replaceChildren(
    ...known.map((instance) => {
      const item = document.createElement('li');
      item.append(externalLink(instance.url));
      item.append(line(text('instancesThemes'), instance.themes.join(', ')));
      if (instance.note) item.append(line(text('instancesNote'), instance.note));
      if (instance.adminNote) {
        const note = line(text('instancesAdminNote'), instance.adminNote);
        note.className = 'admin-note';
        item.append(note);
      }
      return item;
    }),
  );
  if (game.newInstanceUrl) {
    find('#instances-add', HTMLElement).hidden = false;
    find('#instances-issue', HTMLAnchorElement).href = issueLink(
      game.newInstanceUrl,
      text('issueTitle'),
      text('issueBody'),
    );
  }
}

function renderCredits() {
  find('#credits', HTMLElement).replaceChildren(
    ...game.photos.map((photo) => {
      const item = document.createElement('li');
      item.append(line(photo.name[lang], photoCredit(photo, ', ')));
      if (photo.source) item.append(externalLink(photo.source));
      return item;
    }),
  );
}

/** Tells the person who edits game.json what is wrong. @param {string[]} problems */
function renderProblems(problems) {
  find('#problems', HTMLElement).hidden = problems.length === 0;
  find('#problems-list', HTMLElement).replaceChildren(
    ...problems.map((problem) => {
      const item = document.createElement('li');
      item.textContent = problem;
      return item;
    }),
  );
}

/* ---------- Night mode and timer ---------- */

/** Sets how dark, quiet and slow everything is right now. */
function applyMood() {
  const night = nightInput.checked;
  const elapsed = playing ? Date.now() - startedAt : 0;
  const { tiredness, asleep: over } = bedtime(elapsed, Number(timerSelect.value));
  const between = (/** @type {number} */ awake, /** @type {number} */ tired) =>
    awake + (tired - awake) * tiredness;

  stage.calm = night || tiredness > 0;
  sound.calm = stage.calm;
  document.body.classList.toggle('calm', stage.calm);
  background.setBrightness(between(night ? 0.3 : 0.6, 0.15));
  sound.setQuiet(between(night ? 0.5 : 1, 0.3));
  // The sleeping picture itself should stay easy to see.
  stage.dim = over ? 0.25 : between(night ? 0.35 : 0, 0.6);

  if (playing && over && !asleep) {
    asleep = true;
    background.paused = true;
    trails.clear();
    stage.sleep(game.sleepPicture);
    sound.lullaby();
    screenLight.letGo();
    canvas.dataset.last = 'asleep';
  }
}

/* ---------- Game ---------- */

/** Says the digit or the name, never the letter. @param {Content} content */
function say(content) {
  if ('digit' in content) sound.say(lang, `digit-${content.digit}`);
  else if (content.name) sound.say(lang, wordClip(content.picture));
}

/** @param {Input} input @returns {Content} */
function chooseContent(input) {
  if (input.type === 'digit') return { digit: input.digit };
  const choices = input.type === 'shape' ? game.shapes[lang] : input.words;
  const word = choices.length > 0 ? pick(choices) : { picture: game.emptyLetterPicture, name: '' };
  if (input.type === 'shape') return word;
  return { ...word, letter: input.letter, inside: game.textInside.has(word.picture) };
}

/**
 * @param {Input} input
 * @param {{ x: number, y: number }} [at]
 * @returns {Content} what has appeared
 */
function react(input, at) {
  const content = chooseContent(input);
  sound.pop();
  stage.show(content, at);
  if ('digit' in content) canvas.dataset.last = `digit:${content.digit}`;
  else if (content.letter) canvas.dataset.last = `letter:${content.letter}:${content.picture}`;
  else canvas.dataset.last = `shape:${content.picture}`;
  return content;
}

/** @param {Content} content @returns {Reaction} */
function chooseReaction(content) {
  return ('picture' in content && game.reactions.get(content.picture)) || 'laugh';
}

/**
 * @param {{ x: number, y: number }} place
 * @returns {boolean} false when no picture there can react, so a new one should appear
 */
function tapPicture(place) {
  const tapped = stage.tap(place, chooseReaction);
  if (!tapped) return false;
  sound.pop();
  say(tapped.content);
  canvas.dataset.last = `tap:${tapped.reaction}`;
  return true;
}

/** @param {string} [key] */
function maybeGuest(key) {
  const guest = guests.press(key);
  if (guest && stage.fly(game.guests.get(guest) ?? guest)) {
    sound.chirp();
    canvas.dataset.guest = guest;
  }
}

async function enterFullscreen() {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Chrome and Edge only: keeps system shortcuts inside the game.
    if ('keyboard' in navigator) {
      const keyboard = /** @type {{ lock?: () => Promise<void> }} */ (navigator.keyboard);
      await keyboard.lock?.();
    }
  } catch {
    // iPhone has no fullscreen for web pages; the game works without it.
  }
}

function startGame() {
  playing = true;
  startedAt = Date.now();
  document.body.classList.add('playing');
  startScreen.hidden = true;
  exitButton.hidden = false;
  window.scrollTo(0, 0);
  sound.start();
  background.showCaption();
  applyMood();
  enterFullscreen();
  screenLight.keepOn();
}

function stopGame() {
  playing = false;
  asleep = false;
  background.paused = false;
  applyMood();
  screenLight.letGo();
  document.body.classList.remove('playing');
  startScreen.hidden = false;
  exitButton.hidden = true;
  exitButton.classList.remove('holding');
  trails.clear();
  stage.clear();
  sound.stop();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

/** The last place of each finger or mouse. @type {Map<number, { x: number, y: number }>} */
const trails = new Map();

/** @param {EventTarget | null} target */
const isExit = (target) => target instanceof Node && exitButton.contains(target);

/** Some keyboards, for example on phones, do not report the code. @param {KeyboardEvent} event */
const keyId = (event) => event.code || event.key;

window.addEventListener('keydown', (event) => {
  if (!playing) return;
  event.preventDefault();
  const press = heldKeys.down(keyId(event), event.repeat, performance.now());
  if (!press) return;
  if (asleep) {
    stage.glimmer();
    return;
  }
  const content = react(words.key(event.key, lang));
  if (press === 'press') {
    say(content);
    maybeGuest(event.key);
  }
});

window.addEventListener('keyup', (event) => {
  heldKeys.up(keyId(event), performance.now());
  // Alt alone would open the browser menu.
  if (playing) event.preventDefault();
});

window.addEventListener('pointerdown', (event) => {
  if (!playing || isExit(event.target)) return;
  event.preventDefault();
  const place = { x: event.clientX, y: event.clientY };
  if (asleep) {
    stage.glimmer(place);
    return;
  }
  trails.set(event.pointerId, place);
  if (!tapPicture(place)) say(react(words.random(lang), place));
  maybeGuest();
});

window.addEventListener('pointermove', (event) => {
  if (!playing || asleep) return;
  const place = { x: event.clientX, y: event.clientY };
  const last = trails.get(event.pointerId);
  // A mouse leaves a trail even when no button is pressed.
  if (!last && event.pointerType !== 'mouse') return;
  if (last) stage.drawTrail(last, place);
  trails.set(event.pointerId, place);
});

window.addEventListener('pointerup', (event) => {
  if (event.pointerType !== 'mouse') trails.delete(event.pointerId);
});
window.addEventListener('pointercancel', (event) => trails.delete(event.pointerId));
// Otherwise a mouse that returns elsewhere would draw a line across the screen.
document.documentElement.addEventListener('pointerleave', () => trails.clear());

for (const type of ['contextmenu', 'dragstart', 'selectstart', 'gesturestart', 'touchmove']) {
  document.addEventListener(
    type,
    (event) => {
      if (playing) event.preventDefault();
    },
    { passive: false },
  );
}

// Asks before leaving, in case a shortcut such as Ctrl+W gets through.
window.addEventListener('beforeunload', (event) => {
  if (playing) event.preventDefault();
});

/* ---------- Exit button: only a long hold works ---------- */

/** @type {number | undefined} */
let exitTimer;

exitButton.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  clearTimeout(exitTimer);
  exitButton.classList.add('holding');
  exitTimer = setTimeout(stopGame, EXIT_HOLD);
});

for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
  exitButton.addEventListener(type, () => {
    clearTimeout(exitTimer);
    exitButton.classList.remove('holding');
  });
}

/* ---------- Start ---------- */

/** @param {string} url @param {any} fallback */
async function loadJson(url, fallback) {
  try {
    const response = await fetch(url);
    return response.ok ? await response.json() : fallback;
  } catch {
    return fallback;
  }
}

function registerServiceWorker() {
  // On a developer's machine old files would be served; add ?sw to test offline play.
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!('serviceWorker' in navigator)) return;
  if (local && !new URLSearchParams(location.search).has('sw')) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

async function main() {
  // First, because the browser may offer the installation at any moment.
  setUpInstall(find('#install', HTMLButtonElement), find('#install-help', HTMLDialogElement));

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  stage.reducedMotion = motion.matches;
  motion.addEventListener('change', () => {
    stage.reducedMotion = motion.matches;
  });
  window.addEventListener('resize', () => stage.resize());

  const volume = Number(settings.get('volume') ?? 60);
  volumeInput.value = String(volume);
  sound.setVolume(Number(volumeInput.value) / 100);
  volumeInput.addEventListener('input', () => {
    sound.setVolume(Number(volumeInput.value) / 100);
    settings.set('volume', volumeInput.value);
  });

  voiceInput.checked = settings.get('voice') !== 'off';
  sound.voiceOn = voiceInput.checked;
  voiceInput.addEventListener('change', () => {
    sound.voiceOn = voiceInput.checked;
    settings.set('voice', voiceInput.checked ? 'on' : 'off');
  });

  nightInput.checked = settings.get('night') === 'on';
  nightInput.addEventListener('change', () => {
    settings.set('night', nightInput.checked ? 'on' : 'off');
    applyMood();
  });

  for (const minutes of TIMER_CHOICES) timerSelect.add(new Option('', String(minutes)));
  const timer = Number(settings.get('timer') ?? 0);
  timerSelect.value = String(TIMER_CHOICES.includes(timer) ? timer : 0);
  timerSelect.addEventListener('change', () => settings.set('timer', timerSelect.value));

  applyMood();
  setInterval(() => {
    if (playing) applyMood();
  }, 1000);

  for (const radio of document.querySelectorAll('input[name="lang"]')) {
    radio.addEventListener('change', () => {
      if (!(radio instanceof HTMLInputElement) || !radio.checked) return;
      setLang(radio.value === 'cs' ? 'cs' : 'en');
      settings.set('lang', lang);
    });
  }

  const [rawGame, cs, en, instanceList, voices] = await Promise.all([
    loadJson('game.json', null),
    loadJson('i18n/cs.json', {}),
    loadJson('i18n/en.json', {}),
    loadJson('instances.json', []),
    loadJson('voices.json', {}),
  ]);
  texts = { cs, en };
  instances = instanceList;
  sound.clips = { cs: new Set(voices.cs), en: new Set(voices.en) };

  if (rawGame === null) {
    setLang(initialLang());
    renderProblems([text('gameDataBroken')]);
    return;
  }
  const { data, problems } = readGameData(rawGame);
  game = data;
  words = new Words(game.words);
  guests = new GuestCounter([...game.guests.keys()]);
  document.title = game.title;
  find('h1', HTMLElement).textContent = game.title;
  find('#source', HTMLElement).hidden = !game.sourceUrl;
  find('#source a', HTMLAnchorElement).href = game.sourceUrl;

  setLang(initialLang());
  renderProblems(problems);
  background.start(game.photos);
  stage.start();
  await stage.loadPictures(allPictures(game), game.pictureFolder);
  playButton.addEventListener('click', startGame);
  playButton.disabled = false;
  registerServiceWorker();
}

main();
