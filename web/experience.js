'use strict';
const PROFILE_KEY='five-profile-v1', PREF_KEY='five-settings-v1';
const profileFields=['displayName','age','height','weight','level','practice','strength','technique','bio','calibrate','goals','attempts','avatarGender','hairStyle','hairColor','skinColor','jerseyType','jerseyPattern','jerseyColor','jerseyNumber','bootColor','faceShape','facialHair','favoriteClub'];
function readLocal(key,fallback){try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}}
function writeLocal(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
function savedCalibration(){return currentTrialCalibration()?'reference-v1':null}
function saveProfile(){
 if(!$('rememberProfile').checked){try{localStorage.removeItem(PROFILE_KEY)}catch{}return}
 renderPlayer();
 const values=Object.fromEntries(profileFields.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value]));
 if(!writeLocal(PROFILE_KEY,{version:1,values,foot,calibration:savedCalibration(),avatar:$('avatarPreview').toDataURL('image/png')}))$('profileStatus').textContent='Profile complete; browser storage unavailable.';
}
function restoreProfile(saved){
 if(saved?.version!==1||!saved.values||!['left','right','both'].includes(saved.foot))return false;
 const old=Object.fromEntries(profileFields.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value]));
 function apply(values){for(const id of profileFields){const e=$(id),v=id==='favoriteClub'?(values[id]||''):id==='jerseyPattern'?(values[id]||'plain'):values[id];if(e.type==='checkbox')e.checked=v===true;else if(id==='hairStyle')syncHairChoices($('avatarGender').value,v);else if(typeof v==='string'&&v.length<=120)e.value=v}}
 apply(saved.values);
 const ok=customTabs.every(validateProfileStep)&&validName($('displayName').value)&&$('displayName').value.trim();
 if(!ok){apply(old);return false}
 foot=saved.foot;trialCalibration=null;if(saved.calibration==='reference-v1'&&$('calibrate').checked&&typeof restoreReferenceTrial==='function')restoreReferenceTrial();else if(saved.calibration===undefined&&$('calibrate').checked&&typeof recoverLegacyCalibration==='function')recoverLegacyCalibration();for(const b of $('footToggle').querySelectorAll('button')){b.classList.toggle('selected',b.dataset.foot===foot);b.setAttribute('aria-pressed',String(b.dataset.foot===foot))}
 $('rememberProfile').checked=true;hasProfile=true;reviewedSteps=5;renderPlayer();saveProfile();return true
}
window.startArcade=(mode,saved)=>{
 started=true;
 if(mode!=='new'&&restoreProfile(saved)){if(mode==='continue'){showView('opponent');acceptFriend()}else showView('home')}
 else {showView('home');if(mode!=='new')$('profileStatus').textContent='Review and complete your profile again.'}
};
$('forgetProfile').addEventListener('click',()=>{if(confirm('Forget your saved profile on this device?')){try{localStorage.removeItem(PROFILE_KEY)}catch{}$('rememberProfile').checked=false;$('rememberProfile').dispatchEvent(new Event('change',{bubbles:true}))}});
$('matchFilter').addEventListener('change',()=>options(false));
const prefs=readLocal(PREF_KEY,{quick:false,tutorial:false});delete prefs.sound;
$('quickPlay').checked=!!prefs.quick;
function savePrefs(){writeLocal(PREF_KEY,prefs)}
$('quickPlay').addEventListener('change',()=>{prefs.quick=$('quickPlay').checked;savePrefs()});
// The interactive practice is unscored and does not lock or alter the real match.
let tutorialActive=false,tutorialStep=0,tutorialBusy=false;
const tutorialSteps=[['1 / 4 · Position the wall','Drag the wall on the pitch or use the wall slider. Set it where you want it.'],['2 / 4 · Pick a corner','Tap the goal or use the arrow keys to aim. Try a top corner.'],['3 / 4 · Set power and curve','Move the power and curve sliders; watch the aim line and chance update.'],['4 / 4 · Practice kick','Take an unscored shot. Your five-kick match starts after practice.']];
function tutorialRender(){const [title,body]=tutorialSteps[tutorialStep];$('tutorialTitle').textContent=title;$('tutorialText').textContent=body;$('tutorialNext').hidden=tutorialStep===3;$('shoot').textContent=tutorialStep===3?'Take practice kick':'Practice setup';$('shoot').disabled=tutorialStep!==3}
function startTutorial(){if(playing||done||matchLocked)return;tutorialActive=true;tutorialStep=0;$('tutorialBox').hidden=false;tutorialRender()}
function endTutorial(){tutorialActive=false;prefs.tutorial=true;savePrefs();$('tutorialBox').hidden=true;$('shoot').disabled=false;$('shoot').textContent=matchLocked?'Take kick '+(round+1):'Lock setup';$('tutorialStart').disabled=matchLocked||done;update()}
$('tutorialStart').addEventListener('click',startTutorial);
$('tutorialSkip').addEventListener('click',()=>{if(!tutorialBusy)endTutorial()});
$('tutorialNext').addEventListener('click',()=>{if(!tutorialBusy&&tutorialStep<3){tutorialStep++;tutorialRender()}});
async function practiceKick(){if(!tutorialActive||tutorialStep!==3||tutorialBusy)return;tutorialBusy=true;playing=true;lock(true);const s=setup(),f=factors(baseUser(),userBody(),foot,aim,s,0,num('technique',5)),k=outcome(f);await animate(dispersedTarget(f,k),s,k);animation=null;playing=false;tutorialBusy=false;lock(false);endTutorial();$('shotResult').textContent='Practice: '+k+'. Ready? Lock your setup to start the real match.'}
function onExperienceView(next){
 if(next==='play'&&!prefs.tutorial&&!activeChallenge&&!matchLocked&&!done&&!tutorialActive)startTutorial();
 if(next!=='play'&&tutorialActive&&!tutorialBusy)endTutorial();
 
}
function celebrateGoal(){const el=$('goalCelebration');el.hidden=false;el.classList.remove('celebrate');void el.offsetWidth;el.classList.add('celebrate');clearTimeout(celebrateGoal.timer);celebrateGoal.timer=setTimeout(()=>el.hidden=true,$('quickPlay').checked?300:900)}
let shownOdds=null,oddsFrame=0,oddsTarget=null;
function animateOdds(o){if(oddsTarget&&o.every((v,i)=>Math.abs(v-oddsTarget[i])<1e-10))return;oddsTarget=o.slice();cancelAnimationFrame(oddsFrame);const start=shownOdds||o.slice(),then=performance.now(),ms=matchMedia('(prefers-reduced-motion: reduce)').matches?0:350;function tick(now){const t=ms?Math.min(1,(now-then)/ms):1;shownOdds=o.map((v,i)=>start[i]+(v-start[i])*t);$('winPct').textContent=$('quickWin').textContent=pct(shownOdds[0]);['win','draw','loss'].forEach((id,i)=>{$(id).textContent=pct(shownOdds[i]);$('bar'+id[0].toUpperCase()+id.slice(1)).style.width=pct(shownOdds[i])});if(t<1)oddsFrame=requestAnimationFrame(tick)}tick(then)}
let replaying=false;
async function replayKick(kick){if(!done||playing||!kick?.setup)return;showView('play');playing=true;replaying=true;lock(true);$('gameStatus').textContent='REPLAY · KICK '+kick.kick;$('floatTag').textContent='RECORDED TRAJECTORY';await animate(kick.actual,kick.setup,kick.k);replaying=false;animation=null;playing=false;lock(false);$('gameStatus').textContent='FULL TIME';$('floatTag').textContent='MATCH COMPLETE';drawPitch()}
function bestKick(){return [...ledger].sort((a,b)=>Number(b.k==='GOAL')-Number(a.k==='GOAL')||b.p-a.p)[0]}
$('replayLast').addEventListener('click',()=>replayKick(bestKick()));
$('replaySelected').addEventListener('click',()=>replayKick(ledger[Number($('replayPick').value)-1]));
$('rematch').addEventListener('click',()=>{if(!done||playing)return;const first=ledger[0];if(!first)return;const s=first.setup;resetMatch();applyGeometry(s,first.aim);opponentConfirmed=true;activeChallenge=null;showView('play');startMatch()});
function applyGeometry(s,t){for(const [id,v] of Object.entries({wall:s.wall*100,distance:s.dist,angle:s.angle,wallSize:s.wallSize,power:s.power*100,curve:s.curve*100}))$(id).value=v;aim={...t};const match=[...$('aimSelect').options].find(o=>o.value===aim.x+','+aim.y);$('aimSelect').value=match?match.value:'custom'}
let replayLedger=null;
function renderExperienceResults(){
 const best=bestKick(),worst=[...ledger].sort((a,b)=>a.p-b.p)[0];
 $('finalScore').textContent=score.join(' – ');
 const insight=best?'Strongest kick: #'+best.kick+' ('+pct(best.p)+' goal chance, '+best.k.toLowerCase()+'). '+(worst&&worst.kick!==best.kick?'Compare kick #'+worst.kick+' with other settings in Shot Lab’s What if? tool.':'Try another corner in Shot Lab to compare the modeled odds.'):'';
 $('matchInsight').textContent=$('labInsight').textContent=insight;
 if(replayLedger!==ledger){replayLedger=ledger;$('replayPick').replaceChildren();for(const l of ledger){const opt=document.createElement('option');opt.value=l.kick;opt.textContent='Kick '+l.kick+' · '+l.k;$('replayPick').append(opt)}initWhatIf()}
 $('friendComparison').hidden=!friendRecord;if(friendRecord)$('friendComparison').textContent='Friend’s score: '+friendRecord.score.join(' – ')+' · Your score: '+score.join(' – ');
}
function scenarioEstimate(kick,target,power,curve){const profile=kick.profile||{base:baseUser(),body:userBody(),foot,tech:num('technique',5)};return factors(profile.base,profile.body,profile.foot,target,{...kick.setup,power,curve},0,profile.tech).p}
function initWhatIf(){const select=$('whatIfKick');select.replaceChildren();for(const l of ledger){const opt=document.createElement('option');opt.value=l.kick;opt.textContent='Kick '+l.kick+' · '+l.k;select.append(opt)}loadWhatIf()}
function loadWhatIf(){const kick=ledger[Number($('whatIfKick').value)-1];if(!kick)return;$('whatIfTarget').value='original';$('whatIfPower').value=Math.round(kick.setup.power*100);$('whatIfCurve').value=Math.round(kick.setup.curve*100);renderWhatIf()}
function renderWhatIf(){const k=ledger[Number($('whatIfKick').value)-1];if(!k)return;const raw=$('whatIfTarget').value,t=raw==='original'?k.aim:(()=>{const [x,y]=raw.split(',').map(Number);return {x,y}})(),power=num('whatIfPower',72)/100,curve=num('whatIfCurve',20)/100,p=scenarioEstimate(k,t,power,curve),delta=(p-k.p)*100;$('whatIfOriginal').textContent=pct(k.p);$('whatIfEstimate').textContent=pct(p);$('whatIfChange').textContent=(Math.abs(delta)<.05?'0.0':(delta>0?'+':'')+delta.toFixed(1))+' pp';$('whatIfPowerOut').textContent=Math.round(power*100)+'%';$('whatIfCurveOut').textContent=curve===0?'0':Math.round(Math.abs(curve)*100)+'% '+(curve>0?'R':'L')}
$('whatIfKick').addEventListener('change',loadWhatIf);$('whatIfReset').addEventListener('click',loadWhatIf);for(const id of ['whatIfPower','whatIfCurve','whatIfTarget'])$(id).addEventListener('input',renderWhatIf);
let friendRecord=null;
function challengeData(){
 const l=ledger[0];if(!l)return null;return {v:1,id:selected.id,setup:l.setup,aim:l.aim,score:[...score]}
}
function parseFriend(hash){try{const m=JSON.parse(decodeURIComponent(hash.slice('#challenge='.length))),s=m.setup,t=m.aim;const inRange=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
 if(m.v!==1||typeof m.id!=='string'||!s||!t||!inRange(s.wall,-1,1)||!inRange(s.dist,18,35)||![-1,0,1].includes(s.angle)||!Number.isInteger(s.wallSize)||!inRange(s.wallSize,3,6)||!inRange(s.power,.25,1)||!inRange(s.curve,-1,1)||!inRange(t.x,-.98,.98)||!inRange(t.y,.04,.96)||!Array.isArray(m.score)||m.score.length!==2||!m.score.every(x=>Number.isInteger(x)&&inRange(x,0,5)))return null;return m}catch{return null}}
