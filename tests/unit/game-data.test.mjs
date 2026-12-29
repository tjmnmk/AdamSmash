import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { allPictures, pictureUrl, readGameData } from '../../public/js/game-data.js';

const PUBLIC = new URL('../../public/', import.meta.url);
const raw = JSON.parse(readFileSync(new URL('game.json', PUBLIC), 'utf8'));
const { data, problems } = readGameData(raw);
const LANGS = ['cs', 'en'];

test('game.json has no mistakes', () => {
  assert.deepEqual(problems, []);
});

test('every picture exists', () => {
  const pictures = [...allPictures(data), ...data.textInside, ...data.reactions.keys()];
  for (const picture of pictures) {
    const url = pictureUrl(picture, data.pictureFolder);
    assert.ok(existsSync(new URL(url, PUBLIC)), `${url} is missing`);
  }
});

test('every photograph exists and has a name and a credit', () => {
  assert.ok(data.photos.length > 0);
  for (const photo of data.photos) {
    assert.ok(existsSync(new URL(`assets/backgrounds/${photo.file}`, PUBLIC)), photo.file);
    for (const value of [photo.name.cs, photo.name.en, photo.credit, photo.license, photo.source]) {
      assert.ok(value, `${photo.file}: something is not filled in`);
    }
  }
});

test('every word starts with its letter', () => {
  for (const lang of LANGS) {
    for (const [letter, words] of data.words[lang]) {
      for (const { name } of words) {
        assert.equal(name.normalize('NFC')[0].toUpperCase(), letter, `${lang}: ${name}`);
      }
    }
  }
});

test('both languages cover the whole alphabet and the same shapes', () => {
  for (const lang of LANGS) {
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      assert.ok(data.words[lang].has(letter), `${lang}: ${letter}`);
    }
  }
  const pictures = LANGS.map((lang) => data.shapes[lang].map((shape) => shape.picture));
  assert.deepEqual(pictures[0], pictures[1]);
});

test('the address of a picture', () => {
  assert.equal(pictureUrl('earth', 'adamsmash'), 'assets/pictures/adamsmash/earth.svg');
  assert.equal(pictureUrl('cat.png', 'mine'), 'assets/pictures/mine/cat.png');
  assert.equal(pictureUrl('other/cat', 'mine'), 'assets/pictures/other/cat.svg');
});

test('mistakes are reported and the rest still works', () => {
  const result = readGameData({
    title: 5,
    newInstanceUrl: 'javascript:alert(1)',
    guests: { 'Pan X': 'x', rex: 'dog' },
    reactions: { dog: 'explode', cat: 'jump' },
    words: { cs: { ab: {}, k: { cat: 'Kočka', '../secret': 'Klíč', dog: '' } } },
    shapes: { cs: [] },
    photos: [
      { file: '../../secret.jpg' },
      { file: 'mine/a.jpg', source: 'javascript:alert(1)' },
      { file: 'mine/b.jpg', name: { cs: 'Zahrada' } },
    ],
  });
  assert.equal(result.data.title, 'AdamSmash');
  assert.equal(result.data.newInstanceUrl, '');
  assert.deepEqual([...result.data.guests], [['rex', 'dog']]);
  assert.deepEqual([...result.data.reactions], [['cat', 'jump']]);
  assert.deepEqual([...result.data.words.cs], [['K', [{ picture: 'cat', name: 'Kočka' }]]]);
  assert.deepEqual(
    result.data.photos.map((photo) => [photo.file, photo.name.en]),
    [['mine/b.jpg', 'Zahrada']],
  );
  for (const part of [
    '"title"',
    '"newInstanceUrl"',
    '"Pan X"',
    'reactions, dog',
    '"ab"',
    '"../secret"',
    '"dog" needs a name',
    'shapes, cs',
    'photos, number 1',
    'photos, number 2',
  ]) {
    assert.ok(
      result.problems.some((problem) => problem.includes(part)),
      `not reported: ${part}`,
    );
  }
});

test('nonsense instead of the file does not crash', () => {
  for (const nonsense of [null, [], 'text', 5, {}]) {
    assert.ok(readGameData(nonsense).problems.length > 0);
  }
});
