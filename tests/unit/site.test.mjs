import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { issueLink, readInstances } from '../../public/js/instances.js';
import { currentServiceWorker, expectedServiceWorker } from '../../tools/update-sw.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const readJson = (path) => JSON.parse(read(path));

test('the offline file list is up to date', () => {
  assert.ok(currentServiceWorker() === expectedServiceWorker(), 'run: npm run update-sw');
});

test('every photograph is used and credited in ASSETS.md', () => {
  const { photos } = readJson('public/game.json');
  const files = readdirSync(new URL('public/assets/backgrounds/', ROOT), { recursive: true });
  assert.deepEqual(
    files.filter((file) => /\.\w+$/.test(file)).sort(),
    photos.map((photo) => photo.file).sort(),
  );
  const rows = read('ASSETS.md').split('\n');
  // Photographs without a source are the author's own.
  for (const { source, credit } of photos.filter((photo) => photo.source)) {
    const row = rows.find((text) => text.includes(source));
    assert.ok(row, `${source} is not in ASSETS.md`);
    assert.ok(row.includes(`| ${credit} |`), `The credit of ${source} differs`);
  }
});

test('both languages have the same texts and the page uses only existing ones', () => {
  const cs = readJson('public/i18n/cs.json');
  const en = readJson('public/i18n/en.json');
  assert.deepEqual(Object.keys(cs).sort(), Object.keys(en).sort());
  for (const text of [...Object.values(cs), ...Object.values(en)]) assert.ok(text.trim());
  for (const [, key] of read('public/index.html').matchAll(/data-i18n="([^"]+)"/g)) {
    assert.ok(key in en, key);
  }
});

test('icons from the manifest exist', () => {
  for (const { src } of readJson('public/manifest.webmanifest').icons) {
    assert.ok(existsSync(new URL(`public/${src}`, ROOT)), src);
  }
});

test('recordings listed in voices.json exist', () => {
  for (const [lang, clips] of Object.entries(readJson('public/voices.json'))) {
    for (const clip of clips) {
      assert.ok(existsSync(new URL(`public/assets/voice/${lang}/${clip}.mp3`, ROOT)), clip);
    }
  }
});

test('every entry in instances.json is valid', () => {
  const raw = readJson('public/instances.json');
  assert.ok(Array.isArray(raw));
  for (const lang of ['cs', 'en']) assert.equal(readInstances(raw, lang).length, raw.length);
});

test('instances: unsafe entries are dropped and missing translations replaced', () => {
  const raw = [
    {
      url: 'https://example.org/hra',
      themes: [{ cs: 'vesmír', en: 'space' }, 'chess'],
      note: { cs: 'Ahoj' },
    },
    { url: 'http://example.org/', themes: ['space'] },
    { url: 'javascript:alert(1)', themes: ['space'] },
    { url: 'https://example.org/', themes: [] },
    { url: 'nonsense', themes: ['space'] },
    null,
  ];
  assert.deepEqual(readInstances(raw, 'en'), [
    { url: 'https://example.org/hra', themes: ['space', 'chess'], note: 'Ahoj', adminNote: '' },
  ]);
  assert.deepEqual(readInstances({}, 'en'), []);
});

test('the link to a new issue keeps line breaks and special characters', () => {
  const page = 'https://github.com/someone/game/issues/new';
  const link = new URL(issueLink(page, 'Nová & jiná', 'URL: \nTémata: '));
  assert.equal(link.origin + link.pathname, page);
  assert.equal(link.searchParams.get('title'), 'Nová & jiná');
  assert.equal(link.searchParams.get('body'), 'URL: \nTémata: ');
});
