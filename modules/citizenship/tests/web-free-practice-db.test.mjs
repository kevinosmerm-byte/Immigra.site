import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';

test('free web session revives expired access without creating new trials or altering paid/native subscriptions',async()=>{
 const root=new URL('../supabase/migrations/',import.meta.url);
 const db=new PGlite({extensions:{pgcrypto}});
 try{
  await db.exec('create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key, email_confirmed_at timestamptz, is_anonymous boolean default false, created_at timestamptz default now(), raw_app_meta_data jsonb default null);');
  for(const name of readdirSync(root).filter(x=>x.endsWith('.sql')).sort())await db.exec(readFileSync(new URL(name,root),'utf8'));
  const x='aaa00000-0000-4000-8000-000000000001',y='aaa00000-0000-4000-8000-000000000002';
  await db.query("insert into auth.users(id,email_confirmed_at) values ($1,now()-interval '40 days'),($2,now()-interval '40 days')",[x,y]);
  const get=async (sql,...values)=>(await db.query('select '+sql+' as result',values)).rows[0].result;
  const reserve=(id)=>get('public.reserve_web_free_ai_action($1,2,4)',id);
  const before=await get('public.get_practice_access($1)',x);
  assert.equal(before.status,'trial_expired');
  const start=async (id,key)=>get("public.start_web_free_ai_session($1,'writing',$2)",id,key);
  const session=await start(x,'free-web-session-test');
  assert.equal(session.allowed,true);
  assert.equal(session.access.status,'web_free');assert.equal(session.access.trialEndsAt,null);assert.equal(session.access.accessEndsAt,null);
  assert.equal(session.source,'web_free');
  assert.equal((await start(x,'free-web-session-test')).sessionId,session.sessionId);
  assert.deepEqual(await get('public.get_practice_access($1)',x),before);
  await db.query("insert into public.entitlements(user_id,tier,status,period_end) values($1,'pro','active',now()+interval '1 day')",[y]);
  assert.equal((await start(y,'paid-web-session-test')).source,'pro_allowance');
  assert.equal((await get('public.get_practice_access($1)',y)).status,'subscribed');
  assert.equal((await reserve(x)).remaining,1);
  assert.equal((await reserve(x)).remaining,0);
  assert.equal((await reserve(x)).reason,'account');
  assert.equal((await reserve(null)).allowed,true);
  assert.equal((await reserve(y)).remaining,1);
  const denied=await reserve(y);
  assert.equal(denied.allowed,false);assert.equal(denied.reason,'service');
  assert.match(new Date(denied.resetsAt).toISOString(),/T00:00:00\.000Z/);
  await db.exec("update public.api_rate_limit_windows set window_started_at=window_started_at-interval '1 day' where bucket like 'web-free-%';");
  assert.equal((await reserve(y)).remaining,1);
  await db.exec('set role authenticated');
  await assert.rejects(()=>reserve(x),/permission denied/);
  await assert.rejects(()=>start(x,'cannot-start-directly'),/permission denied/);
  await db.exec('reset role');
 }finally{await db.close();}
});
