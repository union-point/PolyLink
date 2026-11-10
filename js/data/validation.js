import { DataError } from './errors.js';
import { plainText, sanitizeHtml } from '../shared/content.js';

export function required(value, field, max = 1000) {
  const text = String(value ?? '').trim();
  if (!text || text.length > max) { const error=new DataError('VALIDATION','errors.VALIDATION',{[field]:'errors.requiredMax'}); error.messageParams={max}; throw error; }
  return text;
}
export function email(value) {
  const text = required(value, 'email', 255).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) throw new DataError('VALIDATION', 'errors.emailInvalid', { email: 'errors.emailInvalid' });
  return text;
}
// Match EnrollmentRules.universityEmail: trim, ROOT-style lowercase, exact ASCII domain.
export function universityEmail(value) {
  const address=email(value);
  if (!/^[^@\s]+@polytechnic\.am$/.test(address)) throw new DataError('VALIDATION','errors.universityEmail',{email:'errors.universityEmail'});
  return address;
}
export function password(value) {
  const text = String(value ?? '');
  if (!text || text.length > 128) throw new DataError('VALIDATION', 'errors.passwordRequired', { password: 'errors.passwordRequired' });
  if (text.length < 8 || !/[A-Z]/.test(text) || !/\d/.test(text) || !/[^\w\s]/.test(text)) throw new DataError('VALIDATION', 'errors.passwordPolicy', { password: 'errors.passwordWeak' });
  return text;
}
export function month(value, field, optional = false) {
  if (optional && !value) return null;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(value))) throw new DataError('VALIDATION', 'errors.dateInvalid', { [field]: 'errors.monthFormat' });
  return value;
}
export function validateEducation(data) {
  const record = { institution: required(data.institution, 'institution', 255), degree: required(data.degree, 'degree', 255),
    startDate: month(data.startDate, 'startDate'), endDate: month(data.endDate, 'endDate', true),
    institute: String(data.institute || ''), specialization: String(data.specialization || ''), logo: data.logo || '' };
  if (record.endDate && record.startDate > record.endDate) throw new DataError('VALIDATION', 'errors.endBeforeStart', { endDate: 'errors.checkPeriod' });
  return record;
}
export function validateCertificate(data) {
  if(Object.keys(data).some(key=>!['name','organization','issueDate','credentialUrl'].includes(key)))throw new DataError('VALIDATION','errors.invalidField');
  const url = String(data.credentialUrl || '').trim();
  if(url){let parsed;try{parsed=new URL(url);}catch{throw new DataError('VALIDATION','errors.credentialLink');}if(!['http:','https:'].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password||url.length>2048)throw new DataError('VALIDATION','errors.credentialLink');}
  const issueDate=month(data.issueDate,'issueDate',true);
  if(issueDate&&(Number(issueDate.slice(0,4))<1900||Number(issueDate.slice(0,4))>2200))throw new DataError('VALIDATION','errors.dateInvalid');
  return {name:required(data.name,'name',255),organization:required(data.organization,'organization',255),issueDate,credentialUrl:url};
}
export function richContent(value) {
  const content = sanitizeHtml(value);
  required(plainText(content), 'content', 20000);
  return content;
}
export function validateImage(file) {
  if (!(file instanceof Blob) || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
    throw new DataError('VALIDATION', 'errors.imageFormat');
  }
  return file;
}
