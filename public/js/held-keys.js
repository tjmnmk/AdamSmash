/** How often a held key reacts again, in milliseconds. */
export const REPEAT_EVERY = 250;
/**
 * Some systems report a held key as quick releases and presses without marking them
 * as repeats. Nobody can release and press a key this fast.
 */
const FAKE_RELEASE = 30;

/** Slows down the automatic repeating of held keys. */
export class HeldKeys {
  constructor() {
    /** releasedAt is Infinity while the key is down. @type {Map<string, { reactedAt: number, releasedAt: number }>} */
    this.keys = new Map();
  }

  /**
   * @param {string} code KeyboardEvent.code
   * @param {boolean} repeat KeyboardEvent.repeat
   * @param {number} now milliseconds
   * @returns {'press' | 'repeat' | null} null means that the event should be ignored
   */
  down(code, repeat, now) {
    const key = this.keys.get(code);
    // Not every browser marks repeats, so a key is held until its release is reported.
    const held = key !== undefined && (repeat || now - key.releasedAt < FAKE_RELEASE);
    if (held && now - key.reactedAt < REPEAT_EVERY) {
      key.releasedAt = Infinity;
      return null;
    }
    this.keys.set(code, { reactedAt: now, releasedAt: Infinity });
    return held ? 'repeat' : 'press';
  }

  /** @param {string} code @param {number} now */
  up(code, now) {
    const key = this.keys.get(code);
    if (key) key.releasedAt = now;
  }
}
