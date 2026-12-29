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

test('all photographs and music are used and credited in ASSETS.md', () => {
  const { photos, music } = readJson('public/game.json');
  for (const [folder, entries] of [
    ['backgrounds', photos],
    ['music', music],
  ]) {
    const url = new URL(`public/assets/${folder}/`, ROOT);
    const files = existsSync(url) ? readdirSync(url, { recursive: true }) : [];
    assert.deepEqual(
      // Only files with a name and a type, no folders and nothing hidden.
      files.filter((file) => /\w\.\w+$/.test(file)).sort(),
      (entries ?? []).map((entry) => entry.file).sort(),
    );
  }
  const rows = read('ASSETS.md').split('\n');
  // Files without a source are the author's own.
  for (const { source, credit } of [...photos, ...(music ?? [])].filter((entry) => entry.source)) {
    const row = rows.find((text) => text.includes(source));
    assert.ok(row, `${source} is not in ASSETS.md`);
    assert.ok(row.includes(`| ${credit} |`), `The credit of ${source} differs`);
  }
});

test('translations have all texts and the page uses only existing ones', () => {
  const en = readJson('public/i18n/en.json');
  for (const file of readdirSync(new URL('public/i18n/', ROOT))) {
    const texts = readJson(`public/i18n/${file}`);
    assert.deepEqual(Object.keys(texts).sort(), Object.keys(en).sort(), file);
    for (const [key, text] of Object.entries(texts)) assert.ok(text.trim(), `${file}: ${key}`);
  }
  for (const [, key] of read('public/index.html').matchAll(/data-i18n="([^"]+)"/g)) {
    assert.ok(key in en, key);
  }
});

test('icons from the manifest exist', () => {
  for (const { src } of readJson('public/manifest.webmanifest').icons) {
    assert.ok(existsSync(new URL(`public/${src}`, ROOT)), src);
  }
});

test('every entry in instances.json is valid', () => {
  const raw = readJson('public/instances.json');
  assert.ok(Array.isArray(raw));
  for (const lang of ['cs', 'en', 'ru']) assert.equal(readInstances(raw, lang).length, raw.length);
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
  // Without a translation English comes first, then anything else.
  assert.deepEqual(readInstances(raw, 'ru')[0].themes, ['space', 'chess']);
  assert.equal(readInstances(raw, 'ru')[0].note, 'Ahoj');
  assert.deepEqual(readInstances({}, 'en'), []);
});

test('the link to a new issue keeps line breaks and special characters', () => {
  const page = 'https://github.com/someone/game/issues/new';
  const link = new URL(issueLink(page, 'Nová & jiná', 'URL: \nTémata: '));
  assert.equal(link.origin + link.pathname, page);
  assert.equal(link.searchParams.get('title'), 'Nová & jiná');
  assert.equal(link.searchParams.get('body'), 'URL: \nTémata: ');
});
