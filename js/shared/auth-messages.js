import { catalogs, t, message } from '../i18n/runtime.js';

export function errorDescriptor(error = {}, field) {
  const localized = field ? error.fieldErrorKeys?.[field] : null;
  const key = typeof localized === 'string' ? localized : localized?.messageKey || (!field && error.messageKey);
  const params = (typeof localized === 'object' && localized?.messageParams) || error.messageParams || {};
  if (key && catalogs.hy[key]) return message(key, params);
  const value = field ? error.fieldErrors?.[field] : error.message;
  if (typeof value === 'string' && catalogs.hy[value]) return message(value, params);
  const fallback = field ? 'errors.fieldInvalid' : catalogs.hy[`errors.${error.code}`] ? `errors.${error.code}` : 'common.error';
  return message(fallback);
}
export function authMessage(value, code, metadata = {}) {
  const descriptor = errorDescriptor({ ...metadata, message: value, code });
  return t(descriptor.messageKey, descriptor.messageParams);
}
export const isAuthPage = () => Boolean(document.querySelector('link[href$="auth.css"]'));
export function validateAuthForm(form) {
  if (form.tagName !== 'FORM') return null;
  for (const input of form.querySelectorAll('input,select,textarea')) {
    if (!input.willValidate || input.checkValidity()) continue;
    let key = 'errors.fieldInvalid', params = {};
    const validity = input.validity;
    if (validity.valueMissing) key = 'errors.fieldRequired';
    else if (validity.typeMismatch) key = 'errors.emailInvalid';
    else if (validity.patternMismatch) key = input.inputMode === 'numeric' ? 'errors.codeInvalid' : 'errors.formatInvalid';
    else if (validity.rangeUnderflow || validity.rangeOverflow || validity.badInput) { key = 'errors.numberRange'; params = { min: input.min, max: input.max }; }
    input.focus(); const field = input.name || input.id;
    return { code: 'VALIDATION', messageKey: key, messageParams: params, fieldErrors: { [field]: t(key, params) }, fieldErrorKeys: { [field]: { messageKey: key, messageParams: params } } };
  }
  return null;
}
