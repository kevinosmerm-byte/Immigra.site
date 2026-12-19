import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readdirSync,readFileSync} from 'node:fs';
import {PGlite} from '../modules/citizenship/node_modules/@electric-sql/pglite/dist/index.js';
import {pgcrypto} from '../modules/citizenship/node_modules/@electric-sql/pglite/dist/contrib/pgcrypto.js';

const learner={id:'abc00000-0000-4000-8000-000000000001',email:'learner@example.invalid',email_confirmed_at:'2020-01-01T12:00:00Z'};
const syntheticToken=['test',Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'fixture'].join('.');
const answer={score:100,accuracy:'Excellent',feedback:'Leíste la frase.'};
function listen(server){
 return new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port)));
}
function close(server){return new Promise(resolve=>server.close(resolve));}

test('actual web session and HTTP routes permit 20 free actions and reject action 21 before the provider',async()=>{
 const root=new URL('../modules/citizenship/supabase/migrations/',import.meta.url);
 const db=new PGlite({extensions:{pgcrypto}});
 await db.exec('create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean default false,created_at timestamptz default now(),raw_app_meta_data jsonb default null);');
 for(const name of readdirSync(root).filter(f=>f.endsWith('.sql')).sort())await db.exec(readFileSync(new URL(name,root),'utf8'));
 await db.query('insert into auth.users(id,email_confirmed_at) values ($1,$2)',[learner.id,learner.email_confirmed_at]);
 const get=async(sql,params)=>(await db.query('select '+sql+' as v',params)).rows[0].v;
 const rpc={
  get_practice_access:['public.get_practice_access($1)', ['p_user_id']],
  get_ai_usage_snapshot:['public.get_ai_usage_snapshot($1)', ['p_user_id']],
  start_ai_session:['public.start_ai_session($1,$2,$3)', ['p_user_id','p_feature','p_idempotency_key']],
  consume_api_rate_limit:['public.consume_api_rate_limit($1,$2,$3,$4)', ['p_bucket','p_subject_hash','p_limit','p_window_seconds']],
 };
 const auth=createServer(async(req,res)=>{
  try{
   const {pathname}=new URL(req.url,'http://127.0.0.1');res.setHeader('content-type','application/json');
   if(pathname==='/auth/v1/user'){
    assert.equal(req.headers.authorization,'Bearer '+syntheticToken);
    return res.end(JSON.stringify(learner));
   }
   if(pathname==='/rest/v1/ai_feature_config')return res.end('{"enabled":true}');
   if(pathname==='/rest/v1/ai_sessions'){
    const params=new URL(req.url,'http://127.0.0.1').searchParams;
    if(req.method==='POST'){
     let body='';for await(const c of req)body+=c;
     const row=JSON.parse(body);
     try{
      const result=await db.query('insert into public.ai_sessions(user_id,feature,idempotency_key,source,status) values($1,$2,$3,$4,$5) returning *',[row.user_id,row.feature,row.idempotency_key,row.source,row.status]);
      return res.end(JSON.stringify(result.rows[0]));
     }catch(e){res.statusCode=409;return res.end(JSON.stringify({code:e.code}));}
    }
    if(params.has('idempotency_key')){
     const result=await db.query('select * from public.ai_sessions where user_id=$1 and idempotency_key=$2',[params.get('user_id').slice(3),params.get('idempotency_key').slice(3)]);
     return res.end(JSON.stringify(result.rows[0]));
    }
    return res.end('[]');
   }
   if(pathname==='/rest/v1/usage_events'&&req.method==='POST'){
    let body='';for await(const c of req)body+=c;
    const row=JSON.parse(body);
    await db.query('insert into public.usage_events(user_id,session_id,event_name,feature,metadata) values ($1,$2,$3,$4,$5)',[row.user_id,row.session_id,row.event_name,row.feature,JSON.stringify(row.metadata)]);
    res.statusCode=201;return res.end();
   }
   if(pathname==='/rest/v1/usage_events'&&req.method==='DELETE'){res.statusCode=204;return res.end();}
   const name=pathname.split('/').at(-1),def=rpc[name];
   if(pathname.startsWith('/rest/v1/rpc/')&&def){
    let body='';for await(const c of req)body+=c;
    const data=JSON.parse(body);
    return res.end(JSON.stringify(await get(def[0],def[1].map(k=>data[k]??null))));
   }
   throw new Error('Unrecognized fixture route: '+pathname);
  }catch(error){res.statusCode=500;res.end(JSON.stringify({message:error.message}));}
 });
 const authUrl=await listen(auth);
 const vars={SUPABASE_URL:authUrl,SUPABASE_SECRET_KEY:'fixture-service-role',PLATFORM_AI_ENABLED:'true',OPENAI_API_KEY:'fixture-provider-key',IMMIGRA_OPEN_WEB_FREE:'true',CORS_ORIGIN:'https://immigra.site,capacitor://localhost'};
 const original=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));Object.assign(process.env,vars);
 const actualFetch=globalThis.fetch;
 let server,providerCalls=0,unexpectedOutbound=[];
 globalThis.fetch=async(input,opts)=>{
  const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
  if(url.origin==='https://api.openai.com'&&url.pathname==='/v1/responses'){
   providerCalls++;
   assert.equal(opts.headers.authorization,'Bearer fixture-provider-key');
   return new Response(JSON.stringify({output_text:JSON.stringify(answer)}),{headers:{'content-type':'application/json'}});
  }
  if(url.hostname==='127.0.0.1')return actualFetch(input,opts);
  unexpectedOutbound.push(url.origin);throw new Error('Outbound service blocked in test');
 };
 try{
  const {app}=await import('../services/ai/platform.mjs');
  server=createServer(app);
  const base=await listen(server);
  const post=(path,body,headers={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
  const config=async headers=>{
   const r=await fetch(base+'/api/account/public-config',{headers});
   assert.equal(r.status,200,await r.clone().text());
   return r.json();
  };
  const web=await config({origin:'https://immigra.site'});
  assert.equal(web.webFreeAccess.dailyActions,20);
  assert.equal(web.trialPolicy.days,null);
  assert.equal(web.billing.enabled,false);
  const native=await config({origin:'capacitor://localhost','x-immigra-client':'native'});
  assert.equal(native.webFreeAccess,null);
  assert.equal(native.trialPolicy.days,7);
  assert.equal((await post('/api/account/email-trial',{})).status,403);
  assert.equal((await get('public.get_practice_access($1)',[learner.id])).status,'trial_expired');
  const exchanged=await post('/api/account/session',{access_token:syntheticToken,refresh_token:'fixture-refresh'});
  assert.equal(exchanged.status,200,await exchanged.clone().text());
  const session=(await exchanged.json()).session;
  const signedCookie=exchanged.headers.get('set-cookie');
  assert.match(signedCookie,/HttpOnly/);assert.match(signedCookie,/Secure/);
  const headers={cookie:signedCookie.split(';')[0],authorization:'Bearer '+session.access_token};
  assert.equal((await fetch(base+'/api/account/usage',{headers})).status,200);
  const checkout=await post('/api/billing/checkout-session',{interval:'monthly'},headers);
  assert.equal(checkout.status,409);
  assert.equal((await checkout.json()).code,'web_free_access');
  const start=await post('/api/account/sessions',{feature:'speaking',idempotencyKey:'staging-rollout-reading'},headers);
  assert.equal(start.status,201,await start.clone().text());
  const {access,sessionId}=await start.json();
  assert.equal(access.status,'web_free');assert.equal(access.accessEndsAt,null);
  const again=await post('/api/account/sessions',{feature:'speaking',idempotencyKey:'staging-rollout-reading'},headers);
  assert.equal((await again.json()).sessionId,sessionId);
  assert.equal(await get("(select count(*)::int from public.usage_events where event_name='ai_session_started')",[]),1);
  assert.equal((await get('public.get_practice_access($1)',[learner.id])).status,'trial_expired');
  const body={consent:true,sentence:'Adams was President.',transcript:'Adams was President.',locale:'es'};
  for(let i=0;i<20;i++){
   const response=await post('/api/interview/reading',body,headers);
   assert.equal(response.status,200,await response.clone().text());
   assert.deepEqual(await response.json(),{status:200,...answer});
  }
  const capped=await post('/api/interview/reading',body,headers);
  assert.equal(capped.status,429);
  const denial=await capped.json();
  assert.equal(denial.reason,'account');assert.equal(denial.error,'DAILY_LIMIT');
  assert.ok(Number(capped.headers.get('retry-after'))>0);
  assert.equal(providerCalls,20);
  assert.equal((await post('/api/billing/guest-checkout-session',{interval:'annual'})).status,409);
  await db.query("insert into public.entitlements(user_id,tier,status,period_end) values($1,'pro','active',now()+interval '1 day')",[learner.id]);
  const paid=await post('/api/account/sessions',{feature:'writing',idempotencyKey:'paid-web-session-test'},headers);
  assert.equal((await paid.json()).source,'pro_allowance');
  assert.equal((await get('public.get_practice_access($1)',[learner.id])).status,'subscribed');
  assert.deepEqual(unexpectedOutbound,[]);
 }finally{
  if(server)await close(server);
  await close(auth);await db.close();
  globalThis.fetch=actualFetch;
  for(const [k,v] of Object.entries(original)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
 }
});
