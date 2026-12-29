// Plays the game in real browsers: node tests/browser/run.mjs [chromium] [firefox] [webkit]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { BROWSERS, Browser } from './webdriver.mjs';

const PUBLIC = new URL('../../public/', import.meta.url);
const RESULTS = new URL('../../test-results/', import.meta.url);
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

async function serve() {
  const missing = [];
  const server = createServer((request, response) => {
    // The same sub-path as on GitHub Pages, to catch absolute addresses.
    const path = new URL(request.url, 'http://localhost').pathname.replace(/^\/AdamSmash\//, '');
    try {
      const file = path === '' ? 'index.html' : path;
      if (request.url.startsWith('/AdamSmash/') === false) throw new Error('outside');
      const body = readFileSync(new URL(file, PUBLIC));
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain' }).end(body);
    } catch {
      if (request.url !== '/favicon.ico') missing.push(request.url);
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, missing, url: `http://127.0.0.1:${server.address().port}/AdamSmash/` };
}

const READY = "return document.querySelector('#play')?.disabled === false";
const LAST = "return document.querySelector('#stage').dataset.last ?? ''";
const PLAYING = "return document.body.classList.contains('playing')";

async function check(name, port) {
  const { server, missing, url } = await serve();
  const browser = await Browser.open(name, port);
  const picture = async (label) =>
    writeFileSync(new URL(`${name}-${label}.png`, RESULTS), await browser.screenshot());
  const step = async (title, action) => {
    await action();
    console.log(`  ok  ${title}`);
  };

  try {
    await step('the start screen loads and remembers the language', async () => {
      await browser.go(url);
      await browser.until(READY);
      await browser.click('input[name="lang"][value="cs"]');
      assert.equal(await browser.run("return document.querySelector('#play').textContent"), 'Hrát');
      await browser.go(url);
      await browser.until(READY);
      assert.equal(await browser.run('return document.documentElement.lang'), 'cs');
    });

    await step('the photograph is named and credited', async () => {
      await browser.until("return document.querySelector('.photo.visible') !== null");
      const caption = await browser.run("return document.querySelector('#caption').textContent");
      assert.match(caption, /Mlhovina Carina/);
      assert.match(caption, /NASA, ESA, CSA, and STScI/);
      await sleep(3200);
      await picture('start');
    });

    await step('moving the mouse without pressing leaves a trail', async () => {
      await browser.click('#play');
      await browser.until(PLAYING);
      await sleep(300);
      await browser.hover([
        [200, 200],
        [500, 200],
      ]);
      await sleep(100); // The last movement is drawn in the next frame.
      const alphas = await browser.run(`
        const canvas = document.querySelector('#stage');
        const ratio = canvas.width / canvas.clientWidth;
        return [300, 400, 500].map(
          (x) => canvas.getContext('2d').getImageData(x * ratio, 200 * ratio, 1, 1).data[3]);`);
      assert.ok(
        alphas.every((alpha) => alpha > 0),
        `no trail: ${alphas}`,
      );
      assert.equal(await browser.run(LAST), '');
    });

    await step('keys show letters, digits and shapes', async () => {
      for (const [key, expected] of [
        ['z', /^letter:Z:earth$/],
        ['ě', /^letter:Ě:europa$/],
        ['q', /^letter:Q:planet$/],
        ['7', /^digit:7$/],
        ['\uE007', /^shape:/],
        ['\uE004', /^shape:/],
      ]) {
        await browser.press(key);
        assert.match(await browser.run(LAST), expected);
      }
      await sleep(700);
      await picture('keys');
    });

    await step('something is drawn', async () => {
      const share = await browser.run(`
        const canvas = document.querySelector('#stage');
        const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        let painted = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 200) painted += 1;
        return painted / (data.length / 4);`);
      assert.ok(share > 0.05, `only ${share} of the screen is painted`);
    });

    for (const pointerType of ['mouse', 'touch']) {
      await step(`${pointerType}: a press and a drag react`, async () => {
        await browser.run("document.querySelector('#stage').dataset.last = ''");
        const points = [
          [200, 200],
          [350, 300],
          [500, 200],
        ];
        await browser.pointer(points, { pointerType });
        assert.notEqual(await browser.run(LAST), '');
      });
    }

    await step('typing kuchtik calls the hidden guest', async () => {
      for (const key of 'kuchtik') await browser.press(key);
      assert.equal(
        await browser.run("return document.querySelector('#stage').dataset.guest"),
        'kuchtik',
      );
      await sleep(4500);
      await picture('guest');
    });

    await step('only a long hold exits', async () => {
      const middle = await browser.run(`
        const box = document.querySelector('#exit').getBoundingClientRect();
        return [box.x + box.width / 2, box.y + box.height / 2];`);
      await browser.pointer([middle], { hold: 300 });
      await sleep(2200);
      assert.equal(await browser.run(PLAYING), true);
      await browser.pointer([middle], { hold: 2300 });
      assert.equal(await browser.run(PLAYING), false);
    });

    await step('a phone-sized window works in both orientations', async () => {
      for (const [width, height, label] of [
        [390, 844, 'portrait'],
        [844, 500, 'landscape'],
      ]) {
        await browser.resize(width, height);
        // Like on an iPhone, which has no fullscreen for web pages.
        await browser.run(
          "document.documentElement.requestFullscreen = () => Promise.reject(new Error('no'))",
        );
        await sleep(300);
        assert.ok(
          await browser.run('return document.documentElement.scrollWidth <= innerWidth'),
          `${label}: the start screen is too wide`,
        );
        await picture(`${label}-start`);
        await browser.click('#play');
        for (const key of ['k', 'z', '9', 'r']) await browser.press(key);
        await sleep(700);
        await picture(`${label}-play`);
        const middle = await browser.run(`
          const box = document.querySelector('#exit').getBoundingClientRect();
          return [box.x + box.width / 2, box.y + box.height / 2];`);
        await browser.pointer([middle], { hold: 2300 });
        assert.equal(await browser.run(PLAYING), false);
      }
    });

    assert.deepEqual(missing, [], 'missing files');

    await step('the game works offline after the first visit', async () => {
      await browser.go(`${url}?sw`);
      await browser.run(
        'navigator.serviceWorker.ready.then(() => { window.offlineReady = true; })',
      );
      await browser.until('return window.offlineReady === true');
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await browser.go(`${url}?sw`);
      await browser.until(READY);
      await browser.click('#play');
      await browser.press('z');
      assert.equal(await browser.run(LAST), 'letter:Z:earth');
      await browser.until("return document.querySelector('.photo.visible') !== null");
    });
  } catch (error) {
    await picture('failure').catch(() => {});
    throw error;
  } finally {
    await browser.close();
    server.close();
  }
}

mkdirSync(RESULTS, { recursive: true });
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(BROWSERS);
let failures = 0;
for (const [index, name] of names.entries()) {
  console.log(name);
  try {
    await check(name, 9515 + index);
  } catch (error) {
    failures += 1;
    console.log(`  FAILED  ${error.stack}`);
  }
}
process.exitCode = failures > 0 ? 1 : 0;
