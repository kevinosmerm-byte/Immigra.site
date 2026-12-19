import {createHash} from 'node:crypto';

// Server-only rollout switch. Native purchase and entitlement paths remain separate.
export function webFreeConfig(env=process.env) {
 if (env.IMMIGRA_OPEN_WEB_FREE!=='true') return null;
 const read=(value,fallback,max)=>value==null||value===''?fallback:/^\d+$/.test(value)&&Number(value)>0&&Number(value)<=max?Number(value):null;
 const daily=read(env.IMMIGRA_WEB_FREE_ACTIONS_PER_DAY,20,100);
 const globalDaily=read(env.IMMIGRA_WEB_FREE_GLOBAL_ACTIONS_PER_DAY,200,10000);
 return daily&&globalDaily&&globalDaily>=daily?{daily,globalDaily}:null;
}

function isWebRequest(req) {
 const origin=req?.get?.('origin');
 if(origin==='https://immigra.site')return true;
 if(req?.get?.('x-immigra-client')==='native'||['capacitor://localhost','http://localhost','https://localhost'].includes(origin))return false;
 return true;
}

export function requestWebFreeConfig(req,env=process.env){return isWebRequest(req)?webFreeConfig(env):null;}

// An optional first step drains already-open checkout links without opening the free AI tier.
export const webCheckoutPaused=(env=process.env)=>env.IMMIGRA_OPEN_WEB_FREE==='true'||env.IMMIGRA_PAUSE_NEW_WEB_CHECKOUT==='true';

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
   if(isWebRequest(req)&&env.IMMIGRA_OPEN_WEB_FREE==='true'&&!webFreeConfig(env))return res.status(503).json({error:'QUOTA_UNAVAILABLE'});
   return next();
  }
  if(req.account.emailTrial||req.account.emailVerified===false)return res.status(403).json({error:'AUTHENTICATION_REQUIRED',code:'verification_required'});
  try{
   const guest=req.account.userId.startsWith('guest:');
   const access=guest?null:(req.practiceAccess??await getAccess(req.account.userId,req));
   if(access?.status==='subscribed'&&access.allowed===true)return next();
   const result=await reserve(guest?null:req.account.userId,requestWebFreeConfig(req,env));
   if(result?.allowed===true)return next();
   if(result?.allowed!==false)throw Error('Invalid quota response');
   if(Number.isInteger(result.retryAfterSeconds))res.set('Retry-After',String(result.retryAfterSeconds));
   return res.status(429).json({error:'DAILY_LIMIT',code:'daily_limit',reason:result.reason,resetsAt:result.resetsAt});
  }catch{return res.status(503).json({error:'QUOTA_UNAVAILABLE'});}
 };
}
