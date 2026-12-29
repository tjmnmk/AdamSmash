import { pick } from './words.js';

/** @typedef {import('./game-data.js').Lang} Lang */

/** A pentatonic scale: any combination of these notes sounds pleasant. */
const NOTES = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
const MIN_GAP = 0.07;
/** The loudest the game can be, whatever the volume setting says. */
const LOUDEST = 0.5;

/** Music stays well below the voice and the tones. */
const MUSIC = 0.35;

const LULLABY = [392, 329.63, 392, 329.63, 293.66, 329.63, 261.63];

/**
 * File name of the recording of a word: "earth" is "word-earth".
 * @param {string} picture
 */
export function wordClip(picture) {
  return `word-${picture.replace(/\.\w+$/, '').replace('/', '-')}`;
}

export class Sound {
  constructor() {
    /** @type {AudioContext | null} */
    this.context = null;
    /** @type {GainNode | null} */
    this.output = null;
    this.volume = 0.6;
    /** Lowers the volume at night and when the game is getting tired, 0 to 1. */
    this.quiet = 1;
    /** Deeper and softer tones. */
    this.calm = false;
    this.lastPop = -1;
    /** @type {Record<Lang, Set<string>>} */
    this.clips = {};
    /** @type {Map<string, AudioBuffer>} */
    this.buffers = new Map();
    /** @type {AudioBufferSourceNode | null} */
    this.voice = null;
    /** Says words only when a parent wants it. */
    this.voiceOn = true;
    this.speaking = false;
    /** Address of the recording to play after the current one. @type {string | null} */
    this.next = null;
    /** Address of the music to play in the background, "" for none. */
    this.music = '';
    /** Only the last one is kept, because decoded music is large. */
    this.track = { url: '', buffer: /** @type {AudioBuffer | null} */ (null) };
    /** @type {GainNode | null} */
    this.musicOutput = null;
    /** Changes when the game ends, so that nothing continues in the next one. */
    this.session = 0;
  }

  /**
   * Browsers allow sound only after a user action, so call this from one. Also continues
   * after a pause.
   */
  start() {
    if (!this.context) {
      if (!('AudioContext' in window)) return;
      this.context = new AudioContext();
      const limiter = this.context.createDynamicsCompressor();
      this.output = this.context.createGain();
      this.output.connect(limiter).connect(this.context.destination);
      this.setVolume(this.volume);
      // Missing or broken music must not stop the game.
      this.playMusic().catch(() => {});
    }
    this.context.resume().catch(() => {});
  }

  /** Nothing should be heard while the game is not on the screen. */
  pause() {
    this.context?.suspend().catch(() => {});
  }

  stop() {
    this.session += 1;
    this.speaking = false;
    this.next = null;
    this.voice?.stop();
    this.voice = null;
    // Closing also drops tones planned for later, such as the rest of the lullaby.
    this.context?.close().catch(() => {});
    this.context = null;
    this.output = null;
    this.musicOutput = null;
    this.lastPop = -1;
  }

  /** Repeats the chosen music until the game ends or falls asleep. */
  async playMusic() {
    const { session, music: url } = this;
    if (!url) return;
    if (this.track.url !== url) {
      const buffer = await this.decode(url);
      if (buffer) this.track = { url, buffer };
    }
    if (session !== this.session || !this.context || !this.output) return;
    const source = this.context.createBufferSource();
    source.buffer = this.track.buffer;
    source.loop = true;
    this.musicOutput = this.context.createGain();
    this.musicOutput.gain.value = MUSIC;
    source.connect(this.musicOutput).connect(this.output);
    source.start();
  }

  /** @param {number} volume 0 to 1 */
  setVolume(volume) {
    this.volume = volume;
    this.applyVolume();
  }

  /** @param {number} quiet 0 to 1 */
  setQuiet(quiet) {
    this.quiet = quiet;
    this.applyVolume();
  }

  applyVolume() {
    if (!this.context || !this.output) return;
    const gain = this.volume * this.quiet * LOUDEST;
    this.output.gain.setTargetAtTime(gain, this.context.currentTime, 0.02);
  }

  /**
   * One soft tone.
   * @param {number} from frequency at the start
   * @param {number} to frequency at the end
   * @param {number} delay
   * @param {number} length
   * @param {number} loudness
   */
  tone(from, to, delay, length, loudness) {
    if (!this.context || !this.output) return;
    const start = this.context.currentTime + delay;
    const pitch = this.calm ? 0.5 : 1;
    const attack = this.calm ? 0.06 : 0.02;
    const end = start + length * (this.calm ? 1.5 : 1);
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(from * pitch, start);
    oscillator.frequency.exponentialRampToValueAtTime(to * pitch, end);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(loudness, start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.001, end);
    oscillator.connect(envelope).connect(this.output);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }

  /** The answer to every key and tap. Quiet, because it plays again and again. */
  pop() {
    // An iPhone may refuse to continue after a phone call until the next touch.
    if (this.context && this.context.state !== 'running') this.context.resume().catch(() => {});
    if (!this.context || this.context.currentTime - this.lastPop < MIN_GAP) return;
    this.lastPop = this.context.currentTime;
    const note = pick(NOTES);
    this.tone(note, note, 0, 0.6, 0.2);
    this.tone(note * 2, note * 2, 0, 0.3, 0.05);
  }

  chirp() {
    for (const [delay, from, to] of [
      [0, 1500, 2100],
      [0.16, 1700, 2300],
      [0.42, 1500, 2200],
    ]) {
      this.tone(from, to, delay, 0.13, 0.1);
    }
  }

  /** Says good night. Played while calm, which is an octave lower. */
  lullaby() {
    this.next = null;
    if (this.context) {
      this.musicOutput?.gain.setTargetAtTime(0, this.context.currentTime, 0.3);
    }
    for (const [index, note] of LULLABY.entries()) {
      this.tone(note * 2, note * 2, 0.5 + index * 0.9, 1.1, 0.4);
    }
  }

  /**
   * Says a word if it is recorded. A word is always finished, and after it only the
   * latest one is said, so the voice keeps up even with fast pressing.
   * @param {Lang} lang
   * @param {string} name
   */
  async say(lang, name) {
    if (!this.voiceOn || !this.clips[lang]?.has(name)) return;
    this.next = `assets/voice/${lang}/${name}.mp3`;
    if (this.speaking) return;
    const { session } = this;
    this.speaking = true;
    while (this.next) {
      const url = this.next;
      this.next = null;
      // A broken recording must not stop the game.
      await this.play(url).catch(() => {});
      if (session !== this.session) return;
    }
    this.speaking = false;
  }

  /** Plays a recording to its end. @param {string} url */
  async play(url) {
    const { session } = this;
    const buffer = await this.load(url);
    if (session !== this.session || !this.context || !this.output || !buffer) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.output);
    this.voice = source;
    await new Promise((resolve) => {
      source.onended = resolve;
      source.start();
    });
  }

  /** @param {string} url */
  async load(url) {
    const known = this.buffers.get(url);
    if (known) return known;
    const buffer = await this.decode(url);
    if (buffer) this.buffers.set(url, buffer);
    return buffer;
  }

  /** @param {string} url @returns {Promise<AudioBuffer | null>} null when the game has ended */
  async decode(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const data = await response.arrayBuffer();
    return this.context ? this.context.decodeAudioData(data) : null;
  }
}
