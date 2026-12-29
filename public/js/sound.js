import { pick } from './words.js';

/** @typedef {import('./game-data.js').Lang} Lang */
/** @typedef {import('./game-data.js').Reaction} Reaction */
/** Frequency at the start and at the end, delay, length. @typedef {[number, number, number, number]} Slide */

/** A pentatonic scale: any combination of these notes sounds pleasant. */
const NOTES = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
const MIN_GAP = 0.07;
/** The loudest the game can be, whatever the volume setting says. */
const LOUDEST = 0.5;

/** @type {Record<Reaction, Slide[]>} */
const REACTION_SOUNDS = {
  laugh: [0, 1, 2, 3, 4].map((i) => [620 + i * 40, 800 + i * 40, i * 0.12, 0.11]),
  jump: [
    [280, 560, 0, 0.22],
    [330, 660, 0.36, 0.22],
  ],
  spin: [
    [420, 840, 0, 0.4],
    [840, 420, 0.4, 0.45],
  ],
  fly: [[200, 1000, 0.2, 1.1]],
};
const LULLABY = [392, 329.63, 392, 329.63, 293.66, 329.63, 261.63];

/** @type {Record<string, string>} */
const ACCENTS = { '\u030c': '-hacek', '\u0301': '-carka', '\u030a': '-krouzek' };

/**
 * File name of the recording of a letter: "Č" is "letter-c-hacek".
 * @param {string} letter
 */
export function letterClip(letter) {
  const plain = [...letter.normalize('NFD').toLowerCase()];
  return `letter-${plain.map((mark) => ACCENTS[mark] ?? mark).join('')}`;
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
    this.clips = { cs: new Set(), en: new Set() };
    /** @type {Map<string, AudioBuffer>} */
    this.buffers = new Map();
    /** @type {AudioBufferSourceNode | null} */
    this.voice = null;
    this.speech = 0;
  }

  /** Browsers allow sound only after a user action, so call this from one. */
  start() {
    if (!this.context) {
      if (!('AudioContext' in window)) return;
      this.context = new AudioContext();
      const limiter = this.context.createDynamicsCompressor();
      this.output = this.context.createGain();
      this.output.connect(limiter).connect(this.context.destination);
      this.setVolume(this.volume);
    }
    this.context.resume().catch(() => {});
  }

  stop() {
    this.speech += 1;
    this.stopVoice();
    // Closing also drops tones planned for later, such as the rest of the lullaby.
    this.context?.close().catch(() => {});
    this.context = null;
    this.output = null;
    this.lastPop = -1;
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

  pop() {
    if (!this.context || this.context.currentTime - this.lastPop < MIN_GAP) return;
    this.lastPop = this.context.currentTime;
    const note = pick(NOTES);
    this.tone(note, note, 0, 0.6, 0.4);
    this.tone(note * 2, note * 2, 0, 0.3, 0.12);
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

  /** The sound of a tapped picture. @param {Reaction} reaction */
  react(reaction) {
    for (const [from, to, delay, length] of REACTION_SOUNDS[reaction]) {
      this.tone(from, to, delay, length, 0.25);
    }
  }

  /** Says good night. Played while calm, which is an octave lower. */
  lullaby() {
    for (const [index, note] of LULLABY.entries()) {
      this.tone(note * 2, note * 2, 0.5 + index * 0.9, 1.1, 0.4);
    }
  }

  /**
   * Plays the recordings one after another. Those that do not exist are skipped.
   * @param {Lang} lang
   * @param {string[]} names
   */
  async speak(lang, names) {
    this.speech += 1;
    const speech = this.speech;
    this.stopVoice();
    for (const name of names.filter((clip) => this.clips[lang].has(clip))) {
      try {
        const buffer = await this.load(`assets/voice/${lang}/${name}.mp3`);
        if (speech !== this.speech || !this.context || !this.output || !buffer) return;
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        source.connect(this.output);
        this.voice = source;
        await new Promise((resolve) => {
          source.onended = resolve;
          source.start();
        });
        if (speech !== this.speech) return;
      } catch {
        // A broken recording must not stop the game.
      }
    }
  }

  stopVoice() {
    this.voice?.stop();
    this.voice = null;
  }

  /** @param {string} url */
  async load(url) {
    const known = this.buffers.get(url);
    if (known || !this.context) return known;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const buffer = await this.context.decodeAudioData(await response.arrayBuffer());
    this.buffers.set(url, buffer);
    return buffer;
  }
}
