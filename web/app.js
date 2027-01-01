'use strict';
const $=id=>document.getElementById(id);
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x)), pct=x=>(100*x).toFixed(1)+'%', num=(id,d=0)=>Number.isFinite(Number($(id).value))&&$(id).value!==''?Number($(id).value):d;
const names={GK:'Goalkeeper',DEF:'Defender',MID:'Midfielder',FWD:'Forward'};
const positionNames={GK:'Goalkeeper',CB:'Centre-back',LB:'Left-back',RB:'Right-back',LWB:'Left wing-back',RWB:'Right wing-back',CDM:'Defensive midfielder',CM:'Central midfielder',CAM:'Attacking midfielder',LM:'Left midfielder',RM:'Right midfielder',LW:'Left winger',RW:'Right winger',CF:'Second striker',ST:'Striker',SW:'Sweeper',DEF:'Defender',MID:'Midfielder',FWD:'Forward'};
function positionProfile(p){return p.legend?{positions:p.positions}:PLAYER_POSITIONS[p.id]||{positions:[p.role]}}
function positionText(p){return positionProfile(p).positions.join(' · ')}
function renderPositionBadge(p){const badge=$('playerBadge'),profile=positionProfile(p);badge.replaceChildren();for(const [i,code] of profile.positions.entries()){if(i)badge.append(document.createTextNode(' · '));const source=profile.positionSources?.[code]||(i===0?profile.source:profile.secondarySource||profile.source);const el=document.createElement(source?'a':'span');el.textContent=code;el.title=(positionNames[code]||code)+(profile.provenance?' — '+profile.provenance:'');if(source){el.href=source;el.target='_blank';el.rel='noopener noreferrer';el.setAttribute('aria-label',(positionNames[code]||code)+' — position source (opens in new tab)')}badge.append(el)}badge.setAttribute('aria-label',profile.positions.map(c=>positionNames[c]||c).join(', '))}

const priors={GK:.13,DEF:.20,MID:.27,FWD:.30};
const all=Object.keys(SQUADS).sort().flatMap(club=>SQUADS[club].map(p=>({...p,club,id:club+'|'+p.name})));
const playerMap=Object.fromEntries(all.map(p=>[p.id,p]));
const evidence={
'Virgil van Dijk':{foot:'right',age:35,height:195,weight:92,role:'Centre-back',boost:.03,description:'Reported three direct free-kick goals for Celtic; no Premier League penalty goals recorded. No verified left/right penalty attempt breakdown.',label:'HISTORICAL SET-PIECE EVIDENCE',record:'3 historical FK goals; attempts unavailable',href:'https://www.anfieldwatch.co.uk/liverpool-fc/news/virgil-van-dijk-liverpool-free-kicks-ben-foster-trent-alexander-arnold/',extra:'https://www.premierleague.com/en/players/97032/virgil-van-dijk/career',body:'https://www.laliga.com/en-GB/player/virgil-van-dijk',pen:'https://www.statmuse.com/fc/ask/van-dijk-penalty-career-stats'},
'Bruno Fernandes':{foot:'right',role:'Attacking midfielder',boost:.035,description:'Official PL analysis reported 3 goals in 60 direct free kicks (5%) in an early 2025/26 snapshot; match conversion is not training conversion.',label:'DIRECT FREE-KICK RECORD',record:'3 / 60 in historical PL analysis',href:'https://www.premierleague.com/en/news/4461616/',extra:'https://www.premierleague.com/en/players/141746/bruno-borges-fernandes/stats'},
'James Maddison':{role:'Attacking midfielder',boost:.055,description:'Nine career Premier League direct free-kick goals as of 3 Nov 2024; two penalties from four attempts, with no side breakdown. Training rate is assumed.',label:'DIRECT FREE-KICK HISTORY',record:'9 PL direct FK goals (Nov 2024)',href:'https://www.premierleague.com/es/news/4149794'},
'James Ward-Prowse':{role:'Central midfielder',boost:.065,description:'17 Premier League direct free-kick goals as of 18 Feb 2023. No training conversion rate available.',label:'DIRECT FREE-KICK HISTORY',record:'17 PL direct FK goals (Feb 2023)',href:'https://www.premierleague.com/en/news/3071376'},
'Enzo Fernández':{role:'Central midfielder',boost:.025,description:'Scored a direct free kick early in 2026/27, per official league analysis. Attempts and placement not supplied.',label:'DIRECT FREE-KICK HISTORY',record:'1 verified early-season FK goal',href:'https://www.premierleague.com/en/news/4729254/more-comebacks-and-quicker-restarts-five-trends-from-202627-so-far'},
'Anton Stach':{role:'Midfielder',boost:.025,description:'Scored a direct free kick early in 2026/27, per official league analysis. Attempts and placement not supplied.',label:'DIRECT FREE-KICK HISTORY',record:'1 verified early-season FK goal',href:'https://www.premierleague.com/en/news/4729254/more-comebacks-and-quicker-restarts-five-trends-from-202627-so-far'},
'Nilson Angulo':{boost:.025,description:'Scored a direct free kick early in 2026/27, per official league analysis. Attempts and placement not supplied.',label:'DIRECT FREE-KICK HISTORY',record:'1 verified early-season FK goal',href:'https://www.premierleague.com/en/news/4729254/more-comebacks-and-quicker-restarts-five-trends-from-202627-so-far'}
};
const fine={'William Saliba':'Centre-back','Gabriel Magalhães':'Centre-back','Harry Maguire':'Centre-back','Leny Yoro':'Centre-back','Calvin Bassey':'Centre-back','Rúben Dias':'Centre-back','Joe Gomez':'Defender','Antonee Robinson':'Full-back','Reece James':'Full-back','Diogo Dalot':'Full-back','Wataru Endo':'Defensive midfielder','Moisés Caicedo':'Defensive midfielder','Manuel Ugarte':'Defensive midfielder','Sander Berge':'Defensive midfielder','Tyler Adams':'Defensive midfielder','Declan Rice':'Central midfielder','Ryan Gravenberch':'Central midfielder','Cole Palmer':'Attacking midfielder','Martin Ødegaard':'Attacking midfielder','Florian Wirtz':'Attacking midfielder','Bryan Mbeumo':'Winger','Jérémy Doku':'Winger','Bukayo Saka':'Winger','Cody Gakpo':'Forward','Erling Haaland':'Striker','Alexander Isak':'Striker','Dominic Solanke':'Striker','Rodrigo Muniz':'Striker'};
const finePrior={'Centre-back':.20,'Full-back':.24,'Defensive midfielder':.23,'Central midfielder':.28,'Attacking midfielder':.33,'Winger':.30,'Striker':.30};
const fplSource='https://fantasy.premierleague.com/api/bootstrap-static/';
const aliases={'AFC Bournemouth':'Bournemouth','Brighton & Hove Albion':'Brighton','Leeds United':'Leeds','Manchester City':'Man City','Manchester United':'Man Utd','Newcastle United':'Newcastle','Nottingham Forest':"Nott'm Forest",'Tottenham Hotspur':'Spurs'};
const statusNames={a:'Available',i:'Injured',d:'Doubtful',u:'Unavailable',s:'Suspended'};
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[^a-z0-9]/g,'');
const tokens=s=>String(s||'').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').split(/\s+/).filter(Boolean);
const statMap=new Map();
let feedState='snapshot',feedLoading=false,feedTried=false,feedMatchCount=0,feedTime='',opponentConfirmed=false;
function decodeSnapshot(){let hash=0;for(const ch of all.map(p=>p.id).join('\n'))hash=(Math.imul(hash,31)+ch.charCodeAt(0))>>>0;if(hash!==FPL_SNAPSHOT.rosterHash)return;const bytes=atob(FPL_SNAPSHOT.data);if(bytes.length!==all.length*6)return;for(let i=0;i<all.length;i++){let a=bytes.charCodeAt(6*i)|(bytes.charCodeAt(6*i+1)<<8)|(bytes.charCodeAt(6*i+2)<<16),b=bytes.charCodeAt(6*i+3)|(bytes.charCodeAt(6*i+4)<<8)|(bytes.charCodeAt(6*i+5)<<16);let minutes=a&2047;if(minutes===2047)continue;statMap.set(all[i].id,{minutes,g:(a>>11)&31,a:(a>>16)&31,miss:(a>>21)&7,xg:(b&4095)/100,fk:(b>>12)&15||null,pen:(b>>16)&15||null,status:'aidus'[((b>>20)&15)-1],source:'snapshot',date:FPL_SNAPSHOT.date,gameweek:FPL_SNAPSHOT.gameweek})}}
decodeSnapshot();
function eligiblePlayers(){return all.filter(p=>{const st=statMap.get(p.id);return st?st.minutes>0:(SHOOTING_HISTORY.players[p.id]?.seasons.find(r=>r.year===2026)?.n90||0)>0})}
function eventProfile(p){return FREE_KICK_DATA.players[p.id]||null}
function sbProfile(p){return STATSBOMB_FK.players[p.id]||null}
function combinedEventPrediction(p){const d=eventProfile(p),sb=sbProfile(p),w=.5;if(!d&&!sb)return FREE_KICK_DATA.ref;const fk=(d?.fk||0)+w*(sb?.fk.n||0),fg=(d?.fg||0)+w*(sb?.fk.g||0),pg=(d?.pg||0)+w*(sb?.pk.g||0),pn=(d?.pn||0)+w*(sb?.pk.n||0),lg=d?.lg||0,ln=d?.ln||0;const features=[(20.1168-20)/10,0,(fg+2)/(fk+30),(lg+2)/(ln+40),(pg+6)/(pn+8),Math.log1p(fk)/3];return 1/(1+Math.exp(-(FREE_KICK_DATA.intercept+features.reduce((v,x,i)=>v+x*FREE_KICK_DATA.coef[i],0))))}
function eventFactor(p){return clamp(1+.70*(combinedEventPrediction(p)/FREE_KICK_DATA.ref-1),.78,1.40)}
function directionalData(p){return PENALTY_DIRECTIONS.players[p.id]||null}
function directionalEffect(p){return 0}
function placementPreference(p){const sb=sbProfile(p),d=sb?.fk,pk=sb?.pk,so=sb?.shootout;const left=(d?.left||0)+.25*(pk?.left||0)+.10*(so?.left||0),right=(d?.right||0)+.25*(pk?.right||0)+.10*(so?.right||0),n=(d?.line||0)+.25*(pk?.line||0)+.10*(so?.line||0);return clamp(.12*(right-left)/(n+12),-.12,.12)}
function observedInterval(g,n){if(!n)return null;const z=1.96,p=g/n,den=1+z*z/n,mid=(p+z*z/(2*n))/den,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;return [Math.max(0,mid-h),Math.min(1,mid+h)]}
function evidenceCoverage(p,manualN=0,manualG=0){const d=eventProfile(p),sb=sbProfile(p),pl=d?.fk||0,ext=sb?.fk.n||0,n=pl+ext,g=(d?.fg||0)+(sb?.fk.g||0),iv=observedInterval(g,n),grade=n===0?'No recorded direct kicks':n<10?'Sparse':n<30?'Moderate':'Extensive';return {pl,ext,n,g,iv,grade,manualN,manualG}}
function coverageText(p,manualN=0,manualG=0){const c=evidenceCoverage(p,manualN,manualG);return 'Evidence: '+c.grade+' ('+c.pl+' PL + '+c.ext+' StatsBomb kicks). '+(c.n?'Observed '+c.g+'/'+c.n+'; 95% Wilson interval '+pct(c.iv[0])+'–'+pct(c.iv[1])+'. ':'')+(manualN?'Comparable trials: '+manualG+'/'+manualN+'. ':'')+'Interval applies to observed match data, not duel odds.'}
function shotFoot(p){if(p.legend)return p.foot;const e=evidence[p.name]?.foot;if(e)return e;const d=eventProfile(p)?.foot;if(!d)return 'unknown';let l=d.LeftFoot||0,r=d.RightFoot||0;return l+r<10?'unknown':l/(l+r)>.72?'left':r/(l+r)>.72?'right':'unknown'}
function fittedRange(s){const forward=s.dist*.9144,d=Math.hypot(forward,s.angle*7),angle=Math.atan2(Math.abs(s.angle)*7,forward),z=FREE_KICK_DATA.coef[0]*(d-20.1168)/10+FREE_KICK_DATA.coef[1]*angle;return clamp(Math.exp(z),.55,1.20)}

function setPieceBoost(p){const fk=statMap.get(p.id)?.fk;return fk===1?.04:fk===2?.025:fk===3?.015:fk>=4?.005:0}
function recentFK(p){
 const rows=RECENT_FREE_KICKS.goals[p.name]||[0,0,0];
 const total=rows.reduce((sum,g)=>sum+g,0),weighted=rows[0]*.64+rows[1]*.8+rows[2];
 return {rows,total,weighted,boost:.14*weighted/(weighted+2)};
}
// Common opponent estimate for the selected player and the league benchmark.
// Recent goals are an experience signal only: do not invent missing attempts.
function specialistEvidence(p,positionBase){
 const recent=recentFK(p),rank=statMap.get(p.id)?.fk,
 rankSupport=rank===1?.65:rank===2?.40:rank===3?.25:rank>=4?.10:0,
 support=Math.max(rankSupport,recent.weighted/(recent.weighted+2)),
 adjustedBase=positionBase+(.30-positionBase)*support,
 historyBoost=evidence[p.name]?.boost||0,liveBoost=setPieceBoost(p),
 boost=Math.max(historyBoost,liveBoost,recent.boost);
 const intl=typeof INTERNATIONAL_FK==='undefined'?null:INTERNATIONAL_FK.players[p.id],d=eventProfile(p),sb=sbProfile(p),n=(d?.fk||0)+.5*(sb?.fk.n||0),
 g=(d?.fg||0)+.5*(sb?.fk.g||0),ref=FREE_KICK_DATA.ref,
 observedRate=(g+30*ref)/(n+30),
 observedFactor=clamp(1+.35*(observedRate/ref-1),.85,1.45),
 fittedFactor=eventFactor(p),previousDirect=n?(fittedFactor+observedFactor)/2:fittedFactor, internationalFactor=intl?clamp(1+.70*(intl.p/INTERNATIONAL_FK.reference-1),.85,1.25):1, internationalWeight=intl&&INTERNATIONAL_FK.accepted?.25:0, directFactor=previousDirect*(1-internationalWeight)+internationalFactor*internationalWeight;
 return {recent,rank,support,adjustedBase,historyBoost,liveBoost,boost,observedN:n,observedG:g,observedRate,observedFactor,fittedFactor,directFactor,intl,internationalFactor,internationalWeight};
}
function opponentPrior(p){
 if(p.legend)return legendPrior(p);
 const e=evidence[p.name]||{},role=e.role||fine[p.name]||names[p.role],base=finePrior[role]||priors[p.role]||.23,
 specialist=specialistEvidence(p,base),shoot=shootingProxy(p),
 preTrial=(specialist.adjustedBase+specialist.boost)*shoot.factor*specialist.directFactor;
 return {e,role,base,shoot,preTrial,...specialist};
}
// Historical legends are their playing-era selves, not today's age or squad.
function legendPrior(p){
 const d=p.record,role=p.positions[0]==='CB'?'Centre-back':['LB','RB'].includes(p.positions[0])?'Full-back':p.positions[0]==='CDM'?'Defensive midfielder':p.positions[0]==='CM'?'Central midfielder':p.positions[0]==='CAM'?'Attacking midfielder':p.role==='FWD'?'Striker':names[p.role],
 base=finePrior[role]||priors[p.role]||.23,goals=Math.max(p.careerFK??0,p.knownFKMin??0,d.fg),support=goals/(goals+2),boost=.14*support,adjustedBase=base+(.30-base)*support,
 ref=FREE_KICK_DATA.ref,observedRate=(d.fg+30*ref)/(d.fk+30),directFactor=d.fk?clamp(1+.35*(observedRate/ref-1),.85,1.45):1,
 longRate=(d.lg+2)/(d.ln+40),penRate=(d.pg+6)/(d.pk+8),
 factor=clamp(1+.12*(longRate/.05-1)+.05*(penRate/.75-1),.90,1.12),
 shoot={...shootingProxy(p),factor},record=p.careerFK!=null?p.careerFK+' verified career PL direct-FK goals':d.fk?d.fg+' / '+d.fk+' sampled direct kicks':'Career direct-kick attempts not available',
 e={role,record,foot:p.foot,boost,href:p.careerFK!=null?'https://theanalyst.com/articles/most-free-kick-goals-premier-league':'https://www.xgtables.io/understat-data/',label:'PLAYING-ERA LEGEND',description:record};
 return {e,role,base,shoot,preTrial:(adjustedBase+boost)*factor*directFactor,recent:{total:0,rows:[0,0,0],weighted:0,boost:0},rank:null,support,adjustedBase,historyBoost:boost,liveBoost:0,boost,observedN:d.fk,observedG:d.fg,observedRate,observedFactor:directFactor,fittedFactor:1,directFactor,intl:d.fk?{n:d.fk,g:d.fg,xg:d.xg,p:observedRate}:null,internationalFactor:1,internationalWeight:0};
}
const seasonWeights=Object.fromEntries(SHOOTING_HISTORY.seasons.map(x=>[x.year,{...x,w:.8**(2026-x.year),accuracy:x.sot/x.sh,finishing:(x.goals-x.pk)/x.sot}]));
function shootingProxy(p){
 const d=SHOOTING_DATA.players[p.id],entry=SHOOTING_HISTORY.players[p.id],history=entry?.seasons||[];
 let sh=0,sot=0,g=0,expected=0,expectedG=0;
 for(const r of history){let k=seasonWeights[r.year];sh+=k.w*r.sh;sot+=k.w*r.sot;g+=k.w*(r.goals-r.pk);expected+=k.w*r.sh*k.accuracy;expectedG+=k.w*r.sot*k.finishing}
 const league=sh?expected/sh:seasonWeights[2026].accuracy,leagueG=sot?expectedG/sot:seasonWeights[2026].finishing;
 const rate=(sot+20*league)/(sh+20),finish=(g+15*leagueG)/(sot+15);
 const trained=TRAINED_SHOOTING.players[p.id],refA=TRAINED_SHOOTING.baseline[0],refF=TRAINED_SHOOTING.baseline[1];
 const predict=(i)=>trained?1/(1+Math.exp(-trained.features.reduce((sum,x,j)=>sum+x*TRAINED_SHOOTING.models[i].coefficients[j],0))):TRAINED_SHOOTING.baseline[i];
 const predA=predict(0),predF=predict(1);
 const accuracyFactor=clamp(1+.15*(predA/refA-1),.90,1.10),finishFactor=clamp(1+.06*(predF/refF-1),.96,1.04),heuristicFactor=clamp(1+.15*(rate/league-1),.90,1.10)*clamp(1+.06*(finish/leagueG-1),.96,1.04);
 const now=history.find(r=>r.year===2026),currentLeague=seasonWeights[2026],currentRate=now?(now.sot+20*currentLeague.accuracy)/(now.sh+20):currentLeague.accuracy,currentFinish=now?(now.goals-now.pk+15*currentLeague.finishing)/(now.sot+15):currentLeague.finishing;
 const currentFactor=clamp(1+.15*(currentRate/currentLeague.accuracy-1),.90,1.10)*clamp(1+.06*(currentFinish/currentLeague.finishing-1),.96,1.04);
 return {d,entry,history,now,sh,sot,g,league,leagueG,rate,finish,trained,refA,refF,predA,predF,heuristicFactor,accuracyFactor,finishFactor,currentFactor,factor:accuracyFactor*finishFactor};
}

