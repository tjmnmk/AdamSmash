/**
 * Only in browsers based on Chromium, so TypeScript does not know it.
 * @typedef {Event & { prompt: () => Promise<unknown> }} InstallEvent
 */

/**
 * Some browsers can install the game, but only from their own menu.
 * @param {{ userAgent: string, maxTouchPoints: number }} browser
 * @returns {string | null} which text explains it
 */
export function installHelp({ userAgent, maxTouchPoints }) {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'installHelpApple';
  // iPads pretend to be Macs, but no Mac has a touch screen.
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return 'installHelpApple';
  if (/Android.*Firefox\//.test(userAgent)) return 'installHelpFirefox';
  if (/Firefox\//.test(userAgent)) return 'installHelpFirefoxDesktop';
  return null;
}

/** Is the game running from its icon instead of in a browser? */
function isInstalled() {
  return (
    !matchMedia('(display-mode: browser)').matches ||
    ('standalone' in navigator && navigator.standalone === true)
  );
}

/**
 * Shows the button only where it can do something: it either installs the game or
 * opens the instructions. Call it before the texts are filled in.
 * @param {HTMLButtonElement} button
 * @param {HTMLDialogElement} instructions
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
      instructions.showModal();
      return;
    }
    // An offer works only once. After a refusal the browser may send a new one.
    button.hidden = true;
    offer.prompt().catch(() => {});
    offer = null;
  });

  instructions.querySelector('button')?.addEventListener('click', () => instructions.close());

  const help = installHelp(navigator);
  if (help && !isInstalled()) {
    instructions.querySelector('p')?.setAttribute('data-i18n', help);
    button.hidden = false;
  }
}
