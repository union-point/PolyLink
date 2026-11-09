import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogs, t, setLanguage, getLanguage, formatMonth, formatTime, onLanguageChange } from '../../js/i18n/runtime.js';

test('catalogs have identical keys, plural forms and interpolation parameters', () => {
  assert.deepEqual(Object.keys(catalogs.en).sort(), Object.keys(catalogs.hy).sort());
  for (const [key, armenian] of Object.entries(catalogs.hy)) {
    const english = catalogs.en[key];
    assert.equal(typeof english, typeof armenian, key);
    const parameters = value => [...JSON.stringify(value).matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
    assert.deepEqual(parameters(english), parameters(armenian), key);
    assert(!JSON.stringify(english).match(/[\u0531-\u0587]/u), `${key}: unexpected Armenian in English copy`);
  }
});
test('language changes work without browser storage and notify subscribers once', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
  let calls = 0; const off = onLanguageChange(() => calls++);
  setLanguage('en'); assert.equal(t('common.save'), 'Save');
  setLanguage('en'); assert.equal(calls, 1);
  setLanguage('ru'); assert.equal(getLanguage(), 'hy');
  off(); delete globalThis.localStorage;
});
test('month-only values retain the requested month regardless of timezone', () => {
  setLanguage('en'); assert.match(formatMonth('2026-01'), /Jan.*2026/);
  assert.equal(formatMonth('2026'), '2026'); assert.equal(formatMonth('2026-13'), '');
  assert.equal(formatTime('not-a-date'), '');
  setLanguage('hy');
});
