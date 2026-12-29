import {getStripe,getBillingConfiguration,priceIdForInterval} from './stripeBilling.js';
import {billingFailure} from './billingErrors.js';

export function createBillingReadiness({configuration=getBillingConfiguration,stripe=getStripe,priceId=priceIdForInterval,now=Date.now}={}){
 let cached=null,until=0,pending=null;
 return async()=>{
  if(cached&&now()<until)return cached;
  if(pending)return pending;
  pending=(async()=>{
   const config=configuration(),checkedAt=new Date(now()).toISOString();
   if(!config.enabled)return {enabled:false,ready:false,reason:'billing_disabled',checkedAt};
   try{
    const client=stripe();
    const steps=[['account',()=>client.accounts.retrieve()],['monthly_price',()=>client.prices.retrieve(priceId('monthly'))],['annual_price',()=>client.prices.retrieve(priceId('annual'))]];
    const results=await Promise.allSettled(steps.map(([,check])=>Promise.resolve().then(check)));
    const failed=results.flatMap((result,index)=>result.status==='rejected'?[{step:steps[index][0],error:result.reason}]:[]);
    if(failed.length){
     const {step,error}=failed[0],failure=billingFailure(error);
     const reason=error.type==='StripePermissionError'?'billing_status_unavailable':step.endsWith('_price')&&error.code==='resource_missing'?'billing_price_unavailable':failure.code;
     const failures=failed.map(({step,error})=>{const safe=billingFailure(error);return {step,code:error.type==='StripePermissionError'?'permission_denied':safe.code,...(safe.reference?{reference:safe.reference}:{})};});
     return {enabled:true,ready:false,reason,blockedSteps:failed.map(item=>item.step),failures,checkoutCreation:'not_checked',...(failure.reference?{reference:failure.reference}:{}),checkedAt};
    }
    const [account,monthly,annual]=results.map(result=>result.value);
    if(!monthly.livemode||!annual.livemode)return {enabled:true,ready:false,reason:'billing_test_mode',checkedAt};
    const expectedMonthly=config.introductoryOfferEnabled?config.introductoryMonthlyPriceCents:config.monthlyPriceCents;
    const valid=(item,interval,amount)=>item.active&&item.currency===config.currency.toLowerCase()&&item.unit_amount===amount&&item.recurring?.interval===interval&&item.recurring.interval_count===1;
    if(!valid(monthly,'month',expectedMonthly)||!valid(annual,'year',config.annualPriceCents))return {enabled:true,ready:false,reason:'billing_price_unavailable',checkedAt};
    if(config.pricingVersion){
     if(!config.automaticTax||monthly.tax_behavior!=='exclusive'||annual.tax_behavior!=='exclusive')return {enabled:true,ready:false,reason:'billing_tax_unavailable',checkedAt};
     try{const settings=await client.tax.settings.retrieve();if(settings.status!=='active')return {enabled:true,ready:false,reason:'billing_tax_unavailable',checkedAt};}
     catch{return {enabled:true,ready:false,reason:'billing_tax_unavailable',checkedAt};}
    }
    if(config.pricingVersion){
     try{
      const endpoints=await client.webhookEndpoints.list({limit:100});
      const needed=['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'];
      if(!endpoints.data.some(item=>item.livemode===true&&item.status==='enabled'&&['https://immigra.site/api/billing/webhook','https://immigra.site/api/billing/webhook/','https://immigration-ai-e590.onrender.com/api/billing/webhook','https://immigration-ai-e590.onrender.com/api/billing/webhook/'].includes(item.url)&&needed.every(event=>item.enabled_events.includes(event)||item.enabled_events.includes('*'))))return {enabled:true,ready:false,reason:'billing_webhook_unavailable',checkedAt};
      const portals=await client.billingPortal.configurations.list({active:true,limit:100});
      if(!portals.data.some(item=>item.is_default&&item.features?.subscription_cancel?.enabled))return {enabled:true,ready:false,reason:'billing_cancellation_unavailable',checkedAt};
      const sessions=await client.checkout.sessions.list({status:'open',limit:100});
      if(sessions.has_more||sessions.data.some(item=>item.metadata?.product_key==='citizenship_ai_pro'&&item.metadata?.pricing_version!==config.pricingVersion))return {enabled:true,ready:false,reason:'previous_checkout_open',checkedAt};
     }catch{return {enabled:true,ready:false,reason:'checkout_status_unavailable',checkedAt};}
    }
    if(!account.charges_enabled)return {enabled:true,ready:false,reason:'billing_account_unavailable',checkedAt};
    return {enabled:true,ready:true,reason:'ready',checkedAt};
   }catch(error){
    const failure=billingFailure(error);const reason=error.type==='StripePermissionError'?'billing_status_unavailable':error.billingStep==='price'&&error.code==='resource_missing'?'billing_price_unavailable':failure.code;
    return {enabled:true,ready:false,reason,...(failure.reference?{reference:failure.reference}:{}),checkedAt};
   }
  })().then(result=>{cached=result;until=now()+(result.ready?300000:60000);return result;}).finally(()=>{pending=null;});
  return pending;
 };
}
export const getBillingReadiness=createBillingReadiness();
