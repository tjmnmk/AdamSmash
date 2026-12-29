import { TIMER_CHOICES, bedtime } from './bedtime.js';
import { LANG, allPictures, readGameData } from './game-data.js';
import { GuestCounter } from './guests.js';
import { HeldKeys } from './held-keys.js';
import { setUpInstall } from './install.js';
import { issueLink, localized, readInstances } from './instances.js';
import { Background, photoCredit } from './photos.js';
import { Sound, wordClip } from './sound.js';
import { Stage } from './stage.js';
import { ScreenLight } from './wake-lock.js';
import { Words, pick } from './words.js';

/** @typedef {import('./game-data.js').Lang} Lang */
/** @typedef {import('./game-data.js').Reaction} Reaction */
/** @typedef {import('./stage.js').Content} Content */
/** @typedef {import('./stage.js').Item} Item */
/** @typedef {import('./words.js').Input} Input */
/** @typedef {{ x: number, y: number }} Place */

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
const timeLeft = find('#time-left', HTMLElement);
const volumeInput = find('#volume', HTMLInputElement);
const voiceInput = find('#voice', HTMLInputElement);
const musicSelect = find('#music', HTMLSelectElement);
const languages = find('#languages', HTMLFieldSetElement);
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
let texts = {};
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

/** The language chosen last time, then those that the browser prefers. @returns {Lang[]} */
function preferredLangs() {
  const browser = navigator.languages.map((code) => code.toLowerCase().split('-')[0]);
  return [settings.get('lang') ?? '', ...browser, 'en'].filter((code) => LANG.test(code));
}

/** A language without its own file of texts, or with a part of it, uses English. @param {string} key */
const text = (key) => texts[lang]?.[key] ?? texts.en?.[key] ?? '';

/** @param {Lang} newLang */
function setLang(newLang) {
  lang = newLang;
  document.documentElement.lang = lang;
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = text(element.getAttribute('data-i18n') ?? '');
  }
  exitButton.setAttribute('aria-label', text('exit'));
  for (const radio of languages.querySelectorAll('input')) radio.checked = radio.value === lang;
  for (const option of timerSelect.options) {
    const minutes = Number(option.value);
    option.textContent = minutes === 0 ? text('timerOff') : `${minutes} ${text('timerMinutes')}`;
  }
  for (const [index, option] of [...musicSelect.options].entries()) {
    const piece = game.music[index - 1];
    option.textContent = piece ? localized(piece.name, lang) || piece.file : text('musicOff');
  }
  // Without recordings the choice would do nothing.
  find('.voice', HTMLElement).hidden = !sound.clips[lang]?.size;
  background.setLang(lang, text('photoLabel'));
  renderInstances();
  renderCredits();
}

/* ---------- Start screen ---------- */

/** "Čeština" for "cs". The browser knows the names, so game.json does not need them. @param {Lang} code */
function languageName(code) {
  const name = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code;
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}

/** Offers every language that has words in game.json. */
function renderLanguages() {
  languages.hidden = game.languages.length < 2;
  languages.append(
    ...game.languages.map((code) => {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'lang';
      radio.value = code;
      radio.addEventListener('change', () => {
        setLang(code);
        settings.set('lang', code);
      });
      label.lang = code;
      label.append(radio, ` ${languageName(code)}`);
      return label;
    }),
  );
}

