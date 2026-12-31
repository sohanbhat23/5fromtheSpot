'use strict';
const $=id=>document.getElementById(id);
let chosen='',busy=false;
function forgetLocal(){try{localStorage.removeItem('five-profile-v1');localStorage.removeItem('five-from-spot-roadmap-v1');localStorage.removeItem('five-account-owner');sessionStorage.removeItem('five-account-return')}catch{}}
const logout=new URLSearchParams(location.search).has('logout');
if(logout){$('title').textContent='SIGN OUT.';$('intro').hidden=true;$('emailForm').hidden=true;$('logoutForm').hidden=false}
async function call(path,body){const r=await fetch('/api/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.error||'Sign-in unavailable');return data}
async function perform(fn){if(busy)return;busy=true;document.querySelectorAll('button').forEach(b=>b.disabled=true);$('status').textContent='';try{await fn()}catch(e){$('status').textContent=e.message}finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false)}}
$('emailForm').addEventListener('submit',e=>{e.preventDefault();void perform(async()=>{chosen=$('email').value.trim();await call('otp',{email:chosen});$('emailForm').hidden=true;$('codeForm').hidden=false;$('status').textContent='Check your email for a one-time code.';$('code').focus()})});
$('codeForm').addEventListener('submit',e=>{e.preventDefault();void perform(async()=>{const result=await call('verify',{email:chosen,token:$('code').value.trim()});try{const previous=localStorage.getItem('five-account-owner');if(previous&&previous!==result.accountKey)forgetLocal();localStorage.setItem('five-account-owner',result.accountKey)}catch{}location.assign('/?account=1')})});
$('resend').addEventListener('click',()=>{$('codeForm').hidden=true;$('emailForm').hidden=false;$('code').value='';$('email').focus()});
$('logoutForm').addEventListener('submit',e=>{e.preventDefault();void perform(async()=>{await call('logout',{});forgetLocal();location.assign('/')})});
