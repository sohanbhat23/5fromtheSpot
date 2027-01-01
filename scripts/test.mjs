import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
const req=path=>new Request('https://example.test'+path);
let res=await worker.fetch(req('/'));
assert.equal(res.status,200);
assert.match(await res.text(),/opponentPage/);
res=await worker.fetch(req('/assets/van-dijk.jpg'));assert.equal(res.status,200);assert.equal(res.headers.get('content-type'),'image/jpeg');
let fake={events:[{id:1,deadline_time:'2026-08-21T17:30:00Z'},{id:16,is_current:true}],teams:Array.from({length:20},(_,i)=>({id:i+1,name:'Club '+(i+1)})),elements:Array.from({length:320},(_,i)=>({team:1+i%20,code:1000+i,first_name:'Fixture',second_name:'Player '+i,known_name:'',web_name:'Fixture '+i,minutes:1260,goals_scored:4,assists:2,expected_goals:'2.41',direct_freekicks_order:i===0?1:null,penalties_order:null,penalties_missed:0,status:'a',removed:false}))};
let called=0;globalThis.fetch=async(url)=>{assert.equal(url,'https://fantasy.premierleague.com/api/bootstrap-static/');called++;return Response.json(fake)};
res=await worker.fetch(req('/api/fpl'));assert.equal(res.status,200);let data=await res.json();assert.equal(data.gameweek,16);assert.equal(data.players[0].fk,1);assert.equal(data.players[1].fk,null);assert.equal(data.players[0].xg,2.41);assert.equal(data.players.length,320);
await worker.fetch(req('/api/fpl'));assert.equal(called,1);
const quiet=await import('../dist/server/index.js?fresh');globalThis.fetch=async()=>new Response('Forbidden',{status:403});res=await quiet.default.fetch(req('/api/fpl'));assert.equal(res.status,503);
let c=vm.createContext({});vm.runInContext(fs.readFileSync('web/roster.js','utf8')+'\nthis.s=SQUADS;',c);vm.runInContext(fs.readFileSync('web/fpl-snapshot.js','utf8')+'\nthis.f=FPL_SNAPSHOT;',c);const ids=Object.keys(c.s).sort().flatMap(club=>c.s[club].map(p=>club+'|'+p.name));const b=Buffer.from(c.f.data,'base64');let h=0;for(let ch of ids.join('\n'))h=(Math.imul(h,31)+ch.charCodeAt(0))>>>0;assert.equal(h,c.f.rosterHash);assert.equal(b.length,ids.length*6);assert.equal(ids.filter((_,i)=>(b.readUIntLE(i*6,3)&2047)!==2047).length,560);assert.equal(b.readUIntLE(ids.indexOf('Liverpool|Virgil van Dijk')*6,3)&2047,1260);
console.log('PASS: Worker assets, feed normalization and caching, failed-refresh response, player snapshot integrity.');
vm.runInContext(fs.readFileSync('web/shooting-history.js','utf8')+'\nthis.hist=SHOOTING_HISTORY;',c);
assert.equal(c.hist.seasons.length,6);
assert.equal(c.hist.matched,493);assert.equal(c.hist.historicalMatched,385);
assert.equal(c.hist.seasons.reduce((n,s)=>n+s.rows,0),3294);
assert.equal(c.hist.players['Liverpool|Virgil van Dijk'].seasons.length,6);
assert.equal(c.hist.players['Liverpool|Virgil van Dijk'].seasons.reduce((n,s)=>n+s.sh,0),177);
assert.equal(c.hist.players['Manchester United|Bryan Mbeumo'].seasons.find(s=>s.year===2024).clubs[0],'Brentford');
assert(Object.keys(c.hist.players).every(id=>ids.includes(id)));
for(const p of Object.values(c.hist.players)){assert.equal(p.seasons.length,new Set(p.seasons.map(x=>x.year)).size);for(const r of p.seasons)assert(r.goals-r.pk<=r.sot&&r.sot<=r.sh&&r.pk<=r.pkatt)}
vm.runInContext(fs.readFileSync('web/trained-shooting.js','utf8')+'\nthis.trained=TRAINED_SHOOTING;',c);
assert.equal(Object.keys(c.trained.players).length,429);
for (const m of c.trained.models){assert(m.test.trained.logLoss<m.test.smoothed.logLoss);assert(m.test.trained.logLoss<m.test.league.logLoss);assert(m.test.trained.brier<m.test.smoothed.brier)}
const app=fs.readFileSync('web/app.js','utf8');vm.runInContext(fs.readFileSync('web/shooting-data.js','utf8')+'\nconst clamp=(x,min,max)=>Math.max(min,Math.min(max,x));\n'+app.slice(app.indexOf('const seasonWeights='),app.indexOf('function matchFeed('))+'\nthis.proxy=shootingProxy;',c);
const v=c.proxy({id:'Liverpool|Virgil van Dijk'});assert(v.sh>11&&v.trained&&v.factor!==v.heuristicFactor);assert(Math.abs(v.predA-c.trained.players['Liverpool|Virgil van Dijk'].accuracy)<1e-12);assert(Math.abs(c.proxy({id:'missing'}).factor-1)<1e-12);assert(c.proxy({id:'Manchester City|Erling Haaland'}).factor>1);
console.log('PASS: six-season integrity, transfer history, and historical proxy',v.factor.toFixed(4),'vs old heuristic',v.heuristicFactor.toFixed(4));
vm.runInContext(fs.readFileSync('web/positions.js','utf8')+'\nthis.positions=PLAYER_POSITIONS;',c);
assert.equal(Object.keys(c.positions).length,ids.length);
const valid=new Set(['GK','CB','LB','RB','LWB','RWB','CDM','CM','CAM','LM','RM','LW','RW','CF','ST','SW','DEF','MID','FWD']);
for(const id of ids){const item=c.positions[id];assert(item?.positions?.length);assert(item.positions.every(code=>valid.has(code)));assert.equal(new Set(item.positions).size,item.positions.length)}
assert.equal(c.positions['Sunderland|Granit Xhaka'].positions.join(','),'CDM,CM');
assert.equal(c.positions['Liverpool|Jeremie Frimpong'].positions.join(','),'RB,RWB,RM,RW');
assert.equal(c.positions['Aston Villa|Pau Torres'].positions.join(','),'CB');
assert.equal(c.positions['Crystal Palace|Nathanael James Kalembo'].positions.join(','),'RB,CB,CDM');
assert.equal(c.positions['Liverpool|Michael Laffey'].positions.join(','),'CDM,CM');
assert(Object.values(c.positions).every(p=>!p.positions.some(code=>['DEF','MID','FWD'].includes(code))));
assert(!fs.readFileSync('web/app.js','utf8').includes('personal metrics unavailable'));
assert(!fs.readFileSync('web/app.js','utf8').includes('No comparable individual conversion or placement record'));
console.log('PASS: all roster positions, multi-position labels, and placeholder removal');
// Search spans all eligible clubs and tolerates names as supporters type them.
{
 const search=vm.createContext({});
 vm.runInContext(app.slice(app.indexOf('function searchNameKey('),app.indexOf('function options('))+';this.find=searchPlayers;this.rank=playerSearchRank;',search);
 const players=[{name:'Virgil van Dijk',club:'Liverpool'},{name:'Bruno Fernandes',club:'Manchester United'},{name:'Martin Ødegaard',club:'Arsenal'},{name:'Dominik Szoboszlai',club:'Liverpool'},{name:'Bryan Mbeumo',club:'Manchester United'},{name:'Antoine Semenyo',club:'Manchester City'},{name:'João Gomes',club:'Wolves'}];
 for(const [q,name] of [['van dijk','Virgil van Dijk'],['van dyck','Virgil van Dijk'],['dijk virgil','Virgil van Dijk'],['b. fernandes','Bruno Fernandes'],['bruno','Bruno Fernandes'],['odegaard','Martin Ødegaard'],['szobozlai','Dominik Szoboszlai'],['mbeumo','Bryan Mbeumo'],['joao gomes','João Gomes']])assert.equal(search.find(players,q)[0]?.name,name,q);
 assert.equal(search.find(players,'zzkqqz').length,0);
 assert.equal(search.find(players,'').length,players.length);
 const roster=Object.entries(c.s).flatMap(([club,ps])=>ps.map(p=>({...p,club})));
 for(const p of roster)assert.equal(search.find(roster,p.name)[0]?.name,p.name,p.name);
 const nodes=Object.fromEntries(['club','roleFilter','matchFilter','searchPlayer'].map(id=>[id,{value:'Liverpool'}]));nodes.searchPlayer.value='Bruno';
 let keep;
 vm.runInNewContext(app.slice(app.indexOf('function handlePlayerSearch('),app.indexOf('function initials('))+';handlePlayerSearch()',{$:id=>nodes[id],options:value=>keep=value});
 assert.deepEqual([nodes.club.value,nodes.roleFilter.value,nodes.matchFilter.value,keep],['all','all','all',false]);
 const auth=fs.readFileSync('web/auth.html','utf8'),authCSS=fs.readFileSync('web/auth.css','utf8'),css=fs.readFileSync('web/style.css','utf8');
 assert(auth.includes('family=Pixelify+Sans')&&auth.includes('family=Space+Grotesk'));assert(!/system-ui|Arial|Courier New|ui-monospace/.test(authCSS+css));
 assert(!app.includes("textContent='Starting rate: '"));
 const layout=fs.readFileSync('web/index.html','utf8');
 for(const id of ['labOverview','labViewSwitch','labResultsTab','opponentModelDetails','labModelDetails'])assert(layout.includes('id="'+id+'"'));
 const panels=Object.fromEntries(['labOverview','labResult','labViewSwitch','labOverviewTab','labResultsTab'].map(id=>[id,{hidden:false,setAttribute(k,v){this[k]=v}}]));
 const panelCtx=vm.createContext({$:id=>panels[id],done:false});
 vm.runInContext(app.slice(app.indexOf("let labMode='overview'"),app.indexOf("$('labOverviewTab').addEventListener"))+';this.switchView=setLabMode;',panelCtx);
 panelCtx.switchView('results');assert(panels.labResult.hidden&&!panels.labOverview.hidden&&panels.labViewSwitch.hidden);
 panelCtx.done=true;panelCtx.switchView('results');assert(!panels.labResult.hidden&&panels.labOverview.hidden&&!panels.labViewSwitch.hidden);panelCtx.switchView('overview');assert(panels.labResult.hidden&&!panels.labOverview.hidden);
 // The special compact pitch rules must remain exclusively inside phone-sized
 // touch media queries; a narrow mouse-driven desktop must use the base layout.
 const phoneCSS=css.slice(css.indexOf('/* Compact gameplay is for phone-sized'),css.indexOf('/* Creator links retain'));
 assert.match(phoneCSS,/@media \(max-width:600px\) and \(hover:none\) and \(pointer:coarse\)\s*\{/);
 assert.match(phoneCSS,/\.arcade \.canvaswrap canvas\{[^}]*max-width:55\.5svh/);
 assert.match(phoneCSS,/@media \(max-width:600px\) and \(hover:none\) and \(pointer:coarse\) and \(max-height:680px\)\{[^}]*max-width:50\.4svh/);
 assert.equal((css.match(/@media \(max-width:600px\) and \(hover:none\) and \(pointer:coarse\) and \(max-height:680px\)/g)||[]).length,2);
 console.log('PASS: phone-only compact pitch and short-phone navigation media gates.');
 console.log('PASS: cross-club player search, accented names, initials, typos, exact roster names, two-family fonts and compact Shot Lab views.');
}

vm.runInContext(fs.readFileSync('web/free-kick-data.js','utf8')+'\nthis.fk=FREE_KICK_DATA;',c);
vm.runInContext(fs.readFileSync('web/penalty-directions.js','utf8')+'\nthis.pen=PENALTY_DIRECTIONS;',c);
vm.runInContext(fs.readFileSync('web/stadiums.js','utf8')+'\nthis.venues=STADIUMS;this.photos=STADIUM_PHOTOS;',c);
assert.equal(c.fk.shots,49345);assert.equal(c.fk.fk,1436);assert.equal(c.fk.train+c.fk.test,c.fk.fk);assert(c.fk.testLogLoss<c.fk.baselineLogLoss);assert(c.fk.testBrier<c.fk.baselineBrier);
assert.equal(Object.keys(c.venues).length,20);assert.equal(Object.keys(c.photos).length,20);assert.equal(c.venues['AFC Bournemouth'][0],'Vitality Stadium');
assert(Object.keys(c.fk.players).every(id=>ids.includes(id)));for(const v of Object.values(c.fk.players)){assert(v.fg<=v.fk&&v.lg<=v.ln&&v.pg<=v.pn&&v.p>0&&v.p<1);assert(v.fk===0||v.lastFK)}
for(const [id,v] of Object.entries(c.pen.players)){assert(ids.includes(id));assert.equal(v.left[1]+v.centre[1]+v.right[1],v.n)}
assert.equal(c.pen.matches,230);assert(c.pen.attempts>=100);
const page=fs.readFileSync('web/index.html','utf8');assert(page.includes('id="technique"'));assert(page.includes('id="avatarGender"'));assert(!page.includes('id="shotMap"'));assert(!page.includes('lionMark'));assert(page.includes('id="startGame"'));assert(page.includes('Create your profile'));assert(page.includes('min="10"'));assert(page.includes('id="postMatch"'));assert(page.includes('id="labResult"'));assert(page.includes('Think you can do better?'));assert(app.includes('row<3;row++')&&app.includes('col<3;col++'));assert(!page.includes('Include body-based power proxy'));
console.log('PASS: fitted free-kick holdout, event counts, penalty endpoint aggregates, stadium mappings and profile inputs');

// Exact probability stress test against independent enumeration of every possible
// sequence, including uneven remaining attempts between paired kicks.
const math=vm.createContext({});
vm.runInContext(app.slice(app.indexOf('function pmf('),app.indexOf('function liveOdds('))+'\nthis.odds=odds;this.pmf=pmf;',math);
const rates=[0,.005,.05,.2,.5,.8,.995,1];
function brute(p,q,ny,nr,score){let out=[0,0,0];for(let mask=0;mask<2**(ny+nr);mask++){let w=1,a=score[0],b=score[1];for(let i=0;i<ny+nr;i++){let hit=(mask>>i)&1,r=i<ny?p:q;w*=hit?r:1-r;if(hit){if(i<ny)a++;else b++}}out[a>b?0:a===b?1:2]+=w}return out}
let cases=0;for(let ny=0;ny<=5;ny++)for(let nr=0;nr<=5;nr++)for(const p of rates)for(const q of rates)for(const score of [[0,0],[1,0],[0,1],[5,0],[0,5],[3,3]]){let actual=math.odds(p,q,ny,score,nr),expected=brute(p,q,ny,nr,score);assert(actual.every((x,i)=>Number.isFinite(x)&&x>=0&&Math.abs(x-expected[i])<1e-11));assert(Math.abs(actual.reduce((a,b)=>a+b,0)-1)<1e-11);cases++}
assert.deepEqual(Array.from(math.odds(.2,.3,0,[1,0],1)),[.7,.3,0]);
assert.deepEqual(Array.from(math.odds(.2,.3,0,[0,0],0)),[0,1,0]);
assert.deepEqual(Array.from(math.odds(.2,.3,0,[1,0],0)),[1,0,0]);
assert.deepEqual(Array.from(math.odds(.2,.3,0,[0,1],0)),[0,0,1]);
// In a fixed setup, the expected forecast after the next kick is the current forecast.
for(const p of rates)for(const q of rates)for(let n=1;n<=5;n++){const before=math.odds(p,q,n,[0,0],n)[0],goal=math.odds(p,q,n-1,[1,0],n)[0],miss=math.odds(p,q,n-1,[0,0],n)[0];assert(Math.abs(before-(p*goal+(1-p)*miss))<1e-11);assert(goal>=miss)}
assert(page.includes('Jump onto the pitch'));assert(page.includes('id="winHistoryChart"'));assert(page.includes('id="restartMatch"'));assert(page.includes('id="clearFilters"'));assert(app.includes('before,afterUser,afterRival,score:[...score]'));
console.log('PASS: '+cases.toLocaleString()+' exact odds cases including unequal kicks, endpoint probabilities, decided matches and conditional forecast consistency.');
const mechanics=vm.createContext({});vm.runInContext(fs.readFileSync('web/free-kick-data.js','utf8')+'\n'+fs.readFileSync('web/statsbomb-free-kicks.js','utf8')+'\n'+fs.readFileSync('web/ball-flight.js','utf8')+'\nconst clamp=(x,min,max)=>Math.max(min,Math.min(max,x));\n'+app.match(/function fittedRange\(s\).*?\n/)[0]+app.match(/function bodyProxy\(age.*?\n/)[0]+app.slice(app.indexOf('function factors('),app.indexOf('function pmf('))+'\nthis.factors=factors;this.bodyProxy=bodyProxy;this.rivalBest=rivalBest;this.flightWall=flightWall;this.trace=flightTrace;this.acc=flightAcceleration;this.sb=STATSBOMB_FK;',mechanics);
let shots=0;for(const base of [.005,.1,.4,.8])for(const body of [.65,1,1.45])for(const foot of ['left','right','both'])for(const dist of [18,22,35])for(const angle of [-1,0,1])for(const wall of [-1,0,1])for(const wallSize of [3,6])for(const power of [.25,1])for(const curve of [-1,0,1])for(const x of [-.98,0,.98])for(const y of [.04,.96]){const s={dist,angle,wall,wallSize,power,curve};const f=mechanics.factors(base,body,foot,{x,y},s,.07,1);assert(f.p>=.005&&f.p<=.8&&Object.values(f).every(v=>typeof v==='boolean'||Number.isFinite(v)));shots++}
for(const age of [10,14,25,75])for(const height of [110,120,178,230])for(const mass of [20,35,75,180])for(const strength of [1,10]){const b=mechanics.bodyProxy(age,height,mass,strength);assert(b>=.65&&b<=1.45)}
console.log('PASS: '+shots.toLocaleString()+' shot mechanics cases, including extreme aim, curve, wall, body, distance and power.');
const sb=mechanics.sb;
assert.equal(sb.matches,sb.expectedMatches);assert.equal(sb.competitions.reduce((n,c)=>n+c.matches,0),sb.matches);
assert.equal(sb.train+sb.test,sb.geometryRows);assert(sb.fks>=sb.geometryRows);
assert(sb.models.blocked.accepted);assert(sb.models.blocked.geometry.logLoss<sb.models.blocked.baseline.logLoss);assert(sb.models.blocked.geometry.brier<sb.models.blocked.baseline.brier);
assert(!sb.models.goal.accepted);assert(sb.models.goal.geometry.brier>sb.models.goal.baseline.brier);
for(const [id,d] of Object.entries(sb.players)){assert(ids.includes(id));for(const r of [d.fk,d.pk,d.shootout]){assert(r.g<=r.n&&r.line<=r.n&&r.frame<=r.n);assert.equal(r.left+r.center+r.right,r.line);assert(r.zones.reduce((a,b)=>a+b,0)<=r.line)}}
const a=mechanics.flightWall(1,{x:.8,y:.82},{dist:22,angle:0,wall:0,wallSize:4,power:.72,curve:.2},5);
assert(a.reached&&a.wallSeen&&Math.abs(a.speed-24.96)<1e-9&&a.error<.10&&a.time>0);
const symmetric1=mechanics.flightWall(1,{x:.8,y:.82},{dist:22,angle:1,wall:.5,wallSize:4,power:.72,curve:.3},5),symmetric2=mechanics.flightWall(1,{x:-.8,y:.82},{dist:22,angle:-1,wall:-.5,wallSize:4,power:.72,curve:-.3},5);
assert(Math.abs(symmetric1.wall-symmetric2.wall)<1e-10);assert(Math.abs(symmetric1.wallY+symmetric2.wallY)<1e-10);
assert(mechanics.acc(25,0,0,0)[0]<0&&mechanics.acc(25,0,0,0)[2]<-9.81);
const confidence=vm.createContext({});vm.runInContext(fs.readFileSync('web/free-kick-data.js','utf8')+'\n'+fs.readFileSync('web/statsbomb-free-kicks.js','utf8')+'\nconst clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),pct=x=>(x*100).toFixed(1)+"%";\n'+app.slice(app.indexOf('function eventProfile('),app.indexOf('function shotFoot('))+'\nthis.interval=observedInterval;this.cover=evidenceCoverage;this.pred=combinedEventPrediction;this.pref=placementPreference;',confidence);
assert.equal(confidence.interval(0,0),null);assert(confidence.interval(0,1)[1]>.7);assert(confidence.interval(10,20)[1]-confidence.interval(10,20)[0]>confidence.interval(100,200)[1]-confidence.interval(100,200)[0]);for(const id of ids){const p={id};const cov=confidence.cover(p);assert(cov.g<=cov.n);assert(Number.isFinite(confidence.pred(p)));assert(Math.abs(confidence.pref(p))<=.12)}
console.log('PASS: StatsBomb match coverage, temporal/competition holdout, observed endpoint integrity, ball-flight symmetry and numerical targeting, evidence intervals for every roster player.');

// Recent direct-kick calibration: verify identities, date, observed conversion
// denominators and both opponent calculation paths.
const specialist=vm.createContext({atob,console});
for(const file of ['roster','positions','fpl-snapshot','shooting-data','shooting-history','trained-shooting','free-kick-data','statsbomb-free-kicks','penalty-directions','recent-free-kicks','international-free-kicks','ball-flight']){
 vm.runInContext(fs.readFileSync('web/'+file+'.js','utf8'),specialist);
}
vm.runInContext(app.slice(0,app.indexOf('function matchFeed('))+'\n'+app.match(/function bodyProxy\(age.*?\n/)[0]+app.slice(app.indexOf('function factors('),app.indexOf('function pmf('))+app.match(/function defaultRival\(player.*?\n/)[0]+app.match(/function rivalData\(\).*?\n/)[0]+
'let selected;const emptyInput={value:"0",checked:false};const uiInputs={rivalFoot:{value:"unknown"}};this.document={getElementById:id=>uiInputs[id]||emptyInput};this.select=p=>{selected=p;return rivalData()};this.players=all;this.eligible=eligiblePlayers();this.details=opponentPrior;this.defaultRival=defaultRival;this.optimal=rivalBest;this.records=RECENT_FREE_KICKS;',specialist);
assert.equal(specialist.records.asOf,'2026-12-24');
assert.deepEqual(Array.from(specialist.records.goals['Dominik Szoboszlai']),[0,4,1]);
assert.deepEqual(Array.from(specialist.records.goals['Anton Stach']),[0,3,1]);
assert.deepEqual(Array.from(specialist.records.goals['Bruno Fernandes']),[2,1,0]);
for(const [name,record] of Object.entries(specialist.records.goals)){assert.equal(record.length,3);assert(record.every(n=>Number.isInteger(n)&&n>=0));assert(specialist.players.filter(p=>p.name===name).length<=1)}
let ranked=[];
for(const player of specialist.eligible){
 const x=specialist.details(player),r=specialist.defaultRival(player),selected=specialist.select(player);
 assert(Number.isFinite(r.p)&&r.p>=.005&&r.p<=.8);
 assert.equal(r.p,selected.p);
 assert.equal(selected.observedN,x.observedN);
 assert.equal(selected.n,0);
 assert(x.observedG<=x.observedN&&x.recent.boost>=0&&x.recent.boost<.14);
 assert(x.adjustedBase>=Math.min(x.base,.30)-1e-12&&x.adjustedBase<=Math.max(x.base,.30)+1e-12);
 assert(x.boost>=x.recent.boost&&x.boost>=x.historyBoost&&x.boost>=x.liveBoost);
 const shot=specialist.optimal({wall:0,dist:22,angle:0,wallSize:4},r).p;
 ranked.push({name:player.name,base:r.p,shot,x});
}
const sz=ranked.find(x=>x.name==='Dominik Szoboszlai'),wi=ranked.find(x=>x.name==='Florian Wirtz'),st=ranked.find(x=>x.name==='Anton Stach'),br=ranked.find(x=>x.name==='Bruno Fernandes');
assert.equal(sz.x.recent.total,5);assert.equal(wi.x.recent.total,0);assert.equal(st.x.recent.total,4);assert.equal(br.x.recent.total,3);
assert(sz.base>wi.base&&sz.shot>wi.shot&&st.shot>wi.shot&&br.shot>wi.shot);
assert(sz.x.observedN>=25&&sz.x.observedG>=4&&sz.x.observedG<5);
assert.equal(sz.x.observedRate,(sz.x.observedG+30*c.fk.ref)/(sz.x.observedN+30));
assert(fs.readFileSync('web/boot.js','utf8').includes("'recent-free-kicks'")&&page.includes('The Szoboszlai problem'));
console.log('PASS: '+ranked.length+' eligible opponents; shared duel/league model, recent goal snapshots, bounded transfers and specialist comparison. Default shot: Szoboszlai '+(100*sz.shot).toFixed(1)+'%, Wirtz '+(100*wi.shot).toFixed(1)+'%, Stach '+(100*st.shot).toFixed(1)+'%, Fernandes '+(100*br.shot).toFixed(1)+'%.');

// The profile no longer asks for a radar-measured speed. The shot physics
// continues to calculate launch speed from the existing strength/size index.
assert(!page.includes('id="kickSpeed"'));
assert(!app.includes('kickSpeed'));
assert(!app.includes('Measured speed override'));
assert(app.includes('function userBody(){return bodyProxy('));
console.log('PASS: body-profile striking capacity without a measured-speed input.');

// International shot model and actual rollout.
vm.runInContext(fs.readFileSync('web/international-free-kicks.js','utf8')+'\nthis.intl=INTERNATIONAL_FK;',c);
assert.equal(c.intl.coverage.length,45);assert.equal(c.intl.shots,405363);assert.equal(c.intl.fk,14567);assert.equal(c.intl.train+c.intl.test,c.intl.fk);
assert(c.intl.hierarchical.logLoss<c.intl.baseline.logLoss);assert(c.intl.hierarchical.logLoss<c.intl.geometry.logLoss);
assert(Object.keys(c.intl.players).every(id=>ids.includes(id)));assert(c.intl.players['Liverpool|Dominik Szoboszlai'].g>c.intl.players['Liverpool|Florian Wirtz'].g);
for(const p of Object.values(c.intl.players)){assert(p.n>=p.g&&p.xg>=0&&p.sd>0&&p.p>0&&p.p<1)}
assert(sz.x.internationalWeight===.25&&wi.x.internationalWeight===.25);
const dtest=mechanics.factors(.3,1,'right',{x:.8,y:.82},{dist:22,angle:0,wall:0,wallSize:4,power:.72,curve:.2},0,7);
assert(dtest.p<=dtest.available+1e-12&&dtest.onFrame>=.05&&dtest.keeperReach>=0&&dtest.keeperReach<=1);
assert(page.includes('id="challengePage"')&&page.includes('id="studyPage"')&&page.includes('id="trialAttempts"')&&page.includes('id="trialGoals"')&&page.includes('id="legendList"')&&page.includes('id="shareText"')&&page.includes('id="shareResult"'));
console.log('PASS: 45 international season files, hierarchical holdout, roster matches, deployment transfer, physical goal ceiling and roadmap controls.');

vm.runInContext(fs.readFileSync('web/legends.js','utf8')+'\nthis.legends=LEGENDS;',specialist);assert.equal(specialist.legends.length,36);for(const p of specialist.legends){assert(p.record.fg<=p.record.fk&&p.record.plfg<=p.record.plfk&&p.record.pg<=p.record.pk);assert(Number.isFinite(specialist.details(p).preTrial));assert(!ids.includes(p.id))}assert(specialist.details(specialist.legends.find(p=>p.name==='David Beckham')).preTrial>specialist.details(specialist.legends.find(p=>p.name==='Peter Schmeichel')).preTrial);assert(!page.includes('id="dailyStart"'));assert(!page.includes('id="trialExport"'));console.log('PASS: 36 legends, career data integrity, distinct active roster, no CSV or daily fixture UI.');


// Weekly form counts completed dates in a local Monday–Sunday week, not matches.
{
 const source=fs.readFileSync('web/study-challenges.js','utf8');
 const weekly=vm.runInNewContext(source.slice(source.indexOf('function weeklyForm('),source.indexOf('function renderWeeklyForm('))+';weeklyForm');
 const date=(y,m,d,h=12)=>new Date(y,m,d,h).toISOString();
 const now=new Date(2026,11,31,18);
 const matches=[{when:date(2026,11,27)},{when:date(2026,11,28)},{when:date(2026,11,28,16)},{when:date(2026,11,31)},{when:date(2027,0,1)},{when:'invalid'},{day:'2026-12-30'}];
 const r=weekly(matches,now);
 assert.equal(r.days,2);assert.equal(r.playedToday,true);assert.equal(r.complete,false);
 matches.push({when:date(2026,11,30)});
 assert.equal(weekly(matches,now).complete,true);
 assert.equal(weekly(matches,new Date(2027,0,4)).days,0);
 assert.equal(weekly(matches,new Date(2027,0,1,18)).days,3);
 assert.equal((page.match(/id="winPct"/g)||[]).length,1);
 assert(!page.includes('id="quickWin"')&&!page.includes('id="win"'));
 const appSource=fs.readFileSync('web/app.js','utf8');
 const clubInk=vm.runInNewContext(appSource.slice(appSource.indexOf('function clubAccentInk('),appSource.indexOf('function applyClub('))+';clubAccentInk');
 const lum=c=>{const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]};
 const palette=vm.runInNewContext(fs.readFileSync('web/stadiums.js','utf8')+';STADIUMS');
 for(const p of Object.values(palette)){const color=clubInk(p[1],p[2]);for(const bg of ['#f6f3f5','#dcf0e8'])assert((lum(bg)+.05)/(lum(color)+.05)>=4.5,p[0]+' contrast');}
 console.log('PASS: weekly form, unique win display and 4.5:1 club text contrast across all stadium palettes.');
}

// Test the complete logo timeline, including reduced motion and exact final artwork.
assert(page.includes('class="header-mark" src="mark.webp"'));
assert(page.includes('id="introExact" href="mark.webp"'));
const authorX='https://x.com/sohanbhat2324', authorLinkedIn='https://www.linkedin.com/in/sohan-bhattacharyya/';
for(const cls of ['brand','creator-credit','header-logo-link','intro-mark']){
 const link=page.match(new RegExp('<a class="'+cls+'"[^>]*>'))?.[0];
 assert(link?.includes('href="'+authorX+'"')&&link.includes('target="_blank"')&&link.includes('rel="noopener noreferrer"'));
 assert(!link.includes('data-view='));
}
assert(page.indexOf(authorX,page.indexOf('class="method-creator"'))<page.indexOf(authorLinkedIn,page.indexOf('class="method-creator"')));
const methodology=page.slice(page.indexOf('<section id="method"'),page.indexOf('</main>'));
assert(methodology.includes('https://github.com/sohanbhat23/5fromtheSpot'));
assert(methodology.includes('id="method-video-analysis"')&&methodology.includes('id="method-tech-stack"'));
for(const phrase of ['HTML video element','Canvas 2D API','1,280 pixels','tracing backward','raw video is never uploaded','NumPy','SciPy','scikit-learn','Web Worker','Node.js serverless API','Supabase','PostgreSQL'])assert(methodology.includes(phrase),phrase);
assert(methodology.includes('YOLOX-Nano')&&methodology.includes('Research directions for biomechanics'));

assert(page.includes('id="measurementUnits"')&&page.includes('id="heightImperial"')&&page.includes('id="weightImperial"'));
{
 const validChoice=vm.runInNewContext(app.slice(app.indexOf('function validOpponentChoice('),app.indexOf('function renderFeedStatus('))+';validOpponentChoice');
 assert(!validChoice(undefined,'p1'));assert(!validChoice({value:'',disabled:true},'p1'));assert(!validChoice({value:'p2',disabled:false},'p1'));assert(validChoice({value:'p1',disabled:false},'p1'));
 console.log('PASS: empty, disabled or stale opponent choices cannot start a duel.');
}

{
 const convert=vm.runInNewContext(app.slice(app.indexOf('function measurementValue('),app.indexOf('function formatMeasurement('))+';measurementValue');
 assert.equal(convert(178,'height',true),70.1);
 assert.equal(convert(75,'weight',true),165.3);
 for(const [kind,min,max] of [['height',110,230],['weight',20,180]])for(let i=min;i<=max;i++)assert.equal(convert(convert(i,kind,true),kind,false),i);
 console.log('PASS: 282 metric height/weight values round-trip through imperial display without changing the stored measurement.');
}

assert(methodology.includes('Can you beat a Premier League footballer at free kicks?'));
assert(methodology.includes('Where this all started')&&methodology.includes('Thanks for playing, and please let me know if you somehow manage to beat Beckham.'));
assert(methodology.includes('Szoboszlai had scored five direct Premier League free-kick goals'));
assert.equal((methodology.match(/class="math-table method-data-table"/g)||[]).length,6);
assert(methodology.includes('Launch speed = (striking capacity index / 100) × (12 + 18 × power)'));
for(const id of ['generalValidation','fkValidation','internationalValidation','fkCoefficients','blockValidation','sensitivityTable','calcHeadline','calcFactors','calcBase','calcRival','calcOdds','calcDistribution','calcLeague','matchLedger','vitalsReadout','sources'])assert.equal((methodology.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
assert(methodology.includes('class="method-diagnostics"')&&methodology.includes('https://pubmed.ncbi.nlm.nih.gov/12630787/'));
const diagnosticsStart=methodology.indexOf('<details class="method-diagnostics">');
for(const id of ['generalValidation','fkValidation','internationalValidation','fkCoefficients','blockValidation','sensitivityTable','calcHeadline','calcRival','calcDistribution','calcLeague','matchLedger'])assert(methodology.indexOf('id="'+id+'"')<diagnosticsStart, id+' should be visible inline');
assert(methodology.includes('0.047 × (strength − 5)')&&methodology.includes('0.70 × (0.55 + 0.55C)'));
const picker=fs.readFileSync('web/index.html','utf8').match(/<input id="videoFile"[^>]*>/)[0];
assert(picker.includes('accept="video/*"')&&!picker.includes('capture'));


assert(fs.readFileSync('web/auth.html','utf8').includes('href="'+authorX+'"'));
const readme=fs.readFileSync('README.md','utf8');
assert(readme.includes('## How to play')&&readme.includes('## Thanks for playing!')&&readme.includes(authorX)&&readme.includes(authorLinkedIn));

const markResponse=await worker.fetch(req('/mark.webp'));
assert.equal(markResponse.headers.get('content-type'),'image/webp');
assert.deepEqual(Buffer.from(await markResponse.arrayBuffer()),fs.readFileSync('web/mark.webp'));
{
 const mock=new Map(), classes=new Set(['on-start']);let raf,enter;
 const getElementById=id=>{if(!mock.has(id))mock.set(id,{style:{},attributes:{},setAttribute(k,v){this.attributes[k]=String(v)}});return mock.get(id)};
 const code=fs.readFileSync('web/intro.js','utf8');
 const cx={window:{addEventListener:(name,fn)=>{if(name==='five:enter')enter=fn}},document:{getElementById,body:{classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)}}},matchMedia:()=>({matches:false}),requestAnimationFrame:f=>{raf=f},setTimeout:()=>{}};
 vm.runInNewContext(code,cx);
 assert(classes.has('intro-playing'));
 for(let t=0;t<=3000;t+=10){raf(t);for(const id of ['introBackArm','introPlant','introTorso','introKick','introBoot','introFrontArm'])assert(!/NaN|Infinity/.test(mock.get(id).attributes.d))}
 assert.equal(mock.get('introExact').style.opacity,'1');assert.equal(mock.get('introTrace').style.opacity,'0');assert(!classes.has('intro-playing'));
 vm.runInNewContext(code,cx);assert(classes.has('intro-playing'));enter();assert(!classes.has('intro-playing'));assert.equal(mock.get('introExact').style.opacity,'1');
 vm.runInNewContext(code,{...cx,matchMedia:()=>({matches:true}),requestAnimationFrame:()=>assert.fail('Reduced-motion animation should not run')});
}
console.log('PASS: exact brand asset, persistent header markup, finite run/kick/morph timeline and reduced-motion fallback.');

// Onboarding cannot be bypassed by an early form submission or a future step.
assert(page.includes('id="profileFinish" hidden'));
assert(page.includes('id="profileProgress"'));
assert(page.includes('MADE BY SOHAN B'));
assert(page.includes('id="legendPageStatus"'));
assert(!fs.readFileSync('web/study-challenges.js','utf8').includes('legend-stat-lines'));
{
 const source=fs.readFileSync('web/app.js','utf8');
 const wizard=source.slice(source.indexOf("const customTabs=['profile'"),source.indexOf('let choicesKey='));
 const nodes=new Map(),tabs=['profile','football','athletic','head','kit'].map(t=>({dataset:{customTab:t},classList:{toggle(){}},setAttribute(){}})),nav=['home','opponent','play','lab','challenges','study','method'].map(t=>({dataset:{view:t}}));
 let valid=false,opened=false;
 const $=id=>{if(!nodes.has(id))nodes.set(id,{value:'22',checked:false,style:{},focus(){},closest(){return null},setCustomValidity(){},checkValidity:()=>valid,reportValidity(){},querySelectorAll(){return [$('dummy')]}});return nodes.get(id)};
 $('displayName').value='Player 1';
 const sandbox={$,document:{querySelectorAll:q=>q==='[data-custom-tab]'?tabs:q==='[data-custom-panel]'?[]:q==='.navitem'?nav:[]},validName:()=>true,num:()=>0,view:'home',playing:false,matchLocked:false,done:false,hasProfile:false,opponentConfirmed:false,resetMatch(){},showView(n){opened=n==='opponent'}};
 const w=vm.createContext(sandbox);vm.runInContext(wizard,w);
 vm.runInContext("showCustomPanel('kit');advanceProfile()",w);
 assert.equal(vm.runInContext('customPanel',w),'profile');assert.equal(vm.runInContext('reviewedSteps',w),0);assert.equal(opened,false);
 valid=true;
 for(let i=0;i<4;i++)vm.runInContext('advanceProfile()',w);
 assert.equal(vm.runInContext('customPanel',w),'kit');assert.equal(sandbox.hasProfile,false);assert.equal(opened,false);
 vm.runInContext('advanceProfile()',w);assert.equal(sandbox.hasProfile,true);assert.equal(opened,true);
 vm.runInContext("showCustomPanel('head');invalidateProfile('head')",w);
 assert.equal(sandbox.hasProfile,false);assert.equal(vm.runInContext('reviewedSteps',w),3);assert(nav.filter(b=>b.dataset.view!=='home').every(b=>b.disabled));
}
console.log('PASS: sequential profile review, missing-field validation, re-lock on edits, paginated Legends and creator credit.');
const landing=await (await worker.fetch(req('/'))).text();
assert(landing.includes('src="boot.js"')&&!landing.includes('src="shooting-history.js"'));
const workerCode=await (await worker.fetch(req('/league-worker.js'))).text();
let received;
const workerContext=vm.createContext({self:{postMessage(m){received=m}}});
workerContext.importScripts=(...paths)=>{for(const path of paths)vm.runInContext(fs.readFileSync('web'+path,'utf8'),workerContext)};
vm.runInContext(workerCode,workerContext);
const sampleSetup={wall:0,dist:22,angle:0,wallSize:4,power:.72,curve:.2},sampleRival={p:.24,body:1,foot:'right',preference:0,side:0};
workerContext.self.onmessage({data:{key:'test',s:sampleSetup,players:[{id:'test',role:'DEF',r:sampleRival}]}});
assert.equal(received.key,'test');assert.equal(received.rows[0].id,'test');assert(received.rows[0].p>0&&received.rows[0].p<1);
assert(!landing.includes('id="skipIntro"'));
for(const id of ['rememberProfile','returningPlayer','matchFilter','tutorialBox','quickPlay','rematch','friendChallenge','replayPick','achievements','vitalsReadout'])assert(landing.includes('id="'+id+'"'));
console.log('PASS: lightweight landing, worker-generated league rates, and all new gameplay controls.');

assert(!landing.includes('id="soundToggle"'));
assert(!fs.readFileSync('web/experience.js','utf8').includes('AudioContext'));
assert(!app.includes('kickSound'));
for(const hair of ['crop','buzz','fade','curls','side','long','waves','braids','pony','bun'])assert(landing.includes('value="'+hair+'"'));
assert(fs.readFileSync("web/share-results.js","utf8").includes("5fromtheSpot"));
console.log('PASS: ten hairstyle choices, avatar share compatibility, and complete removal of game audio.');
{
 const drawSource=app.slice(app.indexOf('function drawKit('),app.indexOf('\nfunction renderPlayer'));
 const vals={jerseyColor:'#14d8dc',skinColor:'#b97850',hairColor:'#302021',hairStyle:'crop',avatarGender:'M',jerseyType:'crew',bootColor:'#21192e',faceShape:'natural',facialHair:'none'};
 const images=new Set();
 const paint=vm.createContext({$:id=>({value:vals[id]}),kitNumber:()=>5,document:{createElement:()=>{throw Error('native canvas expected')}}});
 vm.runInContext(drawSource,paint);
 for(const hairStyle of ['crop','buzz','fade','curls','side','long','waves','braids','pony','bun']){
  const ops=[],ctx={clearRect(){},fillRect(...args){assert(args.every(Number.isFinite));ops.push([this.fillStyle,...args])}};
  const canvas={width:96,height:124,getContext:()=>ctx};
  paint.drawKit(canvas,{hairStyle,gender:'W'});
  assert(ops.length>400);images.add(JSON.stringify(ops));
 }
 assert.equal(images.size,10);
}
console.log('PASS: all ten hairstyles generate distinct detailed pixel sprites.');
{
 const source=fs.readFileSync('web/experience.js','utf8');
 const code=source.slice(source.indexOf('function careerSummary('),source.indexOf('function renderCareer('));
 const x=vm.createContext({});vm.runInContext(code,x);
 const result=x.careerSummary([{goals:2,diff:1,opponent:'A',startWin:.10,rivalRate:.25},{goals:3,diff:2,opponent:'B',startWin:.25,rivalRate:.5},{goals:1,diff:-1,opponent:'C',startWin:.03,rivalRate:.9},{goals:1,diff:1,opponent:'Old'}]);
 assert.equal(result.total,4);assert.equal(result.goals,7);assert.equal(result.attempts,20);assert.equal(result.wins,3);assert.equal(result.upset.opponent,'A');assert.equal(result.toughest.opponent,'B');
 const difficulty=source.slice(source.indexOf('function difficultyFor('),source.indexOf('function compareForecast('));vm.runInContext(difficulty,x);
 assert.equal(x.difficultyFor(.149)[0],'Long shot');assert.equal(x.difficultyFor(.15)[0],'Challenging');assert.equal(x.difficultyFor(.30)[0],'Competitive');assert.equal(x.difficultyFor(.45)[0],'Favorable');
}
for(const id of ['faceShape','facialHair','bootColor','difficultyOdds','difficultyLabel','pinOpponent','opponentCompare','careerStats','victoryMoment'])assert(landing.includes('id="'+id+'"'));
{
 const source=app.slice(app.indexOf('function drawKicker('),app.indexOf('function drawReactiveKeeper('));
 const colors={jerseyColor:'#14d8dc',skinColor:'#b97850',hairColor:'#302021',bootColor:'#e23e42',hairStyle:'braids'};
 const frames=new Set();let ops=[];
 const cx=vm.createContext({$:id=>({value:colors[id]}),foot:'right',kitNumber:()=>5,selected:{club:'Liverpool'},startPoint:()=>[200,211],clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rect:(...a)=>ops.push(a),line:(...a)=>ops.push(a),ctx:{fillText:(...a)=>ops.push(a)}});
 vm.runInContext(source,cx);
 for(const phase of [0,.1,.25,.35,.5,.9,1]){ops=[];cx.drawKicker({}, {phase,u:Math.max(0,(phase-.3)/.62),kind:'GOAL',actor:'user'});assert(ops.length>20);frames.add(JSON.stringify(ops))}
 assert(frames.size>=5);
}
console.log('PASS: distinct rear-facing animation poses, difficulty thresholds, avatar controls and career summary.');
const videoSrc=fs.readFileSync('web/video-trials.js','utf8');
const cv=vm.runInNewContext(videoSrc.slice(0,videoSrc.indexOf("(()=>{"))+';({flightSpeed,goalZone,validVideoFile,validClipMetadata,videoAnalysisSize})');
assert.equal(cv.flightSpeed(20,.8),90);assert.equal(cv.flightSpeed(0,1),null);
assert.equal(cv.goalZone({x:85,y:15},[{x:0,y:0},{x:90,y:90}]),'Top right');
for(const [distance,time] of [[0,1],[10,0],[10,NaN],[Infinity,1],[45,.08],[46,1],[20,6]])assert.equal(cv.flightSpeed(distance,time),null);
for(let r=0;r<3;r++)for(let c=0;c<3;c++)assert.equal(cv.goalZone({x:15+c*30,y:15+r*30},[{x:0,y:0},{x:90,y:90}]),['Top','Middle','Bottom'][r]+' '+['left','centre','right'][c]);
assert.equal(cv.goalZone({x:NaN,y:15},[{x:0,y:0},{x:90,y:90}]),null);
assert.equal(cv.goalZone({x:1,y:1},[{x:90,y:90},{x:0,y:0}]),null);
assert.equal(cv.validVideoFile({name:'kick.webm',size:1024,type:'video/webm'}),true);
for(const type of ['video/quicktime',''])assert.equal(cv.validVideoFile({name:'IMG_1234.MOV',size:1024,type}),true);
for(const file of [{name:'kick.webm',size:0,type:'video/webm'},{name:'kick.mp4',size:104857601,type:'video/mp4'},{name:'kick.html',size:100,type:'text/html'},{name:'kick.mp4',size:100,type:'text/html'}])assert.equal(cv.validVideoFile(file),false);
for(const args of [[Infinity,640,360],[31,640,360],[1,0,360],[1,4096,4096],[.01,640,360]])assert.equal(cv.validClipMetadata(...args),false);
assert.equal(cv.validClipMetadata(15,1920,1080),true);
assert.equal(cv.videoAnalysisSize(1920,1080).width,1280);
assert.equal(cv.videoAnalysisSize(1080,1920).height,1280);
await import('./test-video-trials.mjs');
await import('./test-yolo-tracker.mjs');
const sh=fs.readFileSync('web/share-results.js','utf8');const share=vm.runInNewContext(sh.slice(sh.indexOf('function shortOpponent'),sh.indexOf('function shareText'))+';({resultText})');
assert.equal(share.resultText({score:[2,1],dots:[[true,false,true,false,false],[]]},{name:'Bruno Fernandes'}),'5fromtheSpot 🏟️\n⚽️ ❌ ⚽️ ❌ ❌\n2-1 Win vs B. Fernandes');
console.log('PASS: video measurements, nine-zone placement and text result sharing.');
const mockRecords=new Map();
const db={prepare(sql){return {bind(...args){return {async first(){return mockRecords.get(args[0])??null},async run(){if(sql.startsWith('DELETE'))mockRecords.delete(args[0]);else mockRecords.set(args[0],{payload:args[1],updated_at:args[2]});}}}}}};
const ar=(user,method='GET',data,origin='https://example.test')=>new Request('https://example.test/api/account',{method,headers:{...(user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@test.invalid'}:{}),origin,'content-type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
const accountPayload={version:1,profile:{version:1,values:{displayName:'Test Player',age:'22'},foot:'right'},roadmap:{matches:[],trials:[],videos:[]}};
assert.deepEqual(await (await worker.fetch(ar(null),{DB:db})).json(),{signedIn:false});
assert.equal((await worker.fetch(ar('a','PUT',accountPayload),{DB:db})).status,200);
assert.equal((await (await worker.fetch(ar('a'),{DB:db})).json()).saved.profile.values.displayName,'Test Player');
assert.equal((await (await worker.fetch(ar('b'),{DB:db})).json()).saved,null);
assert.equal((await worker.fetch(ar('a','DELETE',null,'https://other.test'),{DB:db})).status,403);
assert.equal((await worker.fetch(ar('a','DELETE'),{DB:db})).status,200);
// Casual sessions and unscored clips persist without a reference-calibration flag.
const casual={...accountPayload,roadmap:{matches:[],trials:[{id:'casual-1',setup:'small-goal',standard:false,attempts:5,goals:4}],videos:[{id:'clip-1',type:'shooting',setup:'no-goal',standard:false,outcome:'unscored',speed:null,zone:null}]}};
assert.equal((await worker.fetch(ar('a','PUT',casual),{DB:db})).status,200);
assert.equal((await (await worker.fetch(ar('a'),{DB:db})).json()).saved.roadmap.videos[0].outcome,'unscored');
const falseReference=structuredClone(casual);falseReference.roadmap.trials[0].standard=true;
assert.equal((await worker.fetch(ar('a','PUT',falseReference),{DB:db})).status,400);
const bogusSpeed=structuredClone(casual);bogusSpeed.roadmap.videos[0].speed=100;
assert.equal((await worker.fetch(ar('a','PUT',bogusSpeed),{DB:db})).status,400);
const impossibleGoal=structuredClone(casual);impossibleGoal.roadmap.videos[0].outcome='goal';
assert.equal((await worker.fetch(ar('a','PUT',impossibleGoal),{DB:db})).status,400);
assert.equal((await worker.fetch(ar('a','DELETE'),{DB:db})).status,200);
console.log('PASS: casual practice and unscored clips save, false reference flags and unverified speed rejected.');
console.log('PASS: guest account access, authenticated save/load, user separation and cross-origin protection.');
// v24: personal progress identity, shared palette and all selectable club themes.
{
 const progressSource=fs.readFileSync('web/progress.js','utf8');
 const themes=vm.runInNewContext(fs.readFileSync('web/stadiums.js','utf8')+'\n'+progressSource.slice(progressSource.indexOf('function progressClubColors'),progressSource.indexOf('function renderProgressIdentity'))+';({STADIUMS,progressClubColors})');
 const lum=h=>{const v=h.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]};
 const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 assert.equal(Object.keys(themes.STADIUMS).length,20);
 for(const club of ['',...Object.keys(themes.STADIUMS)]){const c=themes.progressClubColors(club,themes.STADIUMS);assert(/^#[a-f0-9]{6}$/i.test(c.ink));assert(contrast(c.ink,'#f1edf2')>=4.5,club);assert(contrast(c.hero,'#210c2d')>=4.5,club);if(club)assert.equal(c.primary,themes.STADIUMS[club][1]);}
 const kit=vm.runInNewContext(app.slice(app.indexOf('const kitPalette='),app.indexOf(" document.querySelectorAll('[data-palette]')",app.indexOf('const kitPalette=')))+';palettes');
 assert.deepEqual(kit.bootColor,kit.jerseyColor);
 assert.equal(new Set(kit.bootColor).size,kit.bootColor.length);
 assert(kit.bootColor.length>=8);
 const ids=['progressAvatar','progressName','favoriteClub','progressGoalTotal','filmScene0','filmScene1','filmScene2'];for(const id of ids)assert(landing.includes('id="'+id+'"'));
 assert(fs.readFileSync('web/experience.js','utf8').includes("'favoriteClub'"));
 assert(progressSource.includes("drawKit(sprite)"));
 assert(/<h2>REAL-WORLD TRIALS\.<\/h2><\/div>\s*<div class="video-instructions" id="videoInstructions">/.test(landing),"The animated guide must immediately follow the Real-World Trials heading.");
 assert(landing.indexOf('id="videoInstructions"')<landing.indexOf('id="videoIntro"'));
 assert(landing.indexOf('id="filmScene2"')<landing.indexOf('id="videoUpload"'),"Animated filming guide must appear above the video picker.");
 console.log('PASS: 20 favorite club palettes + original colors meet contrast thresholds, shared 11-swatch kit palette, personalized progress and three avatar scenes.');
}
// Broaden server rejection tests, including account scope and invalid methods.
assert.equal((await worker.fetch(ar(null,'PUT',accountPayload),{DB:db})).status,401);
assert.equal((await worker.fetch(ar('a','PUT',{...accountPayload,profile:{...accountPayload.profile,values:{displayName:'Guest',age:'10'}}}),{DB:db})).status,403);
assert.equal((await worker.fetch(ar('a','PUT',{...accountPayload,profile:{...accountPayload.profile,values:{displayName:'x'.repeat(1000)}}}),{DB:db})).status,400);
assert.equal(cv.flightSpeed(20,0),null);
assert.equal(cv.goalZone({x:100,y:100},[{x:0,y:0},{x:90,y:90}]),null);
console.log('PASS: malformed account payload, unauthorized save, zero-time video and out-of-goal placement.');
// v25: all mapped crests and the staged animation, including cycle boundaries.
{
 const src=fs.readFileSync('web/progress.js','utf8');
 const x=vm.runInNewContext(fs.readFileSync('web/stadiums.js','utf8')+'\n'+src.slice(src.indexOf('const progressClubBadgeCodes'),src.indexOf('let crestRequest'))+'\n'+src.slice(src.indexOf('function filmAnimationState'),src.indexOf('let filmAnimationFrame'))+';({STADIUMS,progressClubBadgeCodes,progressClubShort,filmAnimationState})');
 assert.deepEqual(Object.keys(x.progressClubBadgeCodes).sort(),Object.keys(x.STADIUMS).sort());
 assert.deepEqual(Object.keys(x.progressClubShort).sort(),Object.keys(x.STADIUMS).sort());
 assert.equal(new Set(Object.values(x.progressClubBadgeCodes)).size,20);
 for(let i=0;i<480;i++){const f=x.filmAnimationState(i/100);assert(f.run>=0&&f.run<=1&&f.flight>=0&&f.flight<=1&&f.review>=0&&f.review<=1);assert(f.jump>=0&&f.jump<=11);assert(f.kick>=0&&f.kick<=1)}
 assert.equal(x.filmAnimationState(0).flight,0);assert(x.filmAnimationState(1.75).kick>.9);assert(x.filmAnimationState(2).flight>0);assert.equal(x.filmAnimationState(3).flight,1);assert(x.filmAnimationState(3.5).jump>0);assert.equal(x.filmAnimationState(4).review,1);assert.equal(x.filmAnimationState(4.8).review,0);
 assert(landing.includes('id="favoriteClubCrest"'));assert(!landing.includes('Changes the color of your career and training numbers.'));
 assert(src.includes("prefers-reduced-motion: reduce")&&src.includes("view!=='study'"));
 console.log('PASS: 20 club crest mappings; 480 animation phases; run-up, kick, tracking, review and reduced-motion behavior.');
}
// Gender-specific options, saved profile migration, and personalized kit colors.
{
 const nodes={hairStyle:{value:'crop',children:[],replaceChildren(){this.children=[]},appendChild(x){this.children.push(x)}},hairChoices:{children:[],replaceChildren(){this.children=[]},appendChild(x){this.children.push(x)}}};
 const cx={$:id=>nodes[id],document:{createElement:()=>({dataset:{},setAttribute(){},addEventListener(){},append(){}}),createTextNode:t=>t},choicesKey:''};
 const hair=vm.runInNewContext(app.slice(app.indexOf('const HAIR_OPTIONS='),app.indexOf("let choicesKey='';function renderChoices"))+';({syncHairChoices,availableHair})',cx);
 hair.syncHairChoices('M','fade');assert.equal(nodes.hairStyle.value,'fade');assert.equal(nodes.hairChoices.children.length,7);assert(!nodes.hairChoices.children.some(x=>x.dataset.value==='pony'));
 hair.syncHairChoices('W','fade');assert.equal(nodes.hairStyle.value,'long');assert.equal(nodes.hairChoices.children.length,7);assert(nodes.hairChoices.children.some(x=>x.dataset.value==='pony'));assert(!nodes.hairChoices.children.some(x=>x.dataset.value==='fade'));
 hair.syncHairChoices('W','waves');assert.equal(nodes.hairStyle.value,'waves');
 hair.syncHairChoices('M','braids');assert.equal(nodes.hairStyle.value,'braids');assert.equal(nodes.hairChoices.children.length,7);
 assert(fs.readFileSync('web/experience.js','utf8').includes("syncHairChoices($('avatarGender').value,v)"));
 const palette=vm.runInNewContext(app.slice(app.indexOf('function shotLabPalette'),app.indexOf('function applyShotLabTheme'))+';shotLabPalette');
 const lum=h=>{const v=h.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]};
 const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 const colors=['#14d8dc','#ef4c88','#a35bdf','#f5e8e9','#e23e42','#2d53b9','#209e67','#1b1629','#efb92f','#21192e','#f4f1ef','#000000','#ffffff'];
 for(const jersey of colors)for(const boot of colors){const p=palette(jersey,boot);assert(contrast(p.jerseyInk,'#f3eff2')>=5.5);assert(contrast(p.bootInk,'#f3eff2')>=5.5);for(let i=0;i<=100;i++)assert(contrast(p.zone(i/100),'#422e4b')>=4.5,jersey+' '+i);}
 assert.notEqual(palette('#e23e42','#21192e').zone(.4),palette('#2d53b9','#21192e').zone(.4));
 assert(/\.club-crest\{[^}]*background:transparent/.test(fs.readFileSync('web/style.css','utf8')));
 assert(landing.includes('Taking the experiment onto an actual pitch'));
 console.log('PASS: gender-specific options and migration; 169 color pairs × 101 probabilities; transparent crest and updated methodology.');
}
// v28 regression: calibration restores exactly, and experimentation is non-destructive.
{
 const study=fs.readFileSync('web/study-challenges.js','utf8'),experience=fs.readFileSync('web/experience.js','utf8');
 const ref=vm.runInNewContext('const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));'+app.slice(app.indexOf('function referenceCalibration('),app.indexOf('function clearReferenceCalibration('))+';referenceCalibration');
 const combine=vm.runInNewContext(study.slice(study.indexOf('function trialCounts('),study.indexOf('function renderTrials('))+study.slice(study.indexOf('function matchingTrialTotals('),study.indexOf('function calculateReferenceTrial('))+';matchingTrialTotals');
 const profile={age:22,dominance:'right'};
 assert.equal(JSON.stringify(combine([{profile,attempts:20,goals:3},{profile:{age:23},attempts:30,goals:20},{profile,attempts:10,goals:2},{profile,attempts:100,goals:100,standard:false}],profile)),JSON.stringify({attempts:30,goals:5,count:2}));
 const base=.18,body=1,foot='right',tech=6,t={x:.8,y:.82},s={dist:22,angle:0,wall:0,wallSize:4,power:.72,curve:.20};
 const before=mechanics.factors(base,body,foot,t,s,0,tech).p,calibrated=ref(base,before,20,3);
 assert.equal(calibrated,ref(base,before,20,3));
 const scenario=vm.runInNewContext(experience.slice(experience.indexOf('function scenarioEstimate('),experience.indexOf('function initWhatIf('))+';scenarioEstimate',{factors:mechanics.factors});
 const kick={profile:{base:calibrated,body,foot,tech},aim:t,setup:s,p:mechanics.factors(calibrated,body,foot,t,s,0,tech).p};
 const orig=JSON.stringify(kick);
 assert.equal(scenario(kick,t,s.power,s.curve),kick.p);assert.notEqual(scenario(kick,{x:-.8,y:.16},.43,-.8),kick.p);assert.equal(JSON.stringify(kick),orig);
 console.log('PASS: cumulative comparable trials, deterministic reference calibration, and isolated what-if calculations.');
}
{
 const cold=await import('../dist/server/index.js?concurrency'),freshDb=new Map();let upstream=0;
 const cacheDb={prepare(){return {bind(key,payload){return {async first(){return freshDb.get(key)||null},async run(){freshDb.set(key,{payload})}}}}}};
 globalThis.fetch=async()=>{upstream++;await new Promise(r=>setTimeout(r,20));return Response.json(fake)};
 const replies=await Promise.all(Array.from({length:32},()=>cold.default.fetch(req('/api/fpl'),{DB:cacheDb})));
 assert(replies.every(x=>x.status===200));assert.equal(upstream,1);assert.equal(freshDb.size,1);
 const fresh=await import('../dist/server/index.js?durable'),res=await fresh.default.fetch(req('/api/fpl'),{DB:cacheDb});
 assert.equal(res.status,200);assert.equal(upstream,1);
 const row=freshDb.get('fpl-2026-27'),stale=JSON.parse(row.payload);stale.fetchedAt='2026-01-01T00:00:00.000Z';row.payload=JSON.stringify(stale);
 globalThis.fetch=async()=>{upstream++;return new Response('Unavailable',{status:503})};
 const offline=await import('../dist/server/index.js?stale');assert.equal((await (await offline.default.fetch(req('/api/fpl'),{DB:cacheDb})).json()).stale,true);
 await offline.default.fetch(req('/api/fpl'),{DB:cacheDb});assert.equal(upstream,2);
 const m=await (await cold.default.fetch(req('/api/model'))).json();assert.equal(m.version,'2026-12-31.29');
 const invalid={...accountPayload,profile:{...accountPayload.profile,values:{displayName:'Test',age:'9'}}};
 assert.equal((await worker.fetch(ar('a','PUT',invalid),{DB:db})).status,400);
 const match={id:'test',mode:'friendly',role:'MID',opponent:'Test opponent',goals:2,against:1,diff:999,startWin:.25,when:'2026-12-31T12:00:00Z'};
 const payload={...accountPayload,roadmap:{matches:[match],trials:[],videos:[]}};
 assert.equal((await worker.fetch(ar('a','PUT',payload),{DB:db})).status,200);
 assert.equal((await (await worker.fetch(ar('a'),{DB:db})).json()).saved.roadmap.matches[0].diff,1);
 assert.equal((await worker.fetch(ar('a','PUT',{...payload,roadmap:{...payload.roadmap,matches:[{...match,startWin:1.5}]}}),{DB:db})).status,400);
 let version='v1';const cas={prepare(sql){return {bind(...args){return {async run(){assert(sql.startsWith('UPDATE'));if(args[3]!==version)return {meta:{changes:0}};version=args[1];return {meta:{changes:1}}}}}}}};
 const put=v=>new Request('https://example.test/api/account',{method:'PUT',headers:{'oai-authenticated-user-id':'a','oai-authenticated-user-email':'a@test.invalid',origin:'https://example.test','content-type':'application/json','x-progress-version':v},body:JSON.stringify(payload)});
 assert.equal((await worker.fetch(put('v1'),{DB:cas})).status,200);assert.equal((await worker.fetch(put('v1'),{DB:cas})).status,409);
 console.log('PASS: 32 simultaneous feed requests coalesce into one upstream fetch; durable cache, stale fallback, cooldown, model version, score normalization, invalid probability rejection and concurrent save conflict.');
}
{
 const cx=vm.runInNewContext(app.slice(app.indexOf('function reconcileRoster('),app.indexOf('let pendingFeed='))+';reconcileRoster',{norm:s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'')});
 const clubs=Array.from({length:20},(_,i)=>'Club '+i),rows=Array.from({length:320},(_,i)=>({club:clubs[i%20],first:'Fixture',last:'Player '+i,code:i+1,minutes:i===0?0:45,role:'MID'}));
 const old=[{id:'old-player',name:'Fixture Player 1',club:'Club 2',role:'MID'}];
 const roster=cx(rows,old,clubs,{});assert.equal(roster.length,320);assert.equal(roster[1].player.id,'old-player');assert.equal(roster[1].player.club,'Club 1');assert.equal(roster[2].player.id,'live|3');assert.equal(roster[0].row.minutes,0);assert.equal(cx(rows.slice(0,20),old,clubs,{}),null);assert.equal(cx([...rows,{...rows[0]}],old,clubs,{}),null);
 const server=fs.readFileSync('worker/index.js','utf8');const evalModel=vm.runInNewContext(server.slice(server.indexOf('function evaluation('),server.indexOf('async function research('))+';evaluation');
 assert.equal(evalModel([]).state,'collecting');
 // Synthetic fixture is only a unit test of the evaluator, never written to research storage.
 const fixture=Array.from({length:60},(_,i)=>({cohort:i<40?'train':'holdout',tier:i%2?'amateur':'professional',forecast:.2,goals:6}));const report=evalModel(fixture);assert.equal(report.state,'evaluated');assert.equal(report.train,40);assert.equal(report.holdout,20);assert(report.improved);assert.equal(report.active,false);assert(report.candidate.brier<report.baseline.brier);
 const records=new Map(),researchDb={prepare(sql){return {bind(...a){return {
 async first(){return records.get(a[0])||null},
 async run(){if(sql.startsWith('INSERT')){if(records.has(a[0]))return {meta:{changes:0}};records.set(a[0],{cohort:a[1],tier:a[2],forecast:a[3],status:a[4]});return {meta:{changes:1}}}if(sql.startsWith('UPDATE')){const row=records.get(a[1]);if(row?.status!=='started')return {meta:{changes:0}};row.goals=a[0];row.status='complete';return {meta:{changes:1}}}if(sql.startsWith('DELETE')){records.delete(a[0]);return {meta:{changes:1}}}throw Error(sql)},
 async all(){return {results:[...records.values()].filter(r=>r.status==='complete')}}
 }}}}};
 const rr=(id,method='GET',data)=>new Request('https://example.test/api/research',{method,headers:{...(id?{'oai-authenticated-user-id':id,'oai-authenticated-user-email':'test@example.test'}:{}),origin:'https://example.test','content-type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
 const start={action:'start',adult:true,consent:true,tier:'amateur',forecast:.2},finish={action:'finish',confirm:true,attempts:20,goals:3};
 assert.equal((await worker.fetch(rr(null,'POST',start),{DB:researchDb})).status,401);assert.equal((await worker.fetch(rr('a','POST',{...start,adult:false}),{DB:researchDb})).status,400);
 assert.equal((await worker.fetch(rr('a','POST',start),{DB:researchDb})).status,200);assert.equal((await worker.fetch(rr('a','POST',start),{DB:researchDb})).status,409);assert.equal((await worker.fetch(rr('b','POST',finish),{DB:researchDb})).status,409);
 assert.equal((await worker.fetch(rr('a','POST',finish),{DB:researchDb})).status,200);assert.equal((await worker.fetch(rr('a','POST',finish),{DB:researchDb})).status,409);assert.equal((await worker.fetch(rr('a','DELETE'),{DB:researchDb})).status,200);assert.equal(records.size,0);
 const burst=await import('../dist/server/index.js?burst29');let n=0;globalThis.fetch=async()=>{n++;await new Promise(r=>setTimeout(r,10));return Response.json(fake)};
 const results=await Promise.all(Array.from({length:256},()=>burst.default.fetch(req('/api/fpl'))));assert(results.every(r=>r.status===200));assert.equal(n,1);
 console.log('PASS: live roster transfers and new entries, opt-in research isolation, consent, withdrawal, held-out evaluator fixture, 256 parallel requests with one upstream fetch.');
}
