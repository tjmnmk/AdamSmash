// Checks that nothing is missing: every key has a picture and, once there are any
// recordings, every name has a voice.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { pictureUrl, readGameData } from '../../public/js/game-data.js';
import { wordClip } from '../../public/js/sound.js';
import { Words } from '../../public/js/words.js';
import { neededRecordings, recordingFile } from '../../tools/voices.mjs';
import { alphabet } from '../alphabet.mjs';

const PUBLIC = new URL('../../public/', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, PUBLIC), 'utf8'));
const { data } = readGameData(readJson('game.json'));
const words = new Words(data.words);

/** @param {string} picture @param {string} key */
function checkPicture(picture, key) {
  const url = pictureUrl(picture, data.pictureFolder);
  assert.ok(existsSync(new URL(url, PUBLIC)), `${key}: ${url} is missing`);
}

for (const lang of data.languages) {
  test(`${lang}: every key shows a picture`, () => {
    // A letter without a word is fine only when game.json says so with {}.
    for (const letter of alphabet(data, lang)) {
      for (const key of [letter, letter.toLowerCase()]) {
        const input = words.key(key, lang);
        assert.equal(input.type, 'letter', key);
        assert.equal(input.letter, letter);
        const listed = data.words[lang].has(letter) || input.words.length > 0;
        assert.ok(listed, `${letter} is not in game.json`);
        for (const word of input.words) checkPicture(word.picture, letter);
      }
    }
    checkPicture(data.emptyLetterPicture, 'letters without a word');

    for (let digit = 0; digit <= 9; digit += 1) {
      assert.deepEqual(words.key(String(digit), lang), { type: 'digit', digit });
    }
    checkPicture('star', 'digits');

    assert.equal(words.key('Enter', lang).type, 'shape');
    assert.ok(data.shapes[lang].length > 0, 'other keys have no shapes');
    for (const shape of data.shapes[lang]) checkPicture(shape.picture, 'other keys');
  });

  test(`${lang}: every digit and name has a voice`, (t) => {
    const needed = [...neededRecordings(data, lang).keys()];
    const listed = readJson('voices.json')[lang] ?? [];
    const folder = new URL('./', recordingFile(lang, 'any'));
    const files = existsSync(folder) ? readdirSync(folder) : [];
    assert.deepEqual(
      files.filter((file) => file.endsWith('.mp3')).sort(),
      listed.map((clip) => `${clip}.mp3`).sort(),
      `voices.json and the files in public/assets/voice/${lang}/ differ`,
    );
    for (const clip of listed) {
      assert.ok(statSync(recordingFile(lang, clip)).size > 0, `${clip}.mp3 is empty`);
    }
    if (listed.length === 0) {
      t.skip('there are no recordings yet');
      return;
    }
    // Forks with their own words may leave them silent and still be published.
    const repository = process.env.GITHUB_REPOSITORY ?? 'tjmnmk/AdamSmash';
    if (repository !== 'tjmnmk/AdamSmash') {
      t.skip('only the original game needs all recordings');
      return;
    }
    const missing = needed.filter((clip) => !listed.includes(clip));
    assert.deepEqual(missing, [], `run: node tools/voices.mjs ${lang}`);
  });
}

test('the names of recordings are simple even for pictures in other folders', () => {
  assert.equal(wordClip('earth'), 'word-earth');
  assert.equal(wordClip('mine/cat.png'), 'word-mine-cat');
});
