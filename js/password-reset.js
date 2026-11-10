import { t, message, bindMessage, bindText, bindAttribute } from './i18n/runtime.js';
import { config } from './config.js';
import { auth } from './services/index.js';
import { requireChallenge, clearWorkflow } from './services/workflow.js';
import { start, bootstrap, pending, showError } from './shared/ui.js';
import { initializePasswordControls, passwordsMatch, finishLogin, inlineCode } from './shared/auth-ui.js';
import { DataError } from './data/errors.js';

start(async () => {
  await bootstrap({ protectedPage: false });
  initializePasswordControls('new-password');
  const form = document.getElementById('reset-form');
  let context;
  try { if(config.dataMode==='http'){const operation=await auth.recoveryStatus();context={email:operation.email};if(operation.packagePrepared||operation.state==='COMPLETED'){const notice=document.createElement('p');notice.setAttribute('role','status');bindMessage(notice, message("auth.enterTheNewPasswordYouChoseEarlierTo"));form.prepend(notice);}}else{context = requireChallenge('recovery'); if (!context.recoveryToken) throw new DataError('VALIDATION', "auth.verifyTheRecoveryCodeFirst");} }
  catch (error) { showError(form, error); form.querySelector('[type="submit"]').disabled = true; return; }
  document.getElementById('confirm-password').name = 'confirmPassword';
  form.onsubmit = event => {
    event.preventDefault();
    pending(form.querySelector('[type="submit"]'), form, async () => {
      const password = document.getElementById('new-password').value;
      passwordsMatch(password, document.getElementById('confirm-password').value);
      let result = await auth.resetPassword({ recoveryToken: context.recoveryToken, email: context.email, code: context.code, newPassword: password });
      clearWorkflow();
      if(config.dataMode==='http'){if(result.status==='challenge')result=await inlineCode(auth,result,'LOGIN',form);finishLogin(result);}
      else location.href='login.html';
    });
  };
  form.querySelectorAll('input[type=password],[type=submit]').forEach(input=>{input.disabled=false;});
});
