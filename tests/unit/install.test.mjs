import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAppleMobile } from '../../public/js/install.js';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';

test('iPhones and iPads are recognised, Macs and others are not', () => {
  for (const [userAgent, maxTouchPoints, expected] of [
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5, true],
    [MAC, 5, true], // An iPad
    [MAC, 0, false],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5, false],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, false],
  ]) {
    assert.equal(isAppleMobile({ userAgent, maxTouchPoints }), expected, userAgent);
  }
});
