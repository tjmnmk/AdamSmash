import { GUESTS, baseLetters, pick } from './words.js';

const MIN_PRESSES = 60;
const MAX_PRESSES = 120;
const LONGEST = Math.max(...GUESTS.map((name) => name.length));

/** Decides when a hidden guest flies across the screen. */
export class GuestCounter {
  /** @param {() => number} [random] */
  constructor(random = Math.random) {
    this.random = random;
    this.typed = '';
    this.left = this.nextWait();
  }

  nextWait() {
    return MIN_PRESSES + Math.floor(this.random() * (MAX_PRESSES - MIN_PRESSES + 1));
  }

  /**
   * Call once per key press or tap.
   * @param {string} [key] KeyboardEvent.key, or nothing for a tap
   * @returns {string | null} the guest to show, if any
   */
  press(key = '') {
    if (/^\p{L}$/u.test(key)) {
      this.typed = (this.typed + baseLetters(key).toLowerCase()).slice(-LONGEST);
      const called = GUESTS.find((name) => this.typed.endsWith(name));
      if (called) {
        this.typed = '';
        return called;
      }
    }
    this.left -= 1;
    if (this.left > 0) return null;
    this.left = this.nextWait();
    return pick(GUESTS, this.random);
  }
}
