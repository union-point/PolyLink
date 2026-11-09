import { catalogs, htmlText } from '../i18n/runtime.js';
import { escapeHtml as e } from '../shared/content.js';

// Only built-in stable codes own translated labels. Administrator-defined codes
// retain their supplied names; display text never becomes a translation key.
export function postReferenceKey(kind, code) {
  const key = `posts.${kind}.${code}`;
  return Object.hasOwn(catalogs.hy, key) ? key : null;
}
export function postReferenceHtml(kind, code, name) {
  const key = postReferenceKey(kind, code);
  return key ? htmlText(key) : e(name || '');
}
export function postOptionHtml(kind, item) {
  const key = postReferenceKey(kind, item.code);
  return `<option value="${e(item.code)}"${key ? ` data-i18n="${key}"` : ''}>${e(item.name)}</option>`;
}
