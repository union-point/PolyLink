import hy from './hy.js';
import en from './en.js';

export const catalogs = Object.freeze({ hy, en });
export const supportedLanguages = Object.freeze(['hy', 'en']);
export const languageStorageKey = 'polylink.language';
export const normalizeLanguage = value => supportedLanguages.includes(value) ? value : 'hy';
export function readStored(key) { try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; } }
export function writeStored(key, value) { try { globalThis.localStorage?.setItem(key, value); } catch { /* In-memory language remains usable. */ } }
let language = normalizeLanguage(readStored(languageStorageKey));
const listeners = new Set();
let observer;
export const getLanguage = () => language;
export const getLocale = () => language === 'en' ? 'en-US' : 'hy-AM';
export function t(key, params = {}, locale = language) {
  const catalog = catalogs[normalizeLanguage(locale)];
  let entry = Object.hasOwn(catalog,key) ? catalog[key] : Object.hasOwn(hy,key) ? hy[key] : undefined;
  if (entry && typeof entry === 'object') { const category = locale === 'hy' && !Intl.PluralRules.supportedLocalesOf(['hy']).length ? (Math.trunc(Number(params.count)) >= 0 && Math.trunc(Number(params.count)) <= 1 ? 'one' : 'other') : new Intl.PluralRules(locale).select(Number(params.count)); entry = entry[category] ?? entry.other; }
  if (typeof entry !== 'string') return key;
  return entry.replace(/\{([a-zA-Z]\w*)\}/g, (match, name) => Object.hasOwn(params, name) ? String(params[name]) : match);
}
export function onLanguageChange(listener) { listeners.add(listener); return () => listeners.delete(listener); }
export function setLanguage(value, { persist = true } = {}) {
  const next = normalizeLanguage(value), changed = next !== language;
  language = next;
  if (persist) writeStored(languageStorageKey, language);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language;
    document.documentElement.dir = 'ltr';
    translate(document);
  }
  if (changed) for (const listener of listeners) listener(language);
}
const validDate = value => { const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; };
export function formatDateTime(value) { const date = validDate(value); if (!date) return ''; if (language === 'hy' && !Intl.DateTimeFormat.supportedLocalesOf(['hy-AM']).length) { const month=formatMonthName(date.getMonth()); return `${date.getDate()} ${month[0].toUpperCase()+month.slice(1)} ${date.getFullYear()}, ${formatTime(value)}`; } return date ? new Intl.DateTimeFormat(getLocale(), { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date) : ''; }
export function formatTime(value) { const date = validDate(value); return date ? new Intl.DateTimeFormat(getLocale(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date) : ''; }
export function formatNumber(value) { try { return new Intl.NumberFormat(getLocale()).format(typeof value === 'string' && /^\d+$/.test(value) ? BigInt(value) : value); } catch { return String(value); } }
const monthKeys = ['january','february','march','april','may','june','july','august','september','october','november','december'];
export function formatMonthName(month, width = 'long') {
  if (!Number.isInteger(month) || month < 0 || month > 11) return '';
  if (!Intl.DateTimeFormat.supportedLocalesOf([getLocale()]).length) return t(`calendar.${monthKeys[month]}${width === 'short' ? 'Short' : ''}`);
  return new Intl.DateTimeFormat(getLocale(), {month:width,timeZone:'UTC'}).format(new Date(Date.UTC(2020,month,1)));
}
export function formatMonth(value) {
  if (!value) return t('common.present');
  if (!/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(value)) return '';
  if (value.length === 4) return value;
  const [year, month] = value.split('-').map(Number);
  if (language === 'hy' && !Intl.DateTimeFormat.supportedLocalesOf(['hy-AM']).length) return `${formatMonthName(month-1,'short')} ${year} թ.`;
  const date = new Date(0); date.setUTCFullYear(year, month - 1, 1);
  return new Intl.DateTimeFormat(getLocale(), { year: 'numeric', month: 'short', timeZone: 'UTC' }).format(date);
}
export function formatRelativeTime(value) {
  const date = validDate(value); if (!date) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (!minutes) return t('common.justNow');
  const [count, unit] = minutes < 60 ? [minutes, 'minute'] : minutes < 1440 ? [Math.floor(minutes / 60), 'hour'] : [Math.floor(minutes / 1440), 'day'];
  if (!Intl.RelativeTimeFormat.supportedLocalesOf([getLocale()]).length) return t(`calendar.${unit}Ago`,{count:formatNumber(count)});
  return new Intl.RelativeTimeFormat(getLocale(), { numeric: 'always' }).format(-count, unit);
}
const formatters = { date: formatDateTime, time: formatTime, month: formatMonth, relative: formatRelativeTime, number: formatNumber };
const markerSelector = '[data-i18n],[data-i18n-format],[data-i18n-placeholder],[data-i18n-title],[data-i18n-aria-label],[data-i18n-alt],[data-i18n-data-placeholder]';
const paramsFor = element => { try { return JSON.parse(element.getAttribute('data-i18n-params') || '{}'); } catch { return {}; } };
function translateElement(element) {
  // Only explicitly authored bindings are eligible. Content/editor subtrees are opaque.
  if (element.parentElement?.closest('[data-i18n-content], [contenteditable="true"]')) return;
  const params = paramsFor(element), key = element.getAttribute('data-i18n');
  const formatter = formatters[element.getAttribute('data-i18n-format')];
  const value = formatter ? formatter(element.getAttribute('data-i18n-value')) : key ? t(key, params) : null;
  if (value !== null && !element.matches('[data-i18n-content], [contenteditable="true"]') && element.textContent !== value) element.textContent = value;
  for (const attribute of ['placeholder', 'title', 'aria-label', 'alt', 'data-placeholder']) {
    const attributeKey = element.getAttribute(`data-i18n-${attribute}`);
    if (attributeKey) { const text = t(attributeKey, params); if (element.getAttribute(attribute) !== text) element.setAttribute(attribute, text); }
  }
}
export function translate(root = document) {
  if (root.nodeType === 1 && root.matches(markerSelector)) translateElement(root);
  for (const element of root.querySelectorAll?.(markerSelector) || []) translateElement(element);
}
export function bindText(element, key, params = {}) {
  element.removeAttribute('data-i18n-format'); element.setAttribute('data-i18n', key);
  element.setAttribute('data-i18n-params', JSON.stringify(params)); translateElement(element); return element;
}
export const message = (messageKey, messageParams = {}) => ({ messageKey, messageParams });
export function clearTextBinding(element) { for (const name of ['data-i18n', 'data-i18n-format', 'data-i18n-value', 'data-i18n-params']) element.removeAttribute(name); }
export function bindMessage(element, value, attribute) {
  if (value?.messageKey) return attribute ? bindAttribute(element, attribute, value.messageKey, value.messageParams) : bindText(element, value.messageKey, value.messageParams);
  if (attribute) { element.removeAttribute(`data-i18n-${attribute}`); element.setAttribute(attribute, value ?? ''); }
  else { clearTextBinding(element); element.textContent = value ?? ''; }
  return element;
}
export function bindAttribute(element, attribute, key, params = {}) {
  if (!['placeholder', 'title', 'aria-label', 'alt', 'data-placeholder'].includes(attribute)) throw new Error('Unsupported localized attribute');
  element.setAttribute(`data-i18n-${attribute}`, key); element.setAttribute('data-i18n-params', JSON.stringify(params)); translateElement(element); return element;
}
export function bindFormat(element, format, value) {
  element.removeAttribute('data-i18n'); element.setAttribute('data-i18n-format', format);
  element.setAttribute('data-i18n-value', value ?? ''); translateElement(element); return element;
}
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export function htmlText(key, params = {}) { return `<span data-i18n="${escape(key)}" data-i18n-params="${escape(JSON.stringify(params))}">${escape(t(key, params))}</span>`; }
export function htmlFormat(format, value) { return `<span data-i18n-format="${escape(format)}" data-i18n-value="${escape(value ?? '')}">${escape(formatters[format](value))}</span>`; }
export function initializeLocalization() {
  if (typeof document === 'undefined') return;
  if (typeof location !== 'undefined' && ['help.html', 'terms.html', 'privacy.html', 'dev-tools.html'].includes(location.pathname.split('/').pop())) { setLanguage('hy', { persist: false }); return; }
  setLanguage(language, { persist: false });
  if (observer || typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') translateElement(record.target);
      else for (const node of record.addedNodes) if (node.nodeType === 1) translate(node);
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-i18n', 'data-i18n-params', 'data-i18n-value', 'data-i18n-format', 'data-i18n-placeholder', 'data-i18n-title', 'data-i18n-aria-label', 'data-i18n-alt', 'data-i18n-data-placeholder'] });
}
