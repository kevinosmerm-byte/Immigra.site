import assert from 'node:assert/strict';
import test from 'node:test';
import {createWebFreeActionGate, requestWebFreeConfig, webCheckoutPaused, webFreeConfig} from '../modules/citizenship/server/webFreePractice.js';
import {createBillingRouter} from '../modules/citizenship/server/billingRoutes.js';
import {publicPages,publicPageHtml} from '../scripts/public-pages.mjs';
import express from '../modules/citizenship/node_modules/express/index.js';
import {createPlatformRouter} from '../services/ai/router.mjs';
const env={IMMIGRA_OPEN_WEB_FREE:'true'};
const request=(headers={},account={userId:'account-1'})=>({get:n=>headers[n],account});
function response(){
 const r={statusCode:200,headers:{},json(x){this.result=x;return this;},status(x){this.statusCode=x;return this;},set(k,v){this.headers[k]=v;}};
 return r;
}
test('web-free access is opt-in, bounded and excludes Capacitor traffic',()=>{
 assert.equal(webFreeConfig({}),null);
 assert.deepEqual(webFreeConfig(env),{daily:20,globalDaily:200});
 assert.equal(webFreeConfig({...env,IMMIGRA_WEB_FREE_ACTIONS_PER_DAY:'0'}),null);
 assert.equal(webFreeConfig({...env,IMMIGRA_WEB_FREE_GLOBAL_ACTIONS_PER_DAY:'19'}),null);
 assert.equal(requestWebFreeConfig(request({'x-immigra-client':'native',origin:'capacitor://localhost'}),env),null);
 assert.deepEqual(requestWebFreeConfig(request({'x-immigra-client':'native',origin:'https://immigra.site'}),env),{daily:20,globalDaily:200});
 assert.equal(webCheckoutPaused(env),true);
 assert.equal(webCheckoutPaused({IMMIGRA_PAUSE_NEW_WEB_CHECKOUT:'true'}),true);
 assert.equal(webFreeConfig({IMMIGRA_PAUSE_NEW_WEB_CHECKOUT:'true'}),null);
});
test('applies shared quota in free mode, preserves native and paid accounts, and fails closed',async()=>{
 let consumed=[],went=0;
 const gate=createWebFreeActionGate({env,getAccess:async id=>id==='paid'?{status:'subscribed',allowed:true}:{status:'web_free',allowed:true},
  reserve:async(id,config)=>{consumed.push([id,config.daily]);return id==='account-1'?{allowed:false,reason:'account',retryAfterSeconds:400}:{allowed:true};}});
 const next=()=>went++;
 const exhausted=response();await gate(request(),exhausted,next);
 assert.equal(exhausted.statusCode,429);assert.equal(exhausted.result.error,'DAILY_LIMIT');assert.equal(exhausted.headers['Retry-After'],'400');
 await gate(request({}, {userId:'guest:stub'}),response(),next);
 await gate(request({}, {userId:'paid'}),response(),next);
 await gate(request({'x-immigra-client':'native'}),response(),next);
 const unverified=response();await gate(request({}, {userId:'email-only',emailTrial:true}),unverified,next);
 assert.equal(unverified.statusCode,403);
 assert.deepEqual(consumed,[['account-1',20],[null,20]]);assert.equal(went,3);
 const unavailable=response();await createWebFreeActionGate({env,getAccess:async()=>({status:'web_free'}),reserve:async()=>{throw Error();}})(request(),unavailable,next);
 assert.equal(unavailable.statusCode,503);assert.equal(went,3);
});
test('pausing only new checkout does not block existing AI or consume free-mode quota',async()=>{
 let called=0;
 const gate=createWebFreeActionGate({env:{IMMIGRA_PAUSE_NEW_WEB_CHECKOUT:'true'},getAccess:async()=>{throw Error('unexpected');},reserve:async()=>{throw Error('unexpected');}});
 const res=response();await gate(request(),res,()=>called++);
 assert.equal(called,1);assert.equal(res.statusCode,200);
});
test('billing pause blocks new purchases and plan switches, not management or purchase reconciliation',async t=>{
 let newCharges=0,returns=0;
 const app=express();app.use(express.json());app.use(createBillingRouter({checkoutPaused:()=>true,authenticate:(req,res,next)=>{req.account={userId:'paid',email:'test@example.invalid'};next();},verifyAccount:(req,res,next)=>next(),policyReady:async()=>true,checkout:async()=>{newCharges++;},portal:async()=>({url:'https://example.invalid/portal'}),guest:{start:async()=>{newCharges++;},switchPlan:async()=>{newCharges++;},complete:async()=>{returns++;return {pending:false};}}}));
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const post=path=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{"interval":"annual"}'});
 for(const path of ['/checkout-session','/guest-checkout-session','/guest-switch-checkout']){
  const r=await post(path);assert.equal(r.status,409);assert.equal((await r.json()).code,'web_free_access');
 }
 assert.equal((await post('/portal-session')).status,201);
 assert.equal((await post('/checkout-return')).status,200);
 assert.equal((await fetch(base+'/status').then(r=>r.json())).enabled,false);
 assert.equal(newCharges,0);assert.equal(returns,1);
});
test('public bilingual guides and legal pages agree with enabled vs disabled access',()=>{
 for(const path of ['ciudadania','en/citizenship','terms','terminos','privacy','privacidad']){
  const entry=publicPages.find(p=>p[0]===path);
  assert.match(publicPageHtml(entry,'/style.css'),/siete días|seven days|seven free days|seven-day/i,path);
  const free=publicPageHtml(entry,'/style.css',{webFree:true});
  assert.match(free,/daily limit|límite diario|límites diarios|tope diario/i,path);
  assert.doesNotMatch(free,/siete días|seven days|seven free days|seven-day/i,path);
 }
});
test('HTTP platform rejects free-quota exhaustion before invoking even the shared provider routes',async t=>{
 let paidHandler=0;
 const app=createPlatformRouter({
  requireAccount:(req,res,next)=>{req.account={userId:'account'};next();},requirePractice:(_req,_res,next)=>next(),
  citizenship:(_req,res)=>{paidHandler++;res.sendStatus(201);},env:{PLATFORM_AI_ENABLED:'true'},
  freeAction:(_req,res)=>res.status(429).json({error:'DAILY_LIMIT'}),analysisFetch:async()=>{paidHandler++;},
 });
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 for(const path of ['/api/interview/sessions','/api/asylum/analyze','/api/residency/conversation','/api/evaluate-writing','/api/avatar/session']){
  const r=await fetch('http://127.0.0.1:'+server.address().port+path,{method:'POST',headers:{Authorization:'Bearer synthetic'}});
  assert.equal(r.status,429,path);
 }
 assert.equal(paidHandler,0);
});