function matchFeed(rows,roster=all){const chosen=roster.map(p=>{let ps=rows.filter(x=>norm(x.club)===norm(aliases[p.club]||p.club)&&!x.removed);let exact=ps.filter(x=>[x.first+' '+x.last,x.known,x.web,x.last].filter(Boolean).some(n=>norm(n)===norm(p.name)));if(exact.length===1)return exact[0];if(tokens(p.name).length>1){let cand=ps.filter(x=>tokens(p.name).every(t=>tokens([x.first,x.last,x.known,x.web].join(' ')).includes(t)));if(cand.length===1)return cand[0]}return null});const counts={};for(const r of chosen)if(r)counts[r.code]=(counts[r.code]||0)+1;return chosen.map(r=>r&&counts[r.code]===1?r:null)}
const initialRoster=[...all];
function reconcileRoster(rows,baseline,clubNames,aliases){
 const clubMap=new Map(clubNames.flatMap(c=>[[norm(c),c],[norm(aliases[c]||c),c]])),roleSet=['GK','DEF','MID','FWD'];
 const valid=rows.filter(r=>clubMap.has(norm(r.club))&&roleSet.includes(r.role)&&Number.isInteger(r.code)&&r.code>0&&Number.isFinite(r.minutes)&&r.minutes>=0&&!r.removed);
 if(valid.length<300||new Set(valid.map(r=>r.code)).size!==valid.length||new Set(valid.map(r=>clubMap.get(norm(r.club)))).size!==20)return null;
 const used=new Set(),results=[],localMatches=new Map((typeof matchFeed==='function'?matchFeed(rows,baseline):[]).flatMap((row,i)=>row?[[row.code,baseline[i]]]:[]));
 const reserved=new Set([...localMatches.values()].map(p=>p.id));for(const r of valid){const club=clubMap.get(norm(r.club)),full=(r.known||r.first+' '+r.last).trim(),keys=[r.first+' '+r.last,r.known].filter(Boolean).map(norm);
  const exact=baseline.filter(p=>keys.includes(norm(p.name))&&!used.has(p.id)&&!reserved.has(p.id));const local=exact.filter(p=>p.club===club);
  const mapped=localMatches.get(r.code);const found=mapped&&!used.has(mapped.id)?mapped:local.length===1?local[0]:exact.length===1?exact[0]:null;
  const player=found?{...found,club,role:r.role,number:found.club===club?found.number:null,liveCode:r.code}:{name:full,club,role:r.role,id:'live|'+r.code,liveCode:r.code,number:null};
  if(found)used.add(found.id);results.push({player,row:r});
 }
 return results;
}
let pendingFeed=null;
function applyPendingFeed(){if(!pendingFeed||playing||matchLocked&&!done||view!=='opponent')return;const {d,matched}=pendingFeed;pendingFeed=null;feedTime=d.fetchedAt;const reconciled=reconcileRoster(d.players,initialRoster,Object.keys(SQUADS),aliases);
 if(reconciled){const oldId=selected.id;all.splice(0,all.length,...reconciled.map(x=>x.player));for(const key of Object.keys(playerMap))delete playerMap[key];statMap.clear();for(const {player,row} of reconciled){playerMap[player.id]=player;statMap.set(player.id,{...row,source:d.stale?'cached':'live',date:d.fetchedAt,gameweek:d.gameweek})}feedMatchCount=reconciled.length;if(playerMap[oldId]&&!selected.legend)setOpponent(playerMap[oldId]);}
 else{feedMatchCount=matched.filter(Boolean).length;for(let i=0;i<all.length;i++){let p=matched[i];if(p)statMap.set(all[i].id,{...p,source:d.stale?'cached':'live',date:d.fetchedAt,gameweek:d.gameweek})}}
 feedState=d.stale?'cached':'live';if(!selected.legend)options(true)}
