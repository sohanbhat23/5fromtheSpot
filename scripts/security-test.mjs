import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';
import {clientAddress} from '../server/rate-limit.mjs';
const ROOT=process.cwd(),BASE='https://test.game.invalid';
const ids=['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002'];
const email=i=>'fixture'+i+'@example.invalid';
const profile=name=>({version:1,profile:{version:1,values:{displayName:name,age:'22'},foot:'right'},roadmap:{matches:[],trials:[],videos:[]}});
const records=new Map(ids.map((id,i)=>[id,{payload:JSON.stringify(profile('Fixture '+i)),updated_at:'2027-01-01T00:00:00Z'}]));
const study=new Map(ids.map((id,i)=>[id,{status:'complete',forecast:.2,goals:i}]));
let authCalls={otp:0,verify:0},dbCalls=[],quota=new Map(),quotaDown=false,allowFixtureCodes=false,providerThrottled=false;
const revoked=new Set();
const mockFetch=async(input,opts={})=>{
 let u=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
 assert.equal(u.hostname,'synthetic.supabase.invalid','NO NETWORK OR REAL DATA');
 const h=new Headers(opts.headers), method=opts.method||'GET';
 if(u.pathname==='/auth/v1/user'){
  const token=h.get('Authorization');const i=revoked.has(token)?-1:['Bearer synthetic-a','Bearer synthetic-b','Bearer synthetic-a2'].includes(token)?(token==='Bearer synthetic-b'?1:0):-1;
  return i<0?Response.json({error:'invalid'},{status:401}):Response.json({id:ids[i],email:email(i),email_confirmed_at:'2026-01-01'});
 }
 if(u.pathname==='/auth/v1/otp'){authCalls.otp++;return providerThrottled?Response.json({error_code:'over_email_send_rate_limit'},{status:429,headers:{'Retry-After':'45'}}):Response.json({});}
 if(u.pathname==='/auth/v1/verify'){
  authCalls.verify++;const d=JSON.parse(opts.body),i=[email(0),email(1)].indexOf(d.email);
  if(allowFixtureCodes&&i>=0&&['700001','700002','700003'].includes(d.token)){
   const session=i===1?'b':d.token==='700002'?'a2':'a';
   return Response.json({user:{id:ids[i],email:email(i),email_confirmed_at:'2026-01-01'},access_token:'synthetic-'+session,refresh_token:'synthetic-refresh-'+session,expires_in:3600});
  }
  return Response.json({error:'invalid'},{status:400});
 }
 if(u.pathname==='/auth/v1/logout'){revoked.add(h.get('Authorization'));return Response.json({});}
 if(u.pathname==='/rest/v1/rpc/consume_auth_rate_limit'){
  assert.equal(h.get('Authorization'),'Bearer fixture-service');
  const data=JSON.parse(opts.body);assert.match(data.p_email_hash,/^[a-f0-9]{64}$/);assert.match(data.p_ip_hash,/^[a-f0-9]{64}$/);
  assert(!opts.body.includes('@')&&!opts.body.includes('192.0.2.'));
  if(quotaDown)return Response.json({},{status:503});
  const limits=data.p_action==='otp'?[3,10,120]:[10,40,600],keys=[data.p_email_hash,data.p_ip_hash,'global'].map((x,i)=>data.p_action+':'+i+':'+x);
  if(keys.some((k,i)=>(quota.get(k)||0)>=limits[i]))return Response.json(600);
  keys.forEach(k=>quota.set(k,(quota.get(k)||0)+1));return Response.json(0);
 }
 if(u.pathname.startsWith('/rest/v1/')){
  assert.equal(h.get('Authorization'),'Bearer fixture-service');
  const tab=u.pathname.split('/').at(-1),col=tab==='account_progress'?'user_id':'owner_id',store=tab==='account_progress'?records:study;
  const id=u.searchParams.get(col)?.slice(3);
  const body=opts.body?JSON.parse(opts.body):null, target=method==='POST'?body[col]:id;
  dbCalls.push({tab,method,target});
  assert(ids.includes(target),'No unrestricted query or mutation should reach the storage adapter');
  if(method==='GET')return Response.json(store.has(target)?[store.get(target)]:[]);
  if(method==='DELETE'){store.delete(target);return Response.json([]);}
  if(method==='POST'){store.set(target,tab==='account_progress'?{payload:body.payload,updated_at:body.updated_at}:body);return Response.json([{}]);}
  if(method==='PATCH'){store.set(target,{...store.get(target),...body});return Response.json([{}]);}
 }
 throw Error('Unrecognized fake request '+u.pathname);
};
Object.assign(process.env,{SUPABASE_URL:'https://synthetic.supabase.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',SUPABASE_ANON_KEY:'fixture-anon',ENABLE_EMAIL_AUTH:'true',VERCEL:'1'});
globalThis.fetch=mockFetch;
const {default:api}=await import(pathToFileURL(resolve(ROOT,'api/index.mjs')).href);
const call=(path,{account,headers={},method='GET',body}={})=>api.fetch(new Request(BASE+path,{method,headers:{...(account===undefined?{}:{cookie:'__Host-five_access=synthetic-'+account}),origin:BASE,'content-type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}));
const forged={'oai-authenticated-user-id':ids[1],'oai-authenticated-user-email':email(1)};
assert.deepEqual(await (await call('/api/account?user_id='+ids[1],{headers:forged})).json(),{signedIn:false});
assert.equal(dbCalls.length,0);
for(const query of ['user_id','id','owner_id','accountKey']){
 let r=await call('/api/account?'+query+'='+ids[1],{account:'a',headers:forged});
 assert.equal(r.status,200);assert.equal((await r.json()).saved.profile.values.displayName,'Fixture 0');
}
assert.equal((await (await call('/api/account?user_id='+ids[0],{account:'b'})).json()).saved.profile.values.displayName,'Fixture 1');
let r=await call('/api/account?user_id='+ids[1],{account:'a',method:'PUT',body:{...profile('Fixture changed'),user_id:ids[1],owner_id:ids[1]},headers:forged});
assert.equal(r.status,200);assert.equal(JSON.parse(records.get(ids[0]).payload).profile.values.displayName,'Fixture changed');
assert.equal(JSON.parse(records.get(ids[1]).payload).profile.values.displayName,'Fixture 1');
assert.equal((await call('/api/account?user_id='+ids[1],{account:'a',method:'DELETE',headers:{origin:'https://attacker.invalid'}})).status,403);
assert.equal((await call('/api/account?user_id='+ids[1],{method:'DELETE',headers:forged})).status,401);
assert.equal((await call('/api/account?user_id='+ids[1],{account:'a',method:'DELETE',headers:forged})).status,200);
assert(!records.has(ids[0])&&records.has(ids[1]));
assert.equal((await (await call('/api/research?owner_id='+ids[1],{account:'a',headers:forged})).json()).record.goals,0);
assert.equal((await call('/api/research?owner_id='+ids[1],{account:'a',method:'DELETE',headers:forged})).status,200);
assert(!study.has(ids[0])&&study.has(ids[1]));
assert.equal((await call('/api/admin',{account:'a'})).status,404);
assert.equal((await call('/api/index?route=admin',{account:'a'})).status,404);
assert.equal((await call('/api/account',{account:'invalid'})).status,200);
console.log('PASS: identity header spoofing; four URL-ID overrides; signed-in A/B isolation; tampered PUT, DELETE and research ownership; cross-origin denial; admin API absence.');
const canary='<svg/onload=xss=1>';
const injected=await call('/api/account',{account:'a',method:'PUT',body:profile(canary)});
assert.equal(injected.status,400);assert.equal((await call('/api/account',{account:'a',method:'PUT',body:profile('François 李')})).status,200);
assert.equal((await call('/api/account',{account:'a',method:'PUT',body:profile('x'.repeat(100))})).status,400);
const otp=await Promise.all(Array.from({length:50},()=>call('/api/auth/otp',{method:'POST',body:{email:email(0)},headers:{'x-forwarded-for':'192.0.2.12'}})));
const verify=await Promise.all(Array.from({length:50},(_,i)=>call('/api/auth/verify',{method:'POST',body:{email:email(0),token:String(100000+i)},headers:{'x-forwarded-for':'192.0.2.12'}})));
console.log('Simulated 50 same-address OTP requests: upstream forwarded',authCalls.otp,'site 429',otp.filter(r=>r.status===429).length);
console.log('Simulated 50 invalid code submissions: upstream forwarded',authCalls.verify,'site 429',verify.filter(r=>r.status===429).length);
assert.equal(otp.filter(r=>r.status===429).length,47);assert.equal(authCalls.otp,3);
assert.equal(verify.filter(r=>r.status===400).length,10);assert.equal(verify.filter(r=>r.status===429).length,40);assert.equal(authCalls.verify,10);
assert.equal(otp.find(r=>r.status===429).headers.get('Retry-After'),'600');
assert.equal((await call('/api/auth/otp',{method:'POST',body:{email:'  '+email(0).toUpperCase()+'  '},headers:{'x-forwarded-for':'192.0.2.13'}})).status,429);
quota.clear();
providerThrottled=true;
const providerLimit=await call('/api/auth/otp',{method:'POST',body:{email:'cooldown@test.invalid'},headers:{'x-forwarded-for':'192.0.2.17'}});
assert.equal(providerLimit.status,429);
assert.equal(providerLimit.headers.get('Retry-After'),'45');
assert.match((await providerLimit.json()).error,/Wait before requesting another code/);
providerThrottled=false;
quota.clear();
const ipFlood=await Promise.all(Array.from({length:20},(_,i)=>call('/api/auth/otp',{method:'POST',body:{email:'ip'+i+'@test.invalid'},headers:{'x-forwarded-for':'192.0.2.44'}})));
assert.equal(ipFlood.filter(r=>r.status===200).length,10);
quota.clear();
const distributed=await Promise.all(Array.from({length:130},(_,i)=>call('/api/auth/otp',{method:'POST',body:{email:'global'+i+'@test.invalid'},headers:{'x-forwarded-for':'192.0.2.'+(i+1)}})));
assert.equal(distributed.filter(r=>r.status===200).length,120);
quotaDown=true;const before=authCalls.otp;
assert.equal((await call('/api/auth/otp',{method:'POST',body:{email:'new@test.invalid'}})).status,503);assert.equal(authCalls.otp,before);
assert.equal((await call('/api/auth/otp',{method:'POST',body:{email:'a'.repeat(5100)}})).status,413);
assert.equal((await call('/api/auth/otp',{method:'POST',body:{email:['a@test.invalid']}})).status,400);
assert.equal((await call('/api/auth/otp',{method:'POST',body:{email:'a@test.invalid'},headers:{origin:'https://other.invalid'}})).status,403);
assert.equal((await call('/api/auth/otp',{method:'GET'})).status,405);
assert.equal(clientAddress(new Request(BASE,{headers:{'x-forwarded-for':'2001:db8::1'}}),true),'2001:db8:0:0::/64');
assert.equal(clientAddress(new Request(BASE,{headers:{'x-forwarded-for':'2001:db8::2'}}),true),'2001:db8:0:0::/64');
assert.equal(clientAddress(new Request(BASE,{headers:{'x-forwarded-for':'192.0.2.1'}}),false),'unknown');
assert.equal(clientAddress(new Request(BASE,{headers:{'x-forwarded-for':'192.0.2.1, 192.0.2.2'}}),true),'unknown');
// Full passwordless flow, with two independent simulated device sessions and another account.
quota.clear();quotaDown=false;allowFixtureCodes=true;
async function signIn(i,token,ip){
 const headers={'x-forwarded-for':ip};
 assert.equal((await call('/api/auth/otp',{method:'POST',body:{email:email(i)},headers})).status,200);
 const r=await call('/api/auth/verify',{method:'POST',body:{email:email(i),token},headers});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{signedIn:true,accountKey:ids[i]});
 const cookies=r.headers.getSetCookie();assert.equal(cookies.length,2);
 assert(cookies.every(c=>c.includes('HttpOnly')&&c.includes('Secure')&&c.includes('SameSite=Lax')));
 return {cookie:cookies.map(c=>c.split(';')[0]).join('; ')};
}
const deviceA=await signIn(0,'700001','192.0.2.51');
const saved=profile('Fixture Sync');saved.roadmap.matches.push({id:'fixture-match',opponent:'Fixture Opponent',goals:3,against:1});
assert.equal((await call('/api/account',{method:'PUT',headers:deviceA,body:saved})).status,200);
const deviceB=await signIn(0,'700002','192.0.2.52');
const loaded=await (await call('/api/account',{headers:deviceB})).json();
assert.equal(loaded.saved.profile.values.displayName,'Fixture Sync');assert.equal(loaded.saved.roadmap.matches[0].goals,3);
const separate=await signIn(1,'700003','192.0.2.53');
assert.equal((await (await call('/api/account',{headers:separate})).json()).saved.profile.values.displayName,'Fixture 1');
const logout=await call('/api/auth/logout',{method:'POST',headers:deviceA,body:{}});
assert.equal(logout.status,200);assert(logout.headers.getSetCookie().every(c=>c.includes('Max-Age=0')));
assert.deepEqual(await (await call('/api/account')).json(),{signedIn:false});
assert.equal((await (await call('/api/account',{headers:deviceB})).json()).saved.roadmap.matches[0].goals,3);
console.log('PASS: fixture email request and verification, secure cookies, saved match and profile on a second independent simulated session, separate account isolation and local sign-out.');
const src=fs.readFileSync('web/video-trials.js','utf8'),context=vm.createContext({Uint8Array,DataView,String});
const cv=vm.runInContext(src.slice(0,src.indexOf('(()=>{'))+';({validVideoSignature,validVideoFile,validClipMetadata,bindVideoSelection})',context);
const file=(name,bytes,type='video/mp4',size)=>({name,type,size:size??bytes.length,slice:(a,b)=>new Blob([bytes.slice(a,b)])});
const mp4=Uint8Array.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
const webm=Uint8Array.from([0x1a,0x45,0xdf,0xa3,0,0,0,0,119,101,98,109,0,0,0,0]);
assert(await cv.validVideoSignature(file('kick.mp4',mp4)));
assert(await cv.validVideoSignature(file('kick.webm',webm,'video/webm')));
assert(!await cv.validVideoSignature(file('fake.mp4',new TextEncoder().encode('<html>not a video</html>'))));
assert(!await cv.validVideoSignature(file('wrong.webm',mp4,'video/webm')));
assert(!await cv.validVideoSignature(file('too-big.mp4',mp4,'video/mp4',104857601)));
assert(!await cv.validVideoSignature(file('broken.mp4',mp4.slice(0,8))));
assert(!cv.validClipMetadata(31,1920,1080));assert(!cv.validClipMetadata(2,4096,4096));
{
 const events={},zoneEvents={},calls=[],messages=[],classes=new Set();
 const input={files:[],value:'',addEventListener:(name,fn)=>{events[name]=fn}};
 const zone={addEventListener:(name,fn)=>{zoneEvents[name]=fn},contains:()=>false,classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name)}};
 let enabled=true;
 cv.bindVideoSelection(input,zone,()=>enabled,f=>calls.push(f),m=>messages.push(m));
 const mov=file('IMG_1234.MOV',mp4,'video/quicktime');
 assert(await cv.validVideoSignature(mov));
 input.files=[mov]; events.change(); assert.equal(calls.length,1); assert.equal(calls[0],mov);
 const event=(files,types=['Files'])=>({dataTransfer:{files,types},prevented:false,preventDefault(){this.prevented=true}});
 let e=event([mov]); zoneEvents.dragover(e);assert(e.prevented&&classes.has('is-over')&&e.dataTransfer.dropEffect==='copy');
 zoneEvents.drop(e); assert(e.prevented&&!classes.has('is-over'));assert.equal(calls.length,2);assert.equal(calls[1],mov);
 // Unsupported content, multiple files, and underage/inactive users cannot open a clip.
 e=event([],['text/uri-list']);zoneEvents.dragover(e);assert.equal(e.dataTransfer.dropEffect,'none');zoneEvents.drop(e);assert(e.prevented&&messages.length===1&&calls.length===2);
 zoneEvents.drop(event([mov,mov]));assert.equal(messages.length,2);assert.equal(calls.length,2);
 enabled=false;zoneEvents.dragover(event([mov]));assert(!classes.has('is-over'));zoneEvents.drop(event([mov]));events.change();assert.equal(calls.length,2);
 enabled=true;zoneEvents.dragover(event([mov]));zoneEvents.dragleave({relatedTarget:null});assert(!classes.has('is-over'));
 // Files obtained by either route still require the original signature gate.
 assert(!await cv.validVideoSignature(file('IMG_1234.MOV',new TextEncoder().encode('<html>not video</html>'),'video/quicktime')));
 console.log('PASS: Photos-style MOV file through both picker and drop; single-file, disabled access, non-file drop, drag highlight and shared file validation.');
}

console.log('PASS: site-level OTP/verify quotas, shared-IP and global limits, fail-closed storage outages, normalizing email and IPv6, oversized/invalid requests, and video signature/metadata limits.');
const sql=fs.readFileSync('supabase/migrations/20270101000000_auth_rate_limits.sql','utf8');
assert.match(sql,/enable row level security/i);assert.match(sql,/revoke all on function.*from public, anon, authenticated/i);
const vercel=JSON.parse(fs.readFileSync('vercel.json'));assert.equal(vercel.buildCommand,'npm run verify');assert(vercel.headers[0].headers.some(h=>h.key==='Content-Security-Policy'&&h.value.includes("script-src 'self' 'wasm-unsafe-eval';")&&!h.value.includes("'unsafe-eval'")&&h.value.includes("object-src 'none'")));
const scan=(dir)=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){const path=dir+'/'+e.name;if(e.isDirectory())scan(path);else if(/\.(js|html|css|svg)$/.test(e.name)){const content=fs.readFileSync(path,'utf8');assert(!/sb_secret_[A-Za-z0-9_-]{15,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|postgres(?:ql)?:\/\/[^\s"']+:[^\s"']+@|eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{15,}/.test(content),'Private credential pattern in '+path)}}};
scan('public');for(const path of ['.env','.env.local','.git','server','supabase'])assert(!fs.existsSync('public/'+path));
console.log('PASS: production build credential/file scan, CSP and deployment test gate.');
console.log('No real users, providers or mail systems contacted by these fixture tests.');
