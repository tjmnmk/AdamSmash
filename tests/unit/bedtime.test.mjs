import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TIMER_CHOICES, bedtime } from '../../public/js/bedtime.js';

const MINUTE = 60_000;

test('the timer is off by default and then nothing ever ends', () => {
  assert.equal(TIMER_CHOICES[0], 0);
  assert.deepEqual(bedtime(1000 * MINUTE, 0), { tiredness: 0, asleep: false, minutesLeft: 0 });
});

test('the game gets tired during the last minute and then falls asleep', () => {
  for (const [minutes, tiredness, asleep, minutesLeft] of [
    [0, 0, false, 5],
    [0.1, 0, false, 5],
    [4, 0, false, 1],
    [4.5, 0.5, false, 1],
    [5, 1, true, 0],
    [50, 1, true, 0],
  ]) {
    assert.deepEqual(bedtime(minutes * MINUTE, 5), { tiredness, asleep, minutesLeft });
  }
});
