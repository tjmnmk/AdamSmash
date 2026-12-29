/** @typedef {'cs' | 'en'} Lang */
/** @typedef {{ picture: string, name: string }} Word */
/**
 * @typedef {{ type: 'letter', letter: string, words: Word[] }
 *   | { type: 'digit', digit: number }
 *   | { type: 'shape' }} Input
 */

/**
 * @param {string} picture
 * @param {string} name
 * @returns {Word}
 */
const w = (picture, name) => ({ picture, name });

/** @type {Record<Lang, Record<string, Word[]>>} */
export const WORDS = {
  cs: {
    A: [w('astronaut', 'Astronaut'), w('budgie', 'Andulka')],
    B: [w('balloon', 'Balón')],
    C: [w('lemon', 'Citron')],
    Č: [w('stork', 'Čáp')],
    D: [w('satellite', 'Družice'), w('chess-queen', 'Dáma')],
    E: [w('europa', 'Evropa')],
    F: [w('camera', 'Fotoaparát')],
    G: [w('galaxy', 'Galaxie')],
    H: [w('star', 'Hvězda')],
    I: [w('igloo', 'Iglú')],
    J: [w('jupiter', 'Jupiter')],
    K: [
      w('comet', 'Kometa'),
      w('kakariki', 'Kakariki'),
      w('chess-king', 'Král'),
      w('chess-knight', 'Koník'),
    ],
    L: [w('lion', 'Lev')],
    M: [w('mars', 'Mars'), w('moon', 'Měsíc')],
    N: [w('neptune', 'Neptun')],
    O: [w('monkey', 'Opice')],
    P: [w('pluto', 'Pluto'), w('planet', 'Planeta'), w('chess-pawn', 'Pěšáček')],
    Q: [],
    R: [w('rocket', 'Raketa')],
    Ř: [w('radish', 'Ředkvička')],
    S: [w('sun', 'Slunce'), w('saturn', 'Saturn'), w('chess-bishop', 'Střelec')],
    Š: [w('snail', 'Šnek')],
    T: [w('telescope', 'Teleskop')],
    U: [w('uranus', 'Uran')],
    Ú: [w('full-moon', 'Úplněk')],
    V: [w('venus', 'Venuše'), w('chess-rook', 'Věžka')],
    W: [],
    X: [w('xylophone', 'Xylofon')],
    Y: [w('yeti', 'Yetti')],
    Z: [w('earth', 'Země')],
    Ž: [w('frog', 'Žába')],
  },
  en: {
    A: [w('astronaut', 'Astronaut')],
    B: [w('balloon', 'Balloon'), w('budgie', 'Budgie'), w('chess-bishop', 'Bishop')],
    C: [w('comet', 'Comet')],
    D: [w('dog', 'Dog')],
    E: [w('earth', 'Earth')],
    F: [w('fish', 'Fish')],
    G: [w('galaxy', 'Galaxy')],
    H: [w('heart', 'Heart')],
    I: [w('ice-cream', 'Ice cream')],
    J: [w('jupiter', 'Jupiter')],
    K: [
      w('kite', 'Kite'),
      w('kakariki', 'Kakariki'),
      w('chess-king', 'King'),
      w('chess-knight', 'Knight'),
    ],
    L: [w('lion', 'Lion')],
    M: [w('mars', 'Mars'), w('moon', 'Moon')],
    N: [w('neptune', 'Neptune')],
    O: [w('owl', 'Owl')],
    P: [w('pluto', 'Pluto'), w('planet', 'Planet'), w('chess-pawn', 'Pawn')],
    Q: [w('chess-queen', 'Queen')],
    R: [w('rocket', 'Rocket'), w('chess-rook', 'Rook')],
    S: [w('sun', 'Sun'), w('saturn', 'Saturn')],
    T: [w('telescope', 'Telescope')],
    U: [w('ufo', 'UFO')],
    V: [w('venus', 'Venus')],
    W: [w('whale', 'Whale')],
    X: [w('xylophone', 'Xylophone')],
    Y: [w('yeti', 'Yeti')],
    Z: [w('zebra', 'Zebra')],
  },
};

/** @type {Record<Lang, Word[]>} */
export const SHAPES = {
  cs: [
    w('circle', 'Kruh'),
    w('square', 'Čtverec'),
    w('triangle', 'Trojúhelník'),
    w('rectangle', 'Obdélník'),
    w('star', 'Hvězda'),
    w('heart', 'Srdce'),
  ],
  en: [
    w('circle', 'Circle'),
    w('square', 'Square'),
    w('triangle', 'Triangle'),
    w('rectangle', 'Rectangle'),
    w('star', 'Star'),
    w('heart', 'Heart'),
  ],
};

/** Round pictures with free space below the face, so the text fits inside. */
export const TEXT_INSIDE = new Set([
  'earth',
  'europa',
  'full-moon',
  'jupiter',
  'mars',
  'neptune',
  'planet',
  'pluto',
  'venus',
]);

/** Pictures of the hidden guests, see SPEC.md. */
export const GUESTS = ['kuchtik', 'buchtik'];

/** Every picture the game can show. */
export const PICTURES = [
  ...new Set([
    ...GUESTS,
    'planet',
    ...Object.values(WORDS).flatMap((letters) =>
      Object.values(letters).flatMap((words) => words.map((word) => word.picture)),
    ),
    ...Object.values(SHAPES).flatMap((shapes) => shapes.map((shape) => shape.picture)),
  ]),
].sort();

/**
 * Removes diacritics: "Ě" becomes "E".
 * @param {string} text
 */
export function baseLetters(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * @param {string} letter one uppercase letter
 * @param {Lang} lang
 * @returns {Input}
 */
export function letterInput(letter, lang) {
  const words = WORDS[lang][letter] ?? WORDS[lang][baseLetters(letter)] ?? [];
  return { type: 'letter', letter, words };
}

/**
 * Decides what a pressed key means. Uses the typed character, not the key position.
 * @param {string} key KeyboardEvent.key
 * @param {Lang} lang
 * @returns {Input}
 */
export function keyInput(key, lang) {
  if (/^[0-9]$/.test(key)) return { type: 'digit', digit: Number(key) };
  if (/^\p{L}$/u.test(key)) {
    const upper = key.normalize('NFC').toUpperCase();
    return letterInput([...upper].length === 1 ? upper : key, lang);
  }
  return { type: 'shape' };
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

/**
 * What a tap shows: mostly letters, sometimes a shape or a digit.
 * @param {Lang} lang
 * @param {() => number} [random]
 * @returns {Input}
 */
export function randomInput(lang, random = Math.random) {
  const roll = random();
  if (roll < 0.6) return letterInput(pick(Object.keys(WORDS[lang]), random), lang);
  if (roll < 0.8) return { type: 'shape' };
  return { type: 'digit', digit: Math.floor(random() * 10) };
}
