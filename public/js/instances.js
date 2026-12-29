/** @typedef {import('./words.js').Lang} Lang */
/** @typedef {string | Partial<Record<Lang, string>>} Localized */
/** @typedef {{ url: string, themes: string[], note: string, adminNote: string }} Instance */

/**
 * The text in the given language, or in the other one when it is missing.
 * @param {unknown} value
 * @param {Lang} lang
 */
export function localized(value, lang) {
  if (typeof value === 'string') return value;
  if (typeof value !== 'object' || value === null) return '';
  const texts = /** @type {Partial<Record<Lang, unknown>>} */ (value);
  const text = texts[lang] || texts.cs || texts.en;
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
 * @param {string} address
 * @param {string} subject
 * @param {string} body
 */
export function mailLink(address, subject, body) {
  const text = body.replace(/\r?\n/g, '\r\n');
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}
