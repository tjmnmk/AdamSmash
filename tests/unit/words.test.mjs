import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readGameData } from '../../public/js/game-data.js';
import { GuestCounter } from '../../public/js/guests.js';
import { Words, baseLetters } from '../../public/js/words.js';

// Own words, so that the tests also pass for people who change game.json.
const { data } = readGameData({
  words: {
    cs: { E: { europa: 'Europa' }, Q: {}, Z: { earth: 'Země' }, Ž: { frog: 'Žába' } },
    en: { E: { earth: 'Earth' }, S: { sun: 'Sun' } },
    ru: { Е: { europa: 'Европа' }, Ж: { beetle: 'Жук' }, Ъ: {} },
  },
});
const words = new Words(data.words);
const GUESTS = ['kuchtik', 'buchtik'];

test('letters use the current language', () => {
  assert.equal(words.key('z', 'cs').words[0].name, 'Země');
  assert.equal(words.key('e', 'en').words[0].name, 'Earth');
  assert.equal(words.key('Ž', 'cs').words[0].name, 'Žába');
});

test('an accented letter without a word uses its base letter but stays accented', () => {
  const input = words.key('ě', 'cs');
  assert.equal(input.letter, 'Ě');
  assert.equal(input.words[0].name, 'Europa');
  assert.equal(words.key('š', 'en').words[0].name, 'Sun');
});

test('letters without any word are still letters', () => {
  assert.deepEqual(words.key('q', 'cs'), { type: 'letter', letter: 'Q', words: [] });
  assert.deepEqual(words.key('ъ', 'ru'), { type: 'letter', letter: 'Ъ', words: [] });
  assert.equal(words.key('ß', 'en').letter, 'ß');
});

test('a keyboard with another alphabet still shows words of the language', () => {
  const shown = [...'abcdefghijklmnopqrstuvwxyz'].map((key) => words.key(key, 'ru'));
  assert.deepEqual(new Set(shown.map((input) => input.letter)), new Set(['Е', 'Ж']));
  assert.ok(shown.every((input) => input.words.length === 1));
  assert.deepEqual(words.key('Q', 'ru'), words.key('q', 'ru'));
  assert.ok(['E', 'S'].includes(words.key('ж', 'en').letter));
  assert.equal(words.key('ж', 'ru').words[0].name, 'Жук');
  assert.equal(words.key('ё', 'ru').words[0].name, 'Европа');
});

test('digits and other keys', () => {
  assert.deepEqual(words.key('7', 'cs'), { type: 'digit', digit: 7 });
  for (const key of ['Enter', ' ', 'Dead', 'Shift', 'F5', '+', 'Unidentified']) {
    assert.deepEqual(words.key(key, 'cs'), { type: 'shape' }, key);
  }
});

test('taps show letters, shapes and digits', () => {
  assert.equal(words.random('cs', () => 0).type, 'letter');
  assert.equal(words.random('cs', () => 0.7).type, 'shape');
  assert.deepEqual(
    words.random('cs', () => 0.99),
    { type: 'digit', digit: 9 },
  );
});

test('taps show only letters with words', () => {
  const shown = [0, 0.2, 0.4, 0.59].map((roll) => words.random('cs', () => roll).letter);
  assert.deepEqual(new Set(shown), new Set(['E', 'Z']));
});

test('taps work even without any words', () => {
  const empty = new Words(readGameData({}).data.words);
  assert.equal(empty.random('cs', () => 0).type, 'shape');
});

test('diacritics can be left out', () => {
  assert.equal(baseLetters('Kuchtík'), 'Kuchtik');
});

test('typing the name calls a guest, with or without diacritics', () => {
  for (const [typed, guest] of [
    ['kuchtik', 'kuchtik'],
    ['BUCHTÍK', 'buchtik'],
    ['xxkuchtík', 'kuchtik'],
  ]) {
    const counter = new GuestCounter(GUESTS, () => 0.5);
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
    const counter = new GuestCounter(GUESTS, random);
    let presses = 1;
    while (counter.press() === null) presses += 1;
    assert.equal(presses, expected);
  }
});

test('a game without guests works', () => {
  const counter = new GuestCounter([], () => 0);
  for (let i = 0; i < 200; i += 1) assert.equal(counter.press('a'), null);
});
