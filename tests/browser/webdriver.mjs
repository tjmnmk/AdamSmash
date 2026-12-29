// A minimal WebDriver client, enough to test the game without any npm package.
// Needs chromedriver, geckodriver or WebKitWebDriver from the Linux distribution.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';

export const BROWSERS = {
  chromium: {
    driver: 'chromedriver',
    capabilities: {
      'goog:chromeOptions': {
        // The tests may already run in a container, where Chromium cannot nest its sandbox.
        args: ['--headless=new', '--no-sandbox', '--window-size=1280,800'],
      },
    },
  },
  firefox: {
    driver: 'geckodriver',
    capabilities: {
      'moz:firefoxOptions': { args: ['-headless', '--width=1280', '--height=800'] },
    },
  },
  webkit: {
    driver: 'WebKitWebDriver',
    capabilities: {
      'webkitgtk:browserOptions': {
        binary: process.env.MINIBROWSER ?? '/usr/lib/webkitgtk-6.0/MiniBrowser',
        args: ['--automation'],
      },
    },
  },
};

export class Browser {
  /** @param {keyof typeof BROWSERS} name @param {number} port */
  static async open(name, port) {
    const { driver, capabilities } = BROWSERS[name];
    const browser = new Browser();
    browser.home = mkdtempSync(join(tmpdir(), 'adamsmash-'));
    browser.base = `http://127.0.0.1:${port}`;
    browser.log = '';
    browser.process = spawn(driver, [`--port=${port}`], {
      env: { ...process.env, HOME: browser.home, XDG_CACHE_HOME: browser.home },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const failed = new Promise((_, reject) => {
      browser.process.on('error', reject);
    });
    for (const stream of [browser.process.stdout, browser.process.stderr]) {
      stream.on('data', (data) => {
        browser.log = (browser.log + data).slice(-3000);
      });
    }
    try {
      await Promise.race([browser.connect(capabilities), failed]);
    } catch (error) {
      await browser.close();
      throw new Error(`${name}: ${error.message}\n${browser.log}`);
    }
    return browser;
  }

  async connect(capabilities) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await fetch(`${this.base}/status`);
        break;
      } catch (error) {
        if (attempt > 50) throw error;
        await sleep(100);
      }
    }
    const { sessionId } = await this.send('POST', '/session', {
      capabilities: { alwaysMatch: capabilities },
    });
    this.session = `/session/${sessionId}`;
  }

  async send(method, path, body) {
    const response = await fetch(this.base + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(40_000),
    });
    const { value } = await response.json();
    if (!response.ok) throw new Error(`${value.error}: ${value.message}`);
    return value;
  }

  command(method, path, body) {
    return this.send(method, this.session + path, body);
  }

  go(url) {
    return this.command('POST', '/url', { url });
  }

  run(script, ...args) {
    return this.command('POST', '/execute/sync', { script, args });
  }

  /** Waits until the script returns something truthy. */
  async until(script, message = script, seconds = 10) {
    for (let attempt = 0; attempt < seconds * 10; attempt += 1) {
      const value = await this.run(script);
      if (value) return value;
      await sleep(100);
    }
    throw new Error(`Timed out: ${message}`);
  }

  async click(selector) {
    const element = await this.command('POST', '/element', {
      using: 'css selector',
      value: selector,
    });
    await this.command('POST', `/element/${element[ELEMENT]}/click`, {});
  }

  press(key) {
    return this.command('POST', '/actions', {
      actions: [
        {
          type: 'key',
          id: 'keyboard',
          actions: [
            { type: 'keyDown', value: key },
            { type: 'keyUp', value: key },
          ],
        },
      ],
    });
  }

  /**
   * Presses at the first point, moves through the others and holds before release.
   * Without the release, the next call has to be `release`.
   * @param {[number, number][]} points
   */
  pointer(points, { hold = 0, pointerType = 'mouse', release = true } = {}) {
    const [first, ...rest] = points.map(([x, y]) => ({
      type: 'pointerMove',
      duration: 50,
      x: Math.round(x),
      y: Math.round(y),
    }));
    return this.command('POST', '/actions', {
      actions: [
        {
          type: 'pointer',
          id: pointerType,
          parameters: { pointerType },
          actions: [
            first,
            { type: 'pointerDown', button: 0 },
            ...rest,
            { type: 'pause', duration: hold },
            ...(release ? [{ type: 'pointerUp', button: 0 }] : []),
          ],
        },
      ],
    });
  }

  release(pointerType = 'mouse') {
    return this.command('POST', '/actions', {
      actions: [
        {
          type: 'pointer',
          id: pointerType,
          parameters: { pointerType },
          actions: [{ type: 'pointerUp', button: 0 }],
        },
      ],
    });
  }

  /** Moves the mouse without pressing. @param {[number, number][]} points */
  hover(points) {
    return this.command('POST', '/actions', {
      actions: [
        {
          type: 'pointer',
          id: 'mouse',
          parameters: { pointerType: 'mouse' },
          actions: points.map(([x, y]) => ({ type: 'pointerMove', duration: 100, x, y })),
        },
      ],
    });
  }

  resize(width, height) {
    return this.command('POST', '/window/rect', { width, height });
  }

  async screenshot() {
    return Buffer.from(await this.command('GET', '/screenshot'), 'base64');
  }

  async close() {
    if (this.session) await this.command('DELETE', '').catch(() => {});
    this.process.kill();
    await sleep(300);
    rmSync(this.home, { recursive: true, force: true, maxRetries: 5 });
  }
}
