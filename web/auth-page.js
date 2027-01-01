'use strict';
const $=id=>document.getElementById(id);
let chosen='',busy=false,verifyUntil=0;
const cooldowns=new Map();
const normalize=email=>email.trim().toLowerCase();
const remaining=until=>Math.max(0,Math.ceil((until-Date.now())/1000));
const otpWait=email=>remaining(cooldowns.get(normalize(email))||0);
const duration=s=>s>=60?Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s':s+'s';
function updateButtons(){
 const wait=otpWait($('email').value),resendWait=otpWait(chosen);
 $('sendCode').textContent=wait?'Send code in '+duration(wait):'Send sign-in code';
 $('resend').textContent=resendWait?'Resend in '+duration(resendWait):'Send a new code';
 $('sendCode').disabled=busy||wait>0;
 $('resend').disabled=busy||resendWait>0;
 $('existingCode').disabled=busy;
 $('changeEmail').disabled=busy;
 $('codeForm').querySelector('button[type=submit]').disabled=busy||remaining(verifyUntil)>0;
 $('logoutForm').querySelector('button[type=submit]').disabled=busy;
 $('email').readOnly=busy;
 $('code').readOnly=busy;
}
function setCooldown(email,seconds){const key=normalize(email);cooldowns.set(key,Math.max(cooldowns.get(key)||0,Date.now()+seconds*1000));updateButtons()}
function showCode(email){chosen=normalize(email);$('emailForm').hidden=true;$('codeForm').hidden=false;$('codeEmail').textContent='Code for '+chosen;$('code').focus();updateButtons()}
function changeEmail(){$('codeForm').hidden=true;$('emailForm').hidden=false;$('code').value='';$('status').textContent='';$('email').focus();updateButtons()}
function forgetLocal(){try{localStorage.removeItem('five-profile-v1');localStorage.removeItem('five-from-spot-roadmap-v1');localStorage.removeItem('five-account-owner');sessionStorage.removeItem('five-account-return')}catch{}}
const logout=new URLSearchParams(location.search).has('logout');
if(logout){$('title').textContent='SIGN OUT.';$('intro').hidden=true;$('emailForm').hidden=true;$('logoutForm').hidden=false}
async function call(path,body){
 const r=await fetch('/api/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await r.json().catch(()=>({}));
 if(!r.ok){const error=Error(data.error||'Sign-in unavailable. Try again later.');error.status=r.status;const wait=Number(r.headers.get('Retry-After'));error.retryAfter=Number.isFinite(wait)&&wait>0?Math.min(3600,Math.ceil(wait)):60;throw error}
 return data
}
async function perform(fn){if(busy)return;busy=true;updateButtons();$('status').textContent='';try{await fn()}catch(e){$('status').textContent=e.message}finally{busy=false;updateButtons()}}
async function requestCode(email){
 try{await call('otp',{email});setCooldown(email,60);$('code').value='';showCode(email);$('status').textContent='Check your email. Enter the newest code.'}
 catch(e){if(e.status!==429)throw e;setCooldown(email,e.retryAfter);showCode(email);$('status').textContent='Please wait to request another code. If you received one, enter the latest code now.'}
}
$('emailForm').addEventListener('submit',e=>{e.preventDefault();if(otpWait($('email').value))return;const email=normalize($('email').value);void perform(()=>requestCode(email))});
$('existingCode').addEventListener('click',()=>{if(busy||!$('emailForm').reportValidity())return;showCode($('email').value);$('status').textContent='Enter the newest code for this email.'});
$('codeForm').addEventListener('submit',e=>{e.preventDefault();if(remaining(verifyUntil))return;void perform(async()=>{let result;try{result=await call('verify',{email:chosen,token:$('code').value.trim()})}catch(e){if(e.status===429){verifyUntil=Date.now()+e.retryAfter*1000;throw Error('Too many code attempts. Wait before trying again.')}throw e}try{const previous=localStorage.getItem('five-account-owner');if(previous&&previous!==result.accountKey)forgetLocal();localStorage.setItem('five-account-owner',result.accountKey)}catch{}location.assign('/?account=1')})});
$('resend').addEventListener('click',()=>{if(otpWait(chosen))return;void perform(()=>requestCode(chosen))});
$('changeEmail').addEventListener('click',changeEmail);
$('email').addEventListener('input',updateButtons);
$('logoutForm').addEventListener('submit',e=>{e.preventDefault();void perform(async()=>{await call('logout',{});forgetLocal();location.assign('/')})});
updateButtons();
if(!logout)setInterval(updateButtons,1000);
