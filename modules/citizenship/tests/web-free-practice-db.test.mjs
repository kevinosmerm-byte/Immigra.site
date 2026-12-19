import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {reserveDailyActions} from '../server/webFreePractice.js';

test('existing distributed counters bound web AI by account and service, with a shared UTC reset',async()=>{
 const root=new URL('../supabase/migrations/',import.meta.url);
 const db=new PGlite({extensions:{pgcrypto}});
 try{
  await db.exec('create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key, email_confirmed_at timestamptz, is_anonymous boolean default false, created_at timestamptz default now(), raw_app_meta_data jsonb default null);');
  for(const name of readdirSync(root).filter(x=>x.endsWith('.sql')).sort())await db.exec(readFileSync(new URL(name,root),'utf8'));
  const x='aaa00000-0000-4000-8000-000000000001',y='aaa00000-0000-4000-8000-000000000002';
  await db.query("insert into auth.users(id,email_confirmed_at) values ($1,now()-interval '40 days'),($2,now()-interval '40 days')",[x,y]);
  const get=async (sql,...values)=>(await db.query('select '+sql+' as result',values)).rows[0].result;
  const consume=({bucket,subjectHash,limit,windowSeconds})=>get('public.consume_api_rate_limit($1,$2,$3,$4)',bucket,subjectHash,limit,windowSeconds);
  let now=Date.parse('2026-12-19T23:59:59Z');
  const reserve=(id)=>reserveDailyActions(consume,id,{daily:2,globalDaily:4},now);
  const before=await get('public.get_practice_access($1)',x);
  assert.equal(before.status,'trial_expired');
  assert.equal((await reserve(x)).remaining,1);
  assert.equal((await reserve(x)).remaining,0);
  assert.equal((await reserve(x)).reason,'account');
  assert.equal((await reserve(null)).allowed,true);
  assert.equal((await reserve(y)).remaining,1);
  const denied=await reserve(y);
  assert.equal(denied.allowed,false);assert.equal(denied.reason,'service');
  assert.match(new Date(denied.resetsAt).toISOString(),/T00:00:00\.000Z/);
  assert.equal(denied.retryAfterSeconds,1);
  now+=1000;
  assert.equal((await reserve(y)).remaining,1);
  assert.deepEqual(await get('public.get_practice_access($1)',x),before);
  await db.exec('set role authenticated');
  await assert.rejects(()=>reserve(x),/permission denied/);
  await assert.rejects(()=>db.exec('select * from public.ai_sessions'),/permission denied/);
  await db.exec('reset role');
 }finally{await db.close();}
});
