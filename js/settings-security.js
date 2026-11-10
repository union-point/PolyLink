import { t, bindText, bindAttribute } from './i18n/runtime.js';
import { showError } from './shared/ui.js';
import { validateAuthForm } from './shared/auth-messages.js';
// Inline sensitive-action inputs; passwords are cleared immediately after use.
export function requestPassword(container) {
  return new Promise((resolve,reject)=>{
    const form=document.createElement('form');form.className='settings-inline-form';form.noValidate=true;container.classList.add('has-inline-form');
    const label=document.createElement('label'),labelText=document.createElement('span');bindText(labelText,'settings.currentPassword');label.append(labelText);
    const input=document.createElement('input');input.type='password';input.autocomplete='current-password';input.required=true;input.className='form-input';bindAttribute(input,'placeholder','settings.currentPasswordPlaceholder');label.className='settings-inline-label';label.append(input);
    const submit=document.createElement('button');submit.type='submit';submit.className='btn-primary';bindText(submit,'settings.confirm');
    const cancel=document.createElement('button');cancel.type='button';cancel.className='btn-cancel';bindText(cancel,'settings.cancel');
    const previousFocus=document.activeElement;
    const close=()=>{input.value='';form.remove();container.classList.remove('has-inline-form');if(previousFocus?.isConnected)previousFocus.focus();};
    cancel.onclick=()=>{close();reject(Object.assign(new Error(t('settings.actionCanceled')), {messageKey:'settings.actionCanceled'}));};
    form.onsubmit=event=>{event.preventDefault();const invalid=validateAuthForm(form);if(invalid){showError(form,invalid);return;}const value=input.value;close();resolve(value);};
    const actions=document.createElement('div');actions.className='settings-inline-actions';actions.append(cancel,submit);
    form.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();cancel.click();}};
    form.append(label,actions);container.append(form);input.focus();
  });
}
export function verifyEmailChange(settings,initial,container){
  return new Promise((resolve,reject)=>{
    let challenge=initial;const form=document.createElement('form'),label=document.createElement('label'),code=document.createElement('input'),save=document.createElement('button'),resend=document.createElement('button'),cancel=document.createElement('button'),status=document.createElement('p');
    form.noValidate=true;
    code.inputMode='numeric';code.autocomplete='one-time-code';code.pattern='[0-9]{6}';code.required=true;code.maxLength=6;
    save.type='submit';bindText(save,'settings.confirm');resend.type='button';bindText(resend,'settings.resendCode');cancel.type='button';bindText(cancel,'settings.cancel');
    const labelText=document.createElement('span');label.append(labelText,code);
    const update=()=>{bindText(labelText,challenge.stage==='OLD'?'settings.oldEmailCode':'settings.newEmailCode');code.value='';code.focus();};
    status.dataset.status='';status.setAttribute('role','status');
    const busy=value=>{save.disabled=resend.disabled=cancel.disabled=value;};
    cancel.onclick=()=>{form.remove();reject(Object.assign(new Error(t('settings.actionCanceled')), {messageKey:'settings.actionCanceled'}));};
    resend.onclick=async()=>{busy(true);try{challenge=await settings.resendEmailChange({requestId:challenge.requestId});bindText(status,'settings.codeSent');}catch(error){showError(form,error);}finally{busy(false);}};
    form.onsubmit=async event=>{event.preventDefault();const invalid=validateAuthForm(form);if(invalid){showError(form,invalid);return;}busy(true);try{const result=await settings.verifyEmailChange({requestId:challenge.requestId,code:code.value});code.value='';if(result.status==='completed'){form.remove();resolve(result);}else{challenge=result;update();}}catch(error){showError(form,error);}finally{busy(false);}};
    form.append(label,save,resend,cancel,status);container.append(form);update();
  });
}
