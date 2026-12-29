// Writes the list of files for offline play, and a version made from their contents,
// to public/sw.js. Run it after every change in public/; a test checks it.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PUBLIC = new URL('../public/', import.meta.url);
const SKIP = new Set(['sw.js', 'assets/ASSETS.md']);
const GENERATED = /const VERSION = [\s\S]*?(?=\/\/ End of the generated part\.)/;

/** The contents sw.js should have. */
export function expectedServiceWorker() {
  const files = readdirSync(PUBLIC, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => `${entry.parentPath}/${entry.name}`.replace(/\/+/g, '/'))
    .map((path) => path.slice(fileURLToPath(PUBLIC).length))
    .filter((path) => !SKIP.has(path))
    .sort();

  const hash = createHash('sha256');
  for (const file of files) hash.update(`${file}\0`).update(readFileSync(new URL(file, PUBLIC)));

  const list = ['./', ...files].map((file) => `  '${file}',\n`).join('');
  const generated = `const VERSION = '${hash.digest('hex').slice(0, 12)}';\nconst FILES = [\n${list}];\n`;
  return currentServiceWorker().replace(GENERATED, generated);
}

export function currentServiceWorker() {
  return readFileSync(new URL('sw.js', PUBLIC), 'utf8');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('sw.js', PUBLIC), expectedServiceWorker());
}
