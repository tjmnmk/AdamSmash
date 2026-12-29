import { pictureUrl } from './game-data.js';
import { pick } from './words.js';

/**
 * How lively the game is. Times are in milliseconds.
 * @typedef {object} Pace
 * @property {number} lifetime how long a picture stays
 * @property {number} grow how long it takes to appear
 * @property {number} maxItems
 * @property {number} sway speed of the gentle movement
 * @property {number} trail how long the trail stays
 * @property {boolean} sparks
 * @property {number} reaction how much longer the reactions to a tap take
 */
/** @type {Pace} */
const LIVELY = {
  lifetime: 5000,
  grow: 450,
  maxItems: 8,
  sway: 1,
  trail: 900,
  sparks: true,
  reaction: 1,
};
/** @type {Pace} */
const CALM = {
  lifetime: 8000,
  grow: 1400,
  maxItems: 4,
  sway: 0.45,
  trail: 1500,
  sparks: false,
  reaction: 1.6,
};
/** How long the reactions to a tap take. @type {Record<Reaction, number>} */
const REACTION_LENGTH = { laugh: 1000, jump: 800, spin: 900, fly: 1500 };
/** A picture that was tapped stays at least this long after its reaction. */
const STAY_AFTER_REACTION = 2500;
const FADE_IN = 150;
const FADE_OUT = 700;
const FLIGHT = 10000;
const MAX_TRAIL = 400;
const SPARK_LIFE = 700;
const GLIMMER_LIFE = 2600;
const FALL_ASLEEP = 3000;
const MAX_RASTERS = 24;
const FONT = "ui-rounded, 'Arial Rounded MT Bold', Nunito, 'Varela Round', system-ui, sans-serif";
const INK = '#2b2350';
const COLOURS = ['#ffe14d', '#ff8fab', '#7bdc4f', '#6cc9ff', '#ffb04d', '#d0a5ff'];

/** @typedef {import('./game-data.js').Reaction} Reaction */
/**
 * A picture may carry a letter and a name, written inside it when there is room.
 * @typedef {object} PictureContent
 * @property {string} picture
 * @property {string} [letter]
 * @property {string} [name]
 * @property {boolean} [inside]
 */
/** What to show; a digit shows that many stars. @typedef {PictureContent | { digit: number }} Content */
/**
 * @typedef {object} Item
 * @property {Content} content
 * @property {Pace} pace
 * @property {{ type: Reaction, startedAt: number, length: number } | null} reaction
 * @property {boolean} held under a finger or a pressed mouse
 * @property {string} colour
 * @property {number} x centre of the whole block
 * @property {number} y
 * @property {number} phase
 * @property {number} bornAt
 * @property {number} endsAt
 */
/** @typedef {{ x: number, y: number, depth: number, phase: number, speed: number }} Star */
/** @typedef {{ x: number, y: number, bornAt: number, life: number }} TrailDot */
/**
 * @typedef {object} Spark
 * @property {number} x
 * @property {number} y
 * @property {number} angle
 * @property {string} colour
 * @property {number} bornAt
 * @property {number} life
 */
/** @typedef {{ picture: string, bornAt: number, direction: 1 | -1, height: number }} Flight */

/** @param {number} value @param {number} min @param {number} max */
function clamp(value, min, max) {
  return min > max ? (min + max) / 2 : Math.min(max, Math.max(min, value));
}

/** Grows slightly past the final size and settles. @param {number} t 0 to 1 */
function settle(t) {
  const u = t - 1;
  return 1 + 2.2 * u ** 3 + 1.2 * u ** 2;
}

/**
 * How a reaction changes a picture.
 * @param {Reaction} type
 * @param {number} t 0 to 1
 * @returns {{ turn: number, wide: number, tall: number, hop: number, away: number }}
 *   hop is a height in units, away goes from 0 to 1 when the picture leaves the screen
 */
