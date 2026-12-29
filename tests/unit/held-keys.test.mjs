import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HeldKeys } from '../../public/js/held-keys.js';

test('a held key reacts once per second', () => {
  const keys = new HeldKeys();
  assert.equal(keys.down('KeyA', false, 0), 'press');
  const reactions = [];
  for (let now = 500; now <= 3500; now += 30) {
    if (keys.down('KeyA', true, now)) reactions.push(now);
  }
  assert.equal(reactions.length, 3);
});

test('repeats reported as quick releases are slowed down too', () => {
  const keys = new HeldKeys();
  assert.equal(keys.down('KeyA', false, 0), 'press');
  let reactions = 0;
  for (let now = 500; now <= 3500; now += 30) {
    keys.up('KeyA', now);
    if (keys.down('KeyA', false, now + 1)) reactions += 1;
  }
  assert.equal(reactions, 3);
});

test('fast separate presses all react', () => {
  const keys = new HeldKeys();
  for (let now = 0; now < 1000; now += 100) {
    assert.equal(keys.down('KeyA', false, now), 'press');
    assert.equal(keys.down('KeyB', false, now + 5), 'press');
    keys.up('KeyA', now + 50);
    keys.up('KeyB', now + 55);
  }
});
