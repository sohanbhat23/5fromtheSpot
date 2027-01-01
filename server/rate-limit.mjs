import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';

// Vercel overwrites x-forwarded-for. Do not accept alternate client-controlled headers.
export function clientAddress(request, trustedProxy){
 const raw=trustedProxy?(request.headers.get('x-forwarded-for')||'').trim():'';
 if(isIP(raw)===4)return raw;
 if(isIP(raw)===6){
  // Group IPv6 privacy addresses by /64, including alternate textual representations.
  const normalized=new URL('http://['+raw+']').hostname.slice(1,-1);
  if(normalized.startsWith('::ffff:')){
   const parts=normalized.slice(7).split(':');if(parts.length===2){const [a,b]=parts.map(x=>parseInt(x,16));return [a>>8,a&255,b>>8,b&255].join('.')}
  }
  const [left,right]=normalized.split('::'),prefix=left?left.split(':'):[],suffix=right?right.split(':'):[];
  const expanded=normalized.includes('::')?[...prefix,...Array(8-prefix.length-suffix.length).fill('0'),...suffix]:prefix;
  return expanded.slice(0,4).map(x=>parseInt(x,16).toString(16)).join(':')+'::/64';
 }
 return 'unknown';
}
export function createRateLimiter({url,key,fetcher=fetch,trustedProxy=false}){
 if(!url||!key)return undefined;
 const hash=(scope,value)=>createHmac('sha256',key).update('five-auth-v1:'+scope+':'+value).digest('hex');
 return async ({action,email,request})=>{
  const r=await fetcher(new URL('/rest/v1/rpc/consume_auth_rate_limit',url),{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_action:action,p_email_hash:hash('email',email),p_ip_hash:hash('ip',clientAddress(request,trustedProxy))}),signal:AbortSignal.timeout(5000)});
  if(!r.ok)throw Error('Quota service unavailable');
  const seconds=await r.json();
  if(!Number.isInteger(seconds)||seconds<0||seconds>900)throw Error('Invalid quota response');
  return seconds;
 };
}
