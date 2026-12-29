/** The letters on the keyboards of the languages in the original game. */
const ALPHABET = {
  cs: [...'AÁBCČDĎEÉĚFGHIÍJKLMNŇOÓPQRŘSŠTŤUÚŮVWXYÝZŽ'],
  en: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
  ru: [...'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'],
};

/**
 * For languages added by other people, only the letters that they have words for.
 * @param {import('../public/js/game-data.js').GameData} data
 * @param {string} lang
 */
export const alphabet = (data, lang) => ALPHABET[lang] ?? [...data.words[lang].keys()];
