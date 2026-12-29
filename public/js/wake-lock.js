/** Keeps the screen of a phone on. Browsers that cannot do it are left alone. */
export class ScreenLight {
  constructor() {
    this.wanted = false;
    /** @type {WakeLockSentinel | null} */
    this.lock = null;
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener('visibilitychange', () => this.update());
  }

  keepOn() {
    this.wanted = true;
    this.update();
  }

  letGo() {
    this.wanted = false;
    this.lock?.release().catch(() => {});
    this.lock = null;
  }

  async update() {
    if (!this.wanted || document.hidden || !('wakeLock' in navigator)) return;
    if (this.lock && !this.lock.released) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (this.wanted) this.lock = lock;
      else await lock.release();
    } catch {
      // For example a low battery; the game works without it.
    }
  }
}