/** Offers the music from game.json, after the choice of silence. */
function renderMusic() {
  find('.music', HTMLElement).hidden = game.music.length === 0;
  const choices = ['', ...game.music.map((piece) => piece.file)];
  for (const file of choices) musicSelect.add(new Option('', file));
  // The music chosen last time may have been removed from game.json.
  const chosen = settings.get('music');
  musicSelect.value = chosen !== null && choices.includes(chosen) ? chosen : game.defaultMusic;
  const apply = () => {
    sound.music = musicSelect.value && `assets/music/${musicSelect.value}`;
  };
  apply();
  musicSelect.addEventListener('change', () => {
    apply();
    settings.set('music', musicSelect.value);
  });
}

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
  const credits = game.photos.map((photo) => ({ ...photo, label: localized(photo.name, lang) }));
  const music = game.music
    .filter((piece) => piece.credit)
    .map((piece) => ({ ...piece, label: `${text('music')} – ${localized(piece.name, lang)}` }));
  const voice = game.voiceCredit ? [{ ...game.voiceCredit, label: text('voiceCredit') }] : [];
  find('#credits', HTMLElement).replaceChildren(
    ...[...credits, ...music, ...voice].map((credit) => {
      const item = document.createElement('li');
      item.append(line(credit.label, photoCredit(credit, ', ')));
      if (credit.source) item.append(externalLink(credit.source));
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
  const { tiredness, asleep: over, minutesLeft } = bedtime(elapsed, Number(timerSelect.value));
  const between = (/** @type {number} */ awake, /** @type {number} */ tired) =>
    awake + (tired - awake) * tiredness;

  timeLeft.hidden = !playing || minutesLeft === 0;
  // The browser knows how to shorten minutes in each language.
  timeLeft.textContent = new Intl.NumberFormat(lang, {
    style: 'unit',
    unit: 'minute',
    unitDisplay: 'short',
  }).format(minutesLeft);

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
    holds.clear();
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

/** @param {Item} item @returns {boolean} false when it has already reacted */
function reactPicture(item) {
  const { content } = item;
  const reaction = ('picture' in content && game.reactions.get(content.picture)) || 'laugh';
  if (!stage.react(item, reaction)) return false;
  sound.pop();
  say(content);
  canvas.dataset.last = `tap:${reaction}`;
  return true;
}

/**
 * A picture under a finger or a pressed mouse.
 * @typedef {object} Hold
 * @property {Item} item
 * @property {Place} start where it was pressed
 * @property {Place} offset from the press to the centre of the picture
 * @property {boolean} moved
 * @property {boolean} reacted now, not earlier
 */
/** @type {Map<number, Hold>} */
const holds = new Map();

/** @param {number} pointer @param {Place} place @returns {boolean} false on an empty place */
function pickUp(pointer, place) {
  const item = stage.grab(place);
  if (!item) return false;
  const offset = { x: item.x - place.x, y: item.y - place.y };
  holds.set(pointer, { item, start: place, offset, moved: false, reacted: reactPicture(item) });
  return true;
}

/** @param {number} pointer @param {Place} place */
function drag(pointer, place) {
  const hold = holds.get(pointer);
  if (!hold) return;
  const { item, start, offset } = hold;
  // Small hands shake, so a tiny movement still counts as a tap.
  if (!hold.moved && Math.hypot(place.x - start.x, place.y - start.y) < stage.unit * 0.03) return;
  hold.moved = true;
  stage.move(item, { x: place.x + offset.x, y: place.y + offset.y });
  canvas.dataset.last = 'drag';
}

/** @param {number} pointer */
function putDown(pointer) {
  const hold = holds.get(pointer);
  if (!hold) return;
  holds.delete(pointer);
  stage.letGo(hold.item);
  // Only now it is clear that this was a tap: the picture has reacted before, so a new one comes.
  if (!hold.moved && !hold.reacted) say(react(words.random(lang), hold.start));
}

/** @param {string} [key] */
function maybeGuest(key) {
  const guest = guests.press(key);
  if (guest && stage.fly(game.guests.get(guest) ?? guest)) {
    sound.chirp();
    canvas.dataset.guest = guest;
  }
}

/** Whether this game has been in fullscreen, so it should return there. */
let hadFullscreen = false;

async function enterFullscreen() {
  const page = document.documentElement;
  /** @type {FullscreenOptions} */
  const options = { navigationUI: 'hide' };
  // Firefox: keeps Esc and shortcuts such as Ctrl+W inside the game.
  const locked = /** @type {FullscreenOptions} */ ({ ...options, keyboardLock: 'browser' });
  try {
    // A browser that knows the lock but cannot do it refuses the whole request.
    await page.requestFullscreen(locked).catch(() => page.requestFullscreen(options));
    hadFullscreen = true;
    // Chrome and Edge: the same, and also shortcuts of the system.
    if ('keyboard' in navigator) {
      const keyboard = /** @type {{ lock?: () => Promise<void> }} */ (navigator.keyboard);
      await keyboard.lock?.();
    }
  } catch {
    // iPhone has no fullscreen for web pages; the game works without it.
  }
}

/** A child who gets out of fullscreen is taken back by the next press. */
function returnToFullscreen() {
  if (playing && hadFullscreen && !document.fullscreenElement) enterFullscreen();
}

function startGame() {
  playing = true;
  hadFullscreen = false;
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
  holds.clear();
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
  // Browsers do not allow Esc to open fullscreen; holding it is the way out.
  if (event.key !== 'Escape') returnToFullscreen();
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
  if (!pickUp(event.pointerId, place)) say(react(words.random(lang), place));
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
  // The release can get lost, for example in another window.
  if (event.buttons === 0) putDown(event.pointerId);
  else drag(event.pointerId, place);
});

window.addEventListener('pointerup', (event) => {
  // A finger may open fullscreen only when it is lifted.
  returnToFullscreen();
  putDown(event.pointerId);
  if (event.pointerType !== 'mouse') trails.delete(event.pointerId);
});
window.addEventListener('pointercancel', (event) => {
  putDown(event.pointerId);
  trails.delete(event.pointerId);
});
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

// Without this, the music would go on after switching to another app or tab.
document.addEventListener('visibilitychange', () => {
  if (!playing) return;
  if (document.hidden) sound.pause();
  else sound.start();
});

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

/** @param {Lang[]} codes */
async function loadTexts(codes) {
  const files = await Promise.all(codes.map((code) => loadJson(`i18n/${code}.json`, {})));
  texts = { ...texts, ...Object.fromEntries(codes.map((code, index) => [code, files[index]])) };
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

  // Only a computer has shortcuts to get caught, and Chrome and Edge catch the most of them.
  // They hide this ability from pages without HTTPS, where the tip would make no sense.
  const computer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  find('#browser-tip', HTMLElement).hidden =
    !computer || !isSecureContext || 'keyboard' in navigator;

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

  const [rawGame, instanceList, voices] = await Promise.all([
    loadJson('game.json', null),
    loadJson('instances.json', []),
    loadJson('voices.json', {}),
    loadTexts(['en']),
  ]);
  instances = instanceList;
  for (const code of Object.keys(voices)) sound.clips[code] = new Set(voices[code]);

  if (rawGame === null) {
    const [code] = preferredLangs();
    await loadTexts([code]);
    setLang(code);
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

  await loadTexts(game.languages.filter((code) => code !== 'en'));
  renderLanguages();
  renderMusic();
  setLang(
    preferredLangs().find((code) => game.languages.includes(code)) ?? game.languages[0] ?? 'en',
  );
  renderProblems(problems);
  background.start(game.photos);
  stage.start();
  await stage.loadPictures(allPictures(game), game.pictureFolder);
  playButton.addEventListener('click', startGame);
  playButton.disabled = false;
  registerServiceWorker();
}

main();