async function refreshFeed(){if(feedLoading||matchLocked&&!done||playing)return;feedLoading=true;feedTried=true;renderFeedStatus();try{let res=await fetch('/api/fpl',{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error('feed unavailable');let d=await res.json();if(!Array.isArray(d.players)||d.players.length<300||d.season!=='2026/27'||!d.fetchedAt)throw Error('invalid feed');let matched=matchFeed(d.players);if(matched.filter(Boolean).length<300&&!reconcileRoster(d.players,initialRoster,Object.keys(SQUADS),aliases))throw Error('insufficient matches');pendingFeed={d,matched};applyPendingFeed();}catch{feedState='unavailable'}finally{feedLoading=false;renderFeedStatus();update()}}
function formatFeedDate(d){return d?new Date(d.length===10?d+'T12:00:00Z':d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/New_York'}):'Unknown'}
function validOpponentChoice(choice,id){return !!choice&&!choice.disabled&&choice.value===id}
function renderFeedStatus(){const x=$('feedStatus');if(!x)return;x.textContent=feedLoading?'Refreshing FPL season feed…':feedState==='live'?'FPL refreshed · '+feedMatchCount+' players':feedState==='cached'?'Cached FPL feed · '+feedMatchCount+' players':feedState==='unavailable'?(feedTime?'Refresh unavailable · last valid data':'Dec 23 snapshot · refresh unavailable'):'GW16 snapshot · Dec 23, 2026';$('refreshStats').disabled=feedLoading||playing||matchLocked&&!done;const choice=$('player').selectedOptions[0];$('confirmOpponent').disabled=!validOpponentChoice(choice,selected.id)||playing||matchLocked&&!done}
function statText(v){return v===null||v===undefined?'—':String(v)}
function renderOpponentStats(rd){if(selected.legend){renderLegendArena(rd);return}let p=selected,st=statMap.get(p.id),src=st?st.source==='snapshot'?'Snapshot':st.source==='cached'?'Cached feed':'Refreshed feed':'No matched data';$('statDate').textContent=st?src+' · GW'+st.gameweek+' · '+formatFeedDate(st.date):src;$('squadSource').href=SOURCES[p.club]||'https://www.premierleague.com/en/clubs';const history=$('historyLinks');history.replaceChildren();for(const [label,url] of [['Historical record',rd.e.href],['Player profile',rd.e.extra],['Body metrics',rd.e.body],['Penalty record',rd.e.pen],['Recent PL direct-FK goals',RECENT_FREE_KICKS.source]])if(url){const link=document.createElement('a');link.textContent=label;link.href=url;link.target='_blank';link.rel='noopener';history.append(link)}
let games=st&&st.minutes>0?st.minutes/90:0;const numv=v=>v===null||v===undefined?'—':Number(v).toLocaleString('en-US');
const rows=[['Minutes',numv(st?.minutes)],['Goals',numv(st?.g)],['Assists',numv(st?.a)],['Expected goals',st&&st.xg!=null?Number(st.xg).toFixed(2):'—'],['Goals / 90',st&&games?(st.g/games).toFixed(2):'—'],['xG / 90',st&&games?(st.xg/games).toFixed(2):'—']];
$('seasonStats').innerHTML=rows.map(([l,v])=>'<div><span>'+tip(l)+'</span><strong>'+v+'</strong></div>').join('');
let ranks=[['Penalty order',st?st.pen?'#'+st.pen:'Not listed':'Unknown'],['Penalties missed',statText(st?.miss)],['Historical direct free-kick record',rd.e.record||'—'],['PL direct-FK goals (2024–27)',rd.recent.total+' · '+rd.recent.rows.join(' / ')+' by season'],['International direct-FK record (2017–26)',rd.intl?rd.intl.g+' / '+rd.intl.n+' attempts':'No matched record'],['International FK goals above xG',rd.intl?(rd.intl.g-rd.intl.xg).toFixed(2):'—']];
const ed=eventProfile(p);if(ed){ranks.push(['Direct free kicks (2021–26)',ed.fg+' / '+ed.fk],['Last recorded direct free kick',ed.lastFK||'—'],['Long-range goals (18m+)',ed.lg+' / '+ed.ln],['Penalties (2021–26)',ed.pg+' / '+ed.pn])}
const dp=sbProfile(p);if(dp){ranks.push(['Penalty goal-line endpoints (L / C / R)',dp.pk.left+' / '+dp.pk.center+' / '+dp.pk.right])}
$('setPieceStats').innerHTML=ranks.map(([l,v])=>'<div><span>'+tip(l)+'</span><b>'+v+'</b></div>').join('');
$('statCaveat').textContent='';
const h=rd.shoot,sd=h.now;let shootingRows=[['Shots',statText(sd?.sh)],['On target',statText(sd?.sot)],['On target %',sd&&sd.sh?pct(sd.sot/sd.sh):'—'],['Shots / 90',sd&&sd.n90?(sd.sh/sd.n90).toFixed(2):'—'],['Non-pen. goals',sd?sd.goals-sd.pk:'—'],['Penalties',sd?sd.pk+' / '+sd.pkatt:'—']];
$('shootingStats').innerHTML=shootingRows.map(([l,v])=>'<div><span>'+tip(l)+'</span><strong>'+v+'</strong></div>').join('');
const total=h.history.reduce((a,r)=>({sh:a.sh+r.sh,sot:a.sot+r.sot,g:a.g+r.goals,pk:a.pk+r.pk,pkatt:a.pkatt+r.pkatt}),{sh:0,sot:0,g:0,pk:0,pkatt:0});
$('historySummary').textContent=h.history.length?h.history.length+' of 6 seasons · '+total.sh+' shots · '+total.g+' goals · '+total.pk+' / '+total.pkatt+' penalties':'No matched PL shooting history';
$('shootingHistory').innerHTML='<table class="history-table"><thead><tr><th>Season / club</th><th>'+tip('90s')+'</th><th>'+tip('Sh')+'</th><th>'+tip('SoT')+'</th><th>'+tip('SoT%')+'</th><th>'+tip('Gls')+'</th><th>'+tip('PK')+'</th></tr></thead><tbody>'+SHOOTING_HISTORY.seasons.map(k=>{const r=h.history.find(x=>x.year===k.year);return '<tr><th>'+k.season+(k.year===2026?'*':'')+'<small>'+ (r?r.clubs.join(' / '):'No matched record')+'</small></th>'+ (r?'<td>'+r.n90.toFixed(1)+'</td><td>'+r.sh+'</td><td>'+r.sot+'</td><td>'+ (r.sh?pct(r.sot/r.sh):'—')+'</td><td>'+r.goals+'</td><td>'+r.pk+'/'+r.pkatt+'</td>':'<td colspan="6" class="missing">—</td>')+'</tr>'}).join('')+'</tbody></table>';
const change=(rd.preTrial-rd.base)*100;
$('shootingRatios').innerHTML=[['Predicted shot accuracy',h.trained?pct(h.predA)+' vs '+pct(h.refA)+' league':'—'],['Predicted finishing on target',h.trained?pct(h.predF)+' vs '+pct(h.refF)+' league':'—'],['Fitted match free-kick rate (22 yd)',pct(combinedEventPrediction(p))],['PL direct-FK goals · Dec 24, 2026',rd.recent.total+' ('+rd.recent.rows.join(' / ')+')'],['Hierarchical match rate',rd.intl?pct(rd.intl.p)+' · 22 yd, central':'No matched attempts'],['International transfer',rd.internationalFactor.toFixed(3)+'× ('+pct(rd.internationalWeight)+' weight)'],['Combined direct-FK transfer',rd.directFactor.toFixed(3)+'×'],['Change to matchup base',(change>=0?'+':'')+change.toFixed(2)+' percentage points']].map(([l,v])=>'<div><span>'+tip(l)+'</span><b>'+v+'</b></div>').join('');
$('shootingNote').textContent='Recent seasons carry more weight. Goals without attempts count as experience, not conversion. See Methodology.';
$('opBase').textContent=pct(rd.p);$('opEstimate').textContent='Estimated chance of scoring one free kick before shot settings.';
$('arenaName').textContent=p.name;$('arenaClub').textContent=p.club+' · '+positionText(p);$('arenaStats').innerHTML='<span>Base conversion <b>'+pct(rd.p)+'</b></span><span>Season stats <b>'+src+'</b></span>';renderFeedStatus();renderDirection(p);}
let selected=eligiblePlayers().find(p=>p.name==='Virgil van Dijk')||eligiblePlayers()[0]||all[0], foot='right', aim={x:.8,y:.82},playing=false,done=false,round=0,score=[0,0],results=[[],[]],animation=null,dragging=false,photoToken=0, matchLocked=false, fixedSetup=null, hasProfile=false, ledger=[], view="start", started=false;
$('playerCount').textContent=eligiblePlayers().length;$('club').innerHTML='<option value="all">All 20 clubs</option>'+Object.keys(SQUADS).sort().map(x=>'<option>'+x+'</option>').join('');
$('club').value=selected.club;$('sources').innerHTML=Object.entries(SOURCES).sort().map(([club,url])=>'<a href="'+url+'" target="_blank" rel="noopener">'+club+'</a>').join('');
function isSpecialist(p){return p.legend?(p.careerFK||p.knownFKMin||0)>=2:(recentFK(p).total>0||(statMap.get(p.id)?.fk>0&&statMap.get(p.id)?.fk<=3))}
// Match full names, surnames, initials, accents and small typing errors.
function searchNameKey(value){return String(value).toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[øłđßæœ]/g,c=>({'ø':'o','ł':'l','đ':'d','ß':'ss','æ':'ae','œ':'oe'}[c])).replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
function nameDistance(a,b){
 const d=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i===0?j:j===0?i:0));
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
  d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
 }
 return d[a.length][b.length];
}
function playerSearchRank(name,query){
 const key=searchNameKey(name),q=searchNameKey(query).replace(/\bvan dyck\b/g,'van dijk');if(!q)return 0;
 if(key===q)return 1000;
 if(key.replace(/ /g,'')===q.replace(/ /g,''))return 990;
 const words=key.split(' '),terms=q.split(' ');
 if(words.includes(q))return 950;
 if(key.startsWith(q+' '))return 930;
 if(key.includes(q))return 900;
 // Match each search term against a distinct name part, in either order.
 const used=new Set();let score=0;
 for(const term of terms){let best=-1,rank=-1;
  for(let i=0;i<words.length;i++){if(used.has(i))continue;const w=words[i];
   let r=w===term?80:w.startsWith(term)?(term.length===1?45:65):-1;
   if(r<0&&term.length>=4&&Math.abs(w.length-term.length)<=(term.length>=7?2:1)){const diff=nameDistance(w,term);if(diff<=(term.length>=7?2:1))r=35-diff*5}
   if(r>rank){rank=r;best=i}
  }
  if(best<0)return -1;used.add(best);score+=rank;
 }
 return 500+score/terms.length;
}
function searchPlayers(list,query){return list.map(p=>({p,rank:playerSearchRank(p.name,query)})).filter(x=>x.rank>=0).sort((a,b)=>b.rank-a.rank||a.p.name.localeCompare(b.p.name)).map(x=>x.p)}
function options(keep=true){
 const c=$('club').value,r=$('roleFilter').value,s=$('searchPlayer').value.trim(),mf=$('matchFilter').value;
 let list=eligiblePlayers().filter(p=>(c==='all'||p.club===c)&&(r==='all'||p.role===r));
 if(mf==='specialist'||mf==='non')list=list.filter(p=>isSpecialist(p)===(mf==='specialist'));
 if(s)list=searchPlayers(list,s);else if(mf==='closest')list.sort((a,b)=>Math.abs(defaultRival(a).p-baseUser())-Math.abs(defaultRival(b).p-baseUser()));
 const picker=$('player');picker.replaceChildren();
 for(const p of list){const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.name+' · '+(c==='all'?p.club+' · ':'')+positionText(p);picker.append(opt)}
 if(list.length){const choice=keep&&list.some(p=>p.id===selected.id)?selected:list[0];picker.value=choice.id;if(choice.id!==selected.id)setOpponent(choice)}
 else{const opt=document.createElement('option');opt.textContent='No matching players';opt.value='';opt.disabled=true;opt.selected=true;picker.append(opt)}
 picker.disabled=!list.length;document.querySelector('.opponent-detail').hidden=!list.length;
 $('matchCount').textContent=list.length?(s?list.length+' matching player'+(list.length===1?'':'s'):list.length+' eligible players'):'No matches. Try another name or clear filters.';
 $('clearFilters').hidden=!s&&c==='all'&&r==='all'&&mf==='all';$('playerCount').textContent=eligiblePlayers().length;renderFeedStatus();
}
function handlePlayerSearch(){if($('searchPlayer').value.trim()){$('club').value='all';$('roleFilter').value='all';$('matchFilter').value='all'}options(false)}
function initials(n){return n.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()}
function setAvatar(name,url,source){for(const id of ['playerAvatar','scoreAvatar','arenaAvatar']){let box=$(id);box.textContent=initials(name);if(url){const im=new Image();im.alt=name+' portrait';im.src=url;im.onerror=()=>{if(box.contains(im))box.textContent=initials(name)};box.append(im);im.onload=()=>{if(box.contains(im))box.firstChild?.nodeType===3&&box.firstChild.remove()};}}
$('portraitSource').textContent='';if(url&&source){const a=document.createElement('a');a.href=source;a.target='_blank';a.rel='noopener';a.textContent='Portrait source';$('portraitSource').append(a)}else $('portraitSource').textContent='No portrait available.'}
const photoCache=new Map();
async function photo(p){let token=++photoToken;if(PORTRAITS[p.name]){setAvatar(p.name,...PORTRAITS[p.name]);return}setAvatar(p.name,null,null);if(typeof readPortrait==='function'){const saved=readPortrait(p.name);if(saved){setAvatar(p.name,...saved);return}}if(photoCache.has(p.name)){let v=photoCache.get(p.name);if(v)setAvatar(p.name,...v);return}
try{let params=new URLSearchParams({action:'query',format:'json',origin:'*',redirects:'1',prop:'pageimages|description',pithumbsize:'200',titles:p.name});let response=await fetch('https://en.wikipedia.org/w/api.php?'+params,{signal:AbortSignal.timeout(5000)});if(!response.ok)throw Error('no picture');let data=await response.json(),page=Object.values(data.query?.pages||{})[0],desc=(page?.description||'').toLowerCase();let norm=x=>x.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');if(page?.thumbnail?.source&&/(footballer|soccer player|football player)/.test(desc)&&norm(page.title).includes(norm(p.name))){let pair=[page.thumbnail.source,'https://en.wikipedia.org/?curid='+page.pageid];photoCache.set(p.name,pair);if(typeof storePortrait==='function')storePortrait(p.name,pair);if(token===photoToken)setAvatar(p.name,...pair)}else photoCache.set(p.name,null)}catch{photoCache.set(p.name,null)}}
function clearEvidence(){['fkGoals','fkAttempts','leftGoals','leftAttempts','rightGoals','rightAttempts'].forEach(id=>$(id).value=0);$('rivalFoot').value='unknown';$('customBase').checked=false;$('customRate').value=22}
function setOpponent(p){if(!p||playing||(matchLocked&&!done))return;applyClub(p.club);let changed=p.id!==selected.id;selected=p;if(changed){opponentConfirmed=false;clearEvidence();resetMatch();document.querySelectorAll('.navitem[data-view=play],.navitem[data-view=lab]').forEach(b=>b.disabled=true)}const e=p.legend?legendPrior(p).e:evidence[p.name]||{},role=e.role||fine[p.name]||names[p.role];$('playerName').textContent=p.name;renderPositionBadge(p);$('playerClub').textContent=p.club+(p.number?' · #'+p.number:'')+(p.legend?' · Legend':'');$('playerBio').textContent=[e.age?e.age+'y':null,e.height?formatMeasurement(e.height,'height'):null,e.weight?formatMeasurement(e.weight,'weight'):null,e.foot?e.foot+' foot':null].filter(Boolean).join(' · ');$('playerBio').hidden=!$('playerBio').textContent;$('scoreName').textContent=(p.name==='Virgil van Dijk'?'Van Dijk':p.name.split(' ').slice(-1)[0]).toUpperCase();$('evidenceBadge').textContent=e.label||'';$('evidenceText').textContent=e.description||'';$('evidenceBadge').closest('.evidenceTag').hidden=!(e.description||e.href||e.extra||e.body||e.pen);if(view!=='start'&&view!=='home')photo(p);update()}
function userPrior(){let exp=[.025,.055,.095,.15,.205,.255,.30,.28][num('level',2)],pr=[0,.025,.055,.09][num('practice',1)];return (exp+pr)*(.75+.05*num('technique',5))*(foot==='both'?1.06:1)}
let trialCalibration=null;
function referenceCalibration(prior,before,attempts,goals){const posterior=(goals+10*before)/(attempts+10);return clamp(prior*posterior/Math.max(.005,before),.005,.8)}
function clearReferenceCalibration(){if(!trialCalibration)return;trialCalibration=null;$('calibrate').checked=false;$('calFields').hidden=true;}
function currentTrialCalibration(){return trialCalibration&&$('calibrate').checked&&typeof trialProfile==='function'&&trialCalibration.profile===JSON.stringify(trialProfile())&&num('attempts')===trialCalibration.attempts&&num('goals')===trialCalibration.goals?trialCalibration:null}
function baseUser(){let p=userPrior();if(currentTrialCalibration())return trialCalibration.base;if(trialCalibration&&$('calibrate').checked)return p;if($('calibrate').checked){let a=clamp(num('attempts',20),1,1000),g=clamp(num('goals'),0,a);p=(g+10*p)/(a+10)}return clamp(p,.005,.8)}
function bodyProxy(age,h,w,strength=5){let H=.20*clamp((h-178)/178,-.24,.24),M=.10*clamp((w-75)/75,-.35,.35),A=-.004*Math.abs(age-25),S=.047*(strength-5);return clamp(1+H+M+A+S,.65,1.45)}
function userBody(){return bodyProxy(clamp(num('age',22),10,75),clamp(num('height',178),110,230),clamp(num('weight',75),20,180),num('strength',5))}
function rivalData(){let prior=opponentPrior(selected),{e,preTrial}=prior,p=preTrial,n=clamp(num('fkAttempts'),0,5000),g=clamp(num('fkGoals'),0,n);if(n)p=(g+10*p)/(n+10);if($('customBase').checked)p=clamp(num('customRate',22),1,90)/100;const d=directionalData(selected),lf=clamp(num('leftAttempts'),0,5000),rf=clamp(num('rightAttempts'),0,5000),lg=clamp(num('leftGoals'),0,lf),rg=clamp(num('rightGoals'),0,rf),l=(lg+6)/(lf+8),r=(rg+6)/(rf+8);return {...prior,p:clamp(p,.005,.8),foot:$('rivalFoot').value!=='unknown'?$('rivalFoot').value:shotFoot(selected),body:e.age&&e.height&&e.weight?bodyProxy(e.age,e.height,e.weight,5):1,side:lf||rf?clamp((r-l)*.10,-.07,.07):0,preference:placementPreference(selected),lf,rf,l,r,n,g,d}}
function setup(){return {wall:num("wall")/100,dist:num("distance"),angle:num("angle"),wallSize:num("wallSize"),...(matchLocked?fixedSetup:{}),power:num("power")/100,curve:num("curve")/100}}
function factors(base,body,f,t,s,side=0,tech=5){let dist=s.dist,desired=clamp((.70+(dist-22)*.015+Math.abs(s.curve)*.08)/body,.45,.96);let power=clamp(1-Math.abs(s.power-desired)*(1.85-.06*tech),.45,1.05);const flight=flightWall(body,t,s,tech),block=statsbombBlock(s,flight);let over=flight.over,loft=flight.wallZ,wall=clamp((block.accepted?.70*(.55+.55*flight.clear)+.30*block.relative:(.55+.55*flight.clear))*(.55+.45*flight.feasible),.30,1.10);power*=clamp(Math.exp(-.55*Math.max(0,flight.time-1.05)),.55,1);let natural=f==='right'?1:f==='left'?-1:0;let required=clamp(t.x*.38-s.angle*.44,-.85,.85);let curve=clamp(1-Math.abs(s.curve-required)*(.47-.02*tech),.60,1.03);if(natural&&s.curve*natural<-.10)curve*=.92;let placement=clamp(.87+Math.abs(t.x)*.30+(t.y>.64?.04:0)-Math.max(0,Math.abs(t.x)-.85)*.8-Math.max(0,t.y-.88)*.75,.80,1.20);let range=fittedRange(s);let directional=1+side*t.x;
 const spreadX=(.20+.065*(10-tech))*dist/22,spreadZ=(.12+.040*(10-tech))*dist/22;
 const cdf=x=>1/(1+Math.exp(-1.702*x)),goalY=flight.goalY,goalZ=flight.goalZ;
 const onFrame=clamp((cdf((3.55-goalY)/spreadX)-cdf((-3.55-goalY)/spreadX))*(cdf((2.33-goalZ)/spreadZ)-cdf((.11-goalZ)/spreadZ)),.05,1);
 const keeperY=clamp(-.70*s.wall+.20*s.angle,-.95,.95),visibleTime=Math.max(.10,flight.time-.24-.14*(1-flight.clear)),reach=.65+Math.min(1.85,2.05*visibleTime),targetReach=Math.hypot(goalY-keeperY,(goalZ-1.05)*.72);
 const keeperReach=1/(1+Math.exp((targetReach-reach)/.42)),dispersionFactor=clamp(onFrame/.90,.62,1.10),keeperFactor=clamp((1-.72*keeperReach)/.78,.65,1.15);
 placement*=dispersionFactor*keeperFactor;
 const blockChance=clamp(.65*(1-flight.clear)+.35*block.geometry,.02,.90);
 const available=Math.max(.005,(1-blockChance)*onFrame),p=clamp(base*power*wall*curve*placement*range*directional,.005,Math.min(.8,available));
 return {p,base,power,wall,curve,placement,range,directional,spreadX,spreadZ,goalY,goalZ,onFrame,keeperY,keeperReach,dispersionFactor,keeperFactor,blockChance,available,desired,over,loft,body,required,speed:flight.speed,flightTime:flight.time,elevation:flight.elevation,wallHeight:flight.wallZ,wallMargin:flight.margin,clear:flight.clear,feasibility:flight.feasible,blockP:block.geometry,blockBase:block.baseline}}
const corners=[{x:-.8,y:.82,k:'tl'},{x:.8,y:.82,k:'tr'},{x:-.8,y:.16,k:'bl'},{x:.8,y:.16,k:'br'}];
function rivalShot(t,s,rd){const required=clamp(t.x*.38-s.angle*.44,-.85,.85),natural=rd.foot==='right'?1:rd.foot==='left'?-1:0;let best=null;for(const shift of [-.2,0,.2]){const curve=natural?clamp(required+shift,natural===1?-.12:-.8,natural===1?.8:.12):clamp(required+shift,-1,1),ideal=clamp((.70+(s.dist-22)*.015+Math.abs(curve)*.08)/rd.body,.45,.96);for(const gap of [-.12,0,.12]){const power=clamp(ideal+gap,.25,1),rs={...s,power,curve},v={target:t,settings:rs,...factors(rd.p,rd.body,rd.foot,t,rs,rd.side||0)};if(!best||v.p>best.p)best=v}}return best}
function rivalBest(s,r){return [-.8,0,.8].flatMap(x=>[.16,.5,.82].map(y=>({x,y}))).map(t=>rivalShot(t,s,r)).sort((a,b)=>b.p*(1+(r.preference||0)*b.target.x)-a.p*(1+(r.preference||0)*a.target.x))[0]}
function pmf(n,p){let a=[1];for(let k=0;k<n;k++){let next=Array(k+2).fill(0);for(let i=0;i<a.length;i++){next[i]+=a[i]*(1-p);next[i+1]+=a[i]*p}a=next}return a}
function odds(p,q,n=5,initial=[0,0],rivalRemaining=n){let a=pmf(n,p),b=pmf(rivalRemaining,q),v=[0,0,0];for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){let x=initial[0]+i,y=initial[1]+j;v[x>y?0:x===y?1:2]+=a[i]*b[j]}return v}
function liveOdds(p,q){return odds(p,q,5-results[0].length,score,5-results[1].length)}
function paintLiveOdds(o){$('winPct').textContent=pct(o[0]);$('draw').textContent=pct(o[1]);$('loss').textContent=pct(o[2]);['Win','Draw','Loss'].forEach((label,i)=>{$('bar'+label).style.width=pct(o[i])});$('liveOddsBar').setAttribute('aria-label',o.map((v,i)=>['Win','Draw','Loss'][i]+' '+pct(v)).join(', '))}
function renderLiveOdds(o){if(typeof animateOdds==='function'){animateOdds(o);return;}paintLiveOdds(o)}
function defaultRival(player){let {e,preTrial}=opponentPrior(player);return {p:clamp(preTrial,.005,.8),foot:shotFoot(player),body:e.age&&e.height&&e.weight?bodyProxy(e.age,e.height,e.weight,5):1,side:0,preference:placementPreference(player)}}
// Aiming and curve adjustments do not alter the opponent's optimal shot when
// the wall, distance and angle are unchanged. Cache those league-wide rates.
let leagueCache={key:null,rows:[]},leagueWorker=null,leaguePending=null,leagueInputs=null;
function leagueRates(s,eligible){const key=[s.wall,s.dist,s.angle,s.wallSize,feedTime,eligible.length].join('|');if(leagueCache.key===key)return leagueCache.rows;
 if(typeof Worker!=='undefined'&&!leagueWorkerFailed){try{if(!leagueWorker){leagueWorker=new Worker('/league-worker.js');leagueWorker.onmessage=e=>{leagueCache={key:e.data.key,rows:e.data.rows};leaguePending=null;update()};leagueWorker.onerror=()=>{leagueWorker.terminate();leagueWorker=null;leaguePending=null;leagueWorkerFailed=true;update()}}if(!leagueWorkerFailed){if(leaguePending===null){leaguePending=key;const feedKey=feedTime+'|'+eligible.length;if(!leagueInputs||leagueInputs.key!==feedKey)leagueInputs={key:feedKey,players:eligible.map(p=>({id:p.id,role:p.role,r:defaultRival(p)}))};leagueWorker.postMessage({key,s,players:leagueInputs.players})}return []}}catch{leagueWorkerFailed=true}}
 leagueCache={key,rows:eligible.map(p=>({id:p.id,role:p.role,p:rivalBest(s,defaultRival(p)).p}))};return leagueCache.rows}
let leagueWorkerFailed=false;
function update(){if(view==='start'||view==='home'){$('strengthOut').textContent=num('strength',5)+' / 10';$('techniqueOut').textContent=num('technique',5)+' / 10';$('calFields').hidden=!$('calibrate').checked;$('goals').required=$('attempts').required=$('calibrate').checked;return}const s=setup(),body=userBody(),base=baseUser(),rd=rivalData(),f=factors(base,body,foot,aim,s,0,num('technique',5)),r=rivalBest(s,rd),o=liveOdds(f.p,r.p);$('profileDesc').textContent=$('level').selectedOptions[0].textContent;$('baseRate').textContent=pct(base);$('powerIndex').textContent=Math.round(body*100);$('powerIndexBar').style.width=(body/1.45*100)+'%';$('strengthOut').textContent=num('strength',5)+' / 10';$('techniqueOut').textContent=num('technique',5)+' / 10';$('calFields').hidden=!$('calibrate').checked;$('customBaseWrap').hidden=!$('customBase').checked;
$('powerOut').textContent=Math.round(s.power*100)+'%';$('curveOut').textContent=s.curve===0?'0':Math.round(Math.abs(s.curve)*100)+'% '+(s.curve>0?'R':'L');$('wallOut').textContent=s.wall===0?'CENTER':Math.round(Math.abs(s.wall)*100)+'% '+(s.wall>0?'R':'L');$('distanceOut').textContent=s.dist+' yd';$('hudDistance').textContent=s.dist+' YDS';$('hudAngle').textContent=s.angle===0?'CENTRAL':s.angle<0?'LEFT':'RIGHT';renderLiveOdds(o);$('yourShot').textContent=pct(f.p);$('rivalShot').textContent=pct(r.p);let sum=0,higher=0,group={GK:[0,0],DEF:[0,0],MID:[0,0],FWD:[0,0]};const eligible=eligiblePlayers();const leagueRows=leagueRates(s,eligible);for(const rr of leagueRows){const w=odds(f.p,rr.p)[0];sum+=w;higher+=f.p>rr.p?1:0;group[rr.role][0]+=w;group[rr.role][1]++} $('leagueWin').textContent=pct(sum/Math.max(1,eligiblePlayers().length))+' WIN';$('leagueAbility').textContent='Your estimated goal rate exceeds '+Math.round(higher/Math.max(1,eligiblePlayers().length)*100)+'% of players in this setup.';$('leagueRoles').innerHTML='<h3>League benchmark by position</h3>'+Object.entries(group).map(([k,v])=>'<div class="league-row"><span>'+names[k]+'</span><b>'+pct(v[0]/Math.max(1,v[1]))+' win</b></div>').join('');
if(!leagueRows.length){$('leagueWin').textContent='Calculating…';$('leagueAbility').textContent='Updating league odds…';$('leagueRoles').textContent='Calculating…'}
renderHeat(base,body,s,rd,f);
$('factorList').innerHTML=[['Base goal rate',f.base,'base'],['Power fit',f.power],['Wall clearance',f.wall],['Curve / foot fit',f.curve],['Placement',f.placement],['Distance',f.range]].map(([label,v,type])=>'<div class="factor"><span>'+tip(label)+'</span><div class="factortrack"><i style="width:'+clamp(type==='base'?v*100:v/1.25*100,0,100)+'%;background:'+(type==='base'||v>=.95?'var(--lab-jerseyInk)':'var(--lab-bootInk)')+'"></i></div><strong>'+(type==='base'?pct(v):v.toFixed(2)+'×')+'</strong></div>').join('');
const e=rd.e;let modelRows=[['Football positions',positionText(selected)],['Official position group',names[selected.role]],['Modeled role',rd.role],['Positional prior',pct(rd.base)],['Specialist-adjusted starting rate',pct(rd.adjustedBase)],['Recent PL direct-FK goals',rd.recent.total+' ('+rd.recent.rows.join(' / ')+')'],['Recent scoring bump','+'+(rd.recent.boost*100).toFixed(1)+' pp (assumed)'],['Historical experience bump',e.boost?'+'+(e.boost*100).toFixed(1)+' pp (assumed)':'None'],['Direct FK order bump','+'+(rd.liveBoost*100).toFixed(1)+' pp (assumed)'],['Applied evidence bump','+'+(rd.boost*100).toFixed(1)+' pp (maximum, not sum)'],['Smoothed historical FK conversion',rd.observedN?pct(rd.observedRate):'No observed attempts'],['Hierarchical match rate',rd.intl?pct(rd.intl.p)+' · 22 yd, central':'No matched attempts'],['International transfer',rd.internationalFactor.toFixed(3)+'× ('+pct(rd.internationalWeight)+' weight)'],['Combined direct-FK transfer',rd.directFactor.toFixed(3)+'×'],['Trained shooting proxy',rd.shoot.factor.toFixed(3)+'× (learned forecast, assumed FK transfer)'],['Observed record',e.record||'Unavailable'],['Directional shot evidence',rd.lf||rd.rf?'User supplied · '+rd.lf+' L / '+rd.rf+' R':sbProfile(selected)?'StatsBomb · '+sbProfile(selected).fk.line+' FK / '+sbProfile(selected).pk.line+' penalty goal-line endpoints':'No matching goal-line endpoints'],['Observed placement preference',rd.preference?(rd.preference>0?'+':'')+(rd.preference*100).toFixed(1)+'% right target ranking':'Neutral'],['Rival striking capacity',Math.round(rd.body*100)+(e.age?' (body data)':' (reference)')],['Effective base goal rate',pct(rd.p)]];renderOpponentModel(modelRows,['Football positions','Effective base goal rate','Recent PL direct-FK goals','Smoothed historical FK conversion','Observed record','Rival striking capacity'],rd);renderCalculation(s,body,base,rd,f,r,o,group,sum,higher);if(!leagueRows.length)$('calcLeague').textContent='Calculating…';if(typeof renderTrialBanner==='function')renderTrialBanner(s,body,r,base);if(selected.legend)renderLegendMath(rd);renderOpponentStats(rd);renderPlayer();renderPostMatch();if(view==='opponent'&&typeof renderMatchupPreview==='function')renderMatchupPreview(s,f);drawPitch()}
function renderOpponentModel(rows,summaryLabels,rd){
 const format=([l,v])=>'<div><span>'+tip(l)+'</span><b>'+esc(v)+'</b></div>';
 const byLabel=new Map(rows);
 const summary=summaryLabels.filter(l=>byLabel.has(l)).map(l=>[l,byLabel.get(l)]);
 $('opponentModel').innerHTML=summary.map(format).join('');
 let more=rows.filter(([l])=>!summaryLabels.includes(l)).map(format).join('');
 if(!selected.legend)more+='<p class="note evidence-detail">'+esc(coverageText(selected,rd.n,rd.g))+'</p>';
 const e=rd.e;
 for(const [label,url,caption] of [['Evidence',e.href,'Historical source'],['Player profile',e.extra,'Official PL'],['Body metrics',e.body,'Player data'],['PL penalty goals',e.pen,'StatMuse']])if(url)more+='<div><span>'+label+'</span><a target="_blank" rel="noopener" href="'+esc(url)+'">'+caption+'</a></div>';
 $('opponentModelDetails').innerHTML=more;
}
let labMode='overview';
function setLabMode(mode){labMode=mode==='results'&&done?'results':'overview';$('labOverview').hidden=labMode==='results';$('labResult').hidden=labMode!=='results';$('labViewSwitch').hidden=!done;$('labOverviewTab').setAttribute('aria-pressed',String(labMode==='overview'));$('labResultsTab').setAttribute('aria-pressed',String(labMode==='results'))}
$('labOverviewTab').addEventListener('click',()=>setLabMode('overview'));
$('labResultsTab').addEventListener('click',()=>setLabMode('results'));
function renderLegendArena(rd){
 const p=selected,d=p.record;
 $('arenaName').textContent=p.name;$('arenaClub').textContent=p.club+' · '+positionText(p)+' · Legend';
 $('arenaStats').innerHTML='<span>Playing-era base <b>'+pct(rd.p)+'</b></span><span>Career PL direct-FK goals <b>'+(p.careerFK??'Unverified')+'</b></span><span>Archived kicks <b>'+(d.fk?d.fg+' / '+d.fk:'No attempts')+'</b></span>';
 renderDirection(p);
}
function renderLegendMath(rd){
 const p=selected,d=p.record;
 const entries=[['Playing-era position',positionText(p)],['Position starting rate',pct(rd.base)],['Verified career PL direct-FK goals',p.careerFK??'Unverified'],['Archived international direct-kick goals / attempts',d.fk?d.fg+' / '+d.fk:'No recorded attempts'],['Specialist support',pct(rd.support)],['Experience adjustment','+'+pct(rd.boost)],['Smoothed archive conversion',d.fk?pct(rd.observedRate):'Unavailable'],['Observed conversion transfer',rd.directFactor.toFixed(3)+'×'],['Long-range / penalty adjustment',rd.shoot.factor.toFixed(3)+'×'],['Final challenge base',pct(rd.p)]];
 renderOpponentModel(entries,['Playing-era position','Final challenge base','Verified career PL direct-FK goals','Archived international direct-kick goals / attempts','Smoothed archive conversion'],rd);
 $('calcRival').innerHTML='<h4>'+esc(p.name)+' · Legends</h4><table class="math-table"><tbody>'+entries.map(([l,v])=>'<tr><th>'+esc(l)+'</th><td>'+esc(v)+'</td></tr>').join('')+'</tbody></table><p>Historical totals are separate from the archived sample. Missing attempts are not zero ability. <a href="https://theanalyst.com/articles/most-free-kick-goals-premier-league">Opta</a> · <a href="https://www.xgtables.io/understat-data/">Understat archive</a></p>';
}
function renderTrialBanner(s,body,r,base){
 const el=$('calibrationBanner'),active=!!currentTrialCalibration();
 el.hidden=!active;if(!active)return;const tech=num('technique',5),before=factors(userPrior(),body,foot,aim,s,0,tech).p,after=factors(base,body,foot,aim,s,0,tech).p;
 el.textContent='TRIAL CALIBRATION · Win chance vs '+selected.name+': '+pct(odds(before,r.p)[0])+' → '+pct(odds(after,r.p)[0])+'';
}
function resetMatch(){$('victoryMoment').hidden=true;$('postMatch').classList.remove('match-finish','match-upset');if($('nextChallenge'))$('nextChallenge').hidden=true;matchLocked=false;fixedSetup=null;ledger=[];round=0;score=[0,0];results=[[],[]];done=false;animation=null;$('gameStatus').textContent='YOUR TURN';$('shotResult').textContent='Set and lock your wall.';$('shoot').textContent='Lock setup';$('floatTag').textContent='SET THE WALL';syncScore();lock(false);renderPostMatch();drawPitch()}
function syncScore(){$('matchScore').textContent=score.join(' : ');$('round').textContent=done?'FULL TIME':'KICK '+Math.min(round+1,5)+' / 5';['userDots','rivalDots'].forEach((id,j)=>{$(id).innerHTML=Array.from({length:5},(_,i)=>'<i class="kickdot '+(results[j][i]===undefined?'':results[j][i]?'goal':'miss')+'">'+(results[j][i]===undefined?'':results[j][i]?'✓':'×')+'</i>').join('')})}
const canvas=$('pitch'),ctx=canvas.getContext('2d'),W=400,H=238;const goal={x:100,y:50,w:200,h:73};
const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
function line(points,color,width=1){ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
function goalPoint(t){return [goal.x+(t.x+1)*goal.w/2,goal.y+(1-t.y)*goal.h]}
function wallPoint(s){return [200+s.wall*82,149]}
function startPoint(s){return [200+s.angle*78,211+(s.dist-22)*.45]}
function pathPoint(t,s,u){const [x0,y0]=startPoint(s),[x1,y1]=goalPoint(t);return [x0+(x1-x0)*u+Math.sin(Math.PI*u)*s.curve*48,y0+(y1-y0)*u-Math.sin(Math.PI*u)*(18+Math.abs(s.curve)*18)]}
let crowd=[];let seed=123;for(let y=18;y<70;y+=5)for(let x=0;x<400;x+=5){seed=(seed*16807)%2147483647;crowd.push([x,y,seed%7])}
function drawPerson(x,y,color,skin='#dfab84',keeper=false,hair='#2b1838'){rect(x-4,y-21,8,3,hair);rect(x-5,y-18,10,8,skin);rect(x-3,y-20,6,2,skin);rect(x-7,y-10,14,12,color);rect(x-9,y-8,2,10,color);rect(x+7,y-8,2,10,color);rect(x-5,y+2,4,8,'#1c1633');rect(x+1,y+2,4,8,'#1c1633');rect(x-6,y+10,5,3,'#d7dbeb');rect(x+1,y+10,5,3,'#d7dbeb');if(keeper){rect(x-15,y-8,8,4,color);rect(x+7,y-8,8,4,color);rect(x-18,y-8,4,4,'#eef7ff');rect(x+14,y-8,4,4,'#eef7ff')}}
function drawBall(x,y,size=5){rect(x-3,y-5,6,10,'#eef2ff');rect(x-5,y-3,10,6,'#eef2ff');rect(x-2,y-2,4,4,'#2e2149');rect(x-4,y-4,2,2,'#7a6da2');rect(x+2,y+2,2,2,'#7a6da2');}
// Rear-facing articulated pixel footballer: the head is always the back of the
// head, and the same jersey number, hair, skin and boots persist through poses.
function drawKicker(s,an=null){
 const [bx,by]=startPoint(s),rival=an?.actor==='rival',kit=rival?(STADIUMS[selected.club]||STADIUMS.Liverpool)[1]:$('jerseyColor').value,skin=rival?'#c69b81':$('skinColor').value,hair=rival?'#30232b':$('hairColor').value,boots=rival?'#282234':$('bootColor').value,style=rival?'crop':$('hairStyle').value,number=rival?(selected.number||5):kitNumber();
 const motion=an?.phase??0,run=clamp(motion/.30,0,1),strike=clamp((motion-.23)/.19,0,1),flight=an?.u??0,dir=(rival?shotFoot(selected):foot)==='left'?-1:1;
 let x=bx-dir*(an?34-21*run:28),y=by+(an?12-8*run:5),stride=an&&motion<.30?Math.sin(run*Math.PI*5):0,bob=an&&motion<.30?Math.abs(stride)*2:0;
 const hip=[x,y-11-bob],shoulder=[x+dir*(strike>0?2:0),y-25-bob],head=[shoulder[0],shoulder[1]-8],base=an&&motion>.30?Math.sin(Math.PI*strike):0;
 const seg=(a,b,w,col)=>{line([a,b],col,w);rect(b[0]-w/2,b[1]-w/2,w,w,col)};
 rect(x-12,y+3,24,3,'#103d42');
 for(const side of [-1,1]){const kicking=side===dir,from=[hip[0]+side*4,hip[1]],push=kicking&&an?base*13:0,leg=kicking&&an&&motion>=.30?base*8:stride*side*4, knee=[from[0]+side*2+dir*push*.38,hip[1]+6-leg],ankle=[knee[0]+side*1+dir*push*.65,y-1-leg*1.4];seg(from,knee,6,'#2b2039');seg(knee,ankle,4,'#f1e9df');seg([ankle[0]-side*2,ankle[1]],[ankle[0]+dir*3,ankle[1]],5,boots)}
 const celebration=an&&flight>.92&&an.kind==='GOAL',frustration=an&&flight>.92&&an.kind!=='GOAL';
 for(const side of [-1,1]){const origin=[shoulder[0]+side*7,shoulder[1]+3],elbow=[origin[0]+side*(celebration?5:3),origin[1]+(celebration?-6:7)-stride*side*4],hand=[elbow[0]+side*(celebration?3:2),elbow[1]+(celebration?-8:frustration?-3:5)];seg(origin,elbow,5,kit);seg(elbow,hand,3,skin)}
 rect(shoulder[0]-8,shoulder[1],16,13,kit);if(!rival){const pattern=$('jerseyPattern')?.value;if(pattern==='stripes'){rect(shoulder[0]-5,shoulder[1],3,13,'#00000035');rect(shoulder[0]+2,shoulder[1],3,13,'#00000035')}else if(pattern==='hoops'){rect(shoulder[0]-8,shoulder[1]+3,16,3,'#00000035');rect(shoulder[0]-8,shoulder[1]+9,16,3,'#00000035')}}rect(shoulder[0]-7,shoulder[1]+1,3,11,'#ffffff35');rect(shoulder[0]+5,shoulder[1]+1,3,11,'#00000028');rect(hip[0]-7,hip[1]-3,14,5,'#2b2039');
 rect(head[0]-3,head[1]+5,6,4,skin);rect(head[0]-6,head[1]-4,12,12,'#241a30');rect(head[0]-5,head[1]-3,10,10,hair);rect(head[0]-6,head[1]+3,2,4,skin);rect(head[0]+4,head[1]+3,2,4,skin);rect(head[0]-4,head[1]-2,6,2,'#ffffff28');
 if(['long','waves','braids'].includes(style)){rect(head[0]-6,head[1],12,14,hair);rect(head[0]-4,head[1]+8,3,7,'#00000022');if(style==='braids')for(let i=0;i<3;i++)rect(head[0]-5+i*4,head[1]+1,2,12,'#ffffff28')}
 else if(style==='pony'){rect(head[0]+2,head[1]+4,5,4,kit);rect(head[0]+4,head[1]+7,4,10,hair)}else if(style==='bun'){rect(head[0]-3,head[1]-7,6,5,hair)}else if(style==='curls'){for(let i=-5;i<6;i+=3)rect(head[0]+i,head[1]-5+(i%2),4,4,hair)}
 ctx.font='bold 8px "Pixelify Sans", monospace';ctx.textAlign='center';ctx.fillStyle=/^#(?:f|e|d)/i.test(kit)?'#21192e':'#f8f3ea';ctx.fillText(String(number),shoulder[0],shoulder[1]+10);
}
function drawReactiveKeeper(s,an){
 const center=200+(-.70*s.wall+.20*s.angle)*goal.w/7.1;
 if(!an||an.u<.43){drawPerson(center,110,'#faaf55','#c48d70',true);return}
 const [tx,ty]=goalPoint(an.t),dive=clamp((an.u-.43)/.48,0,1),ease=dive*dive*(3-2*dive),reach=an.kind==='SAVE'?1:an.kind==='GOAL'?.60:.34;
 const targetX=clamp(tx,goal.x+8,goal.x+goal.w-8),targetY=clamp(ty,goal.y+9,goal.y+goal.h-7),x=center+(targetX-center)*ease*reach,y=111+(targetY-111)*ease*reach;
 const sign=targetX>=center?1:-1,angle=sign*ease*.98;
 ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.rotate(angle);drawPerson(0,0,'#faaf55','#c48d70',true);ctx.restore();
}
function cameraFrame(an){
 if(!an||an.u<=0||an.u>=1||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const focus=pathPoint(an.t,an.s,an.kind==='WALL'?Math.min(.52,an.u):an.u),zoom=1+.18*Math.sin(Math.PI*an.u),cx=clamp(focus[0],W/(2*zoom),W-W/(2*zoom)),cy=clamp(focus[1],H/(2*zoom),H-H/(2*zoom));
 ctx.translate(W/2-cx*zoom,H/2-cy*zoom);ctx.scale(zoom,zoom);
}
function drawPitch(){if(!ctx)return;let s=animation?.s||setup();ctx.save();cameraFrame(animation);const venue=STADIUMS[selected.club]||STADIUMS.Liverpool,primary=venue[1],secondary=venue[2],style=venue[3],tiers=venue[4];rect(0,0,W,H,'#39213d');rect(0,0,W,12,'#b9c8d9');let top=tiers===1?29:tiers===2?16:6;rect(0,top,W,72-top,'#292535');if(style==='arch'||style==='bowl'){line([[0,top+15],[70,top],[330,top],[400,top+15]],'#b2b9be',4)}else if(style==='asymmetric'){rect(0,2,215,7,'#bac3ce');rect(218,22,182,6,'#bac3ce')}else{rect(0,top,W,5,style==='brick'?'#834b48':'#c7cbd1');for(let x=0;x<W;x+=75)rect(x,top,3,67-top,'#8d9299')}for(const [x,y,t] of crowd)if(y>=top+5)rect(x,y,3,3,[primary,secondary,'#817887',primary,'#d4d4df','#303242',secondary][t]);for(let i=1;i<tiers;i++)rect(0,top+i*(66-top)/tiers,W,3,'#d5d1d0');rect(0,73,W,12,primary);for(let i=0;i<12;i++)rect(i*35,75,30,6,i%2?primary:secondary);
rect(0,87,W,151,'#145e61');for(let y=86;y<H;y+=14)rect(0,y,W,14,Math.floor((y-86)/14)%2?'#176b6c':'#196164');line([[0,87],[400,87]],'#73baba',2);line([[38,238],[100,87],[300,87],[362,238]],'#89d5cc',2);line([[55,168],[345,168]],'#85c3c3',2);line([[116,87],[105,122],[295,122],[284,87]],'#a0dcd4',1);line([[0,227],[400,227]],'#4f9495',1);
rect(goal.x-2,goal.y-2,goal.w+4,goal.h+4,'#d4d9ff');rect(goal.x+3,goal.y+3,goal.w-6,goal.h-3,'#221642');for(let x=goal.x+3;x<goal.x+goal.w-1;x+=10)line([[x,goal.y+4],[x,goal.y+goal.h-1]],'#665787');for(let y=goal.y+5;y<goal.y+goal.h;y+=8)line([[goal.x+4,y],[goal.x+goal.w-3,y]],'#665787');rect(goal.x-3,goal.y-3,5,goal.h+7,'#eae6ff');rect(goal.x+goal.w-2,goal.y-3,5,goal.h+7,'#eae6ff');rect(goal.x-3,goal.y-3,goal.w+6,5,'#eae6ff');
drawReactiveKeeper(s,animation);
let [wx,wy]=wallPoint(s);for(let j=0;j<s.wallSize;j++){let x=wx+(j-(s.wallSize-1)/2)*14,jump=animation?Math.round(10*Math.sin(Math.PI*clamp((animation.u-.19-(j%2)*.025)/.48,0,1))):0;rect(x-8,wy+13,18,4,'#11474e');drawPerson(x,wy-jump,primary,j%2?'#b77c60':'#dcb28e');if(['AFC Bournemouth','Brentford','Brighton & Hove Albion','Crystal Palace','Hull City','Newcastle United','Sunderland'].includes(selected.club)){rect(x-5,wy-10-jump,3,12,secondary);rect(x+2,wy-10-jump,3,12,secondary)}};rect(wx-25,wy+18,50,2,'#132c4b');rect(wx-25,wy+16,3,6,'#22def5');rect(wx+22,wy+16,3,6,'#22def5');
const [ax,ay]=goalPoint(aim);if(!animation){let points=[];for(let i=0;i<=18;i++){const point=pathPoint(aim,s,i/18);if(i%2===0)rect(point[0]-1,point[1]-1,3,3,'#97f2f3')}rect(ax-11,ay-11,22,1,'#1ffaff');rect(ax-11,ay+10,22,1,'#1ffaff');rect(ax-11,ay-11,1,22,'#1ffaff');rect(ax+10,ay-11,1,22,'#1ffaff');line([[ax-5,ay],[ax+5,ay]],'#fef6fc');line([[ax,ay-5],[ax,ay+5]],'#fef6fc');const [bx,by]=startPoint(s);rect(bx-9,by+5,18,3,'#123d42');drawKicker(s);drawBall(bx,by)}
else {let an=animation,u=an.u,displayT=an.t;drawKicker(an.s,an);if(typeof replaying!=='undefined'&&replaying){for(let i=0;i<=30;i++){const p=pathPoint(displayT,an.s,i/30);rect(p[0],p[1],2,2,'#f8f2d0')}}let endpoint=an.kind==='WALL'?Math.min(u,.52):u;for(let i=0;i<6;i++){let t=Math.max(0,endpoint-i*.025),p=pathPoint(displayT,an.s,t);rect(p[0],p[1],2,2,i?'#9ad8e9':'#fff')}let [bx,by]=pathPoint(displayT,an.s,endpoint);if(an.kind==='WALL'&&u>.52){bx+=(startPoint(an.s)[0]-bx)*(u-.52)*.35;by+=(u-.52)*60}drawBall(bx,by)}
ctx.restore();
if(animation&&animation.u>.85){let an=animation;rect(145,19,110,17,an.kind==='GOAL'?'#13e5c5':'#f3589f');ctx.font='bold 12px "Pixelify Sans", monospace';ctx.textAlign='center';ctx.fillStyle='#210b34';ctx.fillText(an.kind==='GOAL'?'GOAL!':an.kind==='WALL'?'BLOCKED':an.kind==='SAVE'?'SAVED':'MISSED',200,31)}
}

function setAim(x,y){if(playing||done)return;aim={x:clamp(x,-.98,.98),y:clamp(y,.04,.96)};const match=[...$('aimSelect').options].find(o=>o.value===aim.x+','+aim.y);$('aimSelect').value=match?match.value:'custom';update()}
function pointer(e){let box=canvas.getBoundingClientRect();return [(e.clientX-box.left)*W/box.width,(e.clientY-box.top)*H/box.height]}
canvas.addEventListener('pointerdown',e=>{if(playing||done)return;let [x,y]=pointer(e),s=setup(),[wx,wy]=wallPoint(s);if(!matchLocked&&Math.abs(x-wx)<s.wallSize*7+10&&y>=wy-26&&y<=wy+24){dragging=true;canvas.setPointerCapture(e.pointerId);$('floatTag').textContent='DRAG WALL';return}if(x>=goal.x-6&&x<=goal.x+goal.w+6&&y>=goal.y-5&&y<=goal.y+goal.h+3){setAim((x-goal.x)/goal.w*2-1,1-(y-goal.y)/goal.h);$('floatTag').textContent='TARGET LOCKED'}})
canvas.addEventListener('pointermove',e=>{if(!dragging||playing||matchLocked)return;let [x]=pointer(e);$('wall').value=Math.round(clamp((x-200)/82,-1,1)*100);update()})
const endDrag=()=>{if(dragging){dragging=false;$('floatTag').textContent='WALL POSITIONED'}};canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);
canvas.addEventListener('keydown',e=>{if(playing||done)return;let dx=0,dy=0;if(e.key==='ArrowLeft')dx=-.07;if(e.key==='ArrowRight')dx=.07;if(e.key==='ArrowUp')dy=.07;if(e.key==='ArrowDown')dy=-.07;if(dx||dy){e.preventDefault();setAim(aim.x+dx,aim.y+dy)}if(e.key===' '||e.key==='Enter'){e.preventDefault();takeShot()}})
function animate(t,s,kind,actor='user'){const duration=$('quickPlay').checked?340:1100,hold=$('quickPlay').checked?90:380;if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){animation={t,s,kind,actor,u:1,phase:1};drawPitch();return Promise.resolve()}return new Promise(resolve=>{let start=performance.now();const step=now=>{let phase=clamp((now-start)/duration,0,1),u=clamp((phase-.30)/.62,0,1);animation={t,s,kind,actor,u,phase};drawPitch();if(phase<1)requestAnimationFrame(step);else {if(kind==='GOAL'&&actor==='user'&&typeof celebrateGoal==='function')celebrateGoal();setTimeout(resolve,hold)}};requestAnimationFrame(step)})}
function kickFeedback(kind,f,s){if(kind==='GOAL')return 'Good finish.';if(kind==='WALL')return f.clear<.75?'Try more clearance.':'Aim away from the wall.';if(kind==='SAVE')return 'Aim farther from the keeper.';return 'Aim inside the post or adjust power.'}
function outcome(f){const u=Math.random();if(u<f.blockChance)return 'WALL';if(u<f.blockChance+(1-f.blockChance)*(1-f.onFrame))return 'MISS';return u<f.blockChance+(1-f.blockChance)*(1-f.onFrame)+f.p?'GOAL':'SAVE'}
function dispersedTarget(f,kind){if(kind==='WALL')return {x:f.goalY/3.55,y:(f.goalZ-.11)/2.22};const gaussian=()=>Math.sqrt(-2*Math.log(Math.max(1e-9,Math.random())))*Math.cos(2*Math.PI*Math.random());for(let i=0;i<80;i++){let x=(f.goalY+gaussian()*f.spreadX)/3.55,y=(f.goalZ+gaussian()*f.spreadZ-.11)/2.22;let inFrame=Math.abs(x)<=1&&y>=0&&y<=1;if(inFrame===(kind!=='MISS'))return {x:clamp(x,-1.5,1.5),y:clamp(y,-.3,1.3)}}return kind==='MISS'?{x:f.goalY<0?-1.12:1.12,y:.55}:{x:clamp(f.goalY/3.55,-.98,.98),y:clamp((f.goalZ-.11)/2.22,.03,.97)}}
const fixedIds=['matchFilter','clearFilters','wall','distance','angle','wallSize','club','roleFilter','searchPlayer','player','random','fkGoals','fkAttempts','leftGoals','leftAttempts','rightGoals','rightAttempts','rivalFoot','customBase','customRate'];
function lock(flag){let frozen=matchLocked&&!done;$('tutorialStart').disabled=flag||frozen||done;for(const id of fixedIds)$(id).disabled=flag||frozen||done;document.querySelectorAll('#profileForm input,#profileForm select,#profileForm button,.kitcontrols input,.kitcontrols select').forEach(el=>el.disabled=flag||frozen);document.querySelectorAll('#power,#curve,#aimSelect,#heatGoal button').forEach(el=>el.disabled=flag||done);$('shoot').disabled=flag;$('restartMatch').hidden=!matchLocked||done;$('restartMatch').disabled=flag;document.querySelectorAll('[data-view="home"],[data-view="opponent"]').forEach(el=>{el.classList.toggle('locked-nav',frozen||flag);el.setAttribute('aria-disabled',String(frozen||flag))});document.querySelectorAll('.navitem[data-view=home],.navitem[data-view=opponent],.navitem[data-view=challenges],.navitem[data-view=study],.navitem[data-view=progress]').forEach(el=>el.disabled=!started||flag||frozen||(!hasProfile&&el.dataset.view!=='home'));$('lockStatus').textContent=done?'Match complete':frozen?'Setup locked for all five kicks':'Setup open';renderFeedStatus();$('wallHelp').textContent=frozen||done?'Wall locked':'Drag the wall before locking.';$('pitch').classList.toggle('wall-locked',frozen||done);if(!flag&&!frozen)syncProfileWizard()}
function startMatch(){if(!hasProfile||!opponentConfirmed)return;if(typeof tutorialActive!=='undefined'&&tutorialActive)endTutorial();let s=setup();fixedSetup={wall:s.wall,dist:s.dist,angle:s.angle,wallSize:s.wallSize};matchLocked=true;dragging=false;lock(false);$('shoot').textContent='Take kick 1';$('shotResult').textContent='Aim, set power and curve.';$('floatTag').textContent='AIM AT THE GOAL';update()}
async function takeShot(){if(!hasProfile||!opponentConfirmed||playing)return;if(typeof tutorialActive!=='undefined'&&tutorialActive){practiceKick();return}if(done)return;if(!matchLocked){startMatch();return}playing=true;lock(true);const s=setup(),rd=rivalData(),f=factors(baseUser(),userBody(),foot,aim,s,0,num('technique',5)),r=rivalBest(s,rd);$('gameStatus').textContent='YOUR SHOT';$('floatTag').textContent='PLAYER 1';const before=liveOdds(f.p,r.p);let k=outcome(f),actual=dispersedTarget(f,k);await animate(actual,s,k);results[0].push(k==='GOAL');score[0]+=k==='GOAL'?1:0;const afterUser=liveOdds(f.p,r.p);renderLiveOdds(afterUser);syncScore();$('shotResult').textContent='You: '+(k==='GOAL'?'GOAL!':k==='WALL'?'Blocked.':k==='SAVE'?'Saved.':'Off target.')+' · '+selected.name+' steps up.';$('gameStatus').textContent='RIVAL SHOT';$('floatTag').textContent=selected.name.toUpperCase();let rk=outcome(r),rActual=dispersedTarget(r,rk);await animate(rActual,r.settings,rk,'rival');results[1].push(rk==='GOAL');score[1]+=rk==='GOAL'?1:0;const afterRival=liveOdds(f.p,r.p);renderLiveOdds(afterRival);ledger.push({kick:round+1,wall:s.wall,dist:s.dist,aim:{...aim},actual,rActual,setup:{...s},rivalSetup:{...r.settings},profile:{base:f.base,body:f.body,foot,tech:num('technique',5)},p:f.p,q:r.p,k,rk,before,afterUser,afterRival,score:[...score]});round++;animation=null;done=round===5;syncScore();$('gameStatus').textContent=done?'FULL TIME':'YOUR TURN';$('shotResult').textContent=done?(score[0]>score[1]?'YOU WIN!':score[0]===score[1]?'IT’S A DRAW!':'OPPONENT WINS!') :'You: '+k+' · '+selected.name+': '+rk+'. '+kickFeedback(k,f,s);$('floatTag').textContent=done?'MATCH COMPLETE':'AIM AT THE GOAL';$('shoot').textContent=done?'Choose next opponent':'Take kick '+(round+1);playing=false;lock(false);if(done&&typeof recordCompletedMatch==='function')recordCompletedMatch();update();if(done&&typeof celebrateMatch==='function')celebrateMatch()}
$('shoot').addEventListener('click',takeShot);$('restartMatch').addEventListener('click',()=>{if(playing||done||!matchLocked)return;if(window.confirm('Restart and clear this score?')){resetMatch();update()}});$('clearFilters').addEventListener('click',()=>{$('club').value='all';$('roleFilter').value='all';$('matchFilter').value='all';$('searchPlayer').value='';options(true)});$('player').addEventListener('change',()=>setOpponent(playerMap[$('player').value]));$('club').addEventListener('change',()=>{ $('searchPlayer').value='';options(false)});$('roleFilter').addEventListener('change',()=>options(true));$('searchPlayer').addEventListener('input',handlePlayerSearch);$('random').addEventListener('click',()=>{let eligible=eligiblePlayers(),p=eligible[Math.floor(Math.random()*eligible.length)];if(!p)return;$('club').value=p.club;$('roleFilter').value='all';$('matchFilter').value='all';$('searchPlayer').value='';selected=p;opponentConfirmed=false;document.querySelectorAll('.navitem[data-view=play],.navitem[data-view=lab]').forEach(b=>b.disabled=true);clearEvidence();resetMatch();options(true);setOpponent(p)});
$('footToggle').addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;if(foot!==b.dataset.foot){clearReferenceCalibration();invalidateProfile('football');}foot=b.dataset.foot;$('footToggle').querySelectorAll('button').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b))});update()});
$('aimSelect').addEventListener('change',()=>{if($('aimSelect').value==='custom')return;let [x,y]=$('aimSelect').value.split(',').map(Number);setAim(x,y)});$('heatGoal').addEventListener('click',e=>{let b=e.target.closest('button');if(b&&!playing&&!done){let [x,y]=b.dataset.aim.split(',').map(Number);setAim(x,y)}});
for(const id of ['age','height','weight','level','practice','strength','technique','bio','calibrate','goals','attempts','power','curve','wall','distance','angle','wallSize','fkGoals','fkAttempts','leftGoals','leftAttempts','rightGoals','rightAttempts','customBase','customRate','rivalFoot'])$(id).addEventListener('input',()=>{if(!playing)update()});
function profileName(){return validName($('displayName').value)?$('displayName').value.trim()||'Player 1':'Player 1'}
function kitNumber(){return clamp(Math.floor(num('jerseyNumber',5)),0,99)}
function drawKit(canvas,overrides={}){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const jersey=overrides.jersey||$('jerseyColor').value,skin=overrides.skin||$('skinColor').value,hair=overrides.hair||$('hairColor').value;
 const boot=overrides.boot||$('bootColor').value,faceShape=overrides.faceShape||$('faceShape').value,facialHair=overrides.facialHair||$('facialHair').value;
 const style=overrides.hairStyle||$('hairStyle').value,gender=overrides.gender||$('avatarGender').value,collar=(overrides.jerseyType||$('jerseyType').value)==='collar',pattern=overrides.jerseyPattern||$('jerseyPattern')?.value||'plain';
 // Paint at a fixed 96×124 resolution, so contours and highlights are real pixels.
 const native=w===96&&h===124?canvas:document.createElement('canvas');native.width=96;native.height=124;
 const c=native.getContext('2d');c.clearRect(0,0,96,124);c.imageSmoothingEnabled=false;
 const tint=(hex,n)=>{const v=parseInt(hex.slice(1),16),a=[v>>16&255,v>>8&255,v&255].map(x=>Math.max(0,Math.min(255,Math.round(x+(n>0?(255-x)*n:x*n)))));return '#'+a.map(x=>x.toString(16).padStart(2,'0')).join('')};
 const skD=tint(skin,-.23),skS=tint(skin,-.12),skH=tint(skin,.20),skL=tint(skin,.36),hrD=tint(hair,-.40),hrS=tint(hair,-.18),hrH=tint(hair,.21),hrL=tint(hair,.34),jD=tint(jersey,-.36),jS=tint(jersey,-.19),jH=tint(jersey,.22),jL=tint(jersey,.40),ink='#21192e',shorts='#292039',shortH='#453953',white='#f2ece6';
 const r=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
 // Scan-convert polygons to single-pixel runs: no antialiased edges.
 const shape=(pts,col)=>{c.fillStyle=col;let lo=Math.max(0,Math.floor(Math.min(...pts.map(p=>p[1])))),hi=Math.min(124,Math.ceil(Math.max(...pts.map(p=>p[1]))));for(let y=lo;y<hi;y++){let cuts=[];for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];if((a[1]<=y+.5&&b[1]>y+.5)||(b[1]<=y+.5&&a[1]>y+.5))cuts.push(a[0]+(y+.5-a[1])*(b[0]-a[0])/(b[1]-a[1]));}cuts.sort((a,b)=>a-b);for(let i=0;i+1<cuts.length;i+=2){const x=Math.ceil(cuts[i]-.5),end=Math.ceil(cuts[i+1]-.5);if(end>x)c.fillRect(x,y,end-x,1)}}};
 const long=['long','waves','braids'].includes(style),tied=['pony','bun'].includes(style),W=gender==='W';
 // Ground contact and rear hair.
 r(28,119,40,3,'#21192e38');r(22,120,52,1,'#21192e24');
 if(long){shape([[29,13],[36,6],[63,7],[70,16],[72,37],[77,57],[67,62],[59,54],[37,54],[26,60],[22,47],[26,27]],hrD);shape([[31,15],[37,11],[39,40],[30,55],[26,52]],hair);shape([[62,13],[68,18],[67,35],[73,54],[66,57],[61,37]],hrS)}
 if(style==='pony'){shape([[61,18],[71,16],[78,23],[78,40],[74,51],[78,60],[68,58],[65,47],[68,31],[62,27]],hrD);shape([[70,21],[75,25],[74,40],[70,49],[72,55],[68,52],[69,36]],hair);r(65,23,5,3,jH)}
 if(style==='bun'){shape([[39,8],[39,4],[43,1],[53,0],[59,4],[60,9],[56,13],[43,13]],hrD);shape([[43,4],[52,2],[56,5],[56,9],[43,10]],hair);r(45,3,7,2,hrH)}
 // Legs, socks, boots and tailored shorts.
 shape([[29,83],[68,83],[69,100],[53,101],[49,91],[46,101],[27,100]],ink);
 shape([[31,85],[66,85],[66,97],[54,97],[49,90],[45,97],[30,97]],shorts);
 shape([[31,85],[35,86],[34,96],[30,97]],shortH);r(64,86,2,11,'#180f25');r(32,94,10,2,jS);r(55,94,9,2,jS);
 r(32,99,11,10,skD);r(33,99,8,8,skin);r(34,100,3,5,skH);r(54,99,11,10,skD);r(55,99,8,8,skin);r(55,101,3,6,skH);
 shape([[30,106],[44,106],[44,115],[31,116]],ink);shape([[52,106],[66,106],[65,116],[52,115]],ink);
 r(32,106,10,8,white);r(54,106,10,8,white);r(32,108,10,2,jersey);r(54,108,10,2,jersey);r(39,110,3,4,'#bcb6b9');r(61,110,3,4,'#bcb6b9');
 shape([[31,113],[42,113],[44,117],[43,120],[23,120],[23,117],[28,115]],ink);shape([[53,113],[65,113],[69,115],[74,117],[74,120],[52,120]],ink);
 r(26,117,15,2,boot);r(55,117,16,2,boot);r(30,115,7,1,tint(boot,.33));r(59,115,6,1,tint(boot,.33));r(23,120,20,1,'#14101f');r(52,120,22,1,'#14101f');
 // Arms and sleeve shape.
 shape([[23,52],[29,53],[28,74],[26,88],[22,94],[16,92],[15,86],[17,70],[18,57]],ink);
 shape([[18,70],[26,70],[25,84],[23,90],[19,92],[17,88]],skin);r(18,75,2,9,skH);r(23,77,2,10,skD);r(18,89,3,2,skD);
 shape([[68,52],[76,54],[80,58],[81,75],[82,88],[77,94],[71,92],[69,86],[69,72]],ink);
 shape([[71,70],[79,70],[80,88],[76,91],[73,89],[72,79]],skin);r(73,74,2,12,skH);r(78,78,2,10,skD);
 // Neck and football shirt with fitted shoulders, side panels and fabric folds.
 r(41,39,14,12,skD);r(43,40,11,9,skin);r(44,42,8,3,skH);
 const waist=W?31:28,other=96-waist;
 shape([[39,46],[57,46],[70,49],[78,54],[81,70],[71,74],[69,68],[other,84],[28,87],[waist,70],[25,74],[15,70],[17,54],[26,49]],ink);
 shape([[39,48],[57,48],[69,51],[76,55],[78,68],[71,71],[68,65],[other-1,83],[29,84],[waist+1,67],[25,71],[18,68],[20,55],[28,51]],jersey);
 shape([[20,55],[27,52],[28,63],[25,69],[19,68]],jS);shape([[69,52],[75,55],[78,68],[71,70],[68,65]],jD);
 shape([[29,52],[35,50],[34,72],[31,82],[29,82]],jH);shape([[64,51],[69,54],[66,69],[69,81],[62,83],[63,69]],jS);
 shape([[31,78],[40,80],[50,80],[63,77],[62,81],[48,84],[32,82]],jD);r(20,67,6,2,jL);r(72,67,5,2,jH);r(34,55,4,1,jL);
 if(pattern==='stripes'){r(38,56,5,22,jD);r(53,56,5,22,jD)}else if(pattern==='hoops'){r(30,58,36,6,jD);r(30,74,36,5,jD)}else if(pattern==='sleeves'){shape([[20,55],[27,52],[28,63],[25,69],[19,68]],jD);shape([[69,52],[75,55],[78,68],[71,70],[68,65]],jH)}
 if(collar){shape([[39,47],[47,49],[43,55],[36,50]],white);shape([[57,47],[49,49],[53,55],[60,50]],white);r(47,51,2,6,jD);r(48,54,1,1,white)}
 else{shape([[39,47],[43,48],[48,51],[53,48],[57,47],[56,50],[48,54],[40,50]],jD);r(44,50,8,2,jL)}
 // Chest stitching, understated badge and pixel jersey number.
 r(58,56,5,5,jD);r(59,56,3,3,white);r(35,56,5,2,jD);
 const glyphs=['111101101101111','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111','111001010010010','111101111101111','111101111001111'];
 let number=String(overrides.number??kitNumber()),fg=(parseInt(jersey.slice(1,3),16)*.299+parseInt(jersey.slice(3,5),16)*.587+parseInt(jersey.slice(5,7),16)*.114)>150?ink:white,unit=3,start=48-Math.floor((number.length*12-3)/2);
 for(const [i,d] of [...number].entries())for(let k=0;k<15;k++)if(glyphs[Number(d)]?.[k]==='1')r(start+i*12+k%3*unit,62+Math.floor(k/3)*unit,unit,unit,fg);
 // Face: stepped jaw and ears, tonal cheeks, eyebrows, nose and mouth.
 shape([[32,13],[39,8],[57,8],[64,13],[67,25],[65,35],[60,43],[54,46],[42,46],[35,42],[31,34],[29,25]],ink);
 const jaw=faceShape==='round'?[[34,16],[39,11],[57,11],[63,16],[65,29],[62,37],[57,42],[49,44],[40,42],[34,37],[31,29]]:faceShape==='square'?[[34,15],[39,11],[57,11],[63,15],[64,37],[60,43],[36,43],[32,37]]:faceShape==='oval'?[[35,15],[42,11],[54,11],[61,15],[63,29],[60,38],[53,44],[43,44],[36,38],[33,29]]:W?[[35,16],[41,11],[56,11],[62,15],[64,29],[61,37],[55,43],[49,44],[42,42],[36,37],[33,29]]:[[34,16],[39,11],[57,11],[63,16],[64,31],[60,40],[55,43],[41,43],[35,39],[32,31]];
 shape(jaw,skin);
 shape([[34,16],[40,12],[46,12],[40,17],[38,30],[41,39],[45,42],[39,41],[35,36],[33,27]],skH);
 shape([[60,15],[63,19],[64,32],[60,39],[54,43],[45,43],[49,40],[57,37],[60,30]],skS);
 r(28,24,5,9,ink);r(29,25,4,7,skin);r(30,27,2,4,skD);r(63,24,5,9,ink);r(63,25,4,7,skin);r(65,27,1,4,skD);
 r(38,23,6,1,hrS);r(53,23,6,1,hrS);r(38,26,6,2,ink);r(53,26,6,2,ink);
 r(47,26,2,5,skH);r(49,29,2,4,skD);r(46,33,5,1,skD);r(36,31,5,2,skH);r(56,31,4,2,skS);r(43,36,10,1,tint(skin,-.38));r(45,37,7,1,skH);r(45,40,7,1,skH);
 if(facialHair==='stubble'){for(let y=34;y<=41;y+=2)for(let x=36+(y%3);x<=60;x+=3)if(y>=39||x<40||x>56)r(x,y,1,1,hrS)}else if(facialHair==='mustache'){r(42,34,12,2,hair);r(41,35,3,2,hrS);r(52,35,3,2,hrS)}else if(facialHair==='beard'){shape([[34,31],[39,33],[41,37],[44,38],[52,38],[55,37],[58,33],[62,31],[61,39],[55,44],[42,44],[36,39]],hair);r(42,34,12,2,hrS);r(45,37,6,1,skD);r(43,41,10,1,hrH)}
 // Individual hair silhouettes, highlights and texture. Each silhouette is available through a gender-specific set of options.
 if(style==='buzz'){shape([[31,16],[34,10],[40,7],[56,7],[62,11],[65,17],[64,22],[60,18],[37,18],[33,23],[30,21]],hrD);shape([[34,13],[40,9],[55,9],[60,13],[61,17],[36,17]],hair);for(let x=37;x<60;x+=4)r(x,12+(x%3),2,1,hrH)}
 else if(style==='fade'){shape([[30,17],[32,10],[36,5],[43,3],[56,4],[64,9],[67,16],[65,22],[62,22],[61,15],[36,16],[34,23],[30,23]],hrD);shape([[34,11],[39,6],[47,5],[58,6],[63,10],[62,15],[37,15]],hair);r(32,18,3,3,hrH);r(63,17,2,3,hrH);r(37,8,20,2,hrH);r(43,5,10,2,hrL)}
 else if(style==='curls'){shape([[29,19],[26,14],[29,7],[35,5],[39,2],[46,3],[50,1],[57,3],[64,4],[68,9],[70,15],[67,21],[62,23],[59,18],[52,20],[45,17],[38,19],[34,23]],hrD);for(const [x,y] of [[31,9],[39,7],[47,7],[55,8],[61,12],[34,15],[44,13],[53,14]]){shape([[x-4,y],[x-2,y-3],[x+3,y-3],[x+5,y],[x+3,y+4],[x-3,y+3]],hair);r(x-2,y-2,4,2,hrH);r(x+2,y+1,2,2,hrS)}}
 else if(style==='side'){shape([[29,21],[29,12],[34,6],[43,3],[55,4],[65,7],[69,12],[66,17],[63,24],[59,17],[51,18],[43,14],[35,20],[34,24]],hrD);shape([[33,13],[37,8],[48,5],[60,7],[65,11],[59,15],[48,13],[40,11],[35,17]],hair);shape([[36,10],[43,7],[53,7],[61,10],[55,11],[45,9],[39,12]],hrH);r(35,16,3,3,hrS)}
 else if(style==='long'||style==='waves'||style==='braids'){shape([[28,19],[28,11],[33,5],[41,3],[54,3],[63,7],[69,14],[69,23],[64,29],[61,19],[57,12],[49,9],[43,12],[34,18],[33,28],[28,25]],hrD);shape([[31,12],[36,7],[44,5],[48,7],[42,13],[34,20],[32,36],[30,46],[26,49],[27,29]],hair);shape([[49,7],[57,6],[64,10],[66,19],[65,32],[69,48],[65,55],[61,46],[61,27],[59,14]],hair);shape([[35,10],[41,7],[44,8],[38,14],[33,21],[31,34],[30,41],[28,42],[29,25]],hrH);shape([[55,8],[61,11],[63,17],[62,30],[64,40],[66,45],[64,48],[61,39],[60,20]],hrH);
 if(style==='waves'){for(let i=0;i<3;i++){shape([[26,31+i*7],[30,28+i*7],[32,31+i*7],[29,36+i*7],[25,37+i*7]],hrS);shape([[66,30+i*7],[70,33+i*7],[68,37+i*7],[65,36+i*7]],hrH)}}
 if(style==='braids'){for(const x of [28,34,61,67])for(let i=0;i<5;i++){r(x+(i%2),20+i*6,4,5,i%2?hrS:hair);r(x+(i%2),21+i*6,2,2,hrH)}r(29,49,5,2,jH);r(65,49,5,2,jH)}}
 else if(tied){shape([[30,23],[29,15],[33,9],[40,6],[55,6],[64,10],[67,17],[65,24],[61,18],[59,13],[49,10],[39,14],[35,20],[34,25]],hrD);shape([[32,15],[36,11],[43,8],[53,8],[60,11],[63,16],[59,14],[50,11],[40,14],[35,18]],hair);shape([[36,12],[44,9],[52,9],[57,11],[48,11],[39,15]],hrH)}
 else {shape([[29,21],[29,13],[32,7],[38,5],[42,3],[49,4],[55,2],[62,6],[66,11],[67,19],[63,23],[60,15],[55,18],[49,15],[43,18],[37,17],[34,24]],hrD);shape([[32,12],[35,8],[43,6],[48,7],[54,5],[61,8],[64,12],[60,15],[54,13],[49,16],[42,13],[36,16]],hair);r(36,9,5,2,hrH);r(44,7,4,2,hrL);r(53,7,6,2,hrH);r(41,12,6,2,hrH);r(56,11,5,2,hrS)}
 if(native!==canvas){ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=false;ctx.drawImage(native,0,0,w,h)}
}
// The controls display a user's chosen units. All model, trial, backup and account
// data keep the original integer cm/kg measurements, so unit changes never alter odds.
function measurementValue(value,kind,toImperial){
 const scale=kind==='height'?2.54:0.45359237;
 return toImperial?Math.round(Number(value)/scale*10)/10:Math.round(Number(value)*scale);
}
function formatMeasurement(value,kind){
 const imperial=$('measurementUnits')?.value==='imperial';
 return (imperial?measurementValue(value,kind,true):value)+' '+(kind==='height'?(imperial?'in':'cm'):(imperial?'lbs':'kg'));
}
function syncMeasurementFields(){
 const imperial=$('measurementUnits').value==='imperial';
 for(const kind of ['height','weight']){
  const metric=$(kind),alternate=$(kind+'Imperial'),capital=kind[0].toUpperCase()+kind.slice(1);
  // Change input types as well as visibility: invisible required fields must not
  // block native form validation when the other unit system is active.
  metric.type=imperial?'hidden':'number';alternate.type=imperial?'number':'hidden';
  $('metric'+capital+'Label').hidden=imperial;$('imperial'+capital+'Label').hidden=!imperial;
  if(imperial)alternate.value=metric.value===''?'':String(measurementValue(metric.value,kind,true));
 }
}
function initMeasurementUnits(){
 const select=$('measurementUnits');
 try{if(localStorage.getItem('five-measurement-units')==='imperial')select.value='imperial'}catch{}
 syncMeasurementFields();
 select.addEventListener('change',()=>{
  syncMeasurementFields();
  try{localStorage.setItem('five-measurement-units',select.value)}catch{}
  renderPlayer();setOpponent(selected);
 });
 for(const kind of ['height','weight']){
  const alternate=$(kind+'Imperial');
  alternate.addEventListener('input',()=>{
   if(select.value!=='imperial')return;
   const next=alternate.value!==''&&alternate.validity.valid?String(measurementValue(alternate.value,kind,false)):'';
   const canonical=$(kind);
   if(canonical.value!==next){canonical.value=next;canonical.dispatchEvent(new Event('input',{bubbles:true}))}
  });
 }
}
function renderPlayer(){renderChoices();for(const id of ['avatarPreview','profileAvatar','scoreUserAvatar'])drawKit($(id));$('kitName').textContent=profileName().toUpperCase();$('kitNumber').textContent=String(kitNumber()).padStart(2,'0');$('profileName').textContent=profileName();$('scoreUserName').textContent=profileName().toUpperCase();$('profileSummary').innerHTML=[['Age',num('age',22)+' years'],['Height',formatMeasurement(num('height',178),'height')],['Weight',formatMeasurement(num('weight',75),'weight')],['Foot',foot],['Leg strength',num('strength',5)+'/10'],['Technique',num('technique',5)+'/10'],['Shirt','#'+kitNumber()]].map(([l,v])=>'<div><dt>'+l+'</dt><dd>'+v+'</dd></div>').join('')}
const pageIds={start:'startPage',home:'homePage',opponent:'opponentPage',play:'playPage',lab:'analysis',method:'method',challenges:'challengePage',study:'studyPage',progress:'progressPage'};
function showView(next){if(!pageIds[next]||(!started&&next!=='start')||(!hasProfile&&!['start','home'].includes(next))||(['play','lab'].includes(next)&&!opponentConfirmed)||(['home','opponent','challenges','study','progress'].includes(next)&&(playing||(matchLocked&&!done))))return;if(['opponent','home'].includes(next)&&done){resetMatch();opponentConfirmed=false}if(next==='opponent'&&selected.legend){$('club').value='all';$('roleFilter').value='all';$('searchPlayer').value='';options(false)}const changedView=view!==next;if(next==='lab'&&changedView)setLabMode(done?'results':'overview');view=next;document.body.dataset.view=next;document.body.classList.toggle('on-start',next==='start');for(const [v,id] of Object.entries(pageIds)){$(id).hidden=v!==view;$(id).classList.toggle('view-enter',changedView&&v===view&&next!=='start')}if(next==='opponent'&&changedView){applyPendingFeed();photo(selected)}if(next==='home'){syncProfileWizard();renderPlayer()}document.querySelectorAll('.navitem').forEach(b=>{b.disabled=!started||(!hasProfile&&b.dataset.view!=='home')||(['play','lab'].includes(b.dataset.view)&&!opponentConfirmed)||(['home','opponent','challenges','study','progress'].includes(b.dataset.view)&&(playing||matchLocked&&!done));b.classList.toggle('active',b.dataset.view===view);b.setAttribute('aria-current',b.dataset.view===view?'page':'false')});window.scrollTo({top:0,behavior:'instant'});update();if(typeof onExperienceView==='function')onExperienceView(next);if(typeof syncVideoAccess==='function')syncVideoAccess(next==='study');if(next==='study'&&typeof renderFilmScenes==='function')renderFilmScenes();if(next==='progress'&&typeof updateProgress==='function')updateProgress();if(next==='challenges'&&typeof renderWeeklyForm==='function')renderWeeklyForm();if(next==='opponent'&&(!feedTried||(feedTime&&Date.now()-Date.parse(feedTime)>10*60*1000)))refreshFeed()}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();showView(b.dataset.view)}));
$('profileForm').addEventListener('submit',e=>{e.preventDefault();advanceProfile()});
$('goals').addEventListener('input',()=>$('goals').setCustomValidity(''));$('attempts').addEventListener('input',()=>$('goals').setCustomValidity(''));
for(const id of ['displayName','jerseyColor','hairColor','skinColor','jerseyNumber','hairStyle','jerseyType','jerseyPattern','bootColor','faceShape','facialHair'])$(id).addEventListener('input',()=>{renderPlayer();if(view!=='home'&&view!=='start')drawPitch()});
function renderCalculation(s,body,base,rd,f,r,o,group,sum,higher){
 const val=(n,d=3)=>n.toFixed(d),mult=n=>val(n)+' ×';
 const row=(l,v)=>'<tr><th scope="row">'+tip(l)+'</th><td>'+v+'</td></tr>';
 const table=rows=>'<table class="math-table"><tbody>'+rows.join('')+'</tbody></table>';
 const exp=[.025,.055,.095,.15,.205,.255,.30,.28][num('level',2)],pr=[0,.025,.055,.09][num('practice',1)],prior=userPrior();
 const a=clamp(num('attempts',20),1,1000),g=clamp(num('goals'),0,a),h=clamp(num('height',178),110,230),w=clamp(num('weight',75),20,180),age=clamp(num('age',22),10,75),S=.047*(num('strength',5)-5);
 const H=clamp((h-178)/178,-.24,.24)*.20,M=clamp((w-75)/75,-.35,.35)*.10,A=-.004*Math.abs(age-25);
 $('calcHeadline').innerHTML='<strong>'+pct(f.p)+'</strong><span>modeled conversion per kick</span><code>'+[f.base,f.power,f.wall,f.curve,f.placement,f.range,f.directional].map(x=>val(x,4)).join(' × ')+' = '+val(f.p,4)+' (after clipping)</code>';
 $('sensitivityTable').innerHTML=table([['Power fit',f.power],['Wall clearance',f.wall],['Curve / foot',f.curve],['Placement',f.placement],['Range',f.range],['Direction',f.directional]].map(([l,v])=>{let without=clamp((f.base*f.power*f.wall*f.curve*f.placement*f.range*f.directional)/v,.005,Math.min(.8,f.available));let delta=(f.p-without)*100;return row(l,(delta>=0?'+':'')+delta.toFixed(2)+' pp vs neutral ('+pct(without)+')')}));$('calcFactors').innerHTML=table([row('Base probability',pct(base)),row('Power fit · desired '+pct(f.desired),mult(f.power)),row('Wall clearance · '+(f.over?'intersects':'clears around'),mult(f.wall)),row('Estimated launch speed / flight time',val(f.speed,2)+' m/s / '+val(f.flightTime,2)+' s'),row('Launch angle',val(f.elevation*180/Math.PI,1)+'°'),row('Wall height at crossing / clearance margin',val(f.wallHeight,2)+' m / '+val(f.wallMargin,2)+' m'),row('Physical clearance estimate',pct(f.clear)),row('Fitted block risk / geometry-free baseline',pct(f.blockP)+' / '+pct(f.blockBase)),row('Curve / foot · required '+val(f.required,2),mult(f.curve)),row('Placement · x='+val(aim.x,2)+', y='+val(aim.y,2),mult(f.placement)),row('Execution spread (horizontal / vertical)',val(f.spreadX,2)+' / '+val(f.spreadZ,2)+' m'),row('Estimated on-frame probability',pct(f.onFrame)),row('Keeper reach likelihood',pct(f.keeperReach)),row('Dispersion / keeper modifiers',mult(f.dispersionFactor)+' / '+mult(f.keeperFactor)),row('Physical goal ceiling',pct(f.available)),row('Range · '+s.dist+' yd',mult(f.range)),row('Direction',mult(f.directional))]);
 $('calcBase').innerHTML='<h4>Base probability calculation</h4><p class="equation">'+'('+pct(exp)+' + '+pct(pr)+') × '+(.75+.05*num('technique',5)).toFixed(2)+' × '+(foot==='both'?'1.06':'1.00')+' = '+pct(prior)+($('calibrate').checked?(trialCalibration&&base===trialCalibration.base?'<br>Reference shot posterior: ('+g+' + 10 × '+val(trialCalibration.before)+') / ('+a+' + 10); converted back to challenge base = '+pct(base):!trialCalibration?'<br>('+g+' + 10 × '+val(prior)+') / ('+a+' + 10) = '+pct(base):''):'')+'</p><h4>Power index calculation</h4><p class="equation">1 + ('+val(H)+') + ('+val(M)+') + ('+val(A)+') + ('+val(S)+') = '+val(body)+' (after clipping)</p>'+table([row('Height contribution',val(H)),row('Mass contribution',val(M)),row('Age contribution',val(A)),row('Self-reported strength',val(S)),row('Power index',Math.round(body*100)+' (100 = reference)')]);
 let rb=rd.preTrial,rv=rd.n?'('+rd.g+' + 10 × '+val(rb)+') / ('+rd.n+' + 10) = '+pct(rd.p):pct(rb);
 if($('customBase').checked)rv='Manual override: '+pct(rd.p);
 const lG=clamp(num('leftGoals'),0,rd.lf),rG=clamp(num('rightGoals'),0,rd.rf);
 if(!selected.legend){$('calcRival').innerHTML='<h4>'+selected.name+'</h4>'+table([row('Position prior',pct(rd.base)),row('Specialist support',pct(rd.support)),row('Specialist-adjusted starting rate',pct(rd.adjustedBase)),row('Recent PL direct-FK goals',rd.recent.rows.join(' / ')+' = '+rd.recent.total),row('Weighted recent goals',val(rd.recent.weighted,3)),row('Recent scoring bump','0.14 × '+val(rd.recent.weighted,3)+' / ('+val(rd.recent.weighted,3)+' + 2) = '+pct(rd.recent.boost)),row('Historical bump',((rd.e.boost||0)*100).toFixed(1)+' pp'),row('FPL direct FK order bump',(rd.liveBoost*100).toFixed(1)+' pp'),row('Applied max adjustment',(rd.boost*100).toFixed(1)+' pp'),row('Weighted shots / on target',val(rd.shoot.sh,1)+' / '+val(rd.shoot.sot,1)),row('Weighted non-penalty goals',val(rd.shoot.g,1)),row('Trained accuracy forecast',rd.shoot.trained?pct(rd.shoot.predA):'No data; neutral'),row('Current league accuracy',pct(rd.shoot.refA)),row('Accuracy transfer (assumed)','clip(1 + .15 × ('+val(rd.shoot.predA,4)+' / '+val(rd.shoot.refA,4)+' − 1), .90, 1.10) = '+val(rd.shoot.accuracyFactor)),row('Trained conditional finishing',rd.shoot.trained?pct(rd.shoot.predF):'No data; neutral'),row('Current league finishing',pct(rd.shoot.refF)),row('Finishing transfer (assumed)','clip(1 + .06 × ('+val(rd.shoot.predF,4)+' / '+val(rd.shoot.refF,4)+' − 1), .96, 1.04) = '+val(rd.shoot.finishFactor)),row('Combined multiplier',val(rd.shoot.accuracyFactor)+' × '+val(rd.shoot.finishFactor)+' = '+val(rd.shoot.factor)),row('Previous heuristic multiplier',val(rd.shoot.heuristicFactor)+'×'),row('Fitted free-kick adjustment',val(rd.fittedFactor)+'×'),row('Smoothed historical FK conversion','('+val(rd.observedG,1)+' + 30 × '+val(FREE_KICK_DATA.ref,4)+') / ('+val(rd.observedN,1)+' + 30) = '+pct(rd.observedRate)),row('Observed conversion transfer',val(rd.observedFactor)+'×'),row('International hierarchical rate',rd.intl?pct(rd.intl.p)+' ('+rd.intl.g+'/'+rd.intl.n+')':'No matched history'),row('International transfer',val(rd.internationalFactor)+'× · '+pct(rd.internationalWeight)+' weight'),row('Combined direct-FK transfer',val(rd.directFactor)+'×'),row('Prior after adjustments','('+val(rd.adjustedBase)+' + '+val(rd.boost)+') × '+val(rd.shoot.factor)+' × '+val(rd.directFactor)+' = '+pct(rd.preTrial)),row('Base calculation',rv),row('Observed trials weight',rd.n?(rd.n/(rd.n+10)*100).toFixed(1)+'%':'0%'),row('Left penalty smoothing','('+lG+' + 6)/('+rd.lf+' + 8) = '+pct(rd.l)),row('Right penalty smoothing','('+rG+' + 6)/('+rd.rf+' + 8) = '+pct(rd.r)),row('Observed target preference',val(rd.preference)+' (ranking only; no conversion uplift)'),row('Direct-kick evidence',coverageText(selected,rd.n,rd.g)),row('Manual directional adjustment',val(rd.side)),row('Optimal target',val(r.target.x,2)+', '+val(r.target.y,2)),row('Power proxy',val(rd.body)),row('Modeled shot',pct(r.p))])+'<p class="equation">'+[r.base,r.power,r.wall,r.curve,r.placement,r.range,r.directional].map(x=>val(x,4)).join(' × ')+' = '+val(r.p,4)+' (after clipping)</p>';
 if(rd.shoot.trained){const x=rd.shoot.trained.features; $('calcRival').innerHTML+='<h4>Learned forecast for '+selected.name+'</h4>'+table(TRAINED_SHOOTING.models.map((m,i)=>row(m.target, 'sigmoid('+x.map((v,j)=>val(v,3)+' × '+val(m.coefficients[j],4)).join(' + ')+') = '+pct(i===0?rd.shoot.predA:rd.shoot.predF))));}
 }
 let n=(5-results[0].length)+' / '+(5-results[1].length),t=odds(f.p,r.p);
 $('calcOdds').innerHTML='<h4>Match probability</h4>'+table([row('Conversion ratio, you / rival',val(f.p/r.p,2)+' : 1'),row('Expected goals in a fresh match',val(5*f.p,2)+' vs '+val(5*r.p,2)),row('Remaining kicks (you / opponent)',n),row('Current score',score.join(' : ')),row('Live win / draw / loss',o.map(pct).join(' / ')),row('Fresh win / draw / loss',t.map(pct).join(' / '))]);
 let pa=pmf(5,f.p),qa=pmf(5,r.p);$('calcDistribution').innerHTML='<table class="math-table dist-table"><thead><tr><th>Goals (fresh five kicks)</th><th>You</th><th>Opponent</th><th>Probability comparison</th></tr></thead><tbody>'+pa.map((v,i)=>'<tr><th>'+i+'</th><td>'+pct(v)+'</td><td>'+pct(qa[i])+'</td><td><div class="prob-pair"><i style="width:'+v*100+'%"></i><i style="width:'+qa[i]*100+'%"></i></div></td></tr>').join('')+'</tbody></table>';
 $('calcLeague').innerHTML=table([row('Sum of individual win probabilities',val(sum,2)+' / '+eligiblePlayers().length),row('Average win probability',pct(sum/Math.max(1,eligiblePlayers().length))),row('Players below your modeled conversion',higher+' / '+eligiblePlayers().length+' = '+pct(higher/Math.max(1,eligiblePlayers().length))),...Object.entries(group).map(([k,v])=>row(names[k]+' ('+v[1]+')',pct(v[0]/Math.max(1,v[1]))))]);
 $('matchLedger').innerHTML=ledger.length?'<table class="math-table"><thead><tr><th>Kick</th><th>Your p</th><th>Rival p</th><th>Results</th><th>Win after both</th><th>Wall</th></tr></thead><tbody>'+ledger.map(l=>'<tr><th>'+l.kick+'</th><td>'+pct(l.p)+'</td><td>'+pct(l.q)+'</td><td>'+l.k+' / '+l.rk+'</td><td>'+pct(l.afterRival[0])+'</td><td>'+Math.round(l.wall*100)+'%</td></tr>').join('')+'</tbody></table>':'<p>No attempts yet. Each completed pair of kicks records its probabilities and outcome here.</p>';
}
$('refreshStats').addEventListener('click',refreshFeed);$('confirmOpponent').addEventListener('click',()=>{const choice=$('player').selectedOptions[0];if(!hasProfile||!validOpponentChoice(choice,selected.id)||!eligiblePlayers().some(p=>p.id===selected.id))return;if(done)resetMatch();opponentConfirmed=true;showView('play')});
const DEFINITIONS={
'Minutes':'Total minutes played in this league season. Any positive value qualifies a player for the opponent list.',
'Goals':'Goals scored in Premier League matches this season.',
'Assists':'Passes or actions credited with setting up a goal.',
'Expected goals':'xG: the sum of estimated scoring probabilities for a player’s shots.',
'Goals / 90':'Goals scored per 90 minutes played.',
'xG / 90':'Expected goals per 90 minutes played.',
'Penalty placement (L / C / R)':'Recorded penalty goals / attempts by left, centre and right endpoint from StatsBomb World Cups and Euros. Includes shootouts.',
'Last recorded direct free kick':'Date of the latest direct free-kick attempt in the historical Understat sample.',
'Penalty order':'Projected order of players taking penalties when on the pitch.',
'Penalties missed':'Penalties missed or saved in the current FPL season.',
'Historical direct free-kick record':'Documented direct free-kick goals or attempts in previous matches.',
'Direct free kicks (2021–26)':'Goals scored / direct free-kick attempts in five complete PL seasons from Understat.',
'Long-range goals (18m+)':'Goals / footed shots from at least 18 metres, excluding penalties and direct free kicks.',
'Penalties (2021–26)':'Goals / penalty attempts observed in Understat.',
'Shots':'Attempts to score, excluding penalties in the FBref shooting totals.',
'On target':'Shots that scored or would have entered the goal without a save.',
'On target %':'On-target shots divided by total shots.',
'Shots / 90':'Shots taken per 90 minutes played.',
'Non-pen. goals':'Goals excluding penalties.',
'Penalties':'Penalties scored / attempted.',
'Predicted shot accuracy':'Chance a shot is on target.',
'Predicted finishing on target':'Chance an on-target shot scores.',
'Fitted match free-kick rate (22 yd)':"Chance of scoring a match free kick from 22 yards, straight on.",
'Change to matchup base':"How much player data changes the starting goal chance.",
'Modeled base conversion':'Goal chance before shot settings.',
'Effective base goal rate':'Estimated goal chance before applying shot settings.',
'Rival striking capacity':'Estimated striking power; 100 is the reference.',
'Final challenge base':'Estimated goal chance before shot settings.',
'Observed record':'Recorded free-kick performance.',
'Power fit':"How close your power is to the ideal for this shot.",
'Wall clearance':"How easily the ball can clear the wall.",
'Curve / foot fit':"How well your chosen curve suits your foot and angle.",
'Placement':"How your target affects the chance of scoring.",
'Distance':"How distance and angle affect your shot.",
'Positional prior':"Starting goal chance based on position.",
'Trained shooting proxy':"Adjustment based on the player's shooting history.",
'Recent PL direct-FK goals':"Direct free-kick goals by season since 2024/25.",
'Specialist-adjusted starting rate':"Starting chance adjusted for set-piece experience.",
'Recent scoring bump':"Extra goal chance from recent free-kick goals.",
'Smoothed historical FK conversion':"Past scoring rate adjusted for small sample sizes.",
'Combined direct-FK transfer':"Adjustment using recorded free kicks.",
'Fitted free-kick adjustment':"Adjustment based on the match prediction model.",
'90s':'Minutes divided by 90.',
'Sh':'Non-penalty shots.',
'SoT':'Shots on target.',
'SoT%':'Shots on target divided by total shots.',
'Gls':'Goals, including penalties.',
'PK':'Penalties scored / attempted.',
'Base goal rate':'Goal chance before shot settings.',
'POWER INDEX':'Estimated striking power; 100 is the reference.',
'Chance of winning':'Chance of finishing ahead on goals.',
};
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function tip(l){return DEFINITIONS[l]?'<span class="term" tabindex="0" title="'+esc(DEFINITIONS[l])+'" aria-label="'+esc(l+': '+DEFINITIONS[l])+'">'+esc(l)+'</span>':esc(l)}
function validName(v){if(typeof v!=='string'||v.length>22||!/^([\p{L}\p{M}\p{N} .’'_\-]*)$/u.test(v))return false;let t=v.normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase();let normal=t.replace(/[013457@$]/g,x=>({'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s'}[x]||x));let compact=normal.replace(/[^a-z]/g,'');return !/(fuck|shit|bitch|cunt|nigg|fagg|kike|chink|retard|whore|slut|nazi|hitler|piss|dickhead|motherfucker)/.test(compact)&&!/(?:^|[^a-z])(asshole|dick|cock|twat)(?:$|[^a-z])/.test(normal)}
function clubAccentInk(primary,secondary){
 const lum=c=>{const a=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(n=>n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4));return .2126*a[0]+.7152*a[1]+.0722*a[2]};
 const safe=c=>/^#[0-9a-f]{6}$/i.test(c);let ink=safe(primary)?primary:'#250e30';
 if(lum(ink)>.83&&safe(secondary))ink=secondary;
 const bg=Math.min(lum('#f6f3f5'),lum('#dcf0e8'));
 for(let i=0;i<32&&(bg+.05)/(lum(ink)+.05)<4.5;i++)ink='#'+[1,3,5].map(n=>Math.floor(parseInt(ink.slice(n,n+2),16)*.9).toString(16).padStart(2,'0')).join('');
 return ink;
}
function applyClub(club){let v=STADIUMS[club]||STADIUMS.Liverpool;let accent=v[1],dark=clubAccentInk(accent,v[2]);document.querySelector('.opponent-detail').style.setProperty('--club-accent',dark);document.querySelector('.opponent-detail').style.setProperty('--club-glow',accent+'30');$('stadiumName').textContent=v[0].toUpperCase();$('venueSource').href=STADIUM_PHOTOS[club]||STADIUM_SOURCE;$('venueCaption').textContent=club+' · pixel stadium interpretation'}
function shotLabPalette(jersey,boot){
 const safe=(c,f)=>/^#[0-9a-f]{6}$/i.test(c)?c:f;
 jersey=safe(jersey,'#14d8dc');boot=safe(boot,'#21192e');
 const mix=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
 const lum=c=>{const a=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(n=>n<=.04045?n/12.92:Math.pow((n+.055)/1.055,2.4));return .2126*a[0]+.7152*a[1]+.0722*a[2]};
 const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 function darken(c){for(let i=0;i<30&&contrast(c,'#f3eff2')<5.5;i++)c=mix(c,'#000000',.12);return c}
 return {jersey,boot,jerseyInk:darken(jersey),bootInk:darken(boot),zone:p=>mix('#f9f5f7',jersey,Math.min(.30,.06+p*.72))};
}
function applyShotLabTheme(){const p=shotLabPalette($('jerseyColor').value,$('bootColor').value),root=$('analysis');for(const k of ['jersey','boot','jerseyInk','bootInk'])root.style.setProperty('--lab-'+k,p[k]);return p}
function renderHeat(base,body,s,rd,f){const palette=applyShotLabTheme();let root=$('heatGoal');if(!root.children.length){for(let row=0;row<3;row++)for(let col=0;col<3;col++){let x=[-.8,0,.8][col],y=[.82,.5,.16][row],b=document.createElement('button');b.type='button';b.dataset.aim=x+','+y;root.append(b)}}let best=0,worst=1;for(let b of root.children){let [x,y]=b.dataset.aim.split(',').map(Number),p=factors(base,body,foot,{x,y},s,0,num('technique',5)).p,q=rivalShot({x,y},s,rd).p;best=Math.max(best,p);worst=Math.min(worst,p);let label=(y>.7?'Top':y<.3?'Bottom':'Middle')+' '+(x<0?'left':x>0?'right':'centre');b.innerHTML='<span class="zone-label">'+label+'</span><b>'+pct(p)+'</b><small>'+pct(q)+'</small>';b.style.background=palette.zone(p);b.setAttribute('aria-label',label+' target · Your '+pct(p)+' · Rival '+pct(q));b.title='Your chance '+pct(p)+'; rival '+pct(q)+'; change vs your current aim '+((p-f.p)*100).toFixed(1)+' percentage points';b.classList.toggle('active',Math.abs(aim.x-x)<.13&&Math.abs(aim.y-y)<.13);b.disabled=playing||done} $('heatComparison').textContent='With this setup, your target choices range from '+pct(worst)+' to '+pct(best)+'. Current aim: '+pct(f.p)+'.'}
function renderDirection(p){const d=sbProfile(p),el=$('directionRecord');let html='';if(d){for(const [label,r] of [['Direct free kicks',d.fk],['Match penalties',d.pk],['Shootout penalties',d.shootout]])html+='<div><span>'+label+' · goal-line endpoints (L / C / R)</span><b>'+r.left+' / '+r.center+' / '+r.right+' of '+r.n+' attempts</b></div>';html+='<p class="note">Recorded goal-line placement guides aim, not conversion. Only comparable trials adjust conversion by side.</p>'}else html+='<p class="note">No matched placement data; aim preference stays neutral.</p>';html+='<p class="note"><a href="https://github.com/hudl/open-data" target="_blank" rel="noopener"><img class="sb-logo" src="assets/statsbomb.png" alt="StatsBomb"> StatsBomb Open Data · '+STATSBOMB_FK.matches+' matches across '+STATSBOMB_FK.competitions.length+' published competition samples</a></p>';el.innerHTML=html}
function initializeExtras(){initMeasurementUnits();initCustomizer();$('avatarGender').addEventListener('change',()=>{syncHairChoices($('avatarGender').value);renderPlayer();if(view!=='home'&&view!=='start')drawPitch()});$('displayName').addEventListener('input',()=>{let el=$('displayName');if(!validName(el.value)){el.value='';$('nameMessage').textContent='Choose a respectful nickname.';el.setCustomValidity('Choose a respectful nickname.')}else{el.setCustomValidity('');$('nameMessage').textContent=''}renderPlayer()});$('displayName').addEventListener('blur',()=>{if(!validName($('displayName').value))$('displayName').value=''});$('fkValidation').innerHTML='<div class="model-summary"><div><strong>'+FREE_KICK_DATA.shots.toLocaleString()+'</strong><span>Shot records</span></div><div><strong>'+FREE_KICK_DATA.fk.toLocaleString()+'</strong><span>Direct free kicks</span></div><div><strong>'+FREE_KICK_DATA.test+'</strong><span>Held-out kicks</span></div></div><p>2021/22–2024/25 training: '+FREE_KICK_DATA.train+' attempts, '+FREE_KICK_DATA.trainGoals+' goals. 2025/26 test: '+FREE_KICK_DATA.test+' attempts, '+FREE_KICK_DATA.testGoals+' goals. Log loss: '+FREE_KICK_DATA.testLogLoss.toFixed(4)+' vs '+FREE_KICK_DATA.baselineLogLoss.toFixed(4)+' for the training-average benchmark. Brier score: '+FREE_KICK_DATA.testBrier.toFixed(4)+' vs '+FREE_KICK_DATA.baselineBrier.toFixed(4)+'.</p>';let labels=['Distance (10m above 20m)','Approach angle (radians)','Smoothed direct-FK conversion','Smoothed long-range conversion','Smoothed penalty conversion','Log historical FK count / 3'];$('fkCoefficients').innerHTML='<h4>Fitted free-kick equation</h4><p>Probability = sigmoid(intercept + sum of each feature × coefficient). Intercept '+FREE_KICK_DATA.intercept.toFixed(4)+'. Positive coefficients increase predicted log-odds.</p><table class="math-table"><tbody>'+labels.map((l,i)=>'<tr><th>'+l+'</th><td>'+FREE_KICK_DATA.coef[i].toFixed(5)+'</td></tr>').join('')+'</tbody></table><p>At 22 yards the match reference is '+pct(FREE_KICK_DATA.ref)+'. The fitted component of the challenge adjustment is clip(1 + 0.70 × (player match prediction / reference − 1), 0.78, 1.40). The transfer coefficient is a design choice; the regression coefficients above are fitted.</p>';const sb=STATSBOMB_FK,m=sb.models.blocked,g=sb.models.goal;$('blockValidation').innerHTML='<h4>StatsBomb freeze-frame validation</h4><p>'+sb.matches+' matches; '+sb.fks+' direct kicks ('+sb.goals+' goals), '+sb.penalties+' penalties. '+sb.geometryRows+' direct kicks with usable keeper/defender geometry; '+sb.train+' training and '+sb.test+' held-out Euro 2024 and Copa America 2024 kicks. Block model: log loss '+m.geometry.logLoss.toFixed(4)+' vs '+m.baseline.logLoss.toFixed(4)+'; Brier '+m.geometry.brier.toFixed(4)+' vs '+m.baseline.brier.toFixed(4)+'. '+(m.accepted?'Geometry passed both checks and contributes a limited wall effect.':'Geometry did not pass both checks; distance/angle retained.')+' Goal model: log loss '+g.geometry.logLoss.toFixed(4)+' vs '+g.baseline.logLoss.toFixed(4)+'; Brier '+g.geometry.brier.toFixed(4)+' vs '+g.baseline.brier.toFixed(4)+'. '+(g.accepted?'Both checks passed.':'Goal geometry was not adopted; the original fitted PL goal model remains.')+' Held-out goal count: '+g.testPositive+'.</p><p>StatsBomb direct kicks and non-shootout penalties count as 0.5 equivalent attempts when updating individual PL history (assumed transfer, not separately validated). '+Object.keys(sb.players).length+' roster players matched uniquely. The StatsBomb block model uses distance, approach angle, nearby wall count, central obstruction, keeper lateral offset and distance from goal. The fitted coefficients are '+m.geometry.coef.map(x=>x.toFixed(5)).join(', ')+'; intercept '+m.geometry.intercept.toFixed(5)+'.</p>';$('generalValidation').innerHTML='<h4>General shooting model</h4><p>Two additional regularized binomial regressions forecast on-target accuracy and finishing conditional on a shot being on target. Held-out 2026/27 log loss: '+TRAINED_SHOOTING.models.map(m=>m.test.trained.logLoss.toFixed(5)+' vs '+m.test.smoothed.logLoss.toFixed(5)+' smoothed history').join('; ')+'. General shooting contributes a small multiplier, while the direct-free-kick model contributes its own relative adjustment.</p>';document.querySelectorAll('.rival-estimate span,.statbox span,.oddshero small,.rating span').forEach(el=>{if(DEFINITIONS[el.textContent]){el.title=DEFINITIONS[el.textContent];el.tabIndex=0;el.classList.add('term')}})}


const customTabs=['profile','football','athletic','head','kit'];let customPanel='profile',reviewedSteps=0;
const stepNames=['Profile','Football','Athletic','Head','Kit'];
// reviewedSteps is a contiguous prefix: a later section can never be approved ahead of an earlier one.
function syncProfileWizard(){
 const i=customTabs.indexOf(customPanel),frozen=playing||matchLocked&&!done;
 document.querySelectorAll('[data-custom-tab]').forEach(b=>{const j=customTabs.indexOf(b.dataset.customTab);b.disabled=frozen||j>reviewedSteps;b.classList.toggle('step-reviewed',j<reviewedSteps);b.setAttribute('aria-selected',String(j===i));b.tabIndex=j===i?0:-1});
 document.querySelectorAll('[data-custom-panel]').forEach(p=>p.hidden=p.dataset.customPanel!==customPanel);
 $('customBack').disabled=frozen||i===0;$('customNext').hidden=i===4;$('customNext').disabled=frozen;$('customNext').textContent='Next: '+(stepNames[i+1]||'Kit');
 $('profileFinish').hidden=i!==4;$('profileFinish').disabled=frozen||reviewedSteps<4;
 $('profileStep').textContent='Step '+(i+1)+' of 5 · '+stepNames[i];$('profileProgress').value=reviewedSteps;
 $('profileStatus').textContent=hasProfile?'Profile complete':reviewedSteps===4?'Review your kit.':reviewedSteps+' of 5 reviewed';
}
function showCustomPanel(t){const i=customTabs.indexOf(t);if(i<0||i>reviewedSteps||playing||matchLocked&&!done)return;customPanel=t;syncProfileWizard();if(typeof matchMedia==='function'&&matchMedia('(max-width:760px)').matches)document.querySelector('.builder-shell').scrollIntoView({block:'start',behavior:'instant'})}
function invalidateProfile(t){
 const i=customTabs.indexOf(t);if(i<0||view!=='home'||playing||matchLocked&&!done)return;
 reviewedSteps=Math.min(reviewedSteps,i);
 if(hasProfile){hasProfile=false;opponentConfirmed=false;document.querySelectorAll('.navitem').forEach(b=>{if(b.dataset.view!=='home')b.disabled=true})}
 syncProfileWizard()
}
function validateProfileStep(t){
 const panel=$('custom-panel-'+t);
 if(t==='profile'){const n=$('displayName');n.setCustomValidity(!validName(n.value)?'Choose a respectful nickname.':!n.value.trim()?'Enter a player name.':'')}
 if(t==='athletic'){const on=$('calibrate').checked;$('goals').required=$('attempts').required=on;$('goals').setCustomValidity(on&&num('goals')>num('attempts')?'Goals cannot exceed attempts.':'')}
 const fields=[...panel.querySelectorAll('input,select')].filter(e=>!e.disabled&&e.type!=='hidden'&&(!e.closest('#calFields')||$('calibrate').checked));
 for(const n of fields)if(!n.checkValidity()){customPanel=t;syncProfileWizard();n.reportValidity();return false}
 // Hidden metric inputs must still obey the canonical integer bounds, including
 // when an older or manually modified local profile is restored in imperial mode.
 if(t==='profile'&&$('measurementUnits')?.value==='imperial'){
  for(const [kind,min,max] of [['height',110,230],['weight',20,180]]){
   const value=Number($(kind).value);
   if(!Number.isInteger(value)||value<min||value>max){
    const field=$(kind+'Imperial');customPanel=t;syncProfileWizard();field.setCustomValidity('Enter a valid '+kind+'.');field.reportValidity();field.setCustomValidity('');return false
   }
  }
 }
 return true
}
function advanceProfile(){
 if(view!=='home'||playing||matchLocked&&!done)return;
 const i=customTabs.indexOf(customPanel);if(i>reviewedSteps)return;
 if(!validateProfileStep(customPanel))return;
 reviewedSteps=Math.max(reviewedSteps,i+1);
 if(i<4){showCustomPanel(customTabs[i+1]);$('custom-'+customTabs[i+1]).focus();return}
 // Revalidate every section before unlocking any opponent or challenge.
 for(const t of customTabs)if(!validateProfileStep(t)){reviewedSteps=customTabs.indexOf(t);hasProfile=false;opponentConfirmed=false;syncProfileWizard();return}
 if(reviewedSteps!==5)return;
 hasProfile=true;opponentConfirmed=false;if(done)resetMatch();syncProfileWizard();if(typeof saveProfile==='function')saveProfile();if(typeof queueAccountAutosave==='function')queueAccountAutosave();showView('opponent');if(typeof acceptFriend==='function')acceptFriend()
}
const HAIR_OPTIONS={M:['crop','buzz','fade','curls','side','braids','bun'],W:['long','waves','pony','bun','braids','curls','side']};
const HAIR_LABELS={crop:'Textured crop',buzz:'Buzz cut',fade:'Taper fade',curls:'Coils',side:'Side part',long:'Straight long',waves:'Wavy long',braids:'Braids',pony:'Ponytail',bun:'Top bun'};
let hairGender=null;const hairByGender={};
function availableHair(gender){return HAIR_OPTIONS[gender]||HAIR_OPTIONS.M}
function makeChoiceButton(id,control,value,label){
 const b=document.createElement('button');b.type='button';b.dataset.control=control;b.dataset.value=value;const c=document.createElement('canvas');c.width=58;c.height=56;c.setAttribute('aria-hidden','true');b.append(c,document.createTextNode(label));b.addEventListener('click',()=>{$(control).value=value;$(control).dispatchEvent(new Event('input',{bubbles:true}))});$(id).appendChild(b);
}
function syncHairChoices(gender,preferred){
 const allowed=availableHair(gender),select=$('hairStyle');if(hairGender&&hairGender!==gender)hairByGender[hairGender]=select.value;preferred=preferred??hairByGender[gender]??select.value;
 if(hairGender!==gender){hairGender=gender;select.replaceChildren();$('hairChoices').replaceChildren();for(const value of allowed){const option=document.createElement('option');option.value=value;option.textContent=HAIR_LABELS[value];select.appendChild(option);makeChoiceButton('hairChoices','hairStyle',value,HAIR_LABELS[value])}choicesKey=''}
 select.value=allowed.includes(preferred)?preferred:allowed[0];
}
let choicesKey='';function renderChoices(){if(hairGender!==$('avatarGender').value)syncHairChoices($('avatarGender').value);const key=['avatarGender','hairColor','skinColor','jerseyColor','hairStyle','jerseyType','jerseyPattern','jerseyNumber','bootColor','faceShape','facialHair'].map(id=>$(id).value).join('|');if(key===choicesKey)return;choicesKey=key;$('hairSelection').textContent='Selected: '+$('hairStyle').selectedOptions[0].textContent;for(const id of ['hairChoices','kitChoices'])for(const b of $(id).children){b.setAttribute('aria-pressed',String($(b.dataset.control).value===b.dataset.value));const c=b.querySelector('canvas'),preview=document.createElement('canvas');preview.width=96;preview.height=124;drawKit(preview,{[b.dataset.control]:b.dataset.value});const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.imageSmoothingEnabled=false;const crop=b.dataset.control==='hairStyle'?[16,0,66,62]:[14,43,68,44];g.drawImage(preview,...crop,0,0,c.width,c.height)}document.querySelectorAll('[data-palette] button').forEach(b=>b.setAttribute('aria-pressed',String($(b.parentElement.dataset.palette).value.toLowerCase()===b.dataset.color)))}
function initCustomizer(){

 document.querySelectorAll('[data-custom-tab]').forEach(b=>{b.addEventListener('click',()=>showCustomPanel(b.dataset.customTab));b.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const i=customTabs.indexOf(customPanel)+(e.key==='ArrowRight'?1:-1);if(i>=0&&i<=Math.min(4,reviewedSteps)){showCustomPanel(customTabs[i]);$('custom-'+customTabs[i]).focus()}}})});
 $('customBack').addEventListener('click',()=>showCustomPanel(customTabs[customTabs.indexOf(customPanel)-1]));$('customNext').addEventListener('click',advanceProfile);
 const dirty=e=>{if(['measurementUnits','heightImperial','weightImperial'].includes(e.target.id))return;if(['age','height','weight','level','practice','strength','technique'].includes(e.target.id))clearReferenceCalibration();else if(['calibrate','goals','attempts'].includes(e.target.id))trialCalibration=null;const panel=e.target.closest('[data-custom-panel]');if(panel)invalidateProfile(panel.dataset.customPanel)};
 $('profileForm').addEventListener('input',dirty);$('profileForm').addEventListener('change',dirty);
 $('profileForm').addEventListener('invalid',e=>{const p=e.target.closest('[data-custom-panel]');if(p&&customTabs.indexOf(p.dataset.customPanel)<=reviewedSteps)showCustomPanel(p.dataset.customPanel)},true);
 syncHairChoices($('avatarGender').value);for(const opt of $('jerseyType').options)makeChoiceButton('kitChoices','jerseyType',opt.value,opt.textContent);
 const kitPalette=['#14d8dc','#ef4c88','#a35bdf','#f5e8e9','#e23e42','#2d53b9','#209e67','#1b1629','#efb92f','#21192e','#f4f1ef'];
 const palettes={bootColor:kitPalette,hairColor:['#302021','#16121b','#775032','#d9ac65','#a4492e','#d5c8ba'],skinColor:['#f4cfb2','#e7b28c','#b97850','#985637','#70412f','#44251f'],jerseyColor:kitPalette};
 document.querySelectorAll('[data-palette]').forEach(el=>{for(const color of palettes[el.dataset.palette]){let b=document.createElement('button');b.type='button';b.dataset.color=color;b.style.backgroundColor=color;b.title=color;b.setAttribute('aria-label','Select color '+color);b.addEventListener('click',()=>{$(el.dataset.palette).value=color;$(el.dataset.palette).dispatchEvent(new Event('input',{bubbles:true}))});el.appendChild(b)}});
 $('randomizeLook').addEventListener('click',()=>{const choose=a=>a[Math.floor(Math.random()*a.length)];$('hairStyle').value=choose(availableHair($('avatarGender').value));for(const id of ['jerseyType','jerseyPattern','faceShape'])$(id).value=choose([...$(id).options]).value;for(const id of ['jerseyColor','bootColor','hairColor'])$(id).value=choose(palettes[id]);$('hairStyle').dispatchEvent(new Event('input',{bubbles:true}));invalidateProfile('head');showCustomPanel('head');renderPlayer()});
 showCustomPanel('profile');$('reviewResults').addEventListener('click',()=>showView('lab'));for(const id of ['newOpponent','labNewOpponent'])$(id).addEventListener('click',()=>showView('opponent'))
}
function renderWinHistory(){
 const points=[{label:'Start',o:ledger[0].before},...ledger.flatMap(l=>[{label:'Y'+l.kick,o:l.afterUser},{label:'O'+l.kick,o:l.afterRival}])],left=42,right=666,top=15,bottom=155,x=i=>left+(right-left)*i/(points.length-1),y=p=>bottom-(bottom-top)*p;
 const palette=applyShotLabTheme(),colors=[palette.jerseyInk,'#85758a','#96365d'],names=['Your win','Draw','Opponent win'];
 let markup='<svg viewBox="0 0 690 184" role="img" aria-label="Match win, draw and loss probability after every individual kick"><title>Win probability timeline</title>';
 for(const t of [0,.25,.5,.75,1])markup+='<line x1="'+left+'" x2="'+right+'" y1="'+y(t)+'" y2="'+y(t)+'" stroke="#ccbfcf" stroke-width="1"/><text x="35" y="'+(y(t)+4)+'" text-anchor="end" fill="#66586a" font-size="11">'+Math.round(t*100)+'%</text>';
 for(const [i,p] of points.entries())markup+='<text x="'+x(i)+'" y="177" text-anchor="middle" fill="#66586a" font-size="11">'+p.label+'</text>';
 for(const j of [1,2,0]){markup+='<polyline points="'+points.map((p,i)=>x(i)+','+y(p.o[j])).join(' ')+'" fill="none" stroke="'+colors[j]+'" stroke-width="'+(j===0?3:2)+'" '+(j===1?'stroke-dasharray="5 4"':j===2?'stroke-dasharray="2 3"':'')+'/>';for(const [i,p] of points.entries())markup+='<circle cx="'+x(i)+'" cy="'+y(p.o[j])+'" r="'+(j===0?3.5:2.5)+'" fill="'+(j===0?palette.bootInk:colors[j])+'"><title>'+p.label+' · '+names[j]+': '+pct(p.o[j])+'</title></circle>'}
 $('winHistoryChart').innerHTML=markup+'</svg>';
}
function renderPostMatch(){ $('postMatch').hidden=!done;setLabMode(labMode);$('shoot').hidden=done;if(!done)return;
 $('postMatchSummary').textContent=profileName()+' vs '+selected.name;
 $('labResultScore').textContent=(score[0]>score[1]?'You won':score[0]===score[1]?'Draw':'Opponent won')+' · '+profileName()+' vs '+selected.name+' · '+score[0]+' – '+score[1];
 renderWinHistory();if(typeof renderExperienceResults==='function')renderExperienceResults();
 const root=$('labKickResults');root.replaceChildren();let tab=document.createElement('table');tab.className='history-table recap-table';tab.innerHTML='<thead><tr><th>Kick</th><th>Your result<br><small>Goal chance</small></th><th>Opponent result<br><small>Goal chance</small></th><th>Score</th><th>Win before</th><th>After yours</th><th>After opponent</th><th>Change</th></tr></thead><tbody>'+ledger.map(l=>{const raw=(l.afterRival[0]-l.before[0])*100,delta=Math.abs(raw)<.05?0:raw;return '<tr><th>'+l.kick+'</th><td>'+l.k+'<small>'+pct(l.p)+'</small></td><td>'+l.rk+'<small>'+pct(l.q)+'</small></td><td>'+l.score.join(' – ')+'</td><td>'+pct(l.before[0])+'</td><td>'+pct(l.afterUser[0])+'</td><td><b>'+pct(l.afterRival[0])+'</b></td><td class="'+(delta>0?'odds-up':delta<0?'odds-down':'')+'">'+(delta>0?'+':'')+delta.toFixed(1)+' pp</td></tr>'}).join('')+'</tbody>';root.append(tab)
}

STADIUMS['Leicester City']=['King Power Stadium','#003090','#ffffff','bowl',2];STADIUM_PHOTOS['Leicester City']='https://footballgroundguide.com/leagues/england/championship/king-power-stadium-leicester-city.html';initializeExtras();options(true);setOpponent(selected);resetMatch();update();