function pose(type, t) {
  const still = { turn: 0, wide: 1, tall: 1, hop: 0, away: 0 };
  if (type === 'jump') {
    const hop = Math.abs(Math.sin(t * Math.PI * 2)) * (1 - 0.5 * t);
    return { ...still, hop: 0.13 * hop, wide: 1.06 - 0.1 * hop, tall: 0.94 + 0.12 * hop };
  }
  if (type === 'spin') return { ...still, turn: (1 - Math.cos(t * Math.PI)) * Math.PI };
  if (type === 'fly') {
    // Crouches first, then leaves faster and faster.
    if (t < 0.25) {
      const crouch = Math.sin((t / 0.25) * Math.PI);
      return { ...still, wide: 1 + 0.1 * crouch, tall: 1 - 0.14 * crouch };
    }
    return { ...still, wide: 0.95, tall: 1.05, away: ((t - 0.25) / 0.75) ** 2 };
  }
  const wiggle = Math.sin(t * Math.PI * 8) * (1 - t);
  return { ...still, turn: 0.09 * wiggle, wide: 1 + 0.07 * wiggle, tall: 1 - 0.07 * wiggle };
}

/** A soft light, white in the middle and golden around. The trail is made of these. */
function makeGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgb(255 255 255 / 1)');
    gradient.addColorStop(0.2, 'rgb(255 250 225 / 0.8)');
    gradient.addColorStop(0.45, 'rgb(255 210 90 / 0.25)');
    gradient.addColorStop(1, 'rgb(255 190 60 / 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  return canvas;
}

