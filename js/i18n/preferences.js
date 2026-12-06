import { settings } from '../services/index.js';
import { bindText, getLanguage, initializeLocalization, languageStorageKey, normalizeLanguage, onLanguageChange, readStored, setLanguage, supportedLanguages, writeStored } from './runtime.js';

const accountKey = id => `polylink.language.account.${id}`;
let accountId = null, generation = 0, preferenceRevision = 0, saving = false, listening = false;
export async function initializeAccountLanguage(user) {
  const revision = ++generation, preference = ++preferenceRevision;
  accountId = user?.id ? String(user.id) : null;
  if (!accountId) return;
  const id = accountId, cached = readStored(accountKey(id));
  if (cached) setLanguage(normalizeLanguage(cached));
  try {
    const preferences = await settings.get();
    if (revision !== generation || preference !== preferenceRevision || id !== accountId) return;
    const language = normalizeLanguage(preferences.language);
    writeStored(accountKey(id), language); setLanguage(language);
  } catch { /* Keep this account's cache or the current browser choice; do not block login. */ }
}
export async function changeLanguage(value) {
  if (!supportedLanguages.includes(value)) throw new Error('Unsupported language');
  if (saving) return false;
  if (value === getLanguage()) return true;
  const revision = generation, preference = ++preferenceRevision, id = accountId;
  saving = true; syncControls();
  try {
    if (id) {
      const result = await settings.update({ language: value });
      if (revision !== generation || preference !== preferenceRevision || id !== accountId) return false;
      if (result.language !== value) throw new Error('Language preference was not saved');
      writeStored(accountKey(id), value);
    }
    setLanguage(value); return true;
  } finally { saving = false; syncControls(); }
}
function syncControls() {
  if (typeof document === 'undefined') return;
  for (const select of document.querySelectorAll('[data-language-switcher], [data-setting="language"]')) { select.value = getLanguage(); select.disabled = saving; }
}
export function mountLanguageSwitcher() {
  initializeLocalization();
  // Excluded documents retain Armenian even when other tabs change language.
  const page = location.pathname.split('/').pop();
  if (['help.html', 'terms.html', 'privacy.html', 'dev-tools.html'].includes(page)) return;
  if (!listening) {
    listening = true; onLanguageChange(syncControls);
    window.addEventListener('storage', event => {
      if (accountId && event.key === accountKey(accountId)) { preferenceRevision++; setLanguage(normalizeLanguage(event.newValue)); }
      else if (!accountId && event.key === languageStorageKey) setLanguage(normalizeLanguage(event.newValue), { persist: false });
    });
  }
  if (!document.querySelector('link[data-language-style]')) { const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = './css/language.css'; style.dataset.languageStyle = ''; document.head.append(style); }
  const hideAuthLanguageSwitcher = ['login.html', 'register.html', 'forgot.html', 'verify-code.html', 'reset-password.html'].includes(page);
  if (!hideAuthLanguageSwitcher && !document.querySelector('.header-container, [data-language-control]')) {
    const root = document.createElement('div'); root.dataset.languageControl = ''; root.className = 'language-control';
    const select = document.createElement('select'); select.dataset.languageSwitcher = ''; select.setAttribute('aria-label', 'Language'); select.setAttribute('data-i18n-aria-label', 'common.language');
    for (const [value, label] of [['hy', 'Հայերեն'], ['en', 'English']]) { const option = document.createElement('option'); option.value = value; option.textContent = label; select.append(option); }
    const status = document.createElement('span'); status.dataset.languageStatus = ''; status.setAttribute('role', 'status');
    root.append(select, status);
    root.classList.add('language-control-auth'); document.body.prepend(root);
  }
  for (const select of document.querySelectorAll('[data-language-switcher], [data-setting="language"]')) {
    select.onchange = async () => {
      const status = select.closest('[data-language-control], .settings-item')?.querySelector('[data-language-status]');
      if (status) { status.removeAttribute('data-i18n'); status.textContent = ''; }
      try { await changeLanguage(select.value); }
      catch { if (status) bindText(status, 'common.languageSaveFailed'); }
      finally { syncControls(); }
    };
  }
  syncControls();
}
