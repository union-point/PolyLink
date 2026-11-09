import { bindText, bindAttribute, onLanguageChange } from './i18n/runtime.js';
import { requestPassword, verifyEmailChange } from './settings-security.js';
import { settings } from './services/index.js';
import { bootstrap, start, pending, notify, setTheme, dateTime } from './shared/ui.js';
import { auth } from './services/index.js';
import { passwordsMatch, inlineCode } from './shared/auth-ui.js';

start(async () => {
  const user = await bootstrap(); if (!user) return;
  window.addEventListener('pagehide',()=>document.querySelectorAll('input[type=password]').forEach(input=>{input.value='';}));
  let preferences;
  try{preferences=await settings.get();}catch(error){if(error.code!=='UNSUPPORTED')throw error;preferences=null;}
  const controls = [...document.querySelectorAll('[data-setting]')];
  function applyControl(element, value) {
    if (element.type === 'checkbox') element.checked = value;
    else element.value = element.dataset.setting === 'isProfilePublic' ? value ? 'open' : 'closed' : value;
  }
  controls.forEach(element => {
    const key = element.dataset.setting;
    if (key === 'language') return; // The shared preference coordinator owns language changes.
    if(!preferences){element.disabled=true;if(key==='twoFactorEnabled')element.checked=Boolean(user.emailFactorEnabled);bindAttribute(element,'title','settings.unavailable');return;}
    applyControl(element, preferences[key]);
    element.onchange = async () => {
      const previous = preferences[key], value = element.type === 'checkbox' ? element.checked : key === 'isProfilePublic' ? element.value === 'open' : element.value;
      element.disabled = true;
      const saved = await pending(null, element.closest('.settings-item'), async () => { const updated = key==='twoFactorEnabled' ? await settings.setEmailFactor({enabled:value,password:await requestPassword(element.closest('.settings-item'))}) : await settings.update({ [key]: value }); preferences = { ...preferences, [key]: updated[key] }; });
      element.disabled = false; applyControl(element, saved ? preferences[key] : previous);
      if (saved) { notify({messageKey:'settings.saved'});window.dispatchEvent(new Event('polylink-notifications-changed')); }
    };
  });
  const {browserNotificationsEnabled,enableBrowserNotifications}=await import('./shared/browser-notifications.js');
  const browserRow=document.createElement('div');browserRow.className='settings-item browser-notification-setting';
  const browserInfo=document.createElement('div');browserInfo.className='settings-item-info';
  const browserTitle=document.createElement('h3');browserTitle.id='browser-notifications-title';bindText(browserTitle,'settings.browserNotifications');
  const browserDescription=document.createElement('p');browserDescription.id='browser-notifications-description';browserDescription.className='settings-item-description';bindText(browserDescription,'settings.browserNotificationsDescription');
  browserInfo.append(browserTitle,browserDescription);
  const browserLabel=document.createElement('label');browserLabel.className='toggle-switch';
  const browserToggle=document.createElement('input');browserToggle.type='checkbox';browserToggle.id='browser-notifications-toggle';browserToggle.setAttribute('aria-labelledby',browserTitle.id);browserToggle.setAttribute('aria-describedby',browserDescription.id);browserToggle.checked=browserNotificationsEnabled(user.id);
  const browserSlider=document.createElement('span');browserSlider.className='toggle-slider';browserSlider.setAttribute('aria-hidden','true');browserLabel.append(browserToggle,browserSlider);browserRow.append(browserInfo,browserLabel);
  document.querySelector('[data-setting="emailEnabled"]').closest('section').append(browserRow);
  const deliveryNotice=document.createElement('p');deliveryNotice.className='settings-delivery-note';bindText(deliveryNotice,'settings.deliveryNotice');browserRow.after(deliveryNotice);
  browserToggle.onchange=async()=>{const wanted=browserToggle.checked;browserToggle.disabled=true;await pending(null,browserRow,()=>enableBrowserNotifications(user.id,wanted));browserToggle.checked=browserNotificationsEnabled(user.id);browserToggle.disabled=false;};
  const themeButtons = [...document.querySelectorAll('.theme-btn')];
  function updateThemes() {
    const classes = document.documentElement.classList;
    const theme = classes.contains('theme-auto') ? 'auto' : classes.contains('theme-dark') ? 'dark' : 'light';
    themeButtons.forEach(button => { button.classList.toggle('active', button.dataset.theme === theme); button.setAttribute('aria-pressed', String(button.dataset.theme === theme)); });
  }
  themeButtons.forEach(button => { button.onclick = () => { setTheme(button.dataset.theme); updateThemes(); }; }); updateThemes();
  document.getElementById('current-email').textContent = user.email;
  const passwordDescription = document.querySelector('#password-setting .settings-item-description');
  let passwordWasChanged = false;
  const updatePasswordDescription = () => {
    if (passwordWasChanged) bindText(passwordDescription, 'settings.passwordUpdated');
    else if (user.passwordChangedAt) bindText(passwordDescription, 'settings.passwordChangedAt', {date:dateTime(user.passwordChangedAt)});
    else bindText(passwordDescription, 'settings.passwordNotChanged');
  };
  updatePasswordDescription();
  const offLanguage = onLanguageChange(updatePasswordDescription);
  window.addEventListener('pagehide', event => { if (!event.persisted) offLanguage(); });
  function editor(kind) {
    const row = document.getElementById(`${kind}-setting`), form = document.getElementById(`${kind}-edit-form`);
    const inputs = [...form.querySelectorAll('input')];
    const close = () => { if (form.querySelector('[aria-busy="true"]')) return; form.style.display = 'none'; row.style.display = 'flex'; inputs.forEach(input => { input.value = ''; input.classList.remove('error'); input.removeAttribute('aria-invalid'); }); form.querySelector('[data-status]')?.remove(); };
    document.getElementById(`edit-${kind}-btn`).onclick = () => { row.style.display = 'none'; form.style.display = 'block'; inputs[0].focus(); };
    document.getElementById(`cancel-${kind}-btn`).onclick = close;
    return { form, close };
  }
  const emailEdit = editor('email'), passwordEdit = editor('password');
  document.getElementById('new-email').name = 'email'; document.getElementById('email-old-password').name = 'password';
  document.getElementById('new-password').name = 'password'; document.getElementById('confirm-password').name = 'confirmPassword';
  document.getElementById('save-email-btn').onclick = async event => {
    const saved = await pending(event.currentTarget, emailEdit.form, async () => {
      let updated;try{updated = await settings.changeEmail({ email: document.getElementById('new-email').value, password: document.getElementById('email-old-password').value });}finally{document.getElementById('email-old-password').value='';}
      if(updated.status==='challenge')updated=await verifyEmailChange(settings,updated,emailEdit.form);
      document.getElementById('current-email').textContent = updated.email;
    });
    if (saved) { emailEdit.close(); notify({messageKey:'settings.emailUpdated'}); }
  };
  document.getElementById('save-password-btn').onclick = async event => {
    const saved = await pending(event.currentTarget, passwordEdit.form, async () => {
      const newPassword = document.getElementById('new-password').value;
      passwordsMatch(newPassword, document.getElementById('confirm-password').value);
      let result=await settings.changePassword({ oldPassword: document.getElementById('old-password').value, newPassword });
      passwordEdit.form.querySelectorAll('input').forEach(input=>{input.value='';});
      if(result?.status==='challenge')result=await inlineCode(auth,result,'LOGIN',passwordEdit.form);
      if(result?.storageUnavailable)notify({messageKey:'settings.passwordStorageUnavailable'});
      passwordWasChanged = true; updatePasswordDescription();
    });
    if (saved) { passwordEdit.close(); notify({messageKey:'settings.passwordUpdated'}); }
  };
  document.getElementById('download-data-btn').onclick = event => pending(event.currentTarget, event.currentTarget.closest('.settings-item'), async () => {
    const data = await settings.export({password:await requestPassword(event.currentTarget.closest('.settings-item'))});
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = data instanceof Blob ? 'polylink-data.zip' : 'polylink-data.json'; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    notify({messageKey:'settings.exportReady'});
  });
  const backdrop = document.getElementById('custom-confirm-backdrop'), confirmation = document.getElementById('confirm-delete-btn'), cancellation = document.getElementById('confirm-cancel-btn');
  let lifecycle;
  let submitting = false;
  let previousFocus;
  function closeConfirmation() { if (submitting) return; backdrop.classList.add('hidden'); previousFocus?.focus(); }
  function openConfirmation(kind, button) {
    lifecycle = kind; previousFocus = button;
    bindText(document.getElementById('confirm-title'), kind === 'deleteAccount' ? 'settings.deleteAccount' : 'settings.deactivateAccount');
    bindText(document.getElementById('confirm-text'), kind === 'deleteAccount' ? 'settings.deleteConfirmation' : 'settings.deactivateConfirmation');
    document.getElementById('confirm-password-delete').value = ''; document.getElementById('confirm-error').textContent = ''; backdrop.querySelector('[data-status]')?.remove();
    bindText(confirmation, kind === 'deleteAccount' ? 'settings.delete' : 'settings.deactivate');
    backdrop.classList.remove('hidden'); backdrop.style.zIndex = '2000'; backdrop.setAttribute('role', 'dialog'); backdrop.setAttribute('aria-modal', 'true'); bindAttribute(backdrop, 'aria-label', 'settings.confirmAccountAction');
    document.getElementById('confirm-password-delete').focus();
  }
  document.querySelector('.btn-danger-outline').onclick = event => openConfirmation('deactivate', event.currentTarget);
  document.querySelector('.btn-danger').onclick = event => openConfirmation('deleteAccount', event.currentTarget);
  cancellation.onclick = closeConfirmation;
  backdrop.onkeydown = event => {
    if (event.key === 'Escape') closeConfirmation();
    if (event.key === 'Enter' && event.target.matches('input')) { event.preventDefault(); confirmation.click(); }
    if (event.key === 'Tab') { const focusable = [...backdrop.querySelectorAll('button,input')].filter(element => !element.disabled); if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1).focus(); } else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0].focus(); } }
  };
  confirmation.onclick = async () => {
    if (submitting) return;
    submitting = true; cancellation.disabled = true;
    const saved = await pending(confirmation, backdrop.querySelector('.custom-confirm'), () => settings[lifecycle]({ password: document.getElementById('confirm-password-delete').value }));
    submitting = false; cancellation.disabled = false;
    if (saved) { closeConfirmation(); location.href = 'login.html'; }
  };
});
