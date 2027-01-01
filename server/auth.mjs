// Passwordless verified email session. The client never receives session tokens.
const ACCESS='__Host-five_access', REFRESH='__Host-five_refresh';
const cookie=(name,value,age)=>name+'='+encodeURIComponent(value)+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const parse=request=>Object.fromEntries((request.headers.get('cookie')||'').split(';').flatMap(s=>{const i=s.indexOf('=');if(i<1)return [];try{return [[s.slice(0,i).trim(),decodeURIComponent(s.slice(i+1))]]}catch{return []}}));
export const clearCookies=()=>[cookie(ACCESS,'',0),cookie(REFRESH,'',0)];
export function sessionCookies(session){return [cookie(ACCESS,session.access_token,Math.min(3600,Number(session.expires_in)||3600)),cookie(REFRESH,session.refresh_token,30*86400)]}
export function createAuth({url,key,limiter,fetcher=fetch}) {
 const configured=!!(url&&key);
 async function api(path,method='GET',data,token){
  if(!configured)throw Error('Authentication not configured');
  const r=await fetcher(new URL('/auth/v1/'+path,url),{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(10000)});
  let v={};try{v=await r.json()}catch{}return {ok:r.ok,status:r.status,data:v,retryAfter:r.headers.get('Retry-After')};
 }
 async function identity(request){
  const c=parse(request);if(!configured)return {user:null,cookies:[]};
  if(c[ACCESS]){const r=await api('user','GET',undefined,c[ACCESS]);if(r.ok&&r.data.id&&r.data.email&&r.data.email_confirmed_at)return {user:r.data,cookies:[]}}
  if(c[REFRESH]){const r=await api('token?grant_type=refresh_token','POST',{refresh_token:c[REFRESH]});if(r.ok&&r.data.user?.email_confirmed_at&&r.data.access_token&&r.data.refresh_token)return {user:r.data.user,cookies:sessionCookies(r.data)}}
  return {user:null,cookies:[]}
 }
 const response=(data,status=200,cookies=[],retryAfter=0)=>{const headers=new Headers({'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});if(retryAfter)headers.set('Retry-After',String(retryAfter));for(const c of cookies)headers.append('Set-Cookie',c);return new Response(JSON.stringify(data),{status,headers})};
 async function handle(request,path){
  if(!configured)return response({error:'Email sign-in is not configured yet.'},503);
  if(request.method!=='POST')return response({error:'Method not allowed'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return response({error:'Invalid origin'},403);
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return response({error:'Invalid content type'},415);
  if(!['otp','verify','logout'].includes(path))return response({error:'Not found'},404);
  // Bound the body before parsing, including chunked requests, without allocating arbitrary payloads.
  const limit=4096,declared=request.headers.get('content-length');
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))return response({error:'Request too large'},413);
  const reader=request.body?.getReader();let total=0,chunks=[];
  if(reader){try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();return response({error:'Request too large'},413)}chunks.push(value)}}catch{return response({error:'Invalid request'},400)}}
  let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return response({error:'Invalid request'},400)}
  if(!data||typeof data!=='object'||Array.isArray(data))return response({error:'Invalid request'},400);
  if(path==='logout'){const c=parse(request);if(c[ACCESS])try{await api('logout?scope=local','POST',{},c[ACCESS])}catch{}return response({signedOut:true},200,clearCookies())}
  const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
  if(email.length>254||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))return response({error:'Enter a valid email address.'},400);
  const token=typeof data.token==='string'?data.token.trim():'';
  if(path==='verify'&&!/^\d{6,8}$/.test(token))return response({error:'Enter the code in your email.'},400);
  if(data.captcha_token!=null&&(typeof data.captcha_token!=='string'||data.captcha_token.length>2048))return response({error:'Invalid request'},400);
  // Fail closed when the durable limiter is missing/unavailable; never send an unmetered email or verification.
  try{
   if(!limiter)throw Error('Quota service unavailable');
   const retry=await limiter({action:path,email,request});
   if(retry>0)return response({error:'Too many attempts. Please try again later.'},429,[],retry);
  }catch{return response({error:'Sign-in temporarily unavailable. Please try again later.'},503)}
  if(path==='otp'){
   const r=await api('otp','POST',{email,create_user:true,...(data.captcha_token?{gotrue_meta_security:{captcha_token:data.captcha_token}}:{})});
   if(r.ok)return response({sent:true});
   if(r.status===429){const wait=Number(r.retryAfter);return response({error:'Wait before requesting another code. Use the latest email if you already have one.'},429,[],Number.isFinite(wait)&&wait>0?Math.min(3600,Math.ceil(wait)):60)}
   return response({error:'Unable to send a code. Try again later.'},400)
  }
  if(path==='verify'){const r=await api('verify','POST',{email,token,type:'email'});if(!r.ok||!r.data.user?.email_confirmed_at||!r.data.access_token||!r.data.refresh_token)return response({error:r.status===429?'Too many attempts. Please try again later.':'Code invalid or expired. Try the most recent code, or request a new one.'},r.status===429?429:400,[],r.status===429?60:0);return response({signedIn:true,accountKey:r.data.user.id},200,sessionCookies(r.data))}
  return response({error:'Not found'},404)
 }
 return {identity,handle}
}