let pendingFriend=location.hash.startsWith('#challenge=')?parseFriend(location.hash):null;
function acceptFriend(){if(!pendingFriend||!hasProfile)return;const m=pendingFriend,p=playerMap[m.id]||LEGENDS.find(p=>p.id===m.id);pendingFriend=null;if(!p||!p.legend&&!eligiblePlayers().some(x=>x.id===p.id)){ $('matchCount').textContent='This challenge opponent is unavailable in the current roster.';return}
 launchChallenge(p,'friend');resetMatch();applyGeometry(m.setup,m.aim);friendRecord=m;opponentConfirmed=true;startMatch();history.replaceState(null,'',location.pathname+location.search)}
$('friendChallenge').addEventListener('click',async()=>{const m=challengeData();if(!m)return;if($('customBase').checked||['fkAttempts','leftAttempts','rightAttempts'].some(id=>num(id)>0)||$('rivalFoot').value!=='unknown'){alert('Friend challenges use the shared roster model. Start a match without manual opponent overrides to share an identical setup.');return}const url=location.origin+location.pathname+'#challenge='+encodeURIComponent(JSON.stringify(m));const message='Can you beat my '+score[0]+'–'+score[1]+' against '+selected.name+'? Same opponent and setup.';
 try{if(navigator.share){await navigator.share({title:'Five From the Spot',text:message,url});return}await navigator.clipboard.writeText(url);$('friendChallenge').textContent='Challenge link copied'}catch{window.prompt('Copy your challenge link:',url)}});
