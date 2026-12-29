// Reads game.json, the one file that people edit to make their own version of the
// game. Mistakes are reported and skipped, so that one typo does not break everything.

/** @typedef {string} Lang code of a language, such as "cs" */
/** @typedef {'laugh' | 'jump' | 'spin' | 'fly'} Reaction */
/** @typedef {{ picture: string, name: string }} Word */
/** @typedef {{ credit: string, license: string, source: string }} Credit */
/**
 * @typedef {object} Photo
 * @property {string} file path in assets/backgrounds/
 * @property {string} focus CSS object-position, what to keep visible on narrow screens
 * @property {Record<Lang, string>} name may miss some languages
 * @property {string} credit must stay complete and unchanged, see ASSETS.md
 * @property {string} license
 * @property {string} source
 */
/**
 * @typedef {object} Music
 * @property {string} file path in assets/music/
 * @property {Record<Lang, string>} name may miss some languages
 * @property {string} credit
 * @property {string} license
 * @property {string} source
 */
/**
 * @typedef {object} GameData
 * @property {string} title
 * @property {string} sourceUrl where the source code is
 * @property {string} newInstanceUrl GitHub page where people ask to be listed
 * @property {string} pictureFolder
 * @property {string} emptyLetterPicture shown for letters without any word
 * @property {string} sleepPicture shown when the timer runs out
 * @property {Map<string, string>} guests what to type and which picture flies by
 * @property {Set<string>} textInside round pictures with room for text below the face
 * @property {Map<string, Reaction>} reactions
 * @property {Lang[]} languages those that have words, in the order of the file
 * @property {Record<Lang, Map<string, Word[]>>} words
 * @property {Record<Lang, Word[]>} shapes
 * @property {Credit | null} voiceCredit who made the recordings
 * @property {Music[]} music what can be played in the background
 * @property {string} defaultMusic the file played until parents choose, "" for silence
 * @property {Photo[]} photos
 */

/** The browser knows the names of languages by these codes. */
export const LANG = /^[a-z]{2,3}$/;
/** @type {readonly string[]} */
const REACTIONS = ['laugh', 'jump', 'spin', 'fly'];
const PICTURE = /^([\w-]+\/)?[\w-]+(\.(svg|png|jpg|webp))?$/;
const PHOTO = /^([\w-]+\/)*[\w-]+\.(jpg|jpeg|png|webp)$/;
const MUSIC = /^([\w-]+\/)*[\w-]+\.mp3$/;
const HTTPS = /^https:\/\/\S+$/;

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} raw parsed game.json
 * @returns {{ data: GameData, problems: string[] }}
 */
