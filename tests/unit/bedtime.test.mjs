import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TIMER_CHOICES, bedtime } from '../../public/js/bedtime.js';

const MINUTE = 60_000;

test('the timer is off by default and then nothing ever ends', () => {
  assert.equal(TIMER_CHOICES[0], 0);
  assert.deepEqual(bedtime(1000 * MINUTE, 0), { tiredness: 0, asleep: false });
});

test('the game gets tired during the last minute and then falls asleep', () => {
  assert.deepEqual(bedtime(0, 5), { tiredness: 0, asleep: false });
  assert.deepEqual(bedtime(4 * MINUTE, 5), { tiredness: 0, asleep: false });
  assert.deepEqual(bedtime(4.5 * MINUTE, 5), { tiredness: 0.5, asleep: false });
  assert.deepEqual(bedtime(5 * MINUTE, 5), { tiredness: 1, asleep: true });
  assert.deepEqual(bedtime(50 * MINUTE, 5), { tiredness: 1, asleep: true });
});