/** Draws everything that moves.Knows nothing about keys, languages or sounds. */
export class Stage {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not supported');
    this.canvas = canvas;
    this.context = context;
    this.width = 1;
    this.height = 1;
    this.unit = 1;
    this.ratio = 1;
    this.reducedMotion = false;
    /** Slower, with fewer things on the screen. */
    this.calm = false;
    /** How much to darken everything, 0 to 1. The change is gradual. */
    this.dim = 0;
    this.dimNow = 0;
    this.lastFrame = 0;
    /** @type {{ picture: string, bornAt: number } | null} */
    this.sleeper = null;
    /** @type {Map<string, HTMLImageElement>} */
    this.pictures = new Map();
    /** @type {Map<string, { canvas: HTMLCanvasElement, pixels: number }>} */
    this.rasters = new Map();
    /** @type {Item[]} */
    this.items = [];
    /** @type {TrailDot[]} */
    this.trail = [];
    this.glow = makeGlow();
    /** @type {Spark[]} */
    this.sparks = [];
    /** @type {Flight | null} */
    this.flight = null;
    /** @type {Star[]} */
    this.stars = Array.from({ length: 90 }, () => ({
      x: Math.random(),
      y: Math.random(),
      depth: pick([0.35, 0.6, 1]),
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 0.8,
    }));
    this.resize();
  }

  /**
   * A picture that fails to load is skipped, the game works without it.
   * @param {readonly string[]} names
   * @param {string} folder
   */
  async loadPictures(names, folder) {
    await Promise.all(
      names.map(
        (name) =>
          new Promise((resolve) => {
            const image = new Image();
            image.onload = () => {
              this.pictures.set(name, image);
              resolve(undefined);
            };
            image.onerror = () => {
              console.warn(`The picture "${name}" cannot be loaded.`);
              resolve(undefined);
            };
            image.src = pictureUrl(name, folder);
          }),
      ),
    );
  }

  resize() {
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, this.canvas.clientWidth);
    this.height = Math.max(1, this.canvas.clientHeight);
    this.unit = Math.min(this.width, this.height);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
    this.rasters.clear();
    for (const item of this.items) this.keepInside(item);
  }

  start() {
    const loop = (/** @type {number} */ now) => {
      this.draw(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  clear() {
    this.items = [];
    this.trail = [];
    this.sparks = [];
    this.flight = null;
    this.sleeper = null;
  }

  /**
   * @param {Content} content
   * @param {{ x: number, y: number }} [at] a random free place when missing
   */
  show(content, at) {
    const now = performance.now();
    const pace = this.calm ? CALM : LIVELY;
    /** @type {Item} */
    const item = {
      content,
      pace,
      reaction: null,
      held: false,
      colour: pick(COLOURS),
      x: 0,
      y: 0,
      phase: Math.random() * Math.PI * 2,
      bornAt: now,
      endsAt: now + pace.lifetime,
    };
    const place = at ?? this.freePlace();
    item.x = place.x;
    item.y = place.y;
    this.keepInside(item);

    // Whatever the new picture would cover leaves early, so the screen stays readable.
    const size = this.measure(content);
    for (const other of this.items) {
      const otherSize = this.measure(other.content);
      const overlapX = (size.halfWidth + otherSize.halfWidth) * 0.8 - Math.abs(item.x - other.x);
      const overlapY = (size.halfHeight + otherSize.halfHeight) * 0.8 - Math.abs(item.y - other.y);
      if (overlapX > 0 && overlapY > 0) this.dismiss(other);
    }

    const alive = this.items.filter((other) => other.endsAt - now > FADE_OUT);
    for (const old of alive.slice(0, Math.max(0, alive.length - pace.maxItems + 1))) {
      this.dismiss(old);
    }
    this.items.push(item);
    if (pace.sparks) this.addSparks(item, 10, COLOURS, SPARK_LIFE);
  }

  /**
   * @param {{ x: number, y: number }} from
   * @param {number} count
   * @param {readonly string[]} colours
   * @param {number} life
   */
  addSparks(from, count, colours, life) {
    if (this.reducedMotion) return;
    const bornAt = performance.now();
    for (let i = 0; i < count; i += 1) {
      const angle = ((i + Math.random() * 0.5) / count) * Math.PI * 2;
      this.sparks.push({ x: from.x, y: from.y, angle, colour: pick(colours), bornAt, life });
    }
    this.sparks = this.sparks.slice(-80);
  }

  /**
   * Picks up the picture at a place. It stays on the screen until it is let go.
   * @param {{ x: number, y: number }} place
   * @returns {Item | null} null when there is nothing to pick up
   */
  grab(place) {
    const now = performance.now();
    const item = this.items.findLast((candidate) => {
      const { halfWidth, halfHeight } = this.measure(candidate.content);
      return (
        !candidate.held &&
        candidate.endsAt - now > FADE_OUT &&
        candidate.reaction?.type !== 'fly' &&
        Math.abs(place.x - candidate.x) <= halfWidth &&
        Math.abs(place.y - candidate.y) <= halfHeight
      );
    });
    if (!item) return null;
    item.held = true;
    // Above the others, so it does not slide under them.
    this.items = [...this.items.filter((other) => other !== item), item];
    return item;
  }

  /** @param {Item} item that is held @param {{ x: number, y: number }} place */
  move(item, place) {
    item.x = place.x;
    item.y = place.y;
    this.keepInside(item);
    // Leaves time to pick it up again.
    item.endsAt = Math.max(item.endsAt, performance.now() + item.pace.lifetime);
  }

  /** @param {Item} item */
  letGo(item) {
    if (item.held) this.keepHeld(item, performance.now());
    item.held = false;
  }

  /** A held picture does not disappear, nor fly away. @param {Item} item @param {number} now */
  keepHeld(item, now) {
    if (item.reaction?.type === 'fly') {
      item.reaction.startedAt = now;
      item.endsAt = now + (this.reducedMotion ? FADE_OUT : item.reaction.length);
    } else {
      item.endsAt = Math.max(item.endsAt, now + STAY_AFTER_REACTION);
    }
  }

  /**
   * Each picture reacts only once.
   * @param {Item} item
   * @param {Reaction} type
   * @returns {boolean} false when it has already reacted
   */
  react(item, type) {
    if (item.reaction) return false;
    const now = performance.now();
    const length = REACTION_LENGTH[type] * item.pace.reaction;
    item.reaction = { type, startedAt: now, length };
    if (type !== 'fly') item.endsAt = Math.max(item.endsAt, now + length + STAY_AFTER_REACTION);
    return true;
  }

  /** Lets a picture fade out now, unless it is held or flying away. @param {Item} item */
  dismiss(item) {
    if (item.held || item.reaction?.type === 'fly') return;
    item.endsAt = Math.min(item.endsAt, performance.now() + FADE_OUT);
  }

  /** Everything leaves and one sleeping picture stays. @param {string} picture */
  sleep(picture) {
    for (const item of this.items) {
      this.letGo(item);
      this.dismiss(item);
    }
    this.sleeper = { picture, bornAt: performance.now() };
  }

  /**
   * The quiet answer to keys and taps while the game sleeps.
   * @param {{ x: number, y: number }} [at]
   */
  glimmer(at = { x: Math.random() * this.width, y: Math.random() * this.height }) {
    this.addSparks(at, 5, ['#fff3c4'], GLIMMER_LIFE);
  }

  /**
   * @param {string} picture
   * @returns {boolean} false when another guest is still flying
   */
  fly(picture) {
    if (this.flight) return false;
    this.flight = {
      picture,
      bornAt: performance.now(),
      direction: Math.random() < 0.5 ? 1 : -1,
      height: 0.25 + Math.random() * 0.4,
    };
    return true;
  }

  /**
   * Adds a piece of the trail, which looks like the tail of a comet.
   * @param {{ x: number, y: number }} from
   * @param {{ x: number, y: number }} to
   */
  drawTrail(from, to) {
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = clamp(Math.ceil(distance / (this.unit * 0.01)), 1, 60);
    const bornAt = performance.now();
    const life = (this.calm ? CALM : LIVELY).trail;
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      this.trail.push({
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        bornAt,
        life,
      });
    }
    this.trail = this.trail.slice(-MAX_TRAIL);
  }

  /** The random place that is farthest from what is already on the screen. */
  freePlace() {
    let best = { x: this.width / 2, y: this.height / 2 };
    let bestDistance = -1;
    for (let i = 0; i < 24; i += 1) {
      const place = { x: Math.random() * this.width, y: Math.random() * this.height };
      this.clampPlace(place, 0.3 * this.unit, 0.33 * this.unit);
      const distance = Math.min(
        Infinity,
        ...this.items.map((item) => Math.hypot(item.x - place.x, item.y - place.y)),
      );
      if (distance > bestDistance) {
        best = place;
        bestDistance = distance;
      }
    }
    return best;
  }

  /**
   * @param {{ x: number, y: number }} place
   * @param {number} halfWidth
   * @param {number} halfHeight
   */
  clampPlace(place, halfWidth, halfHeight) {
    const margin = 0.02 * this.unit;
    place.x = clamp(place.x, halfWidth + margin, this.width - halfWidth - margin);
    // The photo credit stays readable at the bottom.
    place.y = clamp(place.y, halfHeight + margin, this.height - halfHeight - margin - 32);
  }

  /** @param {Item} item */
  keepInside(item) {
    const { halfWidth, halfHeight } = this.measure(item.content);
    this.clampPlace(item, halfWidth, halfHeight);
  }

  /**
   * Sizes of the parts, all in CSS pixels.
   * @param {Content} content
   */
  measure(content) {
    const u = this.unit;
    if ('digit' in content) {
      const rows = Math.ceil(content.digit / 5);
      const height = 0.4 * u + rows * 0.12 * u;
      return { picture: 0, letter: 0.46 * u, name: 0, halfWidth: 0.31 * u, halfHeight: height / 2 };
    }
    if (content.letter && content.inside) {
      const picture = 0.6 * u;
      const letter = (content.name ? 0.25 : 0.34) * picture;
      const half = picture / 2;
      return { picture, letter, name: 0.1 * picture, halfWidth: half, halfHeight: half };
    }
    const picture = (content.letter ? 0.38 : 0.44) * u;
    const letter = content.letter ? 0.22 * u : 0;
    let name = content.name ? 0.09 * u : 0;
    let nameWidth = 0;
    if (content.name) {
      this.context.font = `800 ${name}px ${FONT}`;
      nameWidth = this.context.measureText(content.name).width;
      const widest = this.width * 0.86;
      if (nameWidth > widest) {
        name *= widest / nameWidth;
        nameWidth = widest;
      }
    }
    return {
      picture,
      letter,
      name,
      halfWidth: Math.max(picture, nameWidth) / 2,
      halfHeight: (picture + letter * 0.95 + name * 1.25) / 2,
    };
  }

  /** @param {number} now */
  draw(now) {
    const elapsed = Math.min(50, now - this.lastFrame);
    this.lastFrame = now;
    const { context } = this;
    context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    context.clearRect(0, 0, this.width, this.height);
    this.drawStars(now, elapsed);

    this.trail = this.trail.filter((dot) => now - dot.bornAt < dot.life);
    for (const dot of this.trail) {
      const left = clamp(1 - (now - dot.bornAt) / dot.life, 0, 1);
      const size = this.unit * 0.08 * (0.3 + 0.7 * left);
      context.globalAlpha = left * 0.5;
      context.drawImage(this.glow, dot.x - size / 2, dot.y - size / 2, size, size);
    }
    context.globalAlpha = 1;

    this.drawSleeper(now);

    this.sparks = this.sparks.filter((spark) => now - spark.bornAt < spark.life);
    for (const spark of this.sparks) {
      const t = clamp((now - spark.bornAt) / spark.life, 0, 1);
      const distance = this.unit * (0.12 + 0.24 * (1 - (1 - t) ** 2));
      context.globalAlpha = 1 - t;
      context.fillStyle = spark.colour;
      this.disc(
        spark.x + Math.cos(spark.angle) * distance,
        spark.y + Math.sin(spark.angle) * distance,
        this.unit * 0.012,
      );
    }
    context.globalAlpha = 1;

    for (const item of this.items) if (item.held) this.keepHeld(item, now);
    this.items = this.items.filter((item) => now < item.endsAt);
    for (const item of this.items) this.drawItem(item, now);
    this.drawFlight(now);

    this.dimNow += (this.dim - this.dimNow) * Math.min(1, elapsed / 800);
    if (this.dimNow > 0.005) {
      // Darkens only what is drawn; the photograph below has its own brightness.
      context.globalCompositeOperation = 'source-atop';
      context.fillStyle = `rgb(11 8 32 / ${this.dimNow})`;
      context.fillRect(0, 0, this.width, this.height);
      context.globalCompositeOperation = 'source-over';
    }
  }

  /** @param {number} now */
  drawSleeper(now) {
    if (!this.sleeper) return;
    const { context, unit } = this;
    const age = Math.max(0, now - this.sleeper.bornAt);
    const alpha = Math.min(1, age / FALL_ASLEEP);
    const breath = this.reducedMotion ? 1 : 1 + 0.025 * Math.sin(age / 900);
    context.save();
    context.translate(this.width / 2, this.height / 2);
    context.globalAlpha = alpha;
    context.save();
    context.scale(breath, breath);
    this.drawPicture(this.sleeper.picture, 0, 0, 0.5 * unit);
    context.restore();
    for (let i = 0; i < 3; i += 1) {
      const t = this.reducedMotion ? 0.25 + i * 0.25 : (age / 6000 + i / 3) % 1;
      context.save();
      context.globalAlpha = alpha * Math.sin(t * Math.PI);
      context.translate((0.2 + 0.14 * t) * unit, 0);
      this.drawText('z', -(0.16 + 0.24 * t) * unit, (0.05 + 0.05 * t) * unit, '#cfe0ff');
      context.restore();
    }
    context.restore();
  }

  /** @param {number} now @param {number} elapsed */
  drawStars(now, elapsed) {
    const { context } = this;
    context.fillStyle = '#fff';
    for (const star of this.stars) {
      let alpha = 0.55;
      if (!this.reducedMotion) {
        star.x = (star.x + star.depth * 0.000003 * elapsed) % 1;
        alpha = 0.5 + 0.3 * Math.sin(star.phase + (now / 1000) * star.speed);
      }
      context.globalAlpha = alpha;
      this.disc(star.x * this.width, star.y * this.height, 0.6 + star.depth * 1.4);
    }
    context.globalAlpha = 1;
  }

  /** @param {Item} item @param {number} now */
  drawItem(item, now) {
    const { context, unit } = this;
    const { content, pace, reaction } = item;
    const size = this.measure(content);
    const age = Math.max(0, now - item.bornAt);
    let alpha = Math.min(1, age / FADE_IN, (item.endsAt - now) / FADE_OUT);
    let wide = 1;
    let tall = 1;
    let turn = 0;
    let y = item.y;
    if (!this.reducedMotion) {
      if (age < pace.grow) wide = tall = Math.max(0.01, settle(age / pace.grow));
      const time = age * pace.sway;
      turn = Math.sin(item.phase + time / 1400) * 0.05;
      y += Math.sin(item.phase + time / 1100) * 0.008 * unit;
    }

    const t = reaction ? (now - reaction.startedAt) / reaction.length : 1;
    if (reaction && t < 1) {
      if (this.reducedMotion) {
        if (reaction.type !== 'fly') alpha *= 1 - 0.4 * Math.sin(clamp(t, 0, 1) * Math.PI);
      } else {
        const change = pose(reaction.type, clamp(t, 0, 1));
        wide *= change.wide;
        tall *= change.tall;
        turn += change.turn;
        y -= change.hop * unit + change.away * (item.y + size.halfHeight * 1.2);
        // It flies off the screen, so it does not fade.
        if (reaction.type === 'fly') alpha = Math.min(1, age / FADE_IN);
      }
    }

    context.save();
    context.globalAlpha = clamp(alpha, 0, 1);
    context.translate(item.x, y);
    context.rotate(turn);
    context.scale(wide, tall);

    if ('digit' in content) {
      this.drawDigit(content.digit, item.colour, size.letter, size.halfHeight);
    } else if (content.letter && content.inside) {
      this.drawPicture(content.picture, 0, 0, size.picture);
      const middle = (content.name ? 0.155 : 0.2) * size.picture;
      this.drawText(content.letter, middle, size.letter, item.colour);
      if (content.name) this.drawText(content.name, 0.3 * size.picture, size.name, '#fff');
    } else {
      let top = -size.halfHeight;
      this.drawPicture(content.picture, 0, top + size.picture / 2, size.picture);
      top += size.picture;
      if (content.letter) {
        this.drawText(content.letter, top + size.letter * 0.52, size.letter, item.colour);
        top += size.letter * 0.95;
      }
      if (content.name) this.drawText(content.name, top + size.name * 0.65, size.name, '#fff');
    }
    context.restore();
  }

  /**
   * @param {number} digit
   * @param {string} colour
   * @param {number} fontSize
   * @param {number} halfHeight
   */
  drawDigit(digit, colour, fontSize, halfHeight) {
    this.drawText(String(digit), -halfHeight + 0.2 * this.unit, fontSize, colour);
    const starSize = 0.115 * this.unit;
    for (let i = 0; i < digit; i += 1) {
      const row = Math.floor(i / 5);
      const inRow = Math.min(5, digit - row * 5);
      const x = ((i % 5) - (inRow - 1) / 2) * starSize * 1.05;
      const y = -halfHeight + (0.46 + row * 0.12) * this.unit;
      this.drawPicture('star', x, y, starSize);
    }
  }

  /** @param {number} now */
  drawFlight(now) {
    const { flight, context, unit } = this;
    if (!flight) return;
    const t = (now - flight.bornAt) / FLIGHT;
    if (t >= 1) {
      this.flight = null;
      return;
    }
    const size = 0.34 * unit;
    context.save();
    if (this.reducedMotion) {
      context.globalAlpha = clamp(Math.min(t * 8, (1 - t) * 8), 0, 1);
      context.translate(this.width / 2, this.height * flight.height);
    } else {
      const along = flight.direction === 1 ? t : 1 - t;
      const x = -size + along * (this.width + 2 * size);
      const y = this.height * flight.height + Math.sin(t * Math.PI * 6) * 0.06 * unit;
      context.translate(x, y);
      context.rotate(flight.direction * 0.18 + Math.sin(t * Math.PI * 12) * 0.08);
    }
    this.drawPicture(flight.picture, 0, 0, size);
    context.restore();
  }

  /** @param {number} x @param {number} y @param {number} radius */
  disc(x, y, radius) {
    this.context.beginPath();
    this.context.arc(x, y, Math.max(0, radius), 0, Math.PI * 2);
    this.context.fill();
  }

  /**
   * @param {string} text
   * @param {number} y vertical middle
   * @param {number} size
   * @param {string} colour
   */
  drawText(text, y, size, colour) {
    const { context } = this;
    context.font = `800 ${size}px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.lineJoin = 'round';
    const baseline = y + size * 0.36;
    context.strokeStyle = '#fff';
    context.lineWidth = size * 0.26;
    context.strokeText(text, 0, baseline);
    context.strokeStyle = INK;
    context.lineWidth = size * 0.15;
    context.strokeText(text, 0, baseline);
    context.fillStyle = colour;
    context.fillText(text, 0, baseline);
  }

  /**
   * @param {string} name
   * @param {number} x
   * @param {number} y
   * @param {number} size
   */
  drawPicture(name, x, y, size) {
    const raster = this.raster(name, size);
    if (raster) this.context.drawImage(raster, x - size / 2, y - size / 2, size, size);
  }

  /**
   * SVG pictures are slow to draw every frame, so each is drawn once to a bitmap.
   * @param {string} name
   * @param {number} size
   */
  raster(name, size) {
    const image = this.pictures.get(name);
    if (!image) return null;
    const pixels = clamp(Math.ceil(size * this.ratio), 32, 1024);
    let entry = this.rasters.get(name);
    if (!entry || entry.pixels < pixels) {
      const canvas = document.createElement('canvas');
      canvas.width = pixels;
      canvas.height = pixels;
      canvas.getContext('2d')?.drawImage(image, 0, 0, pixels, pixels);
      entry = { canvas, pixels };
    }
    // Most recently used goes last, the oldest is dropped to save memory on phones.
    this.rasters.delete(name);
    this.rasters.set(name, entry);
    if (this.rasters.size > MAX_RASTERS) {
      const [oldest] = this.rasters.keys();
      this.rasters.delete(oldest);
    }
    return entry.canvas;
  }
}
