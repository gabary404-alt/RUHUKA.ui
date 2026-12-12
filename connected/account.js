(function(){
'use strict';
const $=id=>document.getElementById(id),config=window.RUHUKA_CONFIG;let access=null,working=false;const say=t=>{$('account-status').textContent=t};
const studentStart=new URLSearchParams(location.search).get('student')==='1';
const fragment=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'',location.pathname); // Remove credentials before any request.
if (!config?.url || !config?.key) {
  for (const id of ['student-code-panel', 'request-panel', 'password-panel']) $(id).hidden = true;
  say('Account setup is unavailable here. If you are using a preview, use a dedicated test workspace. If you are on the school website, reload or contact the administrator.');
  return;
}
if (config.testWorkspace) $('test-workspace-banner').hidden = false;
async function auth(path,body,token){const r=await fetch(config.url+'/auth/v1/'+path,{method:body===undefined?'GET':'POST',signal:typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?AbortSignal.timeout(20000):undefined,headers:{apikey:config.key,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data={}}return {ok:r.ok,status:r.status,data};}
async function initialise() {
  const invalidLink = 'This setup or reset link is invalid or expired. Request a new link or contact the school.';
  try {
    if (fragment.has('error') || fragment.has('error_description')) {
      say(invalidLink);
      return;
    }
    const type = fragment.get('type');
    const tokenHash = fragment.get('token_hash');
    let value = fragment.get('access_token');
    if (!tokenHash && !value) { if(fragment.toString())say(invalidLink); return; }
    if (!['recovery', 'invite'].includes(type) || (tokenHash && value)) {
      say('Use a fresh school invitation or password-reset link.');
      return;
    }
    if (tokenHash) {
      if (!/^[a-z0-9_-]{16,200}$/i.test(tokenHash)) throw Error();
      const verified = await auth('verify', { token_hash: tokenHash, type });
      if (!verified.ok || !verified.data.access_token) throw Error();
      value = verified.data.access_token;
    }
    const identity = await auth('user', undefined, value);
    if (!identity.ok || typeof identity.data.email !== 'string') throw Error();
    access = value;
    $('student-code-panel').hidden = true;
    $('request-panel').hidden = true;
    $('password-panel').hidden = false;
    $('verified-account').textContent = 'Account: ' + identity.data.email;
    say('Choose your own password. Staff and administrators cannot see it.');
    $('new-password').focus();
  } catch {
    say(invalidLink);
  } finally {
    for (const field of ['token_hash', 'access_token', 'refresh_token']) fragment.delete(field);
  }
}
function selectAccount(student){
 $('student-code-panel').hidden=!student;
 $('request-panel').hidden=student||config.emailRecoveryEnabled!==true;
 $('staff-choice').setAttribute?.('aria-pressed',String(!student));
 $('student-choice').setAttribute?.('aria-pressed',String(student));
 if(student)say('Enter your student ID and the code from your school.');
 else say(config.emailRecoveryEnabled===true?'Enter your staff email to reset your password.':'Staff can use their invitation link or ask the school administrator for help.');
}
$('staff-choice').onclick=()=>{if(!working){clearUnfinishedCredentials();selectAccount(false);}};
$('student-choice').onclick=()=>{if(!working)selectAccount(true);};
if(!fragment.toString()){
 $('account-options').hidden=false;
 selectAccount(studentStart);
}else{
 $('student-code-panel').hidden=$('request-panel').hidden=true;
 say('Checking your link…');
}
$('recovery-send').disabled=config.emailRecoveryEnabled!==true;
$('recovery-request').onsubmit=async e=>{e.preventDefault();if(config.emailRecoveryEnabled!==true){say('Email recovery is not enabled yet. Contact the school administrator.');return;}if(working)return;working=true;$('recovery-send').disabled=true;try{const redirect=new URL('account.html',config.testWorkspace?'https://ruhukaui-git-codex-ldk-handover-izere-osees-projects.vercel.app/connected/':location.href);const r=await auth('recover?redirect_to='+encodeURIComponent(redirect.href),{email:$('recovery-email').value.trim()});if(r.status===429)say('Too many requests. Wait before requesting another link.');else if(!r.ok)say('The email request could not be completed. Try again later or contact the administrator.');else say('If this email has an account and delivery is configured, a reset link will arrive. Check your inbox and spam folder.');}catch{say('The request could not be confirmed. Check your inbox before trying again.');}finally{working=false;$('recovery-send').disabled=false;}};
$('password-form').onsubmit=async e=>{e.preventDefault();if(working||!access)return;const password=$('new-password').value;if(password.length<12||password.length>128){say('Use 12–128 characters.');return;}if(password!==$('repeat-password').value){say('The two passwords do not match.');return;}working=true;$('password-save').disabled=true;try{const r=await fetch(config.url+'/auth/v1/user',{method:'PUT',signal:typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?AbortSignal.timeout(20000):undefined,headers:{apikey:config.key,Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({password})});if(!r.ok){say(r.status===401?'This link has expired. Request a new one.':'The password could not be saved. Choose a stronger password or request a new link.');return;}const savedAccess = access;
access = null;
$('password-panel').hidden = true;
$('return-login').className='button primary';
$('return-student').className='button primary';
const logout = await auth('logout?scope=global', {}, savedAccess).catch(() => null);
say(logout?.ok ? 'Password saved. Sign in with your new password.' : 'Password saved. Sign in with your new password. Other-session sign-out could not be confirmed.');}catch{say('The result could not be confirmed. Try signing in with your new password before requesting another link.');}finally{working=false;$('new-password').value='';$('repeat-password').value='';$('password-save').disabled=false;}};
$('student-code-form').onsubmit=async e=>{e.preventDefault();if(working)return;const password=$('code-password').value;if(password.length<12||password.length>128||password!==$('code-repeat').value){say('Use 12–128 characters and make both passwords match.');return;}working=true;$('code-save').disabled=true;try{const r=await fetch(config.url+'/functions/v1/student-access',{method:'POST',signal:typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?AbortSignal.timeout(45000):undefined,headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify({action:'redeem',student_id:$('code-student').value.trim(),code:$('school-code').value,password})});const data=await r.json();say(data.message||'The result could not be confirmed. Try signing in before asking for another code.');if(r.ok){$('student-code-form').hidden=true;$('account-options').hidden=true;$('return-login').hidden=true;$('return-student').className='button primary';}}catch{say('The result could not be confirmed. Try signing in with your student ID and new password before asking the school for a fresh code.');}finally{working=false;$('school-code').value='';$('code-password').value='';$('code-repeat').value='';$('code-save').disabled=false;}};
// Do not leave unfinished credentials in a hidden or restored shared-device page.
function clearUnfinishedCredentials(){let changed=false;for(const id of ['school-code','code-password','code-repeat','new-password','repeat-password']){const field=$(id);if(field?.value){field.value='';changed=true;}}if(changed&&!working)say('For privacy, unfinished passwords and school codes were cleared when you left this page. Enter them again to continue.');}
document.addEventListener?.('visibilitychange',()=>{if(document.hidden)clearUnfinishedCredentials();});
window.addEventListener?.('pagehide',clearUnfinishedCredentials);
window.addEventListener?.('pageshow',event=>{if(event.persisted)clearUnfinishedCredentials();});
window.addEventListener?.('hashchange',()=>{if(location.hash)location.reload();});
initialise();
})();
