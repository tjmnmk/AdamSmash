import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';
import { Sound } from '../../public/js/sound.js';

/** A voice whose words last until the test ends them. */
function makeVoice() {
  const sound = new Sound();
  sound.clips.cs = new Set(['earth', 'moon', 'sun', 'broken']);
  const played = [];
  let end = () => {};
  sound.play = (url) => {
    played.push(url.replace('assets/voice/cs/', '').replace('.mp3', ''));
    if (url.includes('broken')) return Promise.reject(new Error('broken'));
    return new Promise((resolve) => {
      end = resolve;
    });
  };
  const finish = async () => {
    end();
    await settle();
  };
  return { sound, played, finish };
}

test('a word is finished and then only the latest one is said', async () => {
  const { sound, played, finish } = makeVoice();
  for (const word of ['earth', 'moon', 'earth', 'sun']) sound.say('cs', word);
  assert.deepEqual(played, ['earth']);
  await finish();
  assert.deepEqual(played, ['earth', 'sun']);
  await finish();
  assert.deepEqual(played, ['earth', 'sun']);
  sound.say('cs', 'moon');
  assert.deepEqual(played, ['earth', 'sun', 'moon']);
});

test('nothing is said when the voice is off or the word is not recorded', () => {
  const { sound, played } = makeVoice();
  sound.say('cs', 'unknown');
  sound.say('en', 'earth');
  sound.voiceOn = false;
  sound.say('cs', 'earth');
  assert.deepEqual(played, []);
});

test('a broken recording does not silence the next words', async () => {
  const { sound, played } = makeVoice();
  sound.say('cs', 'broken');
  await settle();
  sound.say('cs', 'earth');
  assert.deepEqual(played, ['broken', 'earth']);
});

test('a waiting word is not said after the game ends or falls asleep', async () => {
  for (const end of ['stop', 'lullaby']) {
    const { sound, played, finish } = makeVoice();
    sound.say('cs', 'earth');
    sound.say('cs', 'moon');
    sound[end]();
    await finish();
    assert.deepEqual(played, ['earth'], end);
    sound.say('cs', 'sun');
    assert.deepEqual(played, ['earth', 'sun'], end);
  }
});
