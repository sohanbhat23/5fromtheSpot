import worker from '../worker/index.js';
import {createDB} from '../server/db.mjs';
import {createAuth} from '../server/auth.mjs';
import {createRateLimiter} from '../server/rate-limit.mjs';
const env=process.env;
const db=createDB({url:env.SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_URL,key:env.SUPABASE_SERVICE_ROLE_KEY});
const limiter=createRateLimiter({url:env.SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_URL,key:env.SUPABASE_SERVICE_ROLE_KEY,trustedProxy:env.VERCEL==='1'});
const auth=createAuth({limiter,url:env.SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_URL,key:db&&env.ENABLE_EMAIL_AUTH==='true'?(env.SUPABASE_ANON_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY):undefined});
const routes=new Set(['account','fpl','model','health','research','research/evaluation','cron']);
const failure=(error,status)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
export default {async fetch(request){
 try{
  const url=new URL(request.url),route=url.searchParams.get('route')||url.pathname.replace(/^\/api\//,'');
  if(route.startsWith('auth/'))return auth.handle(request,route.slice(5));
  if(!routes.has(route))return failure('Not found',404);
  if(route==='cron'){
   if(request.method!=='GET'||!env.CRON_SECRET||request.headers.get('authorization')!=='Bearer '+env.CRON_SECRET)return failure('Unauthorized',401);
   const result=await worker.fetch(new Request(url.origin+'/api/fpl'),{DB:db});if(!result.ok)return failure('Feed refresh unavailable',503);
   const data=await result.json();return Response.json({gameweek:data.gameweek,season:data.season,fetchedAt:data.fetchedAt,stale:!!data.stale},{status:data.stale?503:200,headers:{'Cache-Control':'no-store'}});
  }
  // Never trust identity headers from the internet. Only the verified Supabase session sets them.
  const headers=new Headers(request.headers);headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');
  let identity={user:null,cookies:[]};
  if(route==='account'||route==='research'){identity=await auth.identity(request);if(identity.user){headers.set('oai-authenticated-user-id',identity.user.id);headers.set('oai-authenticated-user-email',identity.user.email)}}
  let body;
  if(!['GET','HEAD'].includes(request.method)){
   const limit=850000,declared=headers.get('content-length');
   if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))return failure('Request too large',413);
   const reader=request.body?.getReader(),chunks=[];let total=0;
   if(reader){for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();return failure('Request too large',413)}chunks.push(value)}}
   body=Buffer.concat(chunks);
  }
  const canonical=new Request(url.origin+'/api/'+route,{method:request.method,headers,...(body?{body}:{})});
  const result=await worker.fetch(canonical,{DB:db});const out=new Headers(result.headers);for(const c of identity.cookies)out.append('Set-Cookie',c);
  return new Response(result.body,{status:result.status,headers:out});
 }catch(e){console.error('API failure',e.name);return failure('Service unavailable. Try again shortly.',503)}
}};
