import { t, bindText } from './i18n/runtime.js';
import { auth } from './services/index.js';
import { start, initializeTheme, pending, showError } from './shared/ui.js';
import { finishLogin, inlineCode, initializePasswordControls } from './shared/auth-ui.js';
import { initializeAvatarUpload } from './shared/avatar-upload.js';
import { initializeSelects } from './shared/select.js';
import { DataError } from './data/errors.js';

start(async () => {
  initializeTheme();
  initializePasswordControls();
  const element = name => document.getElementById(name);
  const form = element('profile-info-form'), fields = element('profile-fields');
  const codeForm = element('enrollment-code'), loginForm = element('enrollment-login');
  const status = element('enrollment-status');
  function clearText(node) { node.removeAttribute('data-i18n'); node.removeAttribute('data-i18n-params'); node.textContent = ''; }
  const clearStatus = () => clearText(status);
  let refreshSelects = () => {};
  let state, challenge, resendAt = 0, dirty = false, busy = false;
  function setChallenge(value) {
    challenge = value;
    resendAt = typeof value?.resendAfter === 'string' ? Date.parse(value.resendAfter) : Date.now() + (value?.resendAfter || 0) * 1000;
  }
  const selectedRole = () => form.querySelector('[name=role]:checked').value;
  const avatar = initializeAvatarUpload();

  function step(name) {
    form.hidden = name !== 'profile';
    codeForm.hidden = name !== 'code';
    loginForm.hidden = name !== 'login';
    document.querySelectorAll('[data-step]').forEach(item => {
      if (item.dataset.step === name) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    const text = {
      profile: ['enrollment.profileTitle', null],
      code: ['enrollment.codeTitle', 'enrollment.codeDescription'],
      login: ['enrollment.loginTitle', null],
    }[name];
    bindText(element('step-title'), text[0]);
    if (text[1]) bindText(element('step-description'), text[1]); else clearText(element('step-description'));
    element('step-description').hidden = !text[1];
  }
  function roleFields() {
    const graduate = selectedRole() === 'graduate';
    for (const [selector, enabled] of [['[data-graduate]', graduate], ['[data-lecturer]', !graduate]]) {
      const group = document.querySelector(selector);
      group.hidden = !enabled;
      group.querySelectorAll('input,select').forEach(input => { input.disabled = !enabled; input.required = enabled; });
    }
  }
  function render(next) {
    state = next;
    element('enrollment-email').textContent = state.email;
    clearStatus();
    if (next.status === 'admitted') { step('login'); element('password').focus(); return; }
    for (const [key, value] of Object.entries(next.profile)) {
      if (key === 'role') {
        form.querySelectorAll('[name=role]').forEach(input => { input.checked = input.value === value; });
      } else if (element(key)) element(key).value = value ?? '';
    }
    for (const name of ['startYear', 'endYear']) {
      element(name).value = next.profile[name] ?? element(name).defaultValue;
    }
    avatar.render(next.avatar);
    roleFields(); refreshSelects(); fields.disabled = busy; dirty = false;
    setChallenge(next.challenge);
    step(challenge ? 'code' : 'profile');
  }
  try {
    const next = await auth.enrollment();
    if (next.status === 'enrollment') {
      const options = await auth.enrollmentOptions();
      for (const [field, list] of [['instituteId', options.institutes], ['specializationId', options.specializations], ['departmentId', options.departments], ['professionId', options.professions]])
        element(field).replaceChildren(bindText(new Option('', ''), 'enrollment.choose'), ...list.map(item => new Option(item.name, String(item.id))));
    }
    refreshSelects = initializeSelects(form);
    render(next);
  } catch (error) { showError(form, error); return; }

  form.addEventListener('input', event => {
    if (event.target.type === 'file') return;
    dirty = true; clearStatus();
  });
  form.querySelectorAll('[name=role]').forEach(input => input.addEventListener('change', roleFields));
  function profile() {
    const graduate = selectedRole() === 'graduate';
    const numeric = name => element(name).value ? Number(element(name).value) : null;
    if (graduate && numeric('endYear') < numeric('startYear'))
      throw Object.assign(new DataError('VALIDATION', t('enrollment.invalidYearRange'), { endYear: t('enrollment.checkYears') }), { messageKey: 'enrollment.invalidYearRange', fieldErrorKeys: { endYear: 'enrollment.checkYears' } });
    return {
      revision: state.revision, role: selectedRole(), firstName: state.profile.firstName, lastName: state.profile.lastName, instituteId: numeric('instituteId'),
      diplomaNumber: graduate ? element('diplomaNumber').value.trim() : null,
      specializationId: graduate ? numeric('specializationId') : null, startYear: graduate ? numeric('startYear') : null, endYear: graduate ? numeric('endYear') : null,
      departmentId: graduate ? null : numeric('departmentId'), professionId: graduate ? null : numeric('professionId'), biography: element('biography').value.trim(),
    };
  }
  // Keep fields stable while a save is in flight so that edits cannot be overwritten.
  async function profileAction(button, action) {
    if (busy || avatar.busy) return;
    busy = true;
    await pending(button, form, async () => {
      const data = profile();
      fields.disabled = true;
      try { await action(data); }
      finally { fields.disabled = false; roleFields(); }
    });
    busy = false;
  }
  async function save(data) {
    render(await auth.saveEnrollment(data));
    bindText(status, 'enrollment.saved');
  }
  element('save-profile').onclick = () => profileAction(element('save-profile'), save);
  form.onsubmit = event => {
    event.preventDefault();
    profileAction(element('submit-profile'), async data => {
      if (challenge && !dirty) { clearStatus(); step('code'); updateResend(); element('verification-code').focus(); return; }
      if (dirty || !state.profile.diplomaNumber && selectedRole() === 'graduate' || !state.profile.professionId && selectedRole() === 'lecturer') await save(data);
      setChallenge(await auth.submitEnrollment({ revision: state.revision }));
      clearStatus();
      element('verification-code').value = '';
      step('code'); updateResend(); element('verification-code').focus();
    });
  };
  element('edit-profile').onclick = () => {
    step('profile');
    // Returning to the profile preserves the active challenge until data actually changes.
    form.querySelector('[name=role]:checked').focus();
  };
  codeForm.onsubmit = event => {
    event.preventDefault();
    pending(codeForm.querySelector('[type=submit]'), codeForm, async () => {
      const result = await auth.verifyEmail({ challengeId: challenge.challengeId, code: element('verification-code').value });
      element('verification-code').value = ''; render(result);
    });
  };
  function updateResend() {
    const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)) || 0;
    element('resend-code').disabled = busy || seconds > 0;
    if (seconds) bindText(element('resend-countdown'), 'enrollment.resendCountdown', { seconds }); else clearText(element('resend-countdown'));
  }
  element('resend-code').onclick = async () => {
    if (busy || !challenge) return;
    busy = true;
    await pending(element('resend-code'), codeForm, async () => {
      setChallenge(await auth.resendChallenge({ challengeId: challenge.challengeId }));
      element('verification-code').value = '';
      bindText(status, 'enrollment.codeSent');
      element('verification-code').focus();
    });
    busy = false; updateResend();
  };
  updateResend();
  let timer = setInterval(updateResend, 1000);
  window.addEventListener('pagehide', () => clearInterval(timer));
  window.addEventListener('pageshow', event => { if (event.persisted) { updateResend(); timer = setInterval(updateResend, 1000); } });
  loginForm.onsubmit = event => {
    event.preventDefault();
    pending(loginForm.querySelector('[type=submit]'), loginForm, async () => {
      let result;
      try { result = await auth.login({ email: state.email, password: element('password').value }); }
      finally { element('password').value = ''; }
      if (result.status === 'challenge') result = await inlineCode(auth, result, 'LOGIN', loginForm);
      finishLogin(result);
    });
  };
  element('enrollment-logout').onclick = () => {
    if (busy || avatar.busy) return;
    // Logout must remain available even when required profile fields are incomplete.
    pending(element('enrollment-logout'), document.querySelector('footer'), async () => {
      await auth.logoutEnrollment(); location.href = 'login.html';
    });
  };
});
