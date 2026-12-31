// Lightweight landing screen. The statistical datasets are fetched only on entry.
(()=>{
 const el=id=>document.getElementById(id),key='five-profile-v1';
 let saved=null, loading=null;
 try{saved=JSON.parse(localStorage.getItem(key)||'null')}catch{}
 function showSaved(){
  const ok=saved?.version===1&&typeof saved.values?.displayName==='string'&&typeof saved.avatar==='string'&&saved.avatar.startsWith('data:image/png;base64,')&&saved.avatar.length<90000;
  el('returningPlayer').hidden=!ok;el('startGame').hidden=!!ok;
  if(ok){el('returningAvatar').src=saved.avatar;el('returningName').textContent=saved.values.displayName}
 }
 showSaved();
 el('friendInvite').hidden=!location.hash.startsWith('#challenge=');
 const files=['roster','positions','fpl-snapshot','shooting-data','shooting-history','trained-shooting','free-kick-data','recent-free-kicks','international-free-kicks','stadiums','penalty-directions','statsbomb-free-kicks','ball-flight','legends','app','study-challenges','share-results','experience','backup-validator','progress','video-trials','research'];
 function load(){
  if(!loading)loading=Promise.all(files.map(name=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.async=false;script.src='/'+name+'.js';script.onload=resolve;script.onerror=()=>reject(Error(name));document.body.append(script)})));
  return loading;
 }
 async function enter(mode){
  window.dispatchEvent(new Event('five:enter')); el('loadStatus').textContent='Loading your pitch…';
  for(const id of ['startGame','continueGame','editSaved','resetSaved'])el(id).disabled=true;
  try{await load();window.startArcade(mode,saved);el('loadStatus').textContent=''}
  catch(e){el('loadStatus').textContent='Could not load the game. Refresh to retry.';console.error(e)}
  finally{for(const id of ['startGame','continueGame','editSaved','resetSaved'])el(id).disabled=false}
 }
 el('startGame').addEventListener('click',()=>enter('new'));
 el('continueGame').addEventListener('click',()=>enter('continue'));
 el('editSaved').addEventListener('click',()=>enter('edit'));
 el('resetSaved').addEventListener('click',()=>{if(confirm('Forget your saved profile on this device?')){try{localStorage.removeItem(key)}catch{}saved=null;showSaved()}});
 if(new URLSearchParams(location.search).has('account')){let transient=null;try{transient=JSON.parse(sessionStorage.getItem('five-account-return')||'null');sessionStorage.removeItem('five-account-return')}catch{};load().then(async()=>{const remote=await window.readAccount();const chosen=transient||saved||remote?.profile;if(chosen){window.startArcade('continue',chosen);if(!transient&&!saved&&remote)window.loadSavedProgress(remote);if(hasProfile)showView('progress')}else window.startArcade('new',null)}).catch(()=>{el('loadStatus').textContent='Could not restore your session.'})}
 if(location.hash.startsWith('#result='))load().catch(()=>{el('loadStatus').textContent='Could not load shared result.'});
})();
