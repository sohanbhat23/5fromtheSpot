// App assets are compiled into this module by scripts/build.mjs.
const ORIGIN='https://fantasy.premierleague.com/api/bootstrap-static/';
const TTL=5*60*1000;
let cached=null,inflight=null,retryAt=0;
const MODEL_VERSION='2026-12-31.29';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store'}});
function transform(d){
  if(!Array.isArray(d.elements)||d.elements.length<300||!Array.isArray(d.teams)||d.teams.length!==20||!Array.isArray(d.events))throw new Error('Unsupported FPL response');
  const first=d.events.find(e=>e.id===1);
  const year=Number(String(first?.deadline_time||'').slice(0,4)); 
  const season=year+'/'+String(year+1).slice(-2);
  if(season!=='2026/27')throw new Error('Unexpected season');
  const teams=Object.fromEntries(d.teams.map(t=>[t.id,t.name]));
  const nullableNumber=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
  const players=d.elements.filter(p=>teams[p.team]&&!p.removed).map(p=>({
    club:teams[p.team],first:String(p.first_name||''),last:String(p.second_name||''),known:String(p.known_name||''),web:String(p.web_name||''),code:p.code,role:({1:'GK',2:'DEF',3:'MID',4:'FWD'})[p.element_type]||null,
    minutes:nullableNumber(p.minutes),g:nullableNumber(p.goals_scored),a:nullableNumber(p.assists),xg:nullableNumber(p.expected_goals),
    fk:nullableNumber(p.direct_freekicks_order),pen:nullableNumber(p.penalties_order),miss:nullableNumber(p.penalties_missed),status:String(p.status||''),removed:false
  })).filter(p=>p.code&&p.first&&p.last);
  if(players.length<300)throw new Error('Insufficient valid players');
  return {season,gameweek:d.events.find(e=>e.is_current)?.id||d.events.filter(e=>e.finished).at(-1)?.id||null,fetchedAt:new Date().toISOString(),players};
}
async function refreshStats(env){
 try{
  if(!cached&&env?.DB){try{const row=await env.DB.prepare('SELECT payload FROM statistics_cache WHERE cache_key = ?').bind('fpl-2026-27').first();if(row){const data=JSON.parse(row.payload);if(data.season==='2026/27'&&Array.isArray(data.players)&&data.players.length>=300&&Number.isFinite(Date.parse(data.fetchedAt)))cached=data}}catch(e){console.warn('Durable feed cache read failed',String(e.message||e))}}
  if(cached&&Date.now()-Date.parse(cached.fetchedAt)<TTL)return cached;
  if(Date.now()<retryAt)return cached?{...cached,stale:true}:null;
  const upstream=await fetch(ORIGIN,{headers:{accept:'application/json'},signal:AbortSignal.timeout(7000)});
  if(!upstream.ok)throw new Error('FPL unavailable ('+upstream.status+')');
  cached=transform(await upstream.json());retryAt=0;
  if(env?.DB){try{await env.DB.prepare('INSERT INTO statistics_cache (cache_key,payload,updated_at) VALUES (?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at').bind('fpl-2026-27',JSON.stringify(cached),cached.fetchedAt).run()}catch(e){console.warn('Durable feed cache write failed',String(e.message||e))}}
  return cached;
 }catch(err){retryAt=Date.now()+30_000;console.warn('FPL refresh unavailable:',String(err.message||err));return cached?{...cached,stale:true}:null}
}
async function getStats(env){
 if(cached&&Date.now()-Date.parse(cached.fetchedAt)<TTL)return json(cached);
 if(!inflight)inflight=refreshStats(env).finally(()=>{inflight=null});
 const data=await inflight;return data?json(data):json({error:'FPL refresh unavailable. Use the dated roster snapshot.'},503)
}
// Dispatch supplies the verified identity; public anonymous players cannot read or write accounts.
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function validName(v){if(typeof v!=='string'||v.length>22||!/^([\p{L}\p{M}\p{N} .’'_\-]*)$/u.test(v))return false;let t=v.normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase();let normal=t.replace(/[013457@$]/g,x=>({'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s'}[x]||x));let compact=normal.replace(/[^a-z]/g,'');return !/(fuck|shit|bitch|cunt|nigg|fagg|kike|chink|retard|whore|slut|nazi|hitler|piss|dickhead|motherfucker)/.test(compact)&&!/(?:^|[^a-z])(asshole|dick|cock|twat)(?:$|[^a-z])/.test(normal)}
const boundedText=(x,max=120)=>typeof x==='string'&&x.length>0&&x.length<=max;
const probability=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1;
const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const optionalProbability=x=>x==null||probability(x);
const validDate=x=>typeof x==='string'&&x.length<=30&&Number.isFinite(Date.parse(x));
const validPoint=(x,limit=2)=>isObject(x)&&Number.isFinite(x.x)&&Math.abs(x.x)<=limit&&Number.isFinite(x.y)&&Math.abs(x.y)<=limit;
const validOdds=x=>Array.isArray(x)&&x.length===3&&x.every(probability)&&Math.abs(x.reduce((a,b)=>a+b,0)-1)<.000001;
const validSetup=s=>isObject(s)&&Number.isFinite(s.wall)&&Math.abs(s.wall)<=1&&Number.isFinite(s.dist)&&s.dist>=18&&s.dist<=35&&[-1,0,1].includes(s.angle)&&integer(s.wallSize,3,6)&&Number.isFinite(s.power)&&s.power>=.25&&s.power<=1&&Number.isFinite(s.curve)&&Math.abs(s.curve)<=1;
const outcomes=['GOAL','MISS','WALL','SAVE'];
const practiceSetups=['casual','small-goal','empty-goal','keeper','no-goal','reference'];
function validPracticeSetup(x){return (x.setup==null||practiceSetups.includes(x.setup))&&(x.standard==null||typeof x.standard==='boolean')&&(x.setup==null||x.standard===(x.setup==='reference'))}
function validShot(s,i){return isObject(s)&&s.kick===i+1&&outcomes.includes(s.k)&&outcomes.includes(s.rk)&&probability(s.p)&&probability(s.q)&&validPoint(s.aim,1)&&validPoint(s.actual)&&validSetup(s.setup)&&validOdds(s.afterUser)&&validOdds(s.afterRival)}
function normalizeProgress(p){
 if(!isObject(p)||p.version!==1||!isObject(p.profile)||p.profile.version!==1||!isObject(p.profile.values)||!isObject(p.roadmap))return null;
 const v=p.profile.values,r=p.roadmap;
 const fields=new Set(['displayName','age','height','weight','level','practice','strength','technique','bio','calibrate','goals','attempts','avatarGender','hairStyle','hairColor','skinColor','jerseyType','jerseyPattern','jerseyColor','jerseyNumber','bootColor','faceShape','facialHair','favoriteClub']);
 if(!validName(v.displayName)||!v.displayName.trim()||!['left','right','both'].includes(p.profile.foot)||!Object.entries(v).every(([k,x])=>fields.has(k)&&(['bio','calibrate'].includes(k)?typeof x==='boolean':typeof x==='string'&&x.length<=150)))return null;
 if(v.favoriteClub!=null&&(!/^[\p{L}\p{M}\p{N} .’'&-]{0,80}$/u.test(v.favoriteClub)))return null;
 const ranges={age:[10,75],height:[110,230],weight:[20,180],level:[0,7],practice:[0,3],strength:[1,10],technique:[1,10],goals:[0,1000],attempts:[1,1000],jerseyNumber:[0,99]};
 for(const [k,[min,max]] of Object.entries(ranges))if(v[k]!=null&&(!String(v[k]).trim()||!integer(Number(v[k]),min,max)))return null;
 if(v.calibrate===true&&(!integer(Number(v.goals),0,1000)||!integer(Number(v.attempts),1,1000)||Number(v.goals)>Number(v.attempts)))return null;
 const choices={avatarGender:['M','W'],hairStyle:['crop','buzz','fade','curls','side','long','waves','braids','pony','bun'],jerseyType:['crew','collar'],jerseyPattern:['plain','stripes','hoops','sleeves'],faceShape:['natural','round','square','oval'],facialHair:['none','stubble','mustache','beard']};
 for(const [k,list] of Object.entries(choices))if(v[k]!=null&&!list.includes(v[k]))return null;
 for(const k of ['jerseyColor','bootColor','skinColor','hairColor'])if(v[k]!=null&&!/^#[0-9a-f]{6}$/i.test(v[k]))return null;
 if(p.profile.avatar!=null&&(!boundedText(p.profile.avatar,90000)||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(p.profile.avatar)))return null;
 if(p.profile.calibration!=null&&p.profile.calibration!=='reference-v1')return null;
 if(!Array.isArray(r.matches)||r.matches.length>200||!Array.isArray(r.trials)||r.trials.length>1000||!Array.isArray(r.videos)||r.videos.length>500)return null;
 if(!r.matches.every(x=>isObject(x)&&boundedText(x.id,100)&&boundedText(x.opponent,100)&&integer(x.goals,0,5)&&integer(x.against,0,5)&&optionalProbability(x.startWin)&&optionalProbability(x.rivalRate)&&(x.when==null||validDate(x.when))&&(x.day==null||validDate(x.day))&&(x.mode==null||['friendly','legend','series','daily','friend'].includes(x.mode))&&(x.role==null||['GK','DEF','MID','FWD'].includes(x.role))&&(x.shots==null||(Array.isArray(x.shots)&&x.shots.length===5&&x.shots.every(validShot)&&x.shots.filter(s=>s.k==='GOAL').length===x.goals&&x.shots.filter(s=>s.rk==='GOAL').length===x.against))))return null;
 if(!r.trials.every(x=>isObject(x)&&boundedText(x.id,100)&&integer(x.attempts,1,1000)&&integer(x.goals,0,x.attempts)&&validPracticeSetup(x)&&(x.date==null||validDate(x.date))))return null;
 if(!r.videos.every(x=>isObject(x)&&boundedText(x.id,100)&&['free-kick','penalty','shooting'].includes(x.type)&&['goal','save','wall','miss','unscored'].includes(x.outcome)&&validPracticeSetup(x)&&(x.setup!=='no-goal'||x.outcome==='unscored')&&(x.outcome!=='unscored'||(x.standard!==true&&x.speed==null&&x.zone==null))&&(x.date==null||validDate(x.date))&&(x.speed==null||Number.isFinite(x.speed)&&x.speed>=0&&x.speed<=250)&&(x.zone==null||boundedText(x.zone,40))))return null;
 for(const records of [r.matches,r.trials,r.videos])if(new Set(records.map(x=>x.id)).size!==records.length)return null;
 const series=r.series;if(series!=null&&(!isObject(series)||!Array.isArray(series.ids)||series.ids.length>4||!series.ids.every(id=>boundedText(id,100))||!integer(series.index,0,series.ids.length)||!['wins','draws','losses'].every(k=>integer(series[k],0,4))||series.wins+series.draws+series.losses!==series.index))return null;
 return {...p,roadmap:{...r,participant:null,matches:r.matches.map(x=>({...x,diff:x.goals-x.against}))}};
}
async function account(request,env){
 const id=request.headers.get('oai-authenticated-user-id'),email=request.headers.get('oai-authenticated-user-email');
 const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store'};
 const send=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(!id||!email)return request.method==='GET'?send({signedIn:false}):send({error:'Sign in first'},401);
 if(!env?.DB)return send({signedIn:true,error:'Account storage is not available'},503);
 try{
  if(request.method==='GET'){const row=await env.DB.prepare('SELECT payload, updated_at FROM account_progress WHERE user_id = ?').bind(id).first();return send({signedIn:true,saved:row?JSON.parse(row.payload):null,updatedAt:row?.updated_at||null})}
  if(!['PUT','DELETE'].includes(request.method))return send({error:'Method not allowed'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return send({error:'Invalid origin'},403);
  if(request.method==='DELETE'){await env.DB.prepare('DELETE FROM account_progress WHERE user_id = ?').bind(id).run();return send({deleted:true})}
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return send({error:'Invalid format'},415);
  const body=await request.text();if(body.length>850000)return send({error:'Progress record is too large'},413);
  let input;try{input=JSON.parse(body)}catch{return send({error:'Malformed JSON'},400)}const data=normalizeProgress(input);if(!data)return send({error:'Invalid progress record'},400);if(!integer(Number(data.profile.values.age),13,75))return send({error:'Account progress is available for ages 13 and older.'},403);
  const now=new Date().toISOString(),expected=request.headers.get('x-progress-version');
  if(expected==='new'){const result=await env.DB.prepare('INSERT INTO account_progress (user_id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(id,JSON.stringify(data),now).run();if(result.meta?.changes!==1)return send({error:'An account copy already exists. Load it before saving.'},409);return send({saved:true,updatedAt:now})}
  if(expected){const result=await env.DB.prepare('UPDATE account_progress SET payload = ?, updated_at = ? WHERE user_id = ? AND updated_at = ?').bind(JSON.stringify(data),now,id,expected).run();if(result.meta?.changes!==1)return send({error:'Saved progress changed on another device. Load or save manually before autosaving.'},409);return send({saved:true,updatedAt:now})}
  await env.DB.prepare('INSERT INTO account_progress (user_id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at').bind(id,JSON.stringify(data),now).run();return send({saved:true,updatedAt:now})
 }catch(e){console.warn('Account storage failed',String(e.message||e));return send({error:'Unable to access saved progress'},503)}
}

const RESEARCH_VERSION='standard-22yd-v1';
async function splitFor(id){const b=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('five-research-v1:'+id)));return b[0]<64?'holdout':'train'}
function evaluation(rows){
 const train=rows.filter(r=>r.cohort==='train'),test=rows.filter(r=>r.cohort==='holdout'),n=rows.length;
 const groups={amateur:rows.filter(r=>r.tier==='amateur').length,professional:rows.filter(r=>r.tier==='professional').length};
 if(n<40||groups.amateur<10||groups.professional<10||train.length<20||test.length<10||['amateur','professional'].some(t=>!train.some(r=>r.tier===t)||!test.some(r=>r.tier===t)))return {state:'collecting',participants:n,required:40};
 const shift=(p,d)=>1/(1+Math.exp(-(Math.log(p/(1-p))+d)));
 let low=-5,high=5;for(let i=0;i<64;i++){const m=(low+high)/2,gradient=train.reduce((a,r)=>a+20*shift(r.forecast,m)-r.goals,0);if(gradient>0)high=m;else low=m}
 const intercept=(low+high)/2,metric=d=>{let logLoss=0,brier=0;for(const r of test){const p=shift(r.forecast,d);logLoss-=r.goals*Math.log(p)+(20-r.goals)*Math.log(1-p);brier+=r.goals*(1-p)**2+(20-r.goals)*p**2}return {logLoss:logLoss/(20*test.length),brier:brier/(20*test.length)}};
 const baseline=metric(0),candidate=metric(intercept);return {state:'evaluated',participants:n,train:train.length,holdout:test.length,baseline,candidate,intercept,improved:candidate.logLoss<baseline.logLoss&&candidate.brier<baseline.brier,active:false};
}
async function research(request,env){
 const id=request.headers.get('oai-authenticated-user-id'),email=request.headers.get('oai-authenticated-user-email');if(!id||!email)return json({error:'Sign in to participate'},401);
 if(!env?.DB)return json({error:'Research storage unavailable'},503);
 const db=env.DB;
 try{
  if(request.method==='GET'){const row=await db.prepare('SELECT status,forecast,goals FROM research_trials WHERE owner_id=?').bind(id).first();return json({record:row||null})}
  if(!['POST','DELETE'].includes(request.method))return json({error:'Method not allowed'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Invalid origin'},403);
  if(request.method==='DELETE'){await db.prepare('DELETE FROM research_trials WHERE owner_id=?').bind(id).run();return json({deleted:true})}
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Invalid format'},415);
  const body=await request.text();if(body.length>2000)return json({error:'Record too large'},413);let data;try{data=JSON.parse(body)}catch{return json({error:'Malformed JSON'},400)}
  if(!isObject(data))return json({error:'Invalid record'},400);
  if(data.action==='start'){
   if(data.adult!==true||data.consent!==true||!['amateur','professional'].includes(data.tier)||!probability(data.forecast)||data.forecast<.005||data.forecast>.8)return json({error:'Adult consent and valid forecast required'},400);
   const cohort=await splitFor(id);const result=await db.prepare('INSERT INTO research_trials(owner_id,cohort,tier,forecast,status,protocol,model_version,created_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(owner_id) DO NOTHING').bind(id,cohort,data.tier,data.forecast,'started',RESEARCH_VERSION,MODEL_VERSION,new Date().toISOString()).run();
   return result.meta?.changes===1?json({started:true}):json({error:'A study record already exists. Resume or withdraw it.'},409);
  }
  if(data.action==='finish'&&data.confirm===true&&data.attempts===20&&integer(data.goals,0,20)){
   const result=await db.prepare("UPDATE research_trials SET goals=?,status='complete' WHERE owner_id=? AND status='started'").bind(data.goals,id).run();return result.meta?.changes===1?json({completed:true}):json({error:'No open study session'},409);
  }
  return json({error:'Complete all 20 real attempts and confirm the protocol'},400)
 }catch(e){console.warn('Research storage error',String(e.message||e));return json({error:'Research storage unavailable'},503)}
}
async function studyEvaluation(env){if(!env?.DB)return json({state:'unavailable'},503);try{
 const result=await env.DB.prepare("SELECT cohort,tier,forecast,goals FROM research_trials WHERE status='complete' AND model_version=? LIMIT 20000").bind(MODEL_VERSION).all();
 return json({...evaluation(result.results||[]),modelVersion:MODEL_VERSION});
 }catch{return json({state:'unavailable'},503)}}
async function health(env){let storage='unavailable',feed=null;try{const r=await env.DB.prepare('SELECT updated_at FROM statistics_cache WHERE cache_key=?').bind('fpl-2026-27').first();storage='ok';feed=r?.updated_at||null}catch{}return json({status:storage==='ok'?'ok':'degraded',storage,feedUpdatedAt:feed,modelVersion:MODEL_VERSION,feedAgeSeconds:feed?Math.max(0,Math.round((Date.now()-Date.parse(feed))/1000)):null},storage==='ok'?200:503)}

export default{
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path==='/api/account')return account(request,env);

    if(path==='/api/research')return research(request,env);
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});
    if(path==='/api/fpl')return getStats(env);
    if(path==='/api/health')return health(env);
    if(path==='/api/research/evaluation')return studyEvaluation(env);
    if(path==='/api/model')return json({version:MODEL_VERSION,season:'2026/27',snapshot:'2026-12-23'});
    const asset=ASSETS[path==='/'?'/index.html':path];
    if(!asset)return new Response('Not found',{status:404});
    const body=request.method==='HEAD'?null:Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0));
    return new Response(body,{headers:{'content-type':asset.type,'cache-control':path.startsWith('/assets/')?'private, max-age=86400':'no-cache','x-content-type-options':'nosniff'}});
  }
};
