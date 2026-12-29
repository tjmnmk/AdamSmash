import { CONTACT_EMAIL } from './config.js';
import { GuestCounter } from './guests.js';
import { HeldKeys } from './held-keys.js';
import { mailLink, readInstances } from './instances.js';
import { Background, PHOTOS } from './photos.js';
import { Sound, letterClip } from './sound.js';
import { Stage } from './stage.js';
import { PICTURES, SHAPES, keyInput, pick, randomInput } from './words.js';

/** @typedef {import('./words.js').Lang} Lang */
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
const canvas = find('#stage', HTMLCanvasElement);

const stage = new Stage(canvas);
const sound = new Sound();
const guests = new GuestCounter();
const heldKeys = new HeldKeys();
const background = new Background(
  [...document.querySelectorAll('img')].filter((image) => image.classList.contains('photo')),
  find('#photo-name', HTMLElement),
  find('#photo-credit', HTMLElement),
);

/** @type {Lang} */
let lang = 'en';
let playing = false;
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
  background.setLang(lang);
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
  if (CONTACT_EMAIL) {
    find('#instances-add', HTMLElement).hidden = false;
    find('#instances-mail', HTMLAnchorElement).href = mailLink(
      CONTACT_EMAIL,
      text('mailSubject'),
      text('mailBody'),
    );
    find('#instances-address', HTMLElement).textContent = `(${CONTACT_EMAIL})`;
  }
}

function renderCredits() {
  find('#credits', HTMLElement).replaceChildren(
    ...PHOTOS.map((photo) => {
      const item = document.createElement('li');
      item.append(line(photo.name[lang], `${photo.credit} (CC BY 4.0)`));
      item.append(externalLink(photo.source));
      return item;
    }),
  );
}

/* ---------- Game ---------- */

/**
 * @param {Input} input
 * @param {{ x: number, y: number }} [at]
 */
function react(input, at) {
  sound.pop();
  if (input.type === 'digit') {
    stage.show({ digit: input.digit }, at);
    sound.speak(lang, [`digit-${input.digit}`]);
    canvas.dataset.last = `digit:${input.digit}`;
    return;
  }
  if (input.type === 'shape') {
    const shape = pick(SHAPES[lang]);
    stage.show(shape, at);
    sound.speak(lang, [`word-${shape.picture}`]);
    canvas.dataset.last = `shape:${shape.picture}`;
    return;
  }
  const word = input.words.length > 0 ? pick(input.words) : { picture: 'planet', name: '' };
  stage.show({ ...word, letter: input.letter }, at);
  const clips = [letterClip(input.letter)];
  if (word.name) clips.push(`word-${word.picture}`);
  sound.speak(lang, clips);
  canvas.dataset.last = `letter:${input.letter}:${word.picture}`;
}

/** @param {string} [key] */
function maybeGuest(key) {
  const guest = guests.press(key);
  if (guest && stage.fly(guest)) {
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
  document.body.classList.add('playing');
  startScreen.hidden = true;
  exitButton.hidden = false;
  window.scrollTo(0, 0);
  sound.start();
  enterFullscreen();
}

function stopGame() {
  playing = false;
  document.body.classList.remove('playing');
  startScreen.hidden = false;
  exitButton.hidden = true;
  exitButton.classList.remove('holding');
  trails.clear();
  stage.clear();
  sound.stop();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

/** @type {Map<number, { x: number, y: number, hue: number }>} */
const trails = new Map();

/** @param {EventTarget | null} target */
const isExit = (target) => target instanceof Node && exitButton.contains(target);

window.addEventListener('keydown', (event) => {
  if (!playing) return;
  event.preventDefault();
  const press = heldKeys.down(event.code, event.repeat, performance.now());
  if (!press) return;
  react(keyInput(event.key, lang));
  if (press === 'press') maybeGuest(event.key);
});

window.addEventListener('keyup', (event) => {
  heldKeys.up(event.code, performance.now());
  // Alt alone would open the browser menu.
  if (playing) event.preventDefault();
});

window.addEventListener('pointerdown', (event) => {
  if (!playing || isExit(event.target)) return;
  event.preventDefault();
  const place = { x: event.clientX, y: event.clientY };
  trails.set(event.pointerId, { ...place, hue: Math.random() * 360 });
  react(randomInput(lang), place);
  maybeGuest();
});

window.addEventListener('pointermove', (event) => {
  if (!playing) return;
  const place = { x: event.clientX, y: event.clientY };
  const trail = trails.get(event.pointerId);
  if (!trail) {
    // A mouse leaves a trail even when no button is pressed.
    if (event.pointerType === 'mouse') {
      trails.set(event.pointerId, { ...place, hue: Math.random() * 360 });
    }
    return;
  }
  stage.drawTrail(trail, place, trail.hue);
  trails.set(event.pointerId, { ...place, hue: (trail.hue + 3) % 360 });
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

  for (const radio of document.querySelectorAll('input[name="lang"]')) {
    radio.addEventListener('change', () => {
      if (!(radio instanceof HTMLInputElement) || !radio.checked) return;
      setLang(radio.value === 'cs' ? 'cs' : 'en');
      settings.set('lang', lang);
    });
  }

  const [cs, en, instanceList, voices] = await Promise.all([
    loadJson('i18n/cs.json', {}),
    loadJson('i18n/en.json', {}),
    loadJson('instances.json', []),
    loadJson('voices.json', {}),
  ]);
  texts = { cs, en };
  instances = instanceList;
  sound.clips = { cs: new Set(voices.cs), en: new Set(voices.en) };

  setLang(initialLang());
  background.start();
  stage.start();
  await stage.loadPictures(PICTURES);
  playButton.addEventListener('click', startGame);
  playButton.disabled = false;
  registerServiceWorker();
}

main();
