import test from 'node:test';
import assert from 'node:assert/strict';
import {timedWebAccess,webTrialConfig,requestWebTrialConfig,createWebFreeActionGate,stripeTrialOffer,WEB_PRICING_VERSION,webCheckoutPaused} from '../modules/citizenship/server/webFreePractice.js';
import {isVerifiedPracticeAccess} from '../modules/citizenship/shared/trialPolicy.js';
import {provisionTrialPrices} from '../modules/citizenship/server/provisionTrialPrices.js';
import {validateMemberProfile,isFeedbackOwner,createMemberProfileStore} from '../modules/citizenship/server/memberProfile.js';
import {validateAiReport} from '../modules/citizenship/server/aiReportService.js';
import {createCheckoutSession,getBillingConfiguration,mapStripeSubscription} from '../modules/citizenship/server/stripeBilling.js';
const rollout='2026-12-29T15:00:00.000Z',now=Date.parse(rollout)+3600000;
const env={IMMIGRA_WEB_TRIAL_START_AT:rollout};
const config=webTrialConfig(env);
const old={policyVersion:'seven_day_first_use_v1',status:'trial_expired',trialStartedAt:'2026-10-01T00:00:00.000Z'};
const fresh={...old,status:'trial_active',trialStartedAt:'2026-12-29T15:10:00.000Z'};
const account={userId:'alice',emailVerified:true,email:'alice@example.invalid'};
test('web-only trial requires verified Stripe enrollment, grandfathered grace expires exactly, preserves paid',()=>{
 assert.equal(config.days,15);
 assert.equal(webTrialConfig({...env,IMMIGRA_OPEN_WEB_FREE:'true'}),null);
 assert.equal(requestWebTrialConfig({get:key=>key==='origin'?'capacitor://localhost':null},env),null);
 assert.equal(webCheckoutPaused({...env,IMMIGRA_PAUSE_NEW_WEB_CHECKOUT:'true'}),true);
 assert.equal(timedWebAccess(old,account,config,now).remainingDays,15);
 assert.equal(isVerifiedPracticeAccess(timedWebAccess(old,account,config,now)),true);
 assert.equal(timedWebAccess(old,account,config,Date.parse(rollout)+15*86400000).status,'trial_expired');
 assert.equal(timedWebAccess(fresh,account,config,now).status,'subscription_required');
 assert.equal(timedWebAccess(old,{...account,emailVerified:false},config,now).status,'verification_required');
 assert.equal(timedWebAccess(old,{...account,emailTrial:true},config,now).allowed,false);
 const pro={...old,status:'subscribed',allowed:true,tier:'pro'};assert.equal(timedWebAccess(pro,account,config,now),pro);
 assert.equal(stripeTrialOffer({account,access:fresh,config,now}).kind,'trial');
 assert.equal(stripeTrialOffer({account,access:old,config,now}).kind,'transition_trial');
 assert.equal(stripeTrialOffer({account,access:old,config,now:Date.parse(rollout)+14*86400000}).kind,'wait');
 assert.equal(stripeTrialOffer({account,access:old,config,now:Date.parse(rollout)+15*86400000}).kind,'paid');
 assert.equal(stripeTrialOffer({account,access:fresh,config,identity:{providerEntitlementId:'prior'},now}).kind,'paid');
});
test('expired or unenrolled user is rejected before provider quota',async()=>{
 let quota=0,next=0,code;const gate=createWebFreeActionGate({env,getAccess:async()=>({allowed:false,status:'subscription_required'}),reserve:async()=>{quota++;return {allowed:true}}});
 await gate({account:{...account},get:()=>null},{status(n){code=n;return this},json(){}},()=>next++);
 assert.equal(code,403);assert.equal(quota,0);assert.equal(next,0);
});
test('two live exclusive-tax prices provision idempotently, never checkout or subscription',async()=>{
 const fixture={...env,IMMIGRA_OPEN_WEB_FREE:'true',IMMIGRA_PAUSE_NEW_WEB_CHECKOUT:'true',IMMIGRA_STRIPE_TRIAL_PRICING:'true',IMMIGRA_STRIPE_CREATE_TRIAL_PRICES:'true',STRIPE_SECRET_KEY:'fixture',STRIPE_PRICE_MONTHLY:'old_month',STRIPE_PRICE_ANNUAL:'old_year'};
 const store=new Map(),created=[];
 const client={prices:{retrieve:async id=>({livemode:true,currency:'usd',product:'product',recurring:{interval:id.includes('month')?'month':'year'}}),list:async args=>({data:store.has(args.lookup_keys[0])?[store.get(args.lookup_keys[0])]:[]}),create:async payload=>{created.push(payload);const price={...payload,active:true,livemode:true,id:'new_'+payload.lookup_key};store.set(payload.lookup_key,price);return price;}}};
 const first=await provisionTrialPrices({env:fixture,client});assert.equal(created.length,2);assert.equal(created[0].unit_amount,399);assert.equal(created[1].unit_amount,2999);assert.equal(created[0].tax_behavior,'exclusive');assert.equal(first.STRIPE_PRICE_MONTHLY,fixture.STRIPE_PRICE_MONTHLY);
 fixture.STRIPE_PRICE_MONTHLY='old_month';fixture.STRIPE_PRICE_ANNUAL='old_year';await provisionTrialPrices({env:fixture,client});assert.equal(created.length,2);
 await assert.rejects(provisionTrialPrices({env:{...fixture,IMMIGRA_PAUSE_NEW_WEB_CHECKOUT:'false'},client}));
});
test('Stripe checkout collects explicit consent, payment method, exclusive tax, and a 15 day trial',async()=>{
 const keys={...env,IMMIGRA_OPEN_WEB_FREE:'false',IMMIGRA_STRIPE_TRIAL_PRICING:'true',STRIPE_SECRET_KEY:'fixture',STRIPE_WEBHOOK_SECRET:'fixture',STRIPE_PRICE_MONTHLY:'monthly',STRIPE_PRICE_ANNUAL:'annual',STRIPE_BILLING_ENABLED:'true',STRIPE_AUTOMATIC_TAX:'true'};
 const before=Object.fromEntries(Object.keys(keys).map(k=>[k,process.env[k]]));Object.assign(process.env,keys);
 try{
  assert.equal(getBillingConfiguration().monthlyPriceCents,399);assert.equal(getBillingConfiguration().annualPriceCents,2999);
  let payload,calls=0;const deps={identityLookup:async()=>null,reserve:async(_hash,p)=>({attempt_id:'fixture',payload:p,created_at:new Date().toISOString()}),save:async()=>{},createSession:async p=>{payload=p;calls++;return {id:'cs_test_fixture',url:'https://checkout.stripe.com/fixture',status:'open'};}};
  const request={userId:'alice',email:'alice@example.invalid',interval:'annual',trialOffer:{kind:'trial',days:15}};
  await assert.rejects(createCheckoutSession(request,deps));assert.equal(calls,0);
  await createCheckoutSession({...request,consent:WEB_PRICING_VERSION},deps);assert.equal(calls,1);assert.equal(payload.line_items[0].price,'annual');assert.equal(payload.subscription_data.trial_period_days,15);assert.equal(payload.payment_method_collection,'always');assert.equal(payload.automatic_tax.enabled,true);assert.equal(payload.subscription_data.trial_settings.end_behavior.missing_payment_method,'cancel');assert.equal(payload.metadata.renewal_consent,'accepted');
  await createCheckoutSession({...request,trialOffer:{kind:'paid',days:0},consent:WEB_PRICING_VERSION},deps);assert.equal(payload.subscription_data.trial_period_days,undefined);
  const mapped=mapStripeSubscription({status:'trialing',trial_end:1800000000});assert.equal(mapped.periodEnd,new Date(1800000000000).toISOString());
 }finally{for(const [k,v] of Object.entries(before)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
test('profile photo and feedback validation deny unsafe content and another owner',()=>{
 assert.deepEqual(validateMemberProfile({name:' User ',avatar:''}),{name:'User',avatar:''});
 assert.throws(()=>validateMemberProfile({name:'x',avatar:'data:image/svg+xml;base64,abcd'}));
 assert.throws(()=>validateMemberProfile({name:'x',avatar:'data:image/jpeg;base64,AAAA'}));
 assert.equal(isFeedbackOwner(account,{IMMIGRA_FEEDBACK_OWNER_EMAIL:'alice@example.invalid'}),true);
 assert.equal(isFeedbackOwner({...account,emailVerified:false},{IMMIGRA_FEEDBACK_OWNER_EMAIL:'alice@example.invalid'}),false);
 assert.equal(isFeedbackOwner(account,{IMMIGRA_FEEDBACK_OWNER_EMAIL:'other@example.invalid'}),false);
 const body={reportId:'a0000000-0000-4000-8000-000000000001',category:'suggestion',module:'general',locale:'es',note:'Suggestion',includeResponse:false,responseExcerpt:''};
 assert.equal(validateAiReport(body).note,'Suggestion');assert.throws(()=>validateAiReport({...body,note:' '}));
});
test('profile storage encrypts separate account data and removes it explicitly',async()=>{
 const rows=new Map(),db={from:()=>({upsert:async row=>{rows.set(row.key,row.value);return {error:null}},select:()=>({eq:(_k,id)=>({maybeSingle:async()=>({data:rows.has(id)?{value:rows.get(id)}:null,error:null})})}),delete:()=>({eq:async(_k,id)=>{rows.delete(id);return {error:null}}})})};
 const store=createMemberProfileStore({db,secret:'fixture'});await store.set('alice',{name:'Private Alice',avatar:''});assert.ok(!JSON.stringify([...rows]).includes('Private Alice'));assert.equal((await store.get('alice')).name,'Private Alice');assert.equal((await store.get('bob')).name,'');const encrypted=rows.get('member-profile-v1:alice');rows.set('member-profile-v1:bob',encrypted);await assert.rejects(store.get('bob'));await store.remove('alice');assert.equal((await store.get('alice')).name,'');
});
