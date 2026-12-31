// Passwordless verified email session. The client never receives session tokens.
const ACCESS='__Host-five_access', REFRESH='__Host-five_refresh';
const cookie=(name,value,age)=>name+'='+encodeURIComponent(value)+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const parse=request=>Object.fromEntries((request.headers.get('cookie')||'').split(';').flatMap(s=>{const i=s.indexOf('=');if(i<1)return [];try{return [[s.slice(0,i).trim(),decodeURIComponent(s.slice(i+1))]]}catch{return []}}));
export const clearCookies=()=>[cookie(ACCESS,'',0),cookie(REFRESH,'',0)];
export function sessionCookies(session){return [cookie(ACCESS,session.access_token,Math.min(3600,Number(session.expires_in)||3600)),cookie(REFRESH,session.refresh_token,30*86400)]}
export function createAuth({url,key,fetcher=fetch}) {
 const configured=!!(url&&key);
 async function api(path,method='GET',data,token){
  if(!configured)throw Error('Authentication not configured');
  const r=await fetcher(new URL('/auth/v1/'+path,url),{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(10000)});
  let v={};try{v=await r.json()}catch{}return {ok:r.ok,status:r.status,data:v};
 }
 async function identity(request){
  const c=parse(request);if(!configured)return {user:null,cookies:[]};
  if(c[ACCESS]){const r=await api('user','GET',undefined,c[ACCESS]);if(r.ok&&r.data.id&&r.data.email&&r.data.email_confirmed_at)return {user:r.data,cookies:[]}}
  if(c[REFRESH]){const r=await api('token?grant_type=refresh_token','POST',{refresh_token:c[REFRESH]});if(r.ok&&r.data.user?.email_confirmed_at&&r.data.access_token&&r.data.refresh_token)return {user:r.data.user,cookies:sessionCookies(r.data)}}
  return {user:null,cookies:[]}
 }
 const response=(data,status=200,cookies=[])=>{const headers=new Headers({'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});for(const c of cookies)headers.append('Set-Cookie',c);return new Response(JSON.stringify(data),{status,headers})};
 async function handle(request,path){
  if(!configured)return response({error:'Email sign-in is not configured yet.'},503);
  if(request.method!=='POST')return response({error:'Method not allowed'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin)return response({error:'Invalid origin'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return response({error:'Invalid content type'},415);
  const input=await request.text();if(input.length>4096)return response({error:'Request too large'},413);let data;try{data=JSON.parse(input)}catch{return response({error:'Invalid request'},400)}
  if(path==='logout'){const c=parse(request);if(c[ACCESS])try{await api('logout?scope=local','POST',{},c[ACCESS])}catch{}return response({signedOut:true},200,clearCookies())}
  const email=String(data?.email||'').trim().toLowerCase();if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))return response({error:'Enter a valid email address.'},400);
  if(path==='otp'){const r=await api('otp','POST',{email,create_user:true,...(data.captcha_token?{gotrue_meta_security:{captcha_token:data.captcha_token}}:{})});return r.ok?response({sent:true}):response({error:'Unable to send a code. Check the address or try again later.'},r.status===429?429:400)}
  if(path==='verify'){const token=String(data?.token||'').trim();if(!/^\d{6,8}$/.test(token))return response({error:'Enter the code in your email.'},400);const r=await api('verify','POST',{email,token,type:'email'});if(!r.ok||!r.data.user?.email_confirmed_at||!r.data.access_token||!r.data.refresh_token)return response({error:'Code invalid or expired. Request another code.'},400);return response({signedIn:true,accountKey:r.data.user.id},200,sessionCookies(r.data))}
  return response({error:'Not found'},404)
 }
 return {identity,handle}
}
