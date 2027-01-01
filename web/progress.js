'use strict';
let accountState={signedIn:false,saved:null},accountChecked=false,accountSaveBusy=false,autosaveReady=false,autosavePending=false;
function profileSnapshot(){renderPlayer();return {version:1,values:Object.fromEntries(profileFields.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value])),foot,calibration:savedCalibration(),avatar:$('avatarPreview').toDataURL('image/png')}}
function progressSnapshot(){return {version:1,profile:profileSnapshot(),roadmap:{...roadmap,participant:null,matches:roadmap.matches.slice(-200),trials:roadmap.trials.slice(-1000),videos:roadmap.videos.slice(-500)}}}
function cloudEligible(){return Number($('age').value)>=13}
function accountUI(){const a=accountState; $('accountHeading').textContent=a.signedIn?'Your account':'Play as a guest';$('accountInfo').textContent=a.signedIn?'Save your player and training history across devices. Videos stay on your device.':roadmap.matches.length>=3?'Three or more matches played! Sign in if you want to keep your career and training across devices.':'Keep playing as a guest, or sign in whenever you want to save across devices.';for(const id of ['accountSave','accountSignOut'])$(id).hidden=!a.signedIn;$('accountSignIn').hidden=a.signedIn||!cloudEligible();$('accountLoad').hidden=!a.signedIn||!a.saved;$('accountDelete').hidden=!a.signedIn||!a.saved;$('accountSave').disabled=!!a.error||accountSaveBusy||!cloudEligible();$('accountAutoLabel').hidden=!a.signedIn;$('accountAutoSave').disabled=!autosaveReady||!!a.error||!cloudEligible();if(!cloudEligible()){$('accountInfo').textContent='Ages 10–12 can play as guests. Account saving is available from age 13.';$('accountAutoSave').checked=false;autosavePending=false;}if(!autosaveReady)$('accountAutoSave').checked=false;}
window.readAccount=async()=>{try{const res=await fetch('/api/account',{cache:'no-store'});accountState=await res.json();if(!res.ok)accountState.error=accountState.error||'Account unavailable';$('accountStatus').textContent=accountState.error|| (accountState.saved?'Saved '+new Date(accountState.updatedAt).toLocaleString():'');}catch{$('accountStatus').textContent='Account connection unavailable. You can still play locally.'}accountChecked=true;accountUI();return accountState.saved};
$('accountSignIn').addEventListener('click',()=>{try{sessionStorage.setItem('five-account-return',JSON.stringify(profileSnapshot()))}catch{}});
async function accountRequest(method,data,expected){const res=await fetch('/api/account',{method,headers:{'content-type':'application/json',...(expected?{'x-progress-version':expected}:{})},...(data?{body:JSON.stringify(data)}:{})});const answer=await res.json();if(!res.ok)throw Error(answer.error||'Could not save');return answer}
$('accountSave').addEventListener('click',async()=>{if(!hasProfile||accountSaveBusy||!cloudEligible())return;if(accountState.saved&&!confirm('Replace the saved account profile and history with this device’s current progress?'))return;accountSaveBusy=true;accountUI();try{const payload=progressSnapshot(),result=await accountRequest('PUT',payload,accountState.updatedAt||'new');accountState.saved=payload;accountState.updatedAt=result.updatedAt;autosaveReady=true;$('accountStatus').textContent='Profile and progress saved to your account.'}catch(e){$('accountStatus').textContent=e.message}finally{accountSaveBusy=false;accountUI()}});
function queueAccountAutosave(){if(!cloudEligible()||!$('accountAutoSave').checked||!accountState.signedIn||!autosaveReady)return;autosavePending=true;if(!accountSaveBusy)void runAccountAutosave()}
async function runAccountAutosave(){if(!cloudEligible()||accountSaveBusy||!autosavePending||!accountState.updatedAt)return;autosavePending=false;accountSaveBusy=true;accountUI();try{const payload=progressSnapshot(),result=await accountRequest('PUT',payload,accountState.updatedAt);accountState.saved=payload;accountState.updatedAt=result.updatedAt;$('accountStatus').textContent='Latest progress saved to your account.'}catch(e){autosaveReady=false;autosavePending=false;$('accountAutoSave').checked=false;$('accountStatus').textContent=e.message}finally{accountSaveBusy=false;accountUI();if(autosavePending)void runAccountAutosave()}}
function loadSavedProgress(data){if(!data||!restoreProfile(data.profile))return false;roadmap={...initialRoadmap(),...data.roadmap};if(data.profile.calibration===undefined&&$('calibrate').checked)recoverLegacyCalibration();autosaveReady=!!accountState.updatedAt;saveRoadmap();saveProfile();renderTrials();renderChallenges();renderCareer();renderAchievements();update();updateProgress();return true}
window.loadSavedProgress=loadSavedProgress;
$('accountLoad').addEventListener('click',()=>{if(confirm('Replace this device’s current profile and progress with your saved account data?'))$('accountStatus').textContent=loadSavedProgress(accountState.saved)?'Saved progress restored.':'Unable to restore saved profile.'});
$('accountDelete').addEventListener('click',async()=>{if(!confirm('Delete the account copy of your profile and progress? Local records will remain.'))return;try{await accountRequest('DELETE');autosaveReady=false;autosavePending=false;await window.readAccount();$('accountStatus').textContent='Saved account data deleted.'}catch(e){$('accountStatus').textContent=e.message}});
$('clearDeviceProgress').addEventListener('click',()=>{if(!confirm('Clear your saved profile, matches and trial records on this device? Your separately saved account copy will remain.'))return;autosaveReady=false;autosavePending=false;try{localStorage.removeItem(PROFILE_KEY);localStorage.removeItem(ROADMAP_STORAGE)}catch{}location.href=location.pathname});
function progressMetric(root,label,value,desc){const cell=document.createElement('div'),b=document.createElement('strong'),s=document.createElement('span'),p=document.createElement('small');b.textContent=value;if(typeof value==='number'||/^\d/.test(String(value)))b.classList.add('metric-number');s.textContent=label;p.textContent=desc;cell.append(b,s,p);root.append(cell)}
// Theme colors are adapted to maintain legibility, including white-shirted clubs.
function progressClubColors(club,clubs){const palette=clubs[club]||['','#14d8dc','#210c2d'],primary=palette[1],secondary=palette[2];const luminance=h=>{const v=h.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]};const mix=(h,target,amt)=>'#'+h.slice(1).match(/../g).map(x=>Math.round(parseInt(x,16)*(1-amt)+target*amt).toString(16).padStart(2,'0')).join('');const base=luminance(primary)>.83?secondary:primary;let ink=base,hero=base;for(let i=0;i<24&&(1.05/(luminance(ink)+.05))<5.5;i++)ink=mix(ink,0,.09);for(let i=0;i<24&&(luminance(hero)+.05)/(luminance('#210c2d')+.05)<5;i++)hero=mix(hero,255,.12);return {primary,secondary,ink,hero}}
const progressClubBadgeCodes={'Arsenal':3,'Aston Villa':7,'AFC Bournemouth':91,'Brentford':94,'Brighton & Hove Albion':36,'Chelsea':8,'Coventry City':9,'Crystal Palace':31,'Everton':11,'Fulham':54,'Hull City':88,'Ipswich Town':40,'Leeds United':2,'Liverpool':14,'Manchester City':43,'Manchester United':1,'Newcastle United':4,'Nottingham Forest':17,'Sunderland':56,'Tottenham Hotspur':6};
const progressClubShort={'AFC Bournemouth':'BOU','Arsenal':'ARS','Aston Villa':'AVL','Brentford':'BRE','Brighton & Hove Albion':'BHA','Chelsea':'CHE','Coventry City':'COV','Crystal Palace':'CRY','Everton':'EVE','Fulham':'FUL','Hull City':'HUL','Ipswich Town':'IPS','Leeds United':'LEE','Liverpool':'LIV','Manchester City':'MCI','Manchester United':'MUN','Newcastle United':'NEW','Nottingham Forest':'NFO','Sunderland':'SUN','Tottenham Hotspur':'TOT'};
let crestRequest=0,lastCrestClub=null;
function renderClubCrest(club,colors){
 if(club===lastCrestClub)return;lastCrestClub=club;const token=++crestRequest,canvas=$('favoriteClubCrest');canvas.width=28;
 const g=canvas.getContext('2d');g.imageSmoothingEnabled=false;
 const r=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
 r(3,2,22,17,'#f5eff5');r(5,19,18,3,'#f5eff5');r(8,22,12,3,'#f5eff5');r(12,25,4,2,'#f5eff5');r(5,4,18,14,colors.primary);r(7,18,14,3,colors.primary);r(10,21,8,3,colors.primary);r(13,24,2,1,colors.primary);r(6,9,16,8,colors.secondary);
 g.fillStyle=colors.secondary==='#ffffff'?'#210c2d':'#ffffff';g.font='bold 7px monospace';g.textAlign='center';g.fillText(progressClubShort[club]||'5',14,15);
 const code=progressClubBadgeCodes[club];if(!code)return;
 const img=new Image();img.onload=()=>{if(token!==crestRequest||!img.naturalWidth||!img.naturalHeight)return;canvas.width=28;g.imageSmoothingEnabled=true;const scale=Math.min(26/img.naturalWidth,26/img.naturalHeight),w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));g.drawImage(img,Math.floor((28-w)/2),Math.floor((28-h)/2),w,h)};
 img.src='https://resources.premierleague.com/premierleague25/badges/'+code+'.svg';
}
function renderProgressIdentity(){const club=$('favoriteClub').value,colors=progressClubColors(club,STADIUMS),root=$('progressPage');for(const [key,value] of Object.entries(colors))root.style.setProperty('--progress-'+key,value);drawKit($('progressAvatar'));$('progressName').textContent=profileName();$('progressNumber').textContent=String(kitNumber()).padStart(2,'0');$('progressProfileDetails').textContent=$('level').selectedOptions[0].textContent+' · '+(foot==='both'?'Two-footed':foot[0].toUpperCase()+foot.slice(1)+' foot');renderClubCrest(club,colors)}
// The same custom sprite is used for all three silent animated instruction scenes.
function filmAnimationState(t){
 const p=((t%4.8)+4.8)%4.8,clamp01=n=>Math.max(0,Math.min(1,n));
 const run=clamp01((p-.45)/1.1),flight=clamp01((p-1.68)/.94),review=clamp01((p-2.15)/1.1);
 const stride=p>.45&&p<1.55?Math.round(Math.sin(run*6*Math.PI)*3):0;
 const kick=p>=1.55&&p<1.94?Math.sin((p-1.55)/.39*Math.PI):0;
 const jump=p>=3.16&&p<3.76?Math.round(Math.sin((p-3.16)/.6*Math.PI)*11):0;
 return {p,run,flight,review,stride,kick,jump,record:Math.floor(p*2)%2===0}
}
let filmAnimationFrame=0;
function renderFilmScenes(){
 if(filmAnimationFrame)cancelAnimationFrame(filmAnimationFrame);filmAnimationFrame=0;
 const sprite=document.createElement('canvas');sprite.width=96;sprite.height=124;drawKit(sprite);
 const ink='#291338',accent='#13d6d9',grass='#36845a',light='#e6dce8';
 const canvases=[0,1,2].map(i=>$('filmScene'+i)),contexts=canvases.map(c=>c.getContext('2d'));
 function draw(time){
  const a=filmAnimationState(time);
  for(let i=0;i<3;i++){
   const g=contexts[i];g.imageSmoothingEnabled=false;const r=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
   r(0,0,240,112,light);r(0,78,240,34,grass);for(let x=0;x<240;x+=40)r(x,78,20,34,'#3b8d60');r(0,104,240,2,'#f6eee9');r(0,109,240,3,ink);
   const goal=(x,y,w,h)=>{r(x,y,w,h,'#c6b6cc');for(let q=x+5;q<x+w;q+=8)r(q,y,1,h,'#a18ba9');for(let q=y+5;q<y+h;q+=7)r(x,q,w,1,'#a18ba9');r(x,y,w,3,ink);r(x,y,3,h,ink);r(x+w-3,y,3,h,ink);r(x,y+h-3,w,3,ink)};
   const ball=(x,y)=>{x=Math.round(x);y=Math.round(y);r(x,y,8,8,ink);r(x+2,y+1,4,6,'#fff8f1');r(x+1,y+2,6,4,'#fff8f1');r(x+3,y+3,2,2,ink)};
   const path=(x,y,tx,ty,u)=>[Math.round(x+(tx-x)*u),Math.round(y+(ty-y)*u-23*Math.sin(Math.PI*u))];
   const player=(x,y,step,kick,hop)=>{
    x=Math.round(x);y=Math.round(y-hop-Math.abs(step)*.35);g.drawImage(sprite,0,0,96,99,x,y,66,68);
    // Independent sprite leg crops preserve each player's actual boots and kit.
    g.drawImage(sprite,20,99,28,23,x+14,y+68+Math.max(0,step),19,16);
    g.save();g.translate(x+37,y+68+Math.max(0,-step));g.rotate(-kick*1.2);g.drawImage(sprite,48,99,31,23,-4,0,21,16);g.restore();
   };
   if(i===0){
    goal(171,44,54,37);player(68+19*a.run,11,a.stride,a.kick,0);
    const [x,y]=path(150,88,198,57,a.flight);ball(x,y);
    r(19,49,36,23,ink);r(23,52,25,16,'#5d4868');r(26,54,9,9,accent);r(56,53,10,15,ink);r(31,73,8,5,ink);
    for(let n=0;n<18;n++){r(32-n,77+n,2,2,ink);r(36+n,77+n,2,2,ink)}
    r(18,23,10,10,a.record?'#d71920':'#ad9caf');r(32,25,20,3,ink);r(32,31,12,2,ink);
   }else if(i===1){
    goal(174,37,55,44);player(3+9*a.run,13,a.stride,a.kick,0);
    for(let k=0;k<=Math.floor(a.flight*8);k++){const [x,y]=path(77,87,194,48,k/8);r(x+2,y+2,3,3,accent)}
    const [x,y]=path(77,87,194,48,a.flight);ball(x,y);
    for(const [dx,dy,sx,sy] of [[-4,-4,1,1],[12,-4,-1,1],[-4,12,1,-1],[12,12,-1,-1]]){r(x+dx+(sx<0?-3:0),y+dy,4,1,ink);r(x+dx,y+dy+(sy<0?-3:0),1,4,ink)}
   }else{
    goal(107,18,112,63);r(180,22,35,17,a.review===1?accent:'#9fc5c7');ball(196,26);
    player(14,12,0,0,a.jump);r(111,91,103,4,'#f2eee9');if(a.review>0)r(111,91,103*a.review,4,accent);
    if(a.review===1){r(85,7,10,10,ink);r(87,12,2,3,accent);r(89,14,2,2,accent);r(91,10,2,5,accent);if(a.jump>0){r(11,11,3,3,accent);r(76,15,3,3,accent);r(43,1,3,3,accent)}}
   }
  }
 }
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');draw(reduced.matches?4:0);
 if(reduced.matches)return;
 let start=null,last=-Infinity;
 function animate(now){
  if(view!=='study'||$('studyPage').hidden||reduced.matches){filmAnimationFrame=0;if(reduced.matches)draw(4);return}
  if(start===null)start=now;
  if(now-last>=80){draw((now-start)/1000);last=now}
  filmAnimationFrame=requestAnimationFrame(animate)
 }
 filmAnimationFrame=requestAnimationFrame(animate);
}
for(const club of Object.keys(STADIUMS).filter(n=>n!=='Leicester City').sort((a,b)=>a.localeCompare(b))){const opt=document.createElement('option');opt.value=club;opt.textContent=club;$('favoriteClub').append(opt)}
$('favoriteClub').addEventListener('change',()=>{renderProgressIdentity();saveProfile()});