export function readGameData(raw) {
  /** @type {string[]} */
  const problems = [];
  if (!isObject(raw)) problems.push('The file must contain { ... }.');
  const source = isObject(raw) ? raw : {};

  /** @param {Record<string, unknown>} from @param {string} key @param {string} where */
  const text = (from, key, where, fallback = '') => {
    const value = from[key];
    if (value === undefined) return fallback;
    if (typeof value === 'string') return value;
    problems.push(`${where}: "${key}" must be a text in quotes.`);
    return fallback;
  };

  /** @param {unknown} value @param {string} where */
  const object = (value, where) => {
    if (isObject(value)) return value;
    if (value !== undefined) problems.push(`${where} must contain { ... }.`);
    return {};
  };

  /** @param {unknown} picture @param {string} where @returns {picture is string} */
  const isPicture = (picture, where) => {
    if (typeof picture === 'string' && PICTURE.test(picture)) return true;
    problems.push(`${where}: "${picture}" is not a valid name of a picture.`);
    return false;
  };

  /** @param {unknown} value @param {string} where @returns {Word[]} */
  const words = (value, where) =>
    Object.entries(object(value, where)).flatMap(([picture, name]) => {
      if (!isPicture(picture, where)) return [];
      if (typeof name === 'string' && name.trim()) return [{ picture, name: name.trim() }];
      problems.push(`${where}: the picture "${picture}" needs a name in quotes.`);
      return [];
    });

  /** @param {unknown} from @param {Lang} lang */
  const letters = (from, lang) => {
    /** @type {Map<string, Word[]>} */
    const result = new Map();
    for (const [key, value] of Object.entries(object(from, `words, ${lang}`))) {
      const letter = key.normalize('NFC').toUpperCase();
      if (/^\p{L}$/u.test(letter)) result.set(letter, words(value, `words, ${lang}, ${letter}`));
      else problems.push(`words, ${lang}: "${key}" is not one letter.`);
    }
    return result;
  };

  const guests = new Map();
  for (const [name, picture] of Object.entries(object(source.guests, 'guests'))) {
    if (!/^[a-z]+$/.test(name)) {
      problems.push(`guests: "${name}" may contain only the small letters a to z.`);
    } else if (isPicture(picture, 'guests')) {
      guests.set(name, picture);
    }
  }

  /** @type {Map<string, Reaction>} */
  const reactions = new Map();
  for (const [picture, reaction] of Object.entries(object(source.reactions, 'reactions'))) {
    if (typeof reaction === 'string' && REACTIONS.includes(reaction)) {
      reactions.set(picture, /** @type {Reaction} */ (reaction));
    } else {
      problems.push(`reactions, ${picture}: use one of ${REACTIONS.join(', ')}.`);
    }
  }

  /** @param {unknown} value @param {string} where */
  const list = (value, where) => {
    if (Array.isArray(value)) return /** @type {unknown[]} */ (value);
    if (value !== undefined) problems.push(`${where} must contain [ ... ].`);
    return [];
  };

  /**
   * Files that have names and authors: photographs and music.
   * @param {string} key
   * @param {RegExp} valid what the name of the file looks like
   */
  const files = (key, valid) =>
    list(source[key], key).flatMap((value, index) => {
      const where = `${key}, number ${index + 1}`;
      const entry = object(value, where);
      const file = text(entry, 'file', where);
      const link = text(entry, 'source', where);
      if (!valid.test(file)) {
        problems.push(`${where}: "${file}" is not a valid file name.`);
        return [];
      }
      if (link && !HTTPS.test(link)) {
        problems.push(`${where}: "source" must start with https://.`);
        return [];
      }
      const names = object(entry.name, where);
      const known = {
        file,
        name: Object.fromEntries(
          Object.keys(names).map((lang) => [lang, text(names, lang, where)]),
        ),
        credit: text(entry, 'credit', where),
        license: text(entry, 'license', where),
        source: link,
      };
      return [{ entry, where, known }];
    });

  const photos = files('photos', PHOTO).map(({ entry, where, known }) => ({
    ...known,
    focus: text(entry, 'focus', where, '50% 50%'),
  }));

  let defaultMusic = '';
  const music = files('music', MUSIC).map(({ entry, where, known }) => {
    if (entry.default === true) {
      if (defaultMusic) problems.push(`${where}: only one piece of music can be the default.`);
      defaultMusic ||= known.file;
    } else if (entry.default !== undefined && entry.default !== false) {
      problems.push(`${where}: "default" must be true or false, without quotes.`);
    }
    return known;
  });

  /** @type {GameData['words']} */
  const allWords = {};
  /** @type {GameData['shapes']} */
  const shapes = {};
  const shapeLists = object(source.shapes, 'shapes');
  for (const [lang, value] of Object.entries(object(source.words, 'words'))) {
    if (!LANG.test(lang)) {
      problems.push(`words: "${lang}" is not a code of a language, such as "en".`);
      continue;
    }
    const known = letters(value, lang);
    if (known.size === 0) {
      problems.push(`words: the language "${lang}" has no letters.`);
      continue;
    }
    allWords[lang] = known;
    shapes[lang] = words(shapeLists[lang], `shapes, ${lang}`);
    if (shapes[lang].length === 0) problems.push(`shapes: the language "${lang}" is missing.`);
  }
  const languages = Object.keys(allWords);
  if (languages.length === 0) problems.push('words: there is no language.');
  for (const lang of Object.keys(shapeLists)) {
    if (!(lang in allWords)) problems.push(`shapes: the language "${lang}" has no words.`);
  }

  /** @param {string} key */
  const link = (key, from = source, where = 'game.json') => {
    const url = text(from, key, where);
    if (!url || HTTPS.test(url)) return url;
    problems.push(`${where}: "${key}" must start with https://.`);
    return '';
  };

  const voice = object(source.voiceCredit, 'voiceCredit');
  const voiceCredit = {
    credit: text(voice, 'credit', 'voiceCredit'),
    license: text(voice, 'license', 'voiceCredit'),
    source: link('source', voice, 'voiceCredit'),
  };

  const data = {
    title: text(source, 'title', 'game.json', 'AdamSmash'),
    sourceUrl: link('sourceUrl'),
    newInstanceUrl: link('newInstanceUrl'),
    pictureFolder: text(source, 'pictureFolder', 'game.json', 'adamsmash'),
    emptyLetterPicture: text(source, 'emptyLetterPicture', 'game.json', 'planet'),
    sleepPicture: text(source, 'sleepPicture', 'game.json', 'sleeping-moon'),
    guests,
    textInside: new Set(
      list(source.textInside, 'textInside').filter((picture) => isPicture(picture, 'textInside')),
    ),
    reactions,
    languages,
    words: allWords,
    shapes,
    voiceCredit: voiceCredit.credit ? voiceCredit : null,
    music,
    defaultMusic,
    photos,
  };
  return { data, problems };
}

/**
 * "earth" is an SVG in the default folder; "mine/cat.png" names the folder and type.
 * @param {string} picture
 * @param {string} folder
 */
export function pictureUrl(picture, folder) {
  const path = picture.includes('/') ? picture : `${folder}/${picture}`;
  return `assets/pictures/${/\.\w+$/.test(path) ? path : `${path}.svg`}`;
}

/** Every picture the game can show. @param {GameData} data */
export function allPictures(data) {
  return [
    ...new Set([
      data.emptyLetterPicture,
      data.sleepPicture,
      'star', // counts the digits
      ...data.guests.values(),
      ...data.languages.flatMap((lang) => [
        ...[...data.words[lang].values()].flat().map((word) => word.picture),
        ...data.shapes[lang].map((shape) => shape.picture),
      ]),
    ]),
  ];
}
