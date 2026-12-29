/**
 * Only in browsers based on Chromium, so TypeScript does not know it.
 * @typedef {Event & { prompt: () => Promise<unknown> }} InstallEvent
 */

/**
 * iPads pretend to be Macs, but no Mac has a touch screen.
 * @param {{ userAgent: string, maxTouchPoints: number }} browser
 */
export function isAppleMobile({ userAgent, maxTouchPoints }) {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/** Is the game running from its icon instead of in a browser? */
function isInstalled() {
  return (
    matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ||
    ('standalone' in navigator && navigator.standalone === true)
  );
}

/**
 * Shows the button only where it can do something: it either installs the game or,
 * on iPhone and iPad, where websites may not do that, opens the instructions.
 * @param {HTMLButtonElement} button
 * @param {HTMLElement} instructions
 */
export function setUpInstall(button, instructions) {
  /** @type {InstallEvent | null} */
  let offer = null;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = /** @type {InstallEvent} */ (event);
    button.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    button.hidden = true;
  });
  button.addEventListener('click', () => {
    if (!offer) {
      instructions.hidden = !instructions.hidden;
      return;
    }
    // An offer works only once. After a refusal the browser may send a new one.
    button.hidden = true;
    offer.prompt().catch(() => {});
    offer = null;
  });

  if (isAppleMobile(navigator) && !isInstalled()) button.hidden = false;
}
