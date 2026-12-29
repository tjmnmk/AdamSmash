import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HeldKeys, REPEAT_EVERY } from '../../public/js/held-keys.js';

test('a held key reacts four times per second', () => {
  assert.equal(REPEAT_EVERY, 250);
  const keys = new HeldKeys();
  assert.equal(keys.down('KeyA', false, 0), 'press');
  let reactions = 0;
  for (let now = 500; now < 2500; now += 25) {
    if (keys.down('KeyA', true, now)) reactions += 1;
  }
  assert.equal(reactions, 8);
});

test('repeats reported as quick releases are slowed down too', () => {
  const keys = new HeldKeys();
  assert.equal(keys.down('KeyA', false, 0), 'press');
  let reactions = 0;
  for (let now = 500; now < 2500; now += 25) {
    keys.up('KeyA', now);
    if (keys.down('KeyA', false, now + 1)) reactions += 1;
  }
  assert.equal(reactions, 8);
});

test('repeats that are not marked at all are slowed down too', () => {
  const keys = new HeldKeys();
  assert.equal(keys.down('KeyA', false, 0), 'press');
  let reactions = 0;
  for (let now = 500; now < 2500; now += 25) {
    if (keys.down('KeyA', false, now)) reactions += 1;
  }
  assert.equal(reactions, 8);
  keys.up('KeyA', 2500);
  assert.equal(keys.down('KeyA', false, 2600), 'press');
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