for(const id of ['newOpponent','labNewOpponent','rematch','confirmOpponent'])$(id).addEventListener('click',()=>{friendRecord=null});
function renderAchievements(){renderCareer();const m=roadmap.matches;const badges=[['Keeper conquered',m.some(x=>x.role==='GK'&&x.diff>0)],['Specialist beaten',m.some(x=>x.specialist&&x.diff>0)],['Perfect five',m.some(x=>x.goals===5)]];$('achievements').replaceChildren();for(const [name,earned] of badges){const item=document.createElement('div');item.className=earned?'achievement earned':'achievement';item.textContent=(earned?'✓ ':'— ')+name;$('achievements').append(item)}}
const portraits=readLocal('five-portraits-v1',{});
function readPortrait(name){const p=portraits[name];return p&&Date.now()-p.time<7*86400000&&p.pair?.every(x=>typeof x==='string'&&x.startsWith('https://'))?p.pair:null}
function storePortrait(name,pair){portraits[name]={pair,time:Date.now()};const keys=Object.keys(portraits).sort((a,b)=>portraits[b].time-portraits[a].time);for(const k of keys.slice(150))delete portraits[k];writeLocal('five-portraits-v1',portraits)}
$('profileForm').addEventListener('input',e=>{if(['hairStyle','hairColor','skinColor','jerseyColor','jerseyType','avatarGender','bootColor','faceShape','facialHair'].includes(e.target.id)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$('avatarPreview').animate([{opacity:.75,transform:'translateY(2px)'},{opacity:1,transform:'translateY(0)'}],{duration:220})});
renderAchievements();
const vital={lcp:null,cls:0,events:[]};function reportVitals(){const e=vital.events.sort((a,b)=>b-a);$('vitalsReadout').textContent='LCP: '+(vital.lcp==null?'unavailable':Math.round(vital.lcp)+' ms')+' · CLS: '+vital.cls.toFixed(3)+' · interaction latency sample: '+(e.length?Math.round(e[Math.min(e.length-1,Math.floor(e.length*.02))])+' ms':'unavailable')}
if(typeof PerformanceObserver!=='undefined')for(const type of ['largest-contentful-paint','layout-shift','event'])try{new PerformanceObserver(list=>{for(const e of list.getEntries()){if(type==='largest-contentful-paint')vital.lcp=e.startTime;else if(type==='layout-shift'&&!e.hadRecentInput)vital.cls+=e.value;else if(type==='event'&&e.interactionId)vital.events.push(e.duration)}reportVitals()}).observe({type,buffered:true,...(type==='event'?{durationThreshold:16}:{})})}catch{}

// Matchup comparisons use exactly the same five-attempt probability calculation
// and standard roster model as the league benchmark, under identical geometry.
const comparePins=[];
function difficultyFor(p){return p<.15?['Long shot','hard']:p<.30?['Challenging','tough']:p<.45?['Competitive','even']:['Favorable','favorable']}
function compareForecast(p,s,f){const rival=rivalBest(s,defaultRival(p));return {player:p,rate:rival.p,win:odds(f.p,rival.p)[0]}}
function renderMatchupPreview(s=setup(),f=factors(baseUser(),userBody(),foot,aim,s,0,num('technique',5))){
 if(view!=='opponent'||selected.legend)return;
 const headline=compareForecast(selected,s,f),[label,kind]=difficultyFor(headline.win);
 $('difficultyOdds').textContent=pct(headline.win);$('difficultyLabel').textContent=label;$('difficultyLabel').dataset.level=kind;$('difficultyBar').style.width=pct(headline.win);
 $('difficultyNote').textContent='Same setup: '+s.dist+' yd · '+s.wallSize+' in wall · your shot '+pct(f.p)+'. Standard roster forecast; draws separate.';
 const root=$('opponentCompare'),ids=[selected.id,...comparePins.filter(id=>id!==selected.id)],list=ids.map(id=>playerMap[id]).filter(p=>p&&eligiblePlayers().some(x=>x.id===p.id));
 $('pinOpponent').textContent=comparePins.includes(selected.id)?'Remove from comparison':'Add to comparison';$('pinOpponent').disabled=comparePins.length>=3&&!comparePins.includes(selected.id);
 $('clearComparison').hidden=comparePins.length===0;root.hidden=comparePins.length===0;root.replaceChildren();
 if(root.hidden)return;
 const heading=document.createElement('p');heading.className='note';heading.textContent='Compare five-kick win chances · '+list.length+' opponents';root.append(heading);
 for(const p of list){const r=p.id===selected.id?headline:compareForecast(p,s,f),[d,k]=difficultyFor(r.win),row=document.createElement('div');row.className='matchup-row';
 const name=document.createElement('button');name.type='button';name.className='matchup-name';name.textContent=p.name+' · '+p.club;name.disabled=p.id===selected.id;name.addEventListener('click',()=>{if(playing||matchLocked&&!done)return;$('club').value=p.club;$('roleFilter').value='all';$('matchFilter').value='all';$('searchPlayer').value='';setOpponent(p);options(true)});
 const value=document.createElement('strong');value.textContent=pct(r.win);const status=document.createElement('small');status.dataset.level=k;status.textContent=d+' · '+pct(r.rate)+' rival goal/kick';
 const remove=document.createElement('button');remove.type='button';remove.className='textlink';remove.textContent='Remove';remove.hidden=!comparePins.includes(p.id);remove.addEventListener('click',()=>{comparePins.splice(comparePins.indexOf(p.id),1);renderMatchupPreview()});
 row.append(name,value,status,remove);root.append(row)}
}
$('pinOpponent').addEventListener('click',()=>{const i=comparePins.indexOf(selected.id);if(i>=0)comparePins.splice(i,1);else if(comparePins.length<3)comparePins.push(selected.id);renderMatchupPreview()});
$('clearComparison').addEventListener('click',()=>{comparePins.length=0;renderMatchupPreview()});
function careerSummary(matches){const wins=matches.filter(m=>m.diff>0),goals=matches.reduce((a,m)=>a+m.goals,0),valid=m=>typeof m.startWin==='number'&&Number.isFinite(m.startWin),upset=wins.filter(valid).sort((a,b)=>a.startWin-b.startWin)[0],toughest=wins.filter(m=>typeof m.rivalRate==='number'&&Number.isFinite(m.rivalRate)).sort((a,b)=>b.rivalRate-a.rivalRate)[0];return {total:matches.length,wins:wins.length,goals,attempts:matches.length*5,upset,toughest}}
function renderCareer(){const c=careerSummary(roadmap.matches),root=$('careerStats');root.replaceChildren();for(const [label,value,sub] of [
 ['Conversion',c.attempts?pct(c.goals/c.attempts):'—',c.goals+' / '+c.attempts+' goals'],
 ['Career wins',c.total?String(c.wins):'0',c.total+' completed duels'],
 ['Biggest upset',c.upset?c.upset.opponent:'—',c.upset?pct(c.upset.startWin)+' starting win chance':'Win a duel with recorded odds'],
 ['Toughest opponent beaten',c.toughest?c.toughest.opponent:'—',c.toughest?pct(c.toughest.rivalRate)+' rival goal chance':'Win a duel with recorded odds']
 ]){const div=document.createElement('div'),title=document.createElement('span'),v=document.createElement('strong'),note=document.createElement('small');title.textContent=label;v.textContent=value;note.textContent=sub;div.append(title,v,note);root.append(div)}}
function celebrateMatch(){const el=$('victoryMoment'),p=ledger[0]?.before[0];el.hidden=!(score[0]>score[1]&&typeof p==='number');if(el.hidden)return;const upset=p<=.25;el.textContent=upset?'UPSET OF THE MATCH · '+pct(p)+' starting win chance':'FULL TIME · VICTORY';el.classList.toggle('upset',upset);const panel=$('postMatch');panel.classList.remove('match-finish','match-upset');void panel.offsetWidth;panel.classList.add(upset?'match-upset':'match-finish')}
