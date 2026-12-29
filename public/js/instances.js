/** @typedef {import('./words.js').Lang} Lang */
/** @typedef {{ url: string, themes: string[], note: string, adminNote: string }} Instance */

/**
 * The text in the given language. When it is missing, in English or any other one.
 * @param {unknown} value
 * @param {Lang} lang
 */
export function localized(value, lang) {
  if (typeof value === 'string') return value;
  if (typeof value !== 'object' || value === null) return '';
  const texts = /** @type {Record<Lang, unknown>} */ (value);
  const text = [texts[lang], texts.en, ...Object.values(texts)].find(
    (candidate) => typeof candidate === 'string' && candidate,
  );
  return typeof text === 'string' ? text : '';
}

/** URL.canParse() is missing in older Safari. @param {unknown} value */
function parseUrl(value) {
  try {
    return typeof value === 'string' ? new URL(value) : null;
  } catch {
    return null;
  }
}

/**
 * Keeps only entries that are safe to show: an https address and at least one theme.
 * @param {unknown} raw parsed instances.json
 * @param {Lang} lang
 * @returns {Instance[]}
 */
export function readInstances(raw, lang) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    const url = parseUrl(entry?.url);
    if (url?.protocol !== 'https:' || !Array.isArray(entry.themes)) return [];
    const themes = entry.themes
      .map((/** @type {unknown} */ theme) => localized(theme, lang))
      .filter(Boolean);
    if (themes.length === 0) return [];
    return [
      {
        url: url.href,
        themes,
        note: localized(entry.note, lang),
        adminNote: localized(entry.adminNote, lang),
      },
    ];
  });
}

/**
 * A link to a new GitHub issue that is already partly filled in.
 * @param {string} url address of the "new issue" page
 * @param {string} title
 * @param {string} body
 */
export function issueLink(url, title, body) {
  return `${url}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}
