import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
try{
 await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
 const sql=fs.readFileSync('supabase/migrations/20270101000000_auth_rate_limits.sql','utf8');
 await db.exec(sql);await db.exec(sql); // repeatable migration
 await db.exec('set role service_role');
 const hash=(n)=>n.toString(16).padStart(64,'0'),attempt=async(action,email,ip)=>(await db.query('select public.consume_auth_rate_limit($1,$2,$3) as retry',[action,hash(email),hash(ip)])).rows[0].retry;
 for(const [action,expected] of [['otp',3],['verify',10]]){
  const results=await Promise.all(Array.from({length:50},()=>attempt(action,1,2)));
  assert.equal(results.filter(v=>v===0).length,expected);
  assert(results.every(v=>Number.isInteger(v)&&v>=0&&v<=900));
 }
 await db.exec('truncate public.auth_rate_limits').catch(async()=>{await db.exec('delete from public.auth_rate_limits')});
 const ipResults=await Promise.all(Array.from({length:20},(_,i)=>attempt('otp',i+100,2)));
 assert.equal(ipResults.filter(v=>v===0).length,10);
 await db.exec('delete from public.auth_rate_limits');
 const globalResults=await Promise.all(Array.from({length:130},(_,i)=>attempt('otp',i+100,i+400)));
 assert.equal(globalResults.filter(v=>v===0).length,120);
 const rolledBack=await db.query("select count(*)::int as n from public.auth_rate_limits where scope='otp:email'");
 assert.equal(rolledBack.rows[0].n,120);
 for(const role of ['anon','authenticated']){
  await db.exec('reset role; set role '+role);
  await assert.rejects(db.query('select * from public.auth_rate_limits'),e=>e.code==='42501');
  await assert.rejects(db.query('select public.consume_auth_rate_limit($1,$2,$3)',['otp',hash(1),hash(2)]),e=>e.code==='42501');
 }
 console.log('PASS: actual PostgreSQL migration, retry quotas, per-IP/global limits, rollback of denied increments, and RLS/grant denial.');
}finally{await db.close()}
