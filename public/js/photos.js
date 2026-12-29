/** @typedef {import('./words.js').Lang} Lang */
/**
 * @typedef {object} Photo
 * @property {string} file
 * @property {string} focus CSS object-position, what to keep visible on narrow screens
 * @property {Record<Lang, string>} name
 * @property {string} credit must stay complete and unchanged, see ASSETS.md
 * @property {string} source
 */

/** @type {Photo[]} */
export const PHOTOS = [
  {
    file: 'weic2205a.jpg',
    focus: '50% 50%',
    name: { cs: 'Mlhovina Carina', en: 'Carina Nebula' },
    credit: 'NASA, ESA, CSA, and STScI',
    source: 'https://esawebb.org/images/weic2205a/',
  },
  {
    file: 'weic2216b.jpg',
    focus: '65% 50%',
    name: { cs: 'Pilíře stvoření', en: 'Pillars of Creation' },
    credit: 'NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI).',
    source: 'https://esawebb.org/images/weic2216b/',
  },
  {
    file: 'weic2212a.jpg',
    focus: '55% 50%',
    name: { cs: 'Mlhovina Tarantule', en: 'Tarantula Nebula' },
    credit: 'NASA, ESA, CSA, and STScI',
    source: 'https://esawebb.org/images/weic2212a/',
  },
  {
    file: 'weic2211a.jpg',
    focus: '68% 50%',
    name: { cs: 'Galaxie Kolo od vozu', en: 'Cartwheel Galaxy' },
    credit: 'NASA, ESA, CSA, STScI',
    source: 'https://esawebb.org/images/weic2211a/',
  },
];

const CHANGE_EVERY = 60_000;
const NAME_VISIBLE = 8_000;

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
    this.index = -1;
    this.front = 0;
    /** @type {Lang} */
    this.lang = 'en';
    /** @type {number | undefined} */
    this.nameTimer = undefined;
  }

  start() {
    this.next();
    setInterval(() => {
      if (!document.hidden) this.next();
    }, CHANGE_EVERY);
  }

  /** @param {Lang} lang */
  setLang(lang) {
    this.lang = lang;
    this.writeName();
  }

  next() {
    const index = (this.index + 1) % PHOTOS.length;
    const photo = PHOTOS[index];
    const back = this.layers[1 - this.front];
    back.onload = () => {
      this.layers[this.front].classList.remove('visible');
      back.classList.add('visible');
      this.front = 1 - this.front;
      this.index = index;
      this.writeName();
      this.creditElement.textContent = `${photo.credit} · CC BY 4.0`;
      this.showName();
    };
    // A photograph that cannot be loaded is skipped next time.
    back.onerror = () => {
      this.index = index;
    };
    back.style.objectPosition = photo.focus;
    back.src = `assets/backgrounds/esa-webb/${photo.file}`;
  }

  writeName() {
    this.nameElement.textContent = PHOTOS[this.index]?.name[this.lang] ?? '';
  }

  showName() {
    clearTimeout(this.nameTimer);
    this.nameElement.classList.add('visible');
    this.nameTimer = setTimeout(() => {
      this.nameElement.classList.remove('visible');
    }, NAME_VISIBLE);
  }
}