function updateProgress(){accountUI();renderProgressIdentity();const c=careerSummary(roadmap.matches);$('progressGoalTotal').textContent=c.goals;$('progressDuelTotal').textContent=c.total+' duels played';const root=$('progressCareer');root.replaceChildren();progressMetric(root,'Matches',c.total,'Completed five-kick duels');progressMetric(root,'Wins',c.wins,'More goals than your opponent');progressMetric(root,'Goal rate',c.attempts?pct(c.goals/c.attempts):'—','Your simulated goals per kick');progressMetric(root,'Biggest upset',c.upset?.opponent||'—','Lowest starting win chance');const videos=roadmap.videos||[],manual=roadmap.trials.filter(t=>t.source!=='video'),summary=$('trainingSummary');summary.replaceChildren();const onTarget=videos.filter(v=>['goal','save'].includes(v.outcome)).length,speeds=videos.filter(v=>Number.isFinite(v.speed));progressMetric(summary,'Analyzed kicks',videos.length,'Confirmed video records');progressMetric(summary,'On target',videos.length?pct(onTarget/videos.length):'—','Goals and saved shots divided by uploaded kicks');progressMetric(summary,'Mean flight speed',speeds.length?Math.round(speeds.reduce((a,v)=>a+v.speed,0)/speeds.length)+' km/h':'—','Only clips with measured distance and timing');const zones=videos.filter(v=>v.zone).reduce((a,v)=>(a[v.zone]=(a[v.zone]||0)+1,a),{});const favourite=Object.entries(zones).sort((a,b)=>b[1]-a[1])[0];progressMetric(summary,'Most scored zone',favourite?favourite[0]:'—','Most frequent marked goal placement');
const grouped=new Map();for(const v of videos){const key=v.date+' · '+v.type;const a=grouped.get(key)||[0,0];a[0]++;a[1]+=v.outcome==='goal'?1:0;grouped.set(key,a)}for(const v of manual){const key=v.date+' · free-kick';const a=grouped.get(key)||[0,0],n=trialCounts(v);a[0]+=n.attempts;a[1]+=n.goals;grouped.set(key,a)}const chart=$('trainingChart');chart.replaceChildren();const h=document.createElement('h4');h.textContent='Goal conversion by session day';chart.append(h);for(const [key,[n,g]] of [...grouped].sort(([a],[b])=>a.localeCompare(b)).slice(-12)){const row=document.createElement('div');row.className='training-row';const label=document.createElement('span'),bar=document.createElement('i'),fill=document.createElement('b'),value=document.createElement('span');label.textContent=key;fill.style.width=(100*g/n)+'%';bar.append(fill);value.textContent=g+'/'+n+' · '+pct(g/n);row.append(label,bar,value);chart.append(row)}if(!grouped.size){const note=document.createElement('p');note.textContent='Record some real kicks to see how your goal rate changes.';chart.append(note)}
tableFrom($('videoLog'),['Date','Drill','Result','Placement','Speed'],[...videos].reverse().map(v=>[v.date,v.type,v.outcome,v.zone||'—',v.speed==null?'—':Math.round(v.speed)+' km/h']),'Your analyzed clips will appear here.');$('clearVideoLog').disabled=!videos.length;accountUI();const nav=document.querySelector('[data-view="progress"]');nav.classList.toggle('progress-nudge',roadmap.matches.length>=3&&!accountState.signedIn);}
$('clearVideoLog').addEventListener('click',()=>{if(confirm('Delete analyzed video records on this device?')){roadmap.videos=[];roadmap.trials=roadmap.trials.filter(t=>t.source!=='video');trialCalibration=null;$('calibrate').checked=false;saveRoadmap();saveProfile();renderTrials();update()}});
document.querySelector('[data-view="progress"]').addEventListener('click',()=>{updateProgress();if(!accountChecked)window.readAccount()});
const plainTips={winPct:'Chance of winning the five-kick duel from the current score.',win:'Chance of scoring more goals than your opponent.',quickWin:'Chance of winning this five-kick matchup.',leagueWin:'Chance of beating a randomly selected eligible league player in five kicks.',opBase:'Estimated chance of scoring one free kick at the reference setup.',baseRate:'Estimated goal chance for one free kick before your setup adjustments.',yourShot:'Estimated chance that your next shot scores.',rivalShot:'Estimated chance the opponent’s next shot scores.',difficultyOdds:'Your estimated chance of winning this matchup.'};
for(const [id,desc] of Object.entries(plainTips)){const e=$(id);if(!e)continue;e.title=desc;const parent=e.parentElement;if(parent&&!parent.querySelector('.plain-tip')){const mark=document.createElement('span');mark.className='plain-tip';mark.textContent='ⓘ';mark.title=desc;mark.tabIndex=0;mark.setAttribute('aria-label',desc);parent.append(mark);mark.addEventListener('click',()=>{const old=parent.querySelector('.plain-tip-detail');if(old){old.remove();return}const d=document.createElement('small');d.className='plain-tip-detail';d.textContent=desc;parent.append(d)})}}
updateProgress();
// Personal backup for moving between browsers/hosts. A backup contains private profile details,
// never credentials; importing replaces only local data after explicit confirmation.
if($('exportProgress'))$('exportProgress').addEventListener('click',()=>{
 if(!hasProfile)return;const blob=new Blob([JSON.stringify(progressSnapshot(),null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='five-from-the-spot-personal-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
});
if($('importProgress'))$('importProgress').addEventListener('change',async()=>{
 const file=$('importProgress').files[0];$('importProgress').value='';if(!file)return;
 try{
 if(file.size>850000)throw Error('Backup is too large.');
 const parsed=JSON.parse(await file.text()),data=parsed.saved||parsed;
 const verified=window.validateProgressBackup(data);if(!verified)throw Error('Backup format is invalid.');
 if(!confirm('Replace only the profile and history on this device with this backup? Your account copy will remain unchanged until you save.'))return;
 autosaveReady=false;autosavePending=false;$('accountAutoSave').checked=false;
 if(!loadSavedProgress(verified))throw Error('Backup could not be restored.');autosaveReady=false;accountUI();
 $('accountStatus').textContent='Backup restored on this device. Save to your account when ready.';
 }catch(e){$('accountStatus').textContent=e.message}
});
