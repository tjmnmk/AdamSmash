// Plays the game in real browsers: node tests/browser/run.mjs [chromium] [firefox] [webkit]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { availableParallelism } from 'node:os';
import { extname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { readGameData } from '../../public/js/game-data.js';
import { alphabet } from '../alphabet.mjs';
import { BROWSERS, Browser } from './webdriver.mjs';

const PUBLIC = new URL('../../public/', import.meta.url);
const RESULTS = new URL('../../test-results/', import.meta.url);
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

async function serve() {
  const missing = [];
  /** Contents to serve instead of the real files. */
  const replaced = new Map();
  const server = createServer((request, response) => {
    // The same sub-path as on GitHub Pages, to catch absolute addresses.
    const path = new URL(request.url, 'http://localhost').pathname.replace(/^\/AdamSmash\//, '');
    try {
      const file = path === '' ? 'index.html' : path;
      if (request.url.startsWith('/AdamSmash/') === false) throw new Error('outside');
      const body = replaced.get(file) ?? readFileSync(new URL(file, PUBLIC));
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain' }).end(body);
    } catch {
      if (request.url !== '/favicon.ico') missing.push(request.url);
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/AdamSmash/`;
  return { server, missing, replaced, url };
}

const GAME = JSON.parse(readFileSync(new URL('game.json', PUBLIC), 'utf8'));
const READY = "return document.querySelector('#play')?.disabled === false";
const LAST = "return document.querySelector('#stage').dataset.last ?? ''";
const PLAYING = "return document.body.classList.contains('playing')";
/** What the parents see of the timer, nothing when it is hidden. */
const TIME_LEFT = "return document.querySelector('#time-left:not([hidden])')?.textContent ?? ''";
/** The language at the start depends on the computer, so tests that need one choose it. */
const CZECH = 'input[name="lang"][value="cs"]';

/** @param {Browser} browser @param {string} url */
async function open(browser, url) {
  await browser.go(url);
  await browser.until(READY);
}

/** @param {Browser} browser @param {number} hold milliseconds */
async function holdExit(browser, hold = 2300) {
  const middle = await browser.run(`
    const box = document.querySelector('#exit').getBoundingClientRect();
    return [box.x + box.width / 2, box.y + box.height / 2];`);
  await browser.pointer([middle], { hold });
}

/** Independent parts, each with its own browser and server, so they can run at the same time. */
const PARTS = {
  async play({ browser, url, step, picture }) {
    await step('the start screen loads and remembers the language', async () => {
      await open(browser, url);
      await browser.click(CZECH);
      assert.equal(await browser.run("return document.querySelector('#play').textContent"), 'Hrát');
      await open(browser, url);
      assert.equal(await browser.run('return document.documentElement.lang'), 'cs');
    });

    await step('Chrome is recommended only in other browsers', async () => {
      const [shown, chrome] = await browser.run(`
        const tip = document.querySelector('#browser-tip');
        return [!tip.hidden && tip.textContent !== '', navigator.userAgent.includes('Chrome')];`);
      assert.equal(shown, !chrome);
      await picture('browser-tip');
    });

    await step('the source code and a new issue on GitHub are linked', async () => {
      await browser.click('#instances summary');
      const href = await browser.run("return document.querySelector('#instances-issue').href");
      assert.match(href, /^https:\/\/github\.com\/tjmnmk\/AdamSmash\/issues\/new\?title=Nov/);
      const source = await browser.run("return document.querySelector('#source a').href");
      assert.equal(source, 'https://github.com/tjmnmk/AdamSmash');
      await browser.run("document.querySelector('#instances').scrollIntoView()");
      await picture('instances');
      await browser.click('#instances summary');
    });

    await step('the photograph is named and credited', async () => {
      await browser.until("return document.querySelector('.photo.visible') !== null");
      const read = (id) => browser.run(`return document.querySelector('${id}').textContent`);
      assert.equal(await read('#photo-name'), 'Mlhovina Carina');
      assert.equal(
        await read('#photo-credit'),
        'Fotka na pozadí: NASA, ESA, CSA, and STScI · CC BY 4.0',
      );
      await sleep(3200);
      await picture('start');
    });

    await step('the music and the voice are credited next to the photographs', async () => {
      const credits = "[...document.querySelectorAll('#credits li')]";
      const first = await browser.run(`return ${credits}[${GAME.photos.length}].textContent`);
      assert.match(first, /^Hudba na pozadí – Beethoven: Pro Elišku: .*V Gao, CC0/);
      const last = await browser.run(`return ${credits}.at(-1).textContent`);
      assert.match(last, /^Hlas: Supertonic 3 by Supertone.*OpenRAIL-M.*https:/);
      const count = GAME.photos.length + GAME.music.filter((piece) => piece.credit).length + 1;
      assert.equal(await browser.run(`return ${credits}.length`), count);
      await browser.run(`
        document.querySelector('#credits').parentElement.open = true;
        document.querySelector('#credits').scrollIntoView();`);
      await picture('credits');
      await open(browser, url);
    });

    await step('moving the mouse without pressing leaves a trail', async () => {
      await browser.click('#play');
      await browser.until(PLAYING);
      await sleep(300);
      // The trail soon fades, so a slow computer may never show all of it at once.
      await browser.run(`
        const canvas = document.querySelector('#stage');
        const ratio = canvas.width / canvas.clientWidth;
        window.brightest = [0, 0, 0];
        const look = () => {
          window.brightest = [300, 400, 500].map((x, index) => {
            const pixel = canvas.getContext('2d').getImageData(x * ratio, 200 * ratio, 1, 1);
            return Math.max(window.brightest[index], pixel.data[3]);
          });
          if (window.brightest.some((alpha) => alpha < 100)) requestAnimationFrame(look);
        };
        requestAnimationFrame(look);`);
      await browser.hover([
        [200, 200],
        [500, 200],
      ]);
      await browser.until('return window.brightest.every((alpha) => alpha >= 100)', 'no trail');
      assert.equal(await browser.run(LAST), '');
      // Headless Chromium has a fullscreen of only 800 x 600, so all points must fit in it.
      await browser.hover([
        [150, 450],
        [350, 300],
        [550, 400],
        [720, 250],
      ]);
      await picture('trail');
    });

    await step('keys show letters, digits and shapes', async () => {
      for (const [key, expected] of [
        ['z', /^letter:Z:earth$/],
        ['ä', /^letter:Ä:(astronaut|budgie)$/],
        ['ě', /^letter:Ě:planet$/],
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

    await step('a held key reacts four times per second, however it is reported', async () => {
      // Two seconds of a held key: marked as repeats, unmarked, and as quick releases.
      for (const [repeat, release] of [
        [true, false],
        [false, false],
        [false, true],
      ]) {
        await browser.run(`
          const stage = document.querySelector('#stage');
          const send = (type, repeat) => window.dispatchEvent(new KeyboardEvent(type,
            { key: 'z', code: 'KeyZ', repeat, bubbles: true, cancelable: true }));
          window.reactions = 0;
          window.finished = false;
          const observer = new MutationObserver((list) => { window.reactions += list.length; });
          observer.observe(stage, { attributeFilter: ['data-last'] });
          send('keydown', false);
          const end = performance.now() + 2000;
          const timer = setInterval(() => {
            if (${release}) send('keyup', false);
            if (performance.now() < end) { send('keydown', ${repeat}); return; }
            send('keyup', false);
            clearInterval(timer);
            setTimeout(() => { observer.disconnect(); window.finished = true; }, 50);
          }, 30);`);
        await browser.until('return window.finished');
        const reactions = await browser.run('return window.reactions');
        assert.ok(
          reactions >= 5 && reactions <= 9,
          `${reactions} reactions, repeat: ${repeat}, release: ${release}`,
        );
      }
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
  },

  async touch({ browser, url, step, picture }) {
    await open(browser, url);
    await browser.click('#play');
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

    await step('a picture reacts to the first tap, the next one brings a new picture', async () => {
      // Everything else has to leave first, so that the place is empty.
      await sleep(7000);
      await browser.pointer([[400, 300]]);
      assert.match(await browser.run(LAST), /^(letter|digit|shape):/);
      await sleep(600);
      await browser.pointer([[400, 300]]);
      assert.match(await browser.run(LAST), /^tap:(laugh|jump|spin|fly)$/);
      await sleep(250);
      await picture('tap');
      await browser.pointer([[400, 300]]);
      assert.match(await browser.run(LAST), /^(letter|digit|shape):/);
    });

    await step('Esc keeps fullscreen, and a press returns to it when it is lost', async () => {
      const full = 'return document.fullscreenElement !== null';
      await browser.until(full);
      await browser.press('\uE00C');
      await sleep(700);
      assert.equal(await browser.run(full), true, 'Esc has left fullscreen');
      for (const press of [() => browser.press('k'), () => browser.pointer([[400, 300]])]) {
        await browser.run('return document.exitFullscreen()');
        await browser.until('return document.fullscreenElement === null');
        await press();
        await browser.until(full, 'the press has not returned to fullscreen');
      }
    });

    await step('typing kuchtik calls the hidden guest', async () => {
      for (const key of 'kuchtik') await browser.press(key);
      assert.equal(
        await browser.run("return document.querySelector('#stage').dataset.guest"),
        'kuchtik',
      );
      await sleep(4500);
      await picture('guest');
    });

    await step('the caption shows at the start of the game and then disappears', async () => {
      const opacity = `
        return ['#photo-name', '#photo-credit'].map(
          (id) => getComputedStyle(document.querySelector(id)).opacity).join(' ');`;
      assert.equal(await browser.run(opacity), '0 0');
      await holdExit(browser);
      await sleep(1700);
      assert.equal(await browser.run(opacity), '1 1', 'the start screen keeps the caption');
      await browser.click('#play');
      await sleep(300);
      assert.equal(await browser.run(opacity), '1 1');
    });

    await step('only a long hold exits', async () => {
      await holdExit(browser, 300);
      await sleep(2200);
      assert.equal(await browser.run(PLAYING), true);
      await holdExit(browser);
      assert.equal(await browser.run(PLAYING), false);
    });
  },

  async drag({ browser, url, step, picture, replaced }) {
    const A = [200, 280];
    const B = [590, 300];
    const NEW = /^letter:/;
    /** Starts an empty game where taps bring always the same picture. */
    const start = async (reaction) => {
      const words = Object.values(GAME.words.cs).flatMap((letter) => Object.keys(letter));
      const reactions = Object.fromEntries(words.map((word) => [word, reaction]));
      replaced.set('game.json', JSON.stringify({ ...GAME, reactions }));
      await open(browser, url);
      await browser.click(CZECH);
      // Without "window", Firefox would change only the Math of the test.
      await browser.run('window.Math.random = () => 0');
      await browser.click('#play');
      await browser.until('return document.fullscreenElement !== null');
    };
    /** Presses, moves and says what has happened last. */
    const press = async (points, options) => {
      await browser.run("document.querySelector('#stage').dataset.last = ''");
      await browser.pointer(points, options);
      return browser.run(LAST);
    };
    /** How much of the surroundings of a point is painted, 0 to 1. */
    const painted = ([x, y]) =>
      browser.run(`
        const canvas = document.querySelector('#stage');
        const ratio = canvas.width / canvas.clientWidth;
        const { data } = canvas.getContext('2d').getImageData(
          ${x - 60} * ratio, ${y - 60} * ratio, 120 * ratio, 120 * ratio);
        return data.filter((value, i) => i % 4 === 3 && value > 200).length / (data.length / 4);`);

    for (const pointerType of ['mouse', 'touch']) {
      await step(`${pointerType}: a picture can be moved again and again`, async () => {
        await start('laugh');
        assert.match(await press([A], { pointerType }), NEW);
        assert.equal(await press([A, [400, 300], B], { pointerType }), 'drag');
        assert.equal(await press([B, [400, 300], A], { pointerType }), 'drag');
        assert.match(await press([B], { pointerType }), NEW, 'the picture has left this place');
        const shaky = await press([A, [204, 283]], { pointerType });
        assert.match(shaky, NEW, 'a tiny movement is a tap');
      });
    }

    await step('a held picture stays, and one that flies waits to be let go', async () => {
      for (const reaction of ['laugh', 'fly']) {
        await start(reaction);
        await press([A]);
        assert.equal(await press([A, [400, 300], B], { release: false }), 'drag');
        await sleep(5500);
        assert.ok((await painted(B)) > 0.3, `${reaction}: the held picture is gone`);
        await picture(`drag-${reaction}`);
        await browser.release();
        await sleep(1700);
        const left = await painted(B);
        assert.ok(reaction === 'fly' ? left < 0.05 : left > 0.3, `${reaction}: ${left} is left`);
      }
    });
  },

  async night({ browser, url, step, picture }) {
    await step('night mode is darker and is remembered', async () => {
      const brightness = "return document.querySelector('.photo').style.filter";
      await open(browser, url);
      assert.equal(await browser.run(brightness), 'brightness(0.6)');
      await browser.click('#night');
      assert.equal(await browser.run(brightness), 'brightness(0.3)');
      await open(browser, url);
      assert.equal(await browser.run("return document.querySelector('#night').checked"), true);
      await browser.click('#play');
      for (const key of ['k', 'z', '3']) await browser.press(key);
      await sleep(3500);
      await picture('night');
    });
  },

  async voice({ browser, url, step, picture, replaced }) {
    const hidden = "return document.querySelector('.voice').hidden";
    const countWords = `
      window.wordsSaid = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function () {
        if (!this.loop) window.wordsSaid += 1; // Only music is repeated.
        start.call(this);
      };`;

    await step('the voice can be chosen only in a language with recordings', async () => {
      replaced.set('voices.json', '{ "cs": [], "en": [] }');
      await open(browser, url);
      await browser.click(CZECH);
      assert.equal(await browser.run(hidden), true);
      replaced.set('voices.json', '{ "cs": ["word-earth"], "en": [] }');
      await open(browser, url);
      assert.equal(await browser.run(hidden), false);
      await picture('voice');
      await browser.click('input[name="lang"][value="en"]');
      assert.equal(await browser.run(hidden), true);
      await browser.click(CZECH);
    });

    await step('the voice says a word unless it is switched off', async () => {
      await browser.run(countWords);
      await browser.click('#play');
      await browser.press('z');
      await browser.until('return window.wordsSaid === 1');

      await holdExit(browser);
      await browser.click('#voice');
      await open(browser, url);
      assert.equal(await browser.run("return document.querySelector('#voice').checked"), false);
      await browser.run(countWords);
      await browser.click('#play');
      await browser.press('z');
      await sleep(1000);
      assert.equal(await browser.run('return window.wordsSaid'), 0);
    });
  },

  async music({ browser, url, step, picture, replaced }) {
    const chosen = "return document.querySelector('#music').value";
    const choose = (file) =>
      browser.run(`
        const music = document.querySelector('#music');
        music.value = '${file}';
        music.dispatchEvent(new Event('change'));`);
    /**
     * Remembers the length of each piece that starts, and what the game asks of the sound.
     * Without a sound card, as in CI, the browser would never report that it is playing.
     */
    const listen = `
      window.pieces = [];
      window.asked = '';
      for (const name of ['resume', 'suspend', 'close']) {
        const original = AudioContext.prototype[name];
        AudioContext.prototype[name] = function () {
          window.asked = name;
          return original.call(this);
        };
      }
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function () {
        if (this.loop) window.pieces.push(Math.round(this.buffer.duration));
        start.call(this);
      };`;
    const pieces = "return window.pieces.join(' ')";
    const asked = 'return window.asked';
    const turn = (hidden) =>
      browser.run(`
        Object.defineProperty(document, 'hidden', { value: ${hidden}, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));`);
    const usual = GAME.music.find((piece) => piece.default).file;
    const twinkle = GAME.music[1].file;

    await step('the default music plays, pauses in the background and ends', async () => {
      await open(browser, url);
      await browser.click(CZECH);
      assert.equal(await browser.run(chosen), usual);
      const names = "return [...document.querySelector('#music')].map((o) => o.textContent)";
      assert.deepEqual((await browser.run(names)).slice(0, 2), ['Vypnutá', 'Mezi hvězdami (AI)']);
      await browser.run("document.querySelector('.settings').scrollIntoView()");
      await picture('music');
      await browser.run(listen);
      await browser.click('#play');
      await browser.until("return window.pieces.join(' ') === '89'");
      assert.equal(await browser.run(asked), 'resume');
      await turn(true);
      assert.equal(await browser.run(asked), 'suspend');
      await turn(false);
      assert.equal(await browser.run(asked), 'resume');
      assert.equal(await browser.run(pieces), '89', 'it continues and does not start twice');
      await holdExit(browser);
      assert.equal(await browser.run(asked), 'close');
      await turn(true);
      await turn(false);
      assert.equal(await browser.run(asked), 'close', 'silent on the start screen');
    });

    await step('other music can be chosen or switched off, which is remembered', async () => {
      await choose(twinkle);
      await browser.click('#play');
      await browser.until("return window.pieces.join(' ') === '89 77'");
      await holdExit(browser);
      await choose('');
      await open(browser, url);
      assert.equal(await browser.run(chosen), '');
      await browser.run(listen);
      await browser.click('#play');
      await sleep(1000);
      assert.equal(await browser.run(pieces), '');
    });

    await step('game.json decides which music is offered and which is the default', async () => {
      await choose(twinkle);
      const only = GAME.music.slice(2, 3).map((piece) => ({ ...piece, default: true }));
      replaced.set('game.json', JSON.stringify({ ...GAME, music: only }));
      await open(browser, url);
      assert.equal(await browser.run(chosen), only[0].file, 'the chosen music is gone');
      replaced.set('game.json', JSON.stringify({ ...GAME, music: undefined }));
      await open(browser, url);
      assert.equal(await browser.run("return document.querySelector('.music').hidden"), true);
      await browser.click('#play');
      await browser.press('z');
      assert.match(await browser.run(LAST), /^letter:Z:/);
    });
  },

  async timer({ browser, url, step, picture }) {
    await step('the timer is off at first and then puts the game to sleep', async () => {
      const locks = "return (window.lockCalls ?? []).join(' ')";
      const passMinutes = (minutes) =>
        browser.run(`
          const now = window.Date.now;
          window.Date.now = () => now() + ${minutes} * 60 * 1000;`);
      assert.equal(await browser.run(TIME_LEFT), '');
      await open(browser, url);
      await browser.click(CZECH);
      assert.equal(await browser.run("return document.querySelector('#timer').value"), '0');
      const canLock = await browser.run(`
        if (!('wakeLock' in navigator)) return false;
        window.lockCalls = [];
        const lock = { release: async () => { window.lockCalls.push('off'); } };
        navigator.wakeLock.request = async () => { window.lockCalls.push('on'); return lock; };
        return true;`);
      await browser.run(`
        const timer = document.querySelector('#timer');
        timer.value = '5';
        timer.dispatchEvent(new Event('change'));`);
      await browser.click('#play');
      assert.match(await browser.run(TIME_LEFT), /^5\smin/);
      await browser.press('z');
      if (canLock) assert.equal(await browser.run(locks), 'on');
      await passMinutes(3);
      await browser.until(
        "return document.querySelector('#time-left').textContent.startsWith('2')",
      );
      await picture('time-left');
      await passMinutes(2);
      await browser.until("return document.querySelector('#stage').dataset.last === 'asleep'");
      assert.equal(await browser.run(TIME_LEFT), '');
      if (canLock) assert.equal(await browser.run(locks), 'on off');
      await browser.press('z');
      await browser.pointer([[200, 200]]);
      assert.equal(await browser.run(LAST), 'asleep');
      await sleep(3500);
      await browser.pointer([[250, 250]]);
      await sleep(500);
      await picture('asleep');
    });

    await step('the next game starts awake', async () => {
      await holdExit(browser);
      await browser.click('#play');
      await browser.press('z');
      assert.equal(await browser.run(LAST), 'letter:Z:earth');
      assert.match(await browser.run(TIME_LEFT), /^5\smin/);
    });
  },

  async letters({ browser, url, step, picture, missing, replaced }) {
    const { data } = readGameData(GAME);
    for (const lang of data.languages) {
      await step(`${lang}: every letter and digit shows its picture`, async () => {
        await open(browser, url);
        await browser.click(`input[name="lang"][value="${lang}"]`);
        await browser.click('#play');
        for (const letter of alphabet(data, lang)) {
          await browser.press(letter.toLowerCase());
          const [type, shown, name] = (await browser.run(LAST)).split(':');
          assert.deepEqual([type, shown], ['letter', letter]);
          // Accented letters without own words use those of the base letter.
          const words = data.words[lang].get(letter);
          if (!words) assert.notEqual(name, 'planet', letter);
          else if (words.length === 0) assert.equal(name, 'planet', letter);
          else
            assert.ok(
              words.some((word) => word.picture === name),
              `${letter}: ${name}`,
            );
        }
        await sleep(700);
        await picture(`letters-${lang}`);
        for (const digit of '0123456789') {
          await browser.press(digit);
          assert.equal(await browser.run(LAST), `digit:${digit}`);
        }
      });
    }

    await step('a language added only to game.json can be chosen and played', async () => {
      const added = structuredClone(GAME);
      added.words.de = { A: { apple: 'Apfel' } };
      added.shapes.de = { circle: 'Kreis' };
      replaced.set('game.json', JSON.stringify(added));
      await open(browser, url);
      const names = await browser.run(
        "return [...document.querySelectorAll('#languages label')].map((l) => l.textContent.trim())",
      );
      assert.deepEqual(names, ['Čeština', 'English', 'Русский', 'Deutsch']);
      await browser.click('input[name="lang"][value="de"]');
      await open(browser, url);
      assert.equal(await browser.run('return document.documentElement.lang'), 'de');
      // Without its own file of texts, it uses the English ones.
      assert.equal(await browser.run("return document.querySelector('#play').textContent"), 'Play');
      await picture('languages');
      await browser.click('#play');
      await browser.press('a');
      assert.equal(await browser.run(LAST), 'letter:A:apple');
      assert.deepEqual([...new Set(missing.splice(0))], ['/AdamSmash/i18n/de.json']);
    });
  },

  async phone({ browser, url, step, picture }) {
    await open(browser, url);
    await browser.click(CZECH);
    for (const [width, height, label] of [
      [390, 844, 'portrait'],
      [844, 500, 'landscape'],
    ]) {
      await step(`a phone-sized window works: ${label}`, async () => {
        await browser.resize(width, height);
        // Like on an iPhone, which has no fullscreen for web pages.
        await browser.run(
          "document.documentElement.requestFullscreen = () => Promise.reject(new Error('no'))",
        );
        await sleep(300);
        assert.ok(
          await browser.run('return document.documentElement.scrollWidth <= innerWidth'),
          'the start screen is too wide',
        );
        await picture(`${label}-start`);
        await browser.click('#play');
        for (const key of ['k', 'z', '9', 'r']) await browser.press(key);
        await sleep(700);
        await picture(`${label}-play`);
        await holdExit(browser);
        assert.equal(await browser.run(PLAYING), false);
      });
    }
  },

  async files({ browser, url, step, picture, server, replaced }) {
    await step('the install button opens instructions or the dialog of the browser', async () => {
      const hidden = "return document.querySelector('#install').hidden";
      await open(browser, url);
      await browser.click(CZECH);
      if (await browser.run("return navigator.userAgent.includes('Firefox')")) {
        const opened = "return document.querySelector('#install-help').open";
        await browser.click('#install');
        assert.equal(await browser.run(opened), true);
        await picture('install-help');
        await browser.click('#install-help button');
        assert.equal(await browser.run(opened), false);
      }
      // Browsers without a real dialog are only told that there is one.
      await browser.run(`
        const event = new Event('beforeinstallprompt', { cancelable: true });
        event.prompt = async () => { window.dialogOpened = true; };
        window.dispatchEvent(event);`);
      assert.equal(await browser.run(hidden), false);
      await picture('install');
      await browser.click('#install');
      assert.equal(await browser.run('return window.dialogOpened'), true);
      assert.equal(await browser.run(hidden), true);
    });

    await step('mistakes in game.json are explained on the start screen', async () => {
      const problems = `
        const box = document.querySelector('#problems');
        return box.hidden ? '' : box.textContent;`;
      const good = readFileSync(new URL('game.json', PUBLIC), 'utf8');

      replaced.set('game.json', good.replace('"rocket": "fly"', '"rocket": "explode"'));
      await open(browser, url);
      await browser.click(CZECH);
      assert.match(await browser.run(problems), /reactions, rocket/);

      replaced.set('game.json', good.slice(0, -10));
      await browser.go(url);
      await browser.until("return !document.querySelector('#problems').hidden");
      assert.match(await browser.run(problems), /nepodařilo načíst/);
      await picture('problems');

      replaced.clear();
      await open(browser, url);
      assert.equal(await browser.run(problems), '');
    });

    await step('the game works offline after the first visit', async () => {
      await browser.go(`${url}?sw`);
      await browser.run(
        'navigator.serviceWorker.ready.then(() => { window.offlineReady = true; })',
      );
      try {
        // Saving the whole game takes a while on a slow computer.
        await browser.until('return window.offlineReady === true', 'the game is not saved', 30);
      } catch (error) {
        const state = await browser.run(`
          return navigator.serviceWorker.getRegistration().then((registration) =>
            registration ? (registration.installing?.state ?? 'not saving') : 'saving failed');`);
        throw new Error(`${error.message} (${state})`);
      }
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await open(browser, `${url}?sw`);
      await browser.click('#play');
      await browser.press('z');
      assert.equal(await browser.run(LAST), 'letter:Z:earth');
      await browser.until("return document.querySelector('.photo.visible') !== null");
    });
  },
};

/** @returns {Promise<{ lines: string[], failed: boolean }>} */
async function check(name, part, port) {
  const lines = [];
  const site = await serve();
  let browser;
  const picture = async (label) =>
    writeFileSync(new URL(`${name}-${label}.png`, RESULTS), await browser.screenshot());
  const step = async (title, action) => {
    await action();
    lines.push(`  ok  ${title}`);
  };
  try {
    browser = await Browser.open(name, port);
    await PARTS[part]({ ...site, browser, step, picture });
    assert.deepEqual(site.missing, [], 'missing files');
    return { lines, failed: false };
  } catch (error) {
    if (browser) await picture(`failure-${part}`).catch(() => {});
    return { lines: [...lines, `  FAILED  ${part}: ${error.stack}`], failed: true };
  } finally {
    await browser?.close();
    site.server.close();
  }
}

/** More browsers than processor cores would only slow each other down and miss time limits. */
const AT_ONCE = Math.max(2, availableParallelism());

/** @param {string} name of the browser */
async function checkAll(name) {
  const waiting = [...Object.keys(PARTS).entries()];
  const results = [];
  const work = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [index, part] = next;
      results[index] = await check(name, part, 9515 + index);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return results;
}

mkdirSync(RESULTS, { recursive: true });
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(BROWSERS);
for (const name of names) {
  const results = await checkAll(name);
  console.log([name, ...results.flatMap((result) => result.lines)].join('\n'));
  if (results.some((result) => result.failed)) process.exitCode = 1;
}
