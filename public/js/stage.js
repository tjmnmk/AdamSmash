import { TEXT_INSIDE, pick } from './words.js';

const LIFETIME = 5000;
const FADE_IN = 150;
const FADE_OUT = 700;
const GROW = 450;
const MAX_ITEMS = 8;
const FLIGHT = 10000;
const TRAIL_LIFE = 900;
const MAX_TRAIL = 400;
const SPARK_LIFE = 700;
const MAX_RASTERS = 24;
const FONT = "ui-rounded, 'Arial Rounded MT Bold', Nunito, 'Varela Round', system-ui, sans-serif";
const INK = '#2b2350';
const COLOURS = ['#ffe14d', '#ff8fab', '#7bdc4f', '#6cc9ff', '#ffb04d', '#d0a5ff'];

/**
 * What to show. Pictures may carry a letter and a name; digits show that many stars.
 * @typedef {{ picture: string, letter?: string, name?: string } | { digit: number }} Content
 */
/**
 * @typedef {object} Item
 * @property {Content} content
 * @property {string} colour
 * @property {number} x centre of the whole block
 * @property {number} y
 * @property {number} phase
 * @property {number} bornAt
 * @property {number} endsAt
 */
/** @typedef {{ x: number, y: number, depth: number, phase: number, speed: number }} Star */
/** @typedef {{ x: number, y: number, hue: number, bornAt: number }} TrailDot */
/** @typedef {{ x: number, y: number, angle: number, colour: string, bornAt: number }} Spark */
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

/** Draws everything that moves. Knows nothing about keys, languages or sounds. */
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
    this.lastFrame = 0;
    /** @type {Map<string, HTMLImageElement>} */
    this.pictures = new Map();
    /** @type {Map<string, { canvas: HTMLCanvasElement, pixels: number }>} */
    this.rasters = new Map();
    /** @type {Item[]} */
    this.items = [];
    /** @type {TrailDot[]} */
    this.trail = [];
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
   */
  async loadPictures(names) {
    await Promise.all(
      names.map(
        (name) =>
          new Promise((resolve) => {
            const image = new Image();
            image.onload = () => {
              this.pictures.set(name, image);
              resolve(undefined);
            };
            image.onerror = () => resolve(undefined);
            image.src = `assets/pictures/adamsmash/${name}.svg`;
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
  }

  /**
   * @param {Content} content
   * @param {{ x: number, y: number }} [at] a random free place when missing
   */
  show(content, at) {
    const now = performance.now();
    /** @type {Item} */
    const item = {
      content,
      colour: pick(COLOURS),
      x: 0,
      y: 0,
      phase: Math.random() * Math.PI * 2,
      bornAt: now,
      endsAt: now + LIFETIME,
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
      if (overlapX > 0 && overlapY > 0) other.endsAt = Math.min(other.endsAt, now + FADE_OUT);
    }

    const alive = this.items.filter((other) => other.endsAt - now > FADE_OUT);
    for (const old of alive.slice(0, Math.max(0, alive.length - MAX_ITEMS + 1))) {
      old.endsAt = now + FADE_OUT;
    }
    this.items.push(item);

    if (!this.reducedMotion) {
      for (let i = 0; i < 10; i += 1) {
        const angle = ((i + Math.random() * 0.5) / 10) * Math.PI * 2;
        this.sparks.push({ x: item.x, y: item.y, angle, colour: pick(COLOURS), bornAt: now });
      }
      this.sparks = this.sparks.slice(-80);
    }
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
   * Adds a piece of the colourful trail.
   * @param {{ x: number, y: number }} from
   * @param {{ x: number, y: number }} to
   * @param {number} hue
   */
  drawTrail(from, to, hue) {
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = clamp(Math.ceil(distance / (this.unit * 0.015)), 1, 40);
    const bornAt = performance.now();
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      this.trail.push({
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        hue,
        bornAt,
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
    if (content.letter && TEXT_INSIDE.has(content.picture)) {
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

    this.trail = this.trail.filter((dot) => now - dot.bornAt < TRAIL_LIFE);
    for (const dot of this.trail) {
      const left = clamp(1 - (now - dot.bornAt) / TRAIL_LIFE, 0, 1);
      context.fillStyle = `hsl(${dot.hue} 95% 70% / ${left * 0.8})`;
      this.disc(dot.x, dot.y, this.unit * 0.03 * left);
    }

    this.sparks = this.sparks.filter((spark) => now - spark.bornAt < SPARK_LIFE);
    for (const spark of this.sparks) {
      const t = clamp((now - spark.bornAt) / SPARK_LIFE, 0, 1);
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

    this.items = this.items.filter((item) => now < item.endsAt);
    for (const item of this.items) this.drawItem(item, now);
    this.drawFlight(now);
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
    const age = Math.max(0, now - item.bornAt);
    const alpha = Math.min(1, age / FADE_IN, (item.endsAt - now) / FADE_OUT);
    let scale = 1;
    let sway = 0;
    let lift = 0;
    if (!this.reducedMotion) {
      if (age < GROW) scale = Math.max(0.01, settle(age / GROW));
      sway = Math.sin(item.phase + age / 1400) * 0.05;
      lift = Math.sin(item.phase + age / 1100) * 0.008 * unit;
    }

    context.save();
    context.globalAlpha = clamp(alpha, 0, 1);
    context.translate(item.x, item.y + lift);
    context.rotate(sway);
    context.scale(scale, scale);

    const { content } = item;
    const size = this.measure(content);
    if ('digit' in content) {
      this.drawDigit(content.digit, item.colour, size.letter, size.halfHeight);
    } else if (content.letter && TEXT_INSIDE.has(content.picture)) {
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
