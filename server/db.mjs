// Explicit, parameterized adapter of the existing application's D1 queries to PostgREST.
// No caller-supplied SQL/table names or service credential are sent to browsers.
export function createDB({url,key,fetcher=fetch}){
 if(!url||!key)return undefined;
 async function rest(table,query={},method='GET',body,prefer='return=representation',range){
  const u=new URL('/rest/v1/'+table,url);for(const [k,v] of Object.entries(query))u.searchParams.set(k,v);
  const r=await fetcher(u,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:prefer,...(range?{Range:range,'Range-Unit':'items'}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Database request failed ('+r.status+')');if(r.status===204)return [];return await r.json()
 }
 const eq=x=>'eq.'+x,first=async(t,q)=>(await rest(t,{...q,limit:'1'}))[0]||null;
 const result=r=>({meta:{changes:r.length}});
 const mutate=async(t,q,m,b,p)=>result(await rest(t,q,m,b,p));
 return {prepare(sql){return {bind(...a){return {
 async first(){
  if(sql.startsWith('SELECT payload FROM statistics_cache'))return first('statistics_cache',{select:'payload',cache_key:eq(a[0])});
  if(sql.startsWith('SELECT updated_at FROM statistics_cache'))return first('statistics_cache',{select:'updated_at',cache_key:eq(a[0])});
  if(sql.startsWith('SELECT payload, updated_at FROM account_progress'))return first('account_progress',{select:'payload,updated_at',user_id:eq(a[0])});
  if(sql.startsWith('SELECT status,forecast,goals FROM research_trials'))return first('research_trials',{select:'status,forecast,goals',owner_id:eq(a[0])});
  throw Error('Unrecognized database read');
 },
 async run(){
  if(sql.startsWith('INSERT INTO statistics_cache'))return mutate('statistics_cache',{on_conflict:'cache_key'},'POST',{cache_key:a[0],payload:a[1],updated_at:a[2]},'resolution=merge-duplicates,return=representation');
  if(sql.startsWith('DELETE FROM account_progress'))return mutate('account_progress',{user_id:eq(a[0])},'DELETE');
  if(sql.startsWith('INSERT INTO account_progress'))return mutate('account_progress',{on_conflict:'user_id'},'POST',{user_id:a[0],payload:a[1],updated_at:a[2]},'resolution='+(sql.includes('DO NOTHING')?'ignore-duplicates':'merge-duplicates')+',return=representation');
  if(sql.startsWith('UPDATE account_progress'))return mutate('account_progress',{user_id:eq(a[2]),updated_at:eq(a[3])},'PATCH',{payload:a[0],updated_at:a[1]});
  if(sql.startsWith('DELETE FROM research_trials'))return mutate('research_trials',{owner_id:eq(a[0])},'DELETE');
  if(sql.startsWith('INSERT INTO research_trials'))return mutate('research_trials',{on_conflict:'owner_id'},'POST',{owner_id:a[0],cohort:a[1],tier:a[2],forecast:a[3],status:a[4],protocol:a[5],model_version:a[6],created_at:a[7]},'resolution=ignore-duplicates,return=representation');
  if(sql.startsWith('UPDATE research_trials'))return mutate('research_trials',{owner_id:eq(a[1]),status:'eq.started'},'PATCH',{goals:a[0],status:'complete'});
  throw Error('Unrecognized database write');
 },
 async all(){
  if(!sql.startsWith('SELECT cohort,tier,forecast,goals FROM research_trials'))throw Error('Unrecognized dataset');
  const rows=[];for(let offset=0;offset<20000;offset+=1000){const batch=await rest('research_trials',{select:'cohort,tier,forecast,goals',status:'eq.complete',model_version:eq(a[0]),order:'owner_id.asc'},'GET',undefined,'return=representation',offset+'-'+(offset+999));rows.push(...batch);if(batch.length<1000)break}return {results:rows}
 }
 }}}}}
}
