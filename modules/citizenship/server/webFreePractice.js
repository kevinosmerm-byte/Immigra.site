import {createHash} from 'node:crypto';

// Server-only rollout switch. Native purchase and entitlement paths remain separate.
export function webFreeConfig(env=process.env) {
 if (env.IMMIGRA_OPEN_WEB_FREE!=='true') return null;
 const read=(value,fallback,max)=>value==null||value===''?fallback:/^\d+$/.test(value)&&Number(value)>0&&Number(value)<=max?Number(value):null;
 const daily=read(env.IMMIGRA_WEB_FREE_ACTIONS_PER_DAY,20,100);
 const globalDaily=read(env.IMMIGRA_WEB_FREE_GLOBAL_ACTIONS_PER_DAY,200,10000);
 return daily&&globalDaily&&globalDaily>=daily?{daily,globalDaily}:null;
}

export function isWebRequest(req) {
 const origin=req?.get?.('origin');
 if(origin==='https://immigra.site')return true;
 if(req?.get?.('x-immigra-client')==='native'||['capacitor://localhost','http://localhost','https://localhost'].includes(origin))return false;
 return true;
}

export const WEB_TRIAL_DAYS=15;
export function webTrialConfig(env=process.env) {
 if(env.IMMIGRA_OPEN_WEB_FREE==='true'||!env.IMMIGRA_WEB_TRIAL_START_AT)return null;
 const start=Date.parse(env.IMMIGRA_WEB_TRIAL_START_AT);
 if(!Number.isFinite(start)||new Date(start).toISOString()!==env.IMMIGRA_WEB_TRIAL_START_AT)return null;
 const quota=webFreeConfig({...env,IMMIGRA_OPEN_WEB_FREE:'true'});
 return quota?{...quota,mode:'trial',days:WEB_TRIAL_DAYS,startAt:new Date(start).toISOString()}:null;
}
export function requestWebTrialConfig(req,env=process.env){return isWebRequest(req)?webTrialConfig(env):null;}
export function requestWebFreeConfig(req,env=process.env){return isWebRequest(req)?webFreeConfig(env)||webTrialConfig(env):null;}
export function timedWebAccess(access,account,config,now=Date.now()){
 if(config?.mode!=='trial')return access;
 const policyVersion='fifteen_day_web_v1';
 const denied={policyVersion,allowed:false,tier:'free',status:'verification_required',trialDays:15,requiresAccount:true};
 if(account?.emailTrial||account?.emailVerified!==true)return denied;
 if(access?.policyVersion!=='seven_day_first_use_v1')throw Error('Access policy unavailable');
 if(access.status==='subscribed'&&access.allowed===true)return access;
 const registered=Date.parse(access.trialStartedAt||account.confirmedAt||account.createdAt);
 const rollout=Date.parse(config.startAt);
 if(!Number.isFinite(registered)||!Number.isFinite(rollout)||registered>now||rollout>now)throw Error('Trial dates unavailable');
 // New accounts must explicitly enroll in Stripe's trial before using study.
 // Existing accounts have a one-time transition grace, never an automatic charge.
 if(registered>=rollout)return {...denied,status:'subscription_required',remainingDays:0};
 const start=rollout,end=start+15*86400000,allowed=now<end;
 return {policyVersion,allowed,tier:'free',status:allowed?'trial_active':'trial_expired',
  trialDays:15,trialStartedAt:new Date(start).toISOString(),trialEndsAt:new Date(end).toISOString(),
  accessEndsAt:new Date(end).toISOString(),remainingDays:Math.max(0,Math.ceil((end-now)/86400000)),
  dailyActions:config.daily,requiresAccount:true,unlimited:false};
}

// An optional first step drains already-open checkout links without opening the free AI tier.
export const webCheckoutPaused=(env=process.env)=>env.IMMIGRA_OPEN_WEB_FREE==='true'||env.IMMIGRA_PAUSE_NEW_WEB_CHECKOUT==='true'||Boolean(env.IMMIGRA_WEB_TRIAL_START_AT&&!webTrialConfig(env));

