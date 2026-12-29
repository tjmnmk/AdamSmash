import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installHelp } from '../../public/js/install.js';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';

test('browsers that install only from their menu get the right instructions', () => {
  for (const [userAgent, maxTouchPoints, expected] of [
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, 'installHelpApple'],
    [MAC, 5, 'installHelpApple'], // An iPad
    [MAC, 0, null],
    ['Mozilla/5.0 (Android 15; Mobile; rv:140.0) Firefox/140.0', 5, 'installHelpFirefox'],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140.0 Mobile Safari/537.36', 5, null],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0', 0, 'installHelpFirefoxDesktop'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, null],
  ]) {
    assert.equal(installHelp({ userAgent, maxTouchPoints }), expected, userAgent);
  }
});
