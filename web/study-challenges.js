'use strict';
// Local-only match records and explicitly consented real-world sessions.
const ROADMAP_STORAGE='five-from-spot-roadmap-v1';
const initialRoadmap=()=>({matches:[],trials:[],videos:[],series:null,participant:null});
let roadmap=initialRoadmap();
try{const raw=JSON.parse(localStorage.getItem(ROADMAP_STORAGE)||'null');if(raw&&Array.isArray(raw.matches)&&Array.isArray(raw.trials))roadmap={...initialRoadmap(),...raw}}catch{}
let activeChallenge=null,chosenLegend=null,legendPage=0;
const LEGENDS_PER_PAGE=6;
function saveRoadmap(){try{localStorage.setItem(ROADMAP_STORAGE,JSON.stringify(roadmap));if(typeof updateProgress==='function')updateProgress();return true}catch{return false}}
function dailyKey(){return new Date().toISOString().slice(0,10)}
function stableHash(s){let x=2166136261;for(let ch of s)x=Math.imul(x^ch.charCodeAt(0),16777619);return x>>>0}
function stablePlayer(key,role){let list=eligiblePlayers().filter(p=>!role||p.role===role).sort((a,b)=>a.id.localeCompare(b.id,'en'));return list.length?list[stableHash(key)%list.length]:null}
function makeId(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
function tableFrom(root,columns,records,empty){root.replaceChildren();if(!records.length){const p=document.createElement('p');p.textContent=empty;root.append(p);return}const t=document.createElement('table');t.className='history-table';const head=t.createTHead().insertRow();for(const c of columns){const th=document.createElement('th');th.textContent=c;head.append(th)}const body=t.createTBody();for(const record of records){const tr=body.insertRow();for(const v of record)tr.insertCell().textContent=String(v)}root.append(t)}
// A personal weekly activity goal, not a new fixture or a scored leaderboard.
// Count completed-match dates in the viewer's local calendar, using completion time.
function weeklyForm(matches,now=new Date()){
 const start=new Date(now);start.setHours(0,0,0,0);start.setDate(start.getDate()-(start.getDay()+6)%7);
 const perDay=new Set();
 for(const m of matches){if(typeof m?.when!=='string')continue;const time=new Date(m.when);if(!Number.isFinite(+time)||time<start||time>now)continue;perDay.add(time.getDay())}
 const days=Math.min(3,perDay.size),playedToday=perDay.has(now.getDay());
 return {days,playedToday,complete:days===3};
}
function renderWeeklyForm(){
 const {days,playedToday,complete}=weeklyForm(roadmap.matches);
 $('weeklyCount').textContent=days+' / 3 days';$('weeklyProgress').value=days;
 $('weeklyMessage').textContent=complete?'Weekly goal complete.':playedToday?'Today counts! Come back on another day.':'Play a match today to build your weekly form.';
 $('weeklyMatchNote').textContent=complete?'Weekly form complete. New week Monday.':days+' / 3 match days this week. Come back another day.';
}
function renderChallenges(){renderLegends();renderWeeklyForm();
 const series=roadmap.series;$('seriesProgress').textContent=series?(series.index>=series.ids.length?'Series complete · '+series.wins+' wins, '+series.draws+' draws, '+series.losses+' losses.':series.index+'/'+series.ids.length+' completed · '+series.wins+' wins, '+series.draws+' draws, '+series.losses+' losses. '):'No series started.';
 $('seriesStart').textContent=series&&series.index<series.ids.length?'Continue league challenge':'Start league challenge';$('seriesStart').disabled=matchLocked&&!done;
 const sorted=[...roadmap.matches].sort((a,b)=>b.diff-a.diff||b.goals-a.goals||(b.when||"").localeCompare(a.when||"")).slice(0,30);
 tableFrom($('challengeLeaderboard'),['Rank','Mode','Opponent','Score','Result','Date'],sorted.map((m,i)=>[i+1,m.mode==='legend'?'Legends':m.mode==='series'?'League':m.mode==='daily'?'Archive':'Friendly',m.opponent,m.goals+' – '+m.against,m.diff>0?'Win':m.diff===0?'Draw':'Loss',m.day]),'No completed matches yet.');
}
function launchChallenge(p,mode){if(!p||playing||(matchLocked&&!done)||!hasProfile)return;
 resetMatch();clearEvidence();$('club').value=p.club;$('roleFilter').value='all';$('matchFilter').value='all';$('searchPlayer').value='';setOpponent(p);if(!p.legend)options(true);activeChallenge={mode,opponent:p.id,day:dailyKey()};
 $('distance').value=22;$('angle').value=0;$('wall').value=0;$('wallSize').value=4;$('power').value=72;$('curve').value=20;aim={x:.8,y:.82};opponentConfirmed=true;showView('play');startMatch()
}
function playSeries(){if(!roadmap.series||roadmap.series.index>=roadmap.series.ids.length){const id=makeId();roadmap.series={id,ids:['GK','DEF','MID','FWD'].map(role=>stablePlayer(id+'|'+role,role)?.id).filter(Boolean),index:0,wins:0,draws:0,losses:0};saveRoadmap()}const p=playerMap[roadmap.series.ids[roadmap.series.index]];if(!p||!eligiblePlayers().some(x=>x.id===p.id)){$('seriesProgress').textContent='Opponent unavailable. Start a new series.';roadmap.series=null;saveRoadmap();return}launchChallenge(p,'series')}
function recordCompletedMatch(){const mode=activeChallenge?.opponent===selected.id?activeChallenge.mode:'friendly',day=activeChallenge?.day||dailyKey(),when=new Date().toISOString(),diff=score[0]-score[1];

 roadmap.matches.push({id:makeId(),mode,day,when,opponent:selected.name,role:selected.role,specialist:isSpecialist(selected),startWin:ledger[0]?.before[0]??null,rivalRate:ledger[0]?.q??null,modelVersion:'2026-12-31.29',shots:ledger.map(l=>({kick:l.kick,k:l.k,rk:l.rk,p:l.p,q:l.q,aim:l.aim,setup:l.setup,actual:l.actual,afterUser:l.afterUser,afterRival:l.afterRival})),goals:score[0],against:score[1],diff});if(roadmap.matches.length>200)roadmap.matches.shift();
 if(mode==='series'&&roadmap.series&&roadmap.series.ids[roadmap.series.index]===selected.id){roadmap.series.index++;roadmap.series[diff>0?'wins':diff<0?'losses':'draws']++}
 activeChallenge=null;saveRoadmap();if(typeof queueAccountAutosave==='function')queueAccountAutosave();renderChallenges();if(typeof renderAchievements==='function')renderAchievements();$('nextChallenge').hidden=true
}
$('legendStart').addEventListener('click',()=>launchChallenge(chosenLegend,'legend'));
function filteredLegends(){return LEGENDS.filter(p=>($('legendRole').value==='all'||p.role===$('legendRole').value)&&norm(p.name).includes(norm($('legendSearch').value))).sort((a,b)=>a.name.localeCompare(b.name,'en'))}
function resetLegendFilter(){legendPage=0;chosenLegend=null;renderLegends()}
$('legendRole').addEventListener('change',resetLegendFilter);$('legendSearch').addEventListener('input',resetLegendFilter);
$('legendPrev').addEventListener('click',()=>{if(legendPage>0){legendPage--;renderLegends()}});
$('legendNext').addEventListener('click',()=>{if((legendPage+1)*LEGENDS_PER_PAGE<filteredLegends().length){legendPage++;renderLegends()}});
function selectLegend(p){chosenLegend=p;for(const b of $('legendList').children)b.setAttribute('aria-pressed',String(b.dataset.legend===p?.id));
 const detail=$('legendDetails'),start=$('legendStart');start.disabled=!p||!hasProfile||(matchLocked&&!done);
 if(!p){detail.textContent='Select a legend to play.';start.textContent='Challenge legend';return}
 detail.innerHTML='<div class="legend-selected"><div aria-hidden="true" class="legend-monogram" style="--team-color:'+(STADIUMS[p.club]||STADIUMS.Liverpool)[1]+'">'+initials(p.name)+'</div><div><h4>'+esc(p.name)+'</h4><p>'+esc(p.club)+' · '+esc(p.positions.join(' / '))+'</p></div></div>';
 start.textContent='Challenge '+p.name;
}
function renderLegends(){
 const list=filteredLegends(),totalPages=Math.max(1,Math.ceil(list.length/LEGENDS_PER_PAGE));
 // Maintain selection when reopening the tab; paging selects a visible player only.
 if(legendPage>=totalPages)legendPage=totalPages-1;
 const root=$('legendList'),visible=list.slice(legendPage*LEGENDS_PER_PAGE,(legendPage+1)*LEGENDS_PER_PAGE);root.replaceChildren();
 if(!visible.includes(chosenLegend))chosenLegend=null;
 for(const p of visible){const b=document.createElement('button');b.type='button';b.dataset.legend=p.id;b.className='legend-option';b.setAttribute('aria-pressed',String(p===chosenLegend));b.style.setProperty('--team-color',(STADIUMS[p.club]||STADIUMS.Liverpool)[1]);b.innerHTML='<span class="legend-number" aria-hidden="true">'+p.number+'</span><span><strong>'+esc(p.name)+'</strong><small>'+esc(p.club)+' · '+esc(p.positions[0])+'</small></span>';b.addEventListener('click',()=>selectLegend(p));root.append(b)}
 if(!visible.length){const note=document.createElement('p');note.className='legend-empty';note.textContent='No matching legends.';root.append(note)}
 $('legendPageStatus').textContent=list.length?(legendPage*LEGENDS_PER_PAGE+1)+'–'+Math.min(list.length,(legendPage+1)*LEGENDS_PER_PAGE)+' of '+list.length:'0 legends';
 $('legendPrev').disabled=legendPage===0;$('legendNext').disabled=legendPage+1>=totalPages;
 selectLegend(chosenLegend);
}
$('seriesStart').addEventListener('click',playSeries);$('nextChallenge').addEventListener('click',playSeries);
$('clearMatchHistory').addEventListener('click',()=>{if(confirm('Clear your personal match records and series?')){roadmap.matches=[];roadmap.series=null;saveRoadmap();renderChallenges();if(typeof renderAchievements==='function')renderAchievements()}});
for(const id of ['newOpponent','labNewOpponent','restartMatch','confirmOpponent'])$(id).addEventListener('click',()=>{activeChallenge=null;$('nextChallenge').hidden=true;$('shareResult').textContent='Share result'});
function trialProfile(){return {age:Math.round(num('age',22)),height:Math.round(num('height',178)),weight:Math.round(num('weight',75)),level:num('level',2),practice:num('practice',1),technique:num('technique',5),strength:num('strength',5),dominance:foot}}
function trialCounts(s){return {attempts:s.attempts??s.shots?.length??0,goals:s.goals??s.shots?.filter(k=>k.outcome==='goal').length??0}}
const PRACTICE_SETUP_LABELS={casual:'Casual', 'small-goal':'Small goal','empty-goal':'Empty full-size goal',keeper:'With keeper','no-goal':'No goal',reference:'Match-style'};
function practiceSetupLabel(record){return PRACTICE_SETUP_LABELS[record.setup]||(record.standard===false?'Casual':'Match-style')}
function renderTrials(){
 const sessions=roadmap.trials, videos=roadmap.videos||[];
 // A reference video already has its own video row; never count it twice.
 const videoIds=new Set(videos.map(v=>v.id));
 const rows=[...sessions.filter(s=>s.source!=='video'||!videoIds.has(s.id)).map(s=>{const c=trialCounts(s);return [s.date,practiceSetupLabel(s),c.goals+'/'+c.attempts+' · '+pct(c.goals/c.attempts)]}),...videos.map(v=>[v.date,({ 'free-kick':'Free kick',penalty:'Penalty',shooting:'Shooting drill'})[v.type]||'Video',({goal:'Goal',save:'On target',wall:'Blocked',miss:'Off target',unscored:'Unscored'})[v.outcome]||'Unscored'])].reverse().sort((a,b)=>String(b[0]||'').localeCompare(String(a[0]||'')));
 tableFrom($('trialHistory'),['Date','Practice','Result'],rows,'No practice logged yet.');
 const apply=$('trialApply');apply.disabled=!sessions.some(s=>s.standard!==false&&JSON.stringify(s.profile)===JSON.stringify(trialProfile()))||(matchLocked&&!done);apply.hidden=apply.disabled;
 $('trialClear').disabled=!sessions.length;$('trialClear').hidden=!sessions.length;
 $('trialLogHelp').hidden=!rows.length;$('trialProgress').hidden=!rows.length;
}
function matchingTrialTotals(sessions,profile,limit=1000){let attempts=0,goals=0,count=0;for(const session of [...sessions].reverse()){if(session.standard===false||JSON.stringify(session.profile)!==JSON.stringify(profile))continue;const c=trialCounts(session);if(attempts+c.attempts>limit)break;attempts+=c.attempts;goals+=c.goals;count++}return {attempts,goals,count}}
function calculateReferenceTrial(profile,attempts,goals){const prior=userPrior(),tech=num('technique',5),body=userBody(),s={dist:22,angle:0,wall:0,wallSize:4,power:.72,curve:.20},t={x:.8,y:.82};const before=factors(prior,body,foot,t,s,0,tech).p,base=referenceCalibration(prior,before,attempts,goals),after=factors(base,body,foot,t,s,0,tech).p;return {profile:JSON.stringify(profile),attempts,goals,base,before,after}}
function restoreReferenceTrial(){const attempts=num('attempts'),goals=num('goals');if(Number.isInteger(attempts)&&attempts>0&&attempts<=1000&&Number.isInteger(goals)&&goals>=0&&goals<=attempts)trialCalibration=calculateReferenceTrial(trialProfile(),attempts,goals)}
function recoverLegacyCalibration(){const profile=trialProfile(),a=num('attempts'),g=num('goals'),total=matchingTrialTotals(roadmap.trials,profile);if((total.attempts===a&&total.goals===g)||roadmap.trials.some(s=>s.standard!==false&&JSON.stringify(s.profile)===JSON.stringify(profile)&&trialCounts(s).attempts===a&&trialCounts(s).goals===g))restoreReferenceTrial()}
function applyTrial(session){
 if(!session||session.standard===false||matchLocked&&!done)return;
 if(JSON.stringify(trialProfile())!==JSON.stringify(session.profile)){$('trialStatus').textContent='Use the same player profile, or log a new session.';return}
 const c=trialCounts(session);if(c.attempts<1)return;
 trialCalibration=calculateReferenceTrial(trialProfile(),c.attempts,c.goals);
 const {before,after}=trialCalibration;$('calibrate').checked=true;$('attempts').value=c.attempts;$('goals').value=c.goals;
 $('trialComparison').hidden=false;$('trialComparison').innerHTML='<h3>Your updated prediction</h3><div class="trial-rates"><div><span>Before</span><strong>'+pct(before)+'</strong></div><div><span>After</span><strong>'+pct(after)+'</strong></div><div><span>Real goal rate</span><strong>'+pct(c.goals/c.attempts)+'</strong></div></div><p>22-yard goal chance using '+c.attempts+' recorded kicks, with a 10-kick starting estimate for balance.</p>';
 $('trialRetry').hidden=false;$('trialStatus').textContent='Odds updated. Try another opponent.';if(typeof saveProfile==='function')saveProfile();if(typeof queueAccountAutosave==='function')queueAccountAutosave();update();
}
function applyMatchingTrials(session){if(!session||session.standard===false)return;if(JSON.stringify(session.profile)!==JSON.stringify(trialProfile()))return applyTrial(session);const c=matchingTrialTotals(roadmap.trials,trialProfile());if(c.attempts)applyTrial({...c,profile:trialProfile()});}
function updateTrialSetup(){
 const standard=$('trialSetup').value==='reference';
 $('trialSetupNote').hidden=!standard;$('trialConsentLabel').hidden=!standard;$('trialConsent').checked=false;
 $('trialBegin').textContent=standard?'Save & update odds':'Save practice';
}
$('trialSetup').addEventListener('change',updateTrialSetup);
$('trialBegin').addEventListener('click',()=>{
 let a=num('trialAttempts',0),g=num('trialGoals',-1);
 if(!Number.isInteger(a)||!Number.isInteger(g)||a<1||a>1000||g<0||g>a){$('trialStatus').textContent='Enter 1–1,000 kicks. Goals cannot exceed kicks.';return}
 const setup=$('trialSetup').value,standard=setup==='reference';
 if(standard&&!$('trialConsent').checked){$('trialStatus').textContent='Confirm the match-style setup.';return}
 if(matchLocked&&!done)return;
 const session={id:makeId(),date:dailyKey(),profile:trialProfile(),attempts:a,goals:g,standard,setup};
 roadmap.trials.push(session);if(roadmap.trials.length>1000)roadmap.trials.shift();const saved=saveRoadmap();renderTrials();
 if(standard)applyMatchingTrials(session);else{$('trialStatus').textContent='Practice saved.';if(typeof queueAccountAutosave==='function')queueAccountAutosave()}
 if(!saved)$('trialStatus').textContent='Storage unavailable. Saved for this visit only.';
});
$('trialApply').addEventListener('click',()=>{applyMatchingTrials([...roadmap.trials].reverse().find(s=>s.standard!==false&&JSON.stringify(s.profile)===JSON.stringify(trialProfile())));$('trialLogStatus').textContent='Odds updated.'});
$('trialRetry').addEventListener('click',()=>{activeChallenge=null;if(done)resetMatch();opponentConfirmed=false;showView('opponent')});
$('trialClear').addEventListener('click',()=>{if(confirm('Clear local practice sessions and reset match-style calibration? Video history stays.')){roadmap.trials=[];roadmap.participant=null;trialCalibration=null;$('calibrate').checked=false;saveRoadmap();if(typeof saveProfile==='function')saveProfile();renderTrials();$('trialComparison').hidden=true;$('trialRetry').hidden=true;$('trialLogStatus').textContent='Sessions cleared.';update()}});
document.querySelectorAll('[data-view="challenges"]').forEach(b=>b.addEventListener('click',renderChallenges));document.querySelectorAll('[data-view="study"]').forEach(b=>b.addEventListener('click',renderTrials));
const international=INTERNATIONAL_FK;
$('internationalValidation').innerHTML='<div class="model-summary"><div><strong>'+international.shots.toLocaleString()+'</strong><span>International shot records</span></div><div><strong>'+international.fk.toLocaleString()+'</strong><span>Direct free kicks</span></div><div><strong>'+international.test.toLocaleString()+'</strong><span>Held-out kicks</span></div></div><p>5 leagues · 45 season files · '+international.matches.toLocaleString()+' matches · '+Object.keys(international.players).length+' uniquely matched active-roster players with FK attempts. 2025/26 log loss: '+international.hierarchical.logLoss.toFixed(5)+' hierarchical, '+international.geometry.logLoss.toFixed(5)+' geometry only, '+international.baseline.logLoss.toFixed(5)+' training mean. Brier: '+international.hierarchical.brier.toFixed(5)+' hierarchical, '+international.geometry.brier.toFixed(5)+' geometry only. Selected prior precision: '+international.precision+'. Source: <a href="https://www.xgtables.io/understat-data/" target="_blank" rel="noopener">Understat archive via xGTables</a>.</p>';
renderChallenges();renderTrials();
