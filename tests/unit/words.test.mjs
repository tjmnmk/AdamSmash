import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { GuestCounter } from '../../public/js/guests.js';
import { letterClip } from '../../public/js/sound.js';
import {
  PICTURES,
  SHAPES,
  TEXT_INSIDE,
  WORDS,
  baseLetters,
  keyInput,
  randomInput,
} from '../../public/js/words.js';

const LANGS = ['cs', 'en'];

test('every picture exists', () => {
  for (const picture of [...PICTURES, ...TEXT_INSIDE]) {
    const file = new URL(`../../public/assets/pictures/adamsmash/${picture}.svg`, import.meta.url);
    assert.ok(existsSync(file), `${picture}.svg is missing`);
  }
});

test('every word starts with its letter', () => {
  for (const lang of LANGS) {
    for (const [letter, words] of Object.entries(WORDS[lang])) {
      for (const { name } of words) {
        assert.equal(name.normalize('NFC')[0], letter, `${lang}: ${name}`);
      }
    }
  }
});

test('both languages cover the whole alphabet and the same shapes', () => {
  for (const lang of LANGS) {
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      assert.ok(WORDS[lang][letter], `${lang}: ${letter}`);
    }
  }
  const pictures = LANGS.map((lang) => SHAPES[lang].map((shape) => shape.picture));
  assert.deepEqual(pictures[0], pictures[1]);
});

test('letters use the current language', () => {
  assert.equal(keyInput('z', 'cs').words[0].name, 'Země');
  assert.equal(keyInput('e', 'en').words[0].name, 'Earth');
  assert.equal(keyInput('Ž', 'cs').words[0].name, 'Žába');
});

test('an accented letter without a word uses its base letter but stays accented', () => {
  const input = keyInput('ě', 'cs');
  assert.equal(input.letter, 'Ě');
  assert.equal(input.words[0].name, 'Evropa');
  assert.equal(keyInput('š', 'en').words[0].name, 'Sun');
});

test('letters without any word are still letters', () => {
  assert.deepEqual(keyInput('q', 'cs'), { type: 'letter', letter: 'Q', words: [] });
  assert.deepEqual(keyInput('ж', 'en'), { type: 'letter', letter: 'Ж', words: [] });
  assert.equal(keyInput('ß', 'en').letter, 'ß');
});

test('digits and other keys', () => {
  assert.deepEqual(keyInput('7', 'cs'), { type: 'digit', digit: 7 });
  for (const key of ['Enter', ' ', 'Dead', 'Shift', 'F5', '+', 'Unidentified']) {
    assert.deepEqual(keyInput(key, 'cs'), { type: 'shape' }, key);
  }
});

test('taps show letters, shapes and digits', () => {
  assert.equal(randomInput('cs', () => 0).type, 'letter');
  assert.equal(randomInput('cs', () => 0.7).type, 'shape');
  assert.deepEqual(
    randomInput('cs', () => 0.99),
    { type: 'digit', digit: 9 },
  );
});

test('names of recordings contain only plain characters', () => {
  assert.equal(letterClip('Z'), 'letter-z');
  assert.equal(letterClip('Č'), 'letter-c-hacek');
  assert.equal(letterClip('Ů'), 'letter-u-krouzek');
  assert.equal(baseLetters('Kuchtík'), 'Kuchtik');
});

test('typing the name calls a guest, with or without diacritics', () => {
  for (const [typed, guest] of [
    ['kuchtik', 'kuchtik'],
    ['BUCHTÍK', 'buchtik'],
    ['xxkuchtík', 'kuchtik'],
  ]) {
    const counter = new GuestCounter(() => 0.5);
    const results = [...typed].map((key) => counter.press(key));
    assert.equal(results.at(-1), guest);
    assert.ok(results.slice(0, -1).every((result) => result === null));
  }
});

test('a guest comes after 60 to 120 presses', () => {
  for (const [random, expected] of [
    [() => 0, 60],
    [() => 0.999999, 120],
  ]) {
    const counter = new GuestCounter(random);
    let presses = 1;
    while (counter.press() === null) presses += 1;
    assert.equal(presses, expected);
  }
});
