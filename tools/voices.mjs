// Lists the recordings that are still missing: node tools/voices.mjs [cs] [en]
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readGameData } from '../public/js/game-data.js';
import { letterClip, wordClip } from '../public/js/sound.js';

const PUBLIC = new URL('../public/', import.meta.url);

/** The letters on the keyboards of both languages. */
export const ALPHABET = {
  cs: [...'AÁBCČDĎEÉĚFGHIÍJKLMNŇOÓPQRŘSŠTŤUÚŮVWXYÝZŽ'],
  en: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
};

/** @param {string} lang @param {string} clip */
export const recordingFile = (lang, clip) => new URL(`assets/voice/${lang}/${clip}.mp3`, PUBLIC);

/**
 * Everything the voice can say in one language.
 * @param {import('../public/js/game-data.js').GameData} data
 * @param {'cs' | 'en'} lang
 * @returns {Map<string, string>} name of the recording and what to say
 */
export function neededRecordings(data, lang) {
  const needed = new Map();
  const add = (clip, text) => {
    const other = needed.get(clip);
    if (other !== undefined && other !== text) {
      throw new Error(
        `${lang}: "${other}" and "${text}" use the same picture, so also ${clip}.mp3`,
      );
    }
    needed.set(clip, text);
  };
  for (const letter of new Set([...ALPHABET[lang], ...data.words[lang].keys()])) {
    add(letterClip(letter), letter);
  }
  for (let digit = 0; digit <= 9; digit += 1) add(`digit-${digit}`, String(digit));
  for (const { picture, name } of [...data.words[lang].values(), data.shapes[lang]].flat()) {
    add(wordClip(picture), name);
  }
  return needed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { data } = readGameData(JSON.parse(readFileSync(new URL('game.json', PUBLIC), 'utf8')));
  const langs = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(ALPHABET);
  for (const lang of langs) {
    const needed = [...neededRecordings(data, lang)];
    const missing = needed.filter(([clip]) => !existsSync(recordingFile(lang, clip)));
    console.log(`\n${lang}: ${missing.length} of ${needed.length} recordings are missing`);
    for (const [clip, text] of missing) {
      console.log(`  public/assets/voice/${lang}/${`${clip}.mp3`.padEnd(26)} ${text}`);
    }
  }
}
