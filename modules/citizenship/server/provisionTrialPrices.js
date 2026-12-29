// One-time, explicitly enabled operator migration. Never creates a customer,
// checkout, subscription or charge. Old Stripe prices/subscriptions stay intact.
import Stripe from 'stripe';
const plans=[['monthly','STRIPE_PRICE_MONTHLY',399,'month'],['annual','STRIPE_PRICE_ANNUAL',2999,'year']];
export async function provisionTrialPrices({env=process.env,client}={}){
 if(env.IMMIGRA_STRIPE_CREATE_TRIAL_PRICES!=='true')return null;
 if(env.IMMIGRA_OPEN_WEB_FREE!=='true'||env.IMMIGRA_PAUSE_NEW_WEB_CHECKOUT!=='true'||env.IMMIGRA_STRIPE_TRIAL_PRICING!=='true')throw Error('Price provisioning requires free mode and checkout pause');
 if(!env.STRIPE_SECRET_KEY)throw Error('Stripe unavailable');
 const stripe=client||new Stripe(env.STRIPE_SECRET_KEY,{maxNetworkRetries:2,timeout:15000});
 const current=await Promise.all(plans.map(([,key])=>stripe.prices.retrieve(env[key])));
 // Only the existing live products already configured for this service.
 for(let i=0;i<plans.length;i++){const price=current[i],plan=plans[i];if(!price?.livemode||price.currency!=='usd'||price.recurring?.interval!==plan[3]||!price.product)throw Error('Existing live product mismatch');}
 const ids={};
 for(let i=0;i<plans.length;i++){
  const [name,key,amount,interval]=plans[i],old=current[i],product=typeof old.product==='string'?old.product:old.product.id;
  const lookup='immigra_web_2026_12_'+name+'_'+amount;
  const existing=(await stripe.prices.list({lookup_keys:[lookup],limit:10})).data;
  if(existing.length>1)throw Error('Duplicate price lookup');
  const price=existing[0]||await stripe.prices.create({currency:'usd',product,unit_amount:amount,recurring:{interval,interval_count:1},tax_behavior:'exclusive',lookup_key:lookup,nickname:'IMMIGRA '+name+' · December 2026'}, {idempotencyKey:lookup});
  if(!price.livemode||!price.active||price.unit_amount!==amount||price.currency!=='usd'||price.tax_behavior!=='exclusive'||price.recurring?.interval!==interval||price.recurring?.interval_count!==1||(typeof price.product==='string'?price.product:price.product.id)!==product)throw Error('New price mismatch');
  ids[key]=price.id;
 }
 Object.assign(env,ids);
 return ids;
}