// Existing shared counters are individually atomic. Count the account attempt first
// so repeated calls from an exhausted account cannot consume the site's allowance.
export async function reserveDailyActions(consume,userId,{daily,globalDaily},now=Date.now()) {
 const date=new Date(now).toISOString().slice(0,10);
 const resetsAt=new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString();
 const retryAfterSeconds=Math.max(1,Math.ceil((Date.parse(resetsAt)-now)/1000));
 let remaining;
 for(const [scope,subject,limit] of [['account',userId,daily],['service','site',globalDaily]]){
  if(!subject)continue;
  const result=await consume({bucket:'web-free-'+scope+'-'+date,
    subjectHash:createHash('sha256').update(subject).digest('hex'),limit,windowSeconds:86400});
  if(typeof result?.allowed!=='boolean')throw new Error('Quota unavailable');
  if(!result.allowed)return {allowed:false,reason:scope,resetsAt,retryAfterSeconds};
  if(scope==='account')remaining=result.remaining;
 }
 return {allowed:true,remaining,resetsAt};
}

export function createWebFreeActionGate({getAccess,reserve,env=process.env}){
 return async(req,res,next)=>{
  if(!requestWebFreeConfig(req,env)){
   if(isWebRequest(req)&&(env.IMMIGRA_OPEN_WEB_FREE==='true'||env.IMMIGRA_WEB_TRIAL_START_AT)&&!requestWebFreeConfig(req,env))return res.status(503).json({error:'QUOTA_UNAVAILABLE'});
   return next();
  }
  if(req.account.emailTrial||req.account.emailVerified===false)return res.status(403).json({error:'AUTHENTICATION_REQUIRED',code:'verification_required'});
  try{
   const guest=req.account.userId.startsWith('guest:');
   const access=guest?null:(req.practiceAccess??await getAccess(req.account.userId,req));
   if(access?.status==='subscribed'&&access.allowed===true)return next();
   if(requestWebTrialConfig(req,env)&&(!access?.allowed||access.status!=='trial_active'))
    return res.status(403).json({error:'TRIAL_EXPIRED',code:guest?'authentication_required':'trial_expired'});
   const result=await reserve(guest?null:req.account.userId,requestWebFreeConfig(req,env));
   if(result?.allowed===true)return next();
   if(result?.allowed!==false)throw Error('Invalid quota response');
   if(Number.isInteger(result.retryAfterSeconds))res.set('Retry-After',String(result.retryAfterSeconds));
   return res.status(429).json({error:'DAILY_LIMIT',code:'daily_limit',reason:result.reason,resetsAt:result.resetsAt});
  }catch{return res.status(503).json({error:'QUOTA_UNAVAILABLE'});}
 };
}

export const WEB_PRICING_VERSION='web_stripe_trial_15_v1';
export function stripeTrialOffer({account,access,identity,config,now=Date.now()}){
 if(!config||account?.emailVerified!==true||account?.emailTrial)return null;
 const registration=Date.parse(access?.trialStartedAt||account.confirmedAt||account.createdAt);
 const rollout=Date.parse(config.startAt);
 if(!Number.isFinite(registration)||!Number.isFinite(rollout)||registration>now||rollout>now)throw Error('Trial dates unavailable');
 if(identity?.providerEntitlementId)return {kind:'paid',days:0};
 if(registration>=rollout)return {kind:'trial',days:15};
 const end=rollout+15*86400000;
 // Stripe Checkout requires explicit trial_end at least 48 hours in future.
 if(end>now+49*3600000)return {kind:'transition_trial',days:Math.ceil((end-now)/86400000),endAt:new Date(end).toISOString()};
 if(end>now)return {kind:'wait',days:Math.ceil((end-now)/86400000),endAt:new Date(end).toISOString()};
 return {kind:'paid',days:0};
}
