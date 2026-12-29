import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { allPictures, pictureUrl, readGameData } from '../../public/js/game-data.js';
import { localized } from '../../public/js/instances.js';

const PUBLIC = new URL('../../public/', import.meta.url);
const raw = JSON.parse(readFileSync(new URL('game.json', PUBLIC), 'utf8'));
const { data, problems } = readGameData(raw);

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
  for (const photo of data.photos) {
    assert.ok(existsSync(new URL(`assets/backgrounds/${photo.file}`, PUBLIC)), photo.file);
    const names = data.languages.map((lang) => localized(photo.name, lang));
    for (const value of [...names, photo.credit, photo.license]) {
      assert.ok(value, `${photo.file}: something is not filled in`);
    }
  }
});

test('all music has a name and one piece is the default', () => {
  assert.ok(data.music.some((piece) => piece.file === data.defaultMusic));
  for (const { file, name, credit, license, source } of data.music) {
    const names = data.languages.map((lang) => localized(name, lang));
    // Music made for the game needs no credit, music by others does.
    for (const value of source ? [...names, credit, license] : names) {
      assert.ok(value, `${file}: something is not filled in`);
    }
  }
});

test('music is off without a default, and mistakes in it are reported', () => {
  const read = (...music) => {
    const result = readGameData({ ...raw, music });
    return { music: result.data.defaultMusic, problems: result.problems };
  };
  assert.deepEqual(read(), { music: '', problems: [] });
  assert.deepEqual(read({ file: 'a.mp3' }, { file: 'b.mp3', default: false }), {
    music: '',
    problems: [],
  });
  assert.deepEqual(read({ file: 'a.mp3' }, { file: 'mine/b.mp3', default: true }), {
    music: 'mine/b.mp3',
    problems: [],
  });
  assert.deepEqual(read({ file: 'a.mp3', default: true }, { file: 'b.mp3', default: true }), {
    music: 'a.mp3',
    problems: ['music, number 2: only one piece of music can be the default.'],
  });
  assert.deepEqual(read({ file: 'a.mp3', default: 'true' }, { file: '../b.mp3', default: true }), {
    music: '',
    problems: [
      'music, number 2: "../b.mp3" is not a valid file name.',
      'music, number 1: "default" must be true or false, without quotes.',
    ],
  });
});

test('the voice is credited', () => {
  // The license of the recordings asks for it; people with own recordings change it.
  assert.ok(data.voiceCredit?.credit);
  assert.equal(readGameData({}).data.voiceCredit, null);
  const { problems: found } = readGameData({ voiceCredit: { source: 'javascript:alert(1)' } });
  assert.ok(found.some((problem) => problem.startsWith('voiceCredit: "source"')));
});

test('every word starts with its letter', () => {
  for (const lang of data.languages) {
    for (const [letter, words] of data.words[lang]) {
      for (const { name } of words) {
        assert.equal(name.normalize('NFC')[0].toUpperCase(), letter, `${lang}: ${name}`);
      }
    }
  }
});

test('all languages have the same shapes', () => {
  const pictures = data.languages.map((lang) => data.shapes[lang].map((shape) => shape.picture));
  for (const list of pictures) assert.deepEqual(list, pictures[0]);
});

test('a language needs only words and shapes', () => {
  const added = structuredClone(raw);
  added.words.de = { A: { apple: 'Apfel' } };
  added.shapes.de = { circle: 'Kreis' };
  const result = readGameData(added);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.data.languages, [...data.languages, 'de']);
  assert.deepEqual(result.data.words.de.get('A'), [{ picture: 'apple', name: 'Apfel' }]);
  assert.ok(allPictures(result.data).includes('apple'));
});

test('mistakes in languages are reported and the other languages still work', () => {
  const { data: read, problems: found } = readGameData({
    words: { en: { S: { sun: 'Sun' } }, de: {}, German: { S: { sun: 'Sonne' } } },
    shapes: { en: { star: 'Star' }, fr: { star: 'Étoile' } },
  });
  assert.deepEqual(read.languages, ['en']);
  assert.deepEqual(found, [
    'words: the language "de" has no letters.',
    'words: "German" is not a code of a language, such as "en".',
    'shapes: the language "fr" has no words.',
  ]);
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
    result.data.photos.map((photo) => [photo.file, photo.name.cs]),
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
