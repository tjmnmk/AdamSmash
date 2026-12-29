import { localized } from './instances.js';

/** @typedef {import('./game-data.js').Lang} Lang */
/** @typedef {import('./game-data.js').Photo} Photo */

const CHANGE_EVERY = 60_000;
const CAPTION_VISIBLE = 8_000;

/** @param {Pick<Photo, 'credit' | 'license'>} photo @param {string} separator */
export function photoCredit(photo, separator = ' · ') {
  return [photo.credit, photo.license].filter(Boolean).join(separator);
}

/** Cross-fades the photographs and says what they show. */
export class Background {
  /**
   * @param {HTMLImageElement[]} layers two images on top of each other
   * @param {HTMLElement} nameElement
   * @param {HTMLElement} creditElement
   */
  constructor(layers, nameElement, creditElement) {
    this.layers = layers;
    this.nameElement = nameElement;
    this.creditElement = creditElement;
    /** @type {readonly Photo[]} */
    this.photos = [];
    /** Nothing changes while the game sleeps. */
    this.paused = false;
    this.index = -1;
    this.front = 0;
    /** @type {Lang} */
    this.lang = 'en';
    this.label = '';
    /** @type {number | undefined} */
    this.captionTimer = undefined;
  }

  /** @param {readonly Photo[]} photos */
  start(photos) {
    this.photos = photos;
    this.next();
    setInterval(() => {
      if (!document.hidden && !this.paused) this.next();
    }, CHANGE_EVERY);
  }

  /** @param {Lang} lang @param {string} label says that the credit is about the photograph */
  setLang(lang, label) {
    this.lang = lang;
    this.label = label;
    this.writeCaption();
  }

  /** @param {number} brightness 0 to 1 */
  setBrightness(brightness) {
    for (const layer of this.layers) layer.style.filter = `brightness(${brightness.toFixed(3)})`;
  }

  next() {
    if (this.photos.length === 0) return;
    const index = (this.index + 1) % this.photos.length;
    if (index === this.index) return;
    const photo = this.photos[index];
    const back = this.layers[1 - this.front];
    back.onload = () => {
      this.layers[this.front].classList.remove('visible');
      back.classList.add('visible');
      this.front = 1 - this.front;
      this.index = index;
      this.writeCaption();
      this.showCaption();
    };
    // A photograph that cannot be loaded is skipped next time.
    back.onerror = () => {
      this.index = index;
    };
    back.style.objectPosition = photo.focus;
    back.src = `assets/backgrounds/${photo.file}`;
  }

  writeCaption() {
    const photo = this.photos[this.index];
    if (!photo) return;
    this.nameElement.textContent = localized(photo.name, this.lang);
    this.creditElement.textContent = `${this.label}: ${photoCredit(photo)}`;
  }

  /**
   * During the game the caption is shown only for a while; the start screen always has it.
   * The credit has to be readable with each photograph, so it appears with the name.
   */
  showCaption() {
    clearTimeout(this.captionTimer);
    const elements = [this.nameElement, this.creditElement];
    for (const element of elements) element.classList.add('visible');
    this.captionTimer = setTimeout(() => {
      for (const element of elements) element.classList.remove('visible');
    }, CAPTION_VISIBLE);
  }
}
