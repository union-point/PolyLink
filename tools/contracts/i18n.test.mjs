import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogs, t, setLanguage, getLanguage, formatMonth, formatMonthName, formatRelativeTime, formatTime, onLanguageChange } from '../../js/i18n/runtime.js';
import { settings } from '../../js/services/index.js';
import { changeLanguage, initializeAccountLanguage } from '../../js/i18n/preferences.js';
import { errorDescriptor, authMessage } from '../../js/shared/auth-messages.js';
import { DataError } from '../../js/data/errors.js';
import { required, universityEmail, validateImage } from '../../js/data/validation.js';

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

test('named interpolation, plural forms and Armenian fallback are complete', () => {
  setLanguage('en');
  assert.equal(t('auth.codeDigit', { digit: 3 }), 'Code digit 3');
  assert.equal(t('calendar.minuteAgo', { count: 1 }), '1 minute ago');
  assert.equal(t('calendar.minuteAgo', { count: 2 }), '2 minutes ago');
  const english = catalogs.en['common.save'];
  try { delete catalogs.en['common.save']; assert.equal(t('common.save'), catalogs.hy['common.save']); }
  finally { catalogs.en['common.save'] = english; setLanguage('hy'); }
});

test('Armenian calendar and relative copy survive a browser without Armenian ICU data', () => {
  const dateSupport = Intl.DateTimeFormat.supportedLocalesOf, relativeSupport = Intl.RelativeTimeFormat.supportedLocalesOf;
  try {
    Intl.DateTimeFormat.supportedLocalesOf = () => [];
    Intl.RelativeTimeFormat.supportedLocalesOf = () => [];
    setLanguage('hy');
    assert.equal(formatMonthName(8), 'սեպտեմբեր');
    assert.equal(formatMonth('2020-09'), 'սեպտ. 2020 թ.');
    assert.match(formatRelativeTime(new Date(Date.now() - 125000).toISOString()), /2 րոպե առաջ/);
  } finally { Intl.DateTimeFormat.supportedLocalesOf = dateSupport; Intl.RelativeTimeFormat.supportedLocalesOf = relativeSupport; }
});

test('errors use explicit metadata and never expose unknown backend prose', () => {
  setLanguage('en');
  assert.equal(authMessage('Չպետք է ցուցադրվի raw server text', 'NETWORK'), t('errors.NETWORK'));
  const error = new DataError('VALIDATION', 'errors.passwordPolicy', { password: 'errors.fieldRequired' });
  assert.equal(errorDescriptor(error).messageKey, 'errors.passwordPolicy');
  assert.equal(errorDescriptor(error, 'password').messageKey, 'errors.fieldRequired');
  assert.equal(errorDescriptor({ code: 'unknown', messageKey: 'untrusted.key', message: '<script>raw</script>' }).messageKey, 'common.error');
  assert.equal(errorDescriptor({messageKey:'constructor',message:'toString',code:'unexpected'}).messageKey,'common.error');
  setLanguage('hy');
});

test('local validation retains actionable domain, length and image hints in both languages', () => {
  for (const language of ['hy','en']) {
    setLanguage(language);
    assert.throws(() => universityEmail('person@example.com'), error => errorDescriptor(error).messageKey === 'errors.universityEmail');
    assert.throws(() => required('', 'title', 42), error => {
      const field = errorDescriptor(error,'title');
      return field.messageKey === 'errors.requiredMax' && t(field.messageKey,field.messageParams).includes('42');
    });
    assert.throws(() => validateImage(new Blob(['bad'],{type:'text/plain'})), error => errorDescriptor(error).messageKey === 'errors.imageFormat');
  }
  setLanguage('hy');
});

test('account preferences override the browser, failed saves retain state, and stale accounts cannot win', async () => {
  const records = new Map(), originalGet = settings.get, originalUpdate = settings.update;
  globalThis.localStorage = { getItem: key => records.get(key) ?? null, setItem: (key,value) => records.set(key,value) };
  try {
    setLanguage('en'); settings.get = async () => ({ language: 'hy' });
    await initializeAccountLanguage({ id: 'one' }); assert.equal(getLanguage(), 'hy');
    settings.update = async () => { throw new Error('network'); };
    await assert.rejects(changeLanguage('en')); assert.equal(getLanguage(), 'hy');
    assert.equal(records.get('polylink.language.account.one'), 'hy');
    settings.update = async patch => { assert.deepEqual(patch, { language:'en' }); return patch; };
    await changeLanguage('en'); assert.equal(records.get('polylink.language.account.one'), 'en');
    let finishOld;
    settings.get = () => new Promise(resolve => { finishOld = resolve; });
    const old = initializeAccountLanguage({ id: 'old' });
    settings.get = async () => ({ language:'en' });
    await initializeAccountLanguage({ id: 'new' }); finishOld({ language:'hy' }); await old;
    assert.equal(getLanguage(), 'en'); assert.equal(records.has('polylink.language.account.old'), false);
    await assert.rejects(changeLanguage('ru'));
  } finally { settings.get = originalGet; settings.update = originalUpdate; await initializeAccountLanguage(null); setLanguage('hy'); delete globalThis.localStorage; }
});
