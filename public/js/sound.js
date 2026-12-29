import { pick } from './words.js';

/** @typedef {import('./words.js').Lang} Lang */

/** A pentatonic scale: any combination of these notes sounds pleasant. */
const NOTES = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
const MIN_GAP = 0.07;
/** The loudest the game can be, whatever the volume setting says. */
const LOUDEST = 0.5;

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
    this.lastPop = 0;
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
    this.context?.suspend().catch(() => {});
  }

  /** @param {number} volume 0 to 1 */
  setVolume(volume) {
    this.volume = volume;
    if (this.context && this.output) {
      this.output.gain.setTargetAtTime(volume * LOUDEST, this.context.currentTime, 0.02);
    }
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
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(loudness, start + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + length);
    oscillator.connect(envelope).connect(this.output);
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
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
