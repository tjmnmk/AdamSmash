import { baseLetters, pick } from './words.js';

const MIN_PRESSES = 60;
const MAX_PRESSES = 120;

/** Decides when a hidden guest flies across the screen. */
export class GuestCounter {
  /**
   * @param {readonly string[]} names what can be typed to call a guest
   * @param {() => number} [random]
   */
  constructor(names, random = Math.random) {
    this.names = names;
    this.longest = Math.max(1, ...names.map((name) => name.length));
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
    if (this.names.length === 0) return null;
    if (/^\p{L}$/u.test(key)) {
      this.typed = (this.typed + baseLetters(key).toLowerCase()).slice(-this.longest);
      const called = this.names.find((name) => this.typed.endsWith(name));
      if (called) {
        this.typed = '';
        return called;
      }
    }
    this.left -= 1;
    if (this.left > 0) return null;
    this.left = this.nextWait();
    return pick(this.names, this.random);
  }
}
