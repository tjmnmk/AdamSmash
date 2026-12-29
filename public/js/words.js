/** @typedef {import('./game-data.js').Lang} Lang */
/** @typedef {import('./game-data.js').Word} Word */
/** @typedef {import('./game-data.js').GameData} GameData */
/**
 * @typedef {{ type: 'letter', letter: string, words: Word[] }
 *   | { type: 'digit', digit: number }
 *   | { type: 'shape' }} Input
 */

/**
 * Removes diacritics: "Ě" becomes "E".
 * @param {string} text
 */
export function baseLetters(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * @template T
 * @param {readonly T[]} items
 * @param {() => number} [random]
 * @returns {T}
 */
export function pick(items, random = Math.random) {
  return items[Math.floor(random() * items.length)];
}

/** @param {string} letter */
const isLatin = (letter) => /\p{Script=Latin}/u.test(letter);

/** Decides what a key press or a tap means. */
export class Words {
  /** @param {GameData['words']} words */
  constructor(words) {
    this.words = words;
  }

  /** @param {Lang} lang @returns {Map<string, Word[]>} */
  letters(lang) {
    return this.words[lang] ?? new Map();
  }

  /** Letters that have at least one word. @param {Lang} lang */
  lettersWithWords(lang) {
    return [...this.letters(lang)].flatMap(([letter, words]) => (words.length > 0 ? [letter] : []));
  }

  /**
   * On a keyboard with another alphabet, for example Latin while the game is in
   * Russian, every key stands for some letter of the language, always the same one.
   * @param {string} letter one uppercase letter
   * @param {Lang} lang
   */
  sameAlphabet(letter, lang) {
    const letters = this.lettersWithWords(lang);
    if (letters.length === 0 || letters.some((known) => isLatin(known) === isLatin(letter))) {
      return letter;
    }
    return letters[(letter.codePointAt(0) ?? 0) % letters.length];
  }

  /**
   * @param {string} letter one uppercase letter
   * @param {Lang} lang
   * @returns {Input}
   */
  letter(letter, lang) {
    const known = this.letters(lang);
    return {
      type: 'letter',
      letter,
      words: known.get(letter) ?? known.get(baseLetters(letter)) ?? [],
    };
  }

  /**
   * Uses the typed character, not the position of the key.
   * @param {string} key KeyboardEvent.key
   * @param {Lang} lang
   * @returns {Input}
   */
  key(key, lang) {
    if (/^[0-9]$/.test(key)) return { type: 'digit', digit: Number(key) };
    if (/^\p{L}$/u.test(key)) {
      const upper = key.normalize('NFC').toUpperCase();
      const letter = [...upper].length === 1 ? upper : key;
      return this.letter(this.sameAlphabet(letter, lang), lang);
    }
    return { type: 'shape' };
  }

  /**
   * What a tap shows: mostly letters, sometimes a shape or a digit.
   * @param {Lang} lang
   * @param {() => number} [random]
   * @returns {Input}
   */
  random(lang, random = Math.random) {
    const roll = random();
    const letters = this.lettersWithWords(lang);
    if (roll < 0.6 && letters.length > 0) return this.letter(pick(letters, random), lang);
    if (roll < 0.8) return { type: 'shape' };
    return { type: 'digit', digit: Math.floor(random() * 10) };
  }
}
