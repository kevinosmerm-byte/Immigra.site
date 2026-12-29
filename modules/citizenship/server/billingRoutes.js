import {webCheckoutPaused,requestWebTrialConfig,WEB_PRICING_VERSION,stripeTrialOffer} from './webFreePractice.js';
import {guestCheckout} from './guestCheckout.js';
import {paymentMeasurement} from './paymentMeasurement.js';
import {getBillingReadiness} from "./billingReadiness.js";
import {billingFailure} from "./billingErrors.js";
import { Router } from "express";
import { requireAccount, requireVerifiedAccount, isPracticePolicyReady, recordProductEvent,getPracticeAccess,getBillingIdentity,isCheckoutReservationReady } from "./accountService.js";
import { createCheckoutSession, createPortalSession } from "./stripeBilling.js";

export function createBillingRouter({ authenticate = requireAccount, verifyAccount = requireVerifiedAccount, policyReady = isPracticePolicyReady, checkout = createCheckoutSession, portal = createPortalSession, readiness = getBillingReadiness, guest = guestCheckout, checkoutPaused=webCheckoutPaused } = {}) {
const router = Router();
// Read-only provider check during the payment pause; never creates a checkout.
router.get('/preflight',async(_req,res)=>{res.set('Cache-Control','no-store');try{const result=await readiness();const reservationsReady=await isCheckoutReservationReady();res.json({ready:result.ready===true&&reservationsReady,providerReady:result.ready===true,reservationsReady,reason:result.ready&&!reservationsReady?'checkout_reservation_unavailable':result.reason,checkedAt:result.checkedAt});}catch{res.status(503).json({ready:false,reason:'checkout_unavailable'});}});
router.get("/status",async(_req,res)=>{res.set("Cache-Control","no-store");try{res.json(checkoutPaused()?{enabled:false,ready:false,reason:'web_free_access'}:await readiness());}catch{res.status(503).json({enabled:false,ready:false,reason:"checkout_unavailable"});}});
const native=req=>req.get('x-immigra-client')==='native'||['capacitor://localhost','https://localhost','http://localhost'].includes(req.get('origin'));
router.get('/measurement-receipt',(req,res)=>{
 res.set('Cache-Control','no-store');
 if(native(req))return res.status(403).json({receipt:null});
 return res.json({receipt:paymentMeasurement.read(req)});
});
router.post('/guest-checkout-session',async(req,res)=>{
 if(checkoutPaused()){res.set('Cache-Control','no-store');return res.status(409).json({code:'web_free_access'});}
 res.set('Cache-Control','no-store');
 if(native(req))return res.status(403).json({code:'native_checkout_unavailable'});
 if(requestWebTrialConfig(req))return res.status(403).json({code:'verification_required'});
 if(!['monthly','annual'].includes(req.body?.interval))return res.status(400).json({code:'invalid_billing_interval'});
 try{
  if(!await policyReady())return res.status(503).json({code:'access_policy_unavailable'});
  return res.status(201).json(await guest.start(req,res,req.body.interval));
 }catch(error){return guestFailure(error,res);}
});
// Guest-only explicit confirmation; never expire a checkout on ordinary selection.
router.post('/guest-switch-checkout',async(req,res)=>{
 if(checkoutPaused()){res.set('Cache-Control','no-store');return res.status(409).json({code:'web_free_access'});}
 res.set('Cache-Control','no-store');
 if(native(req))return res.status(403).json({code:'native_checkout_unavailable'});
 if(req.get('authorization')||requestWebTrialConfig(req))return res.status(403).json({code:'checkout_switch_unavailable'});
 try{
  if(!await policyReady())return res.status(503).json({code:'access_policy_unavailable'});
  return res.status(201).json(await guest.switchPlan(req,res,req.body));
 }catch(error){return guestFailure(error,res);}
});
router.post('/checkout-return',(req,res,next)=>req.get('authorization')?authenticate(req,res,next):next(),async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(native(req))return res.status(403).json({code:'native_checkout_unavailable'});
 try{const result=await guest.complete(req,res,req.body?.checkoutId);return res.status(result.pending?202:200).json(result);}
 catch(error){return guestFailure(error,res);}
});
function guestFailure(error,res){
 if(error.guestCheckoutError)return res.status(error.status).json({code:error.code,...(error.email?{email:error.email}:{}),...(error.switchOffer?{switchOffer:error.switchOffer}:{})});
 const failure=billingFailure(error);console.error('Stripe guest checkout error',failure);
 return res.status(failure.status).json({code:failure.code,reference:failure.reference});
}
router.use(authenticate);

router.post('/measurement-confirmation',async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(native(req))return res.status(403).json({ready:false});
 try{return res.json({ready:await paymentMeasurement.confirm(req,res)});}catch{return res.json({ready:false});}
});

router.post("/checkout-session", async (req, res) => {
 if(checkoutPaused()){res.set('Cache-Control','no-store');return res.status(409).json({code:'web_free_access'});}
  if (req.get('x-immigra-client') === 'native' || ['capacitor://localhost','https://localhost','http://localhost'].includes(req.get('origin'))) return res.status(403).json({ code: 'native_checkout_unavailable' });
  const interval = req.body?.interval;
  if (!["monthly", "annual"].includes(interval)) {
    return res.status(400).json({ error: "Choose a monthly or annual plan.", code: "invalid_billing_interval" });
  }
  try {
    if (!await policyReady()) return res.status(503).json({ error: "Subscription access is not ready yet.", code: "access_policy_unavailable" });
    const timed=requestWebTrialConfig(req);
    let trialOffer;
    if(timed){
     if(!req.account.emailVerified||req.account.emailTrial||req.body?.consent!==WEB_PRICING_VERSION)return res.status(403).json({code:'verification_required'});
     if(!(await readiness()).ready||!await isCheckoutReservationReady())return res.status(503).json({code:'checkout_unavailable'});
     trialOffer=stripeTrialOffer({account:req.account,access:await getPracticeAccess(req.account.userId),identity:await getBillingIdentity(req.account.userId),config:timed});
     if(!trialOffer||trialOffer.kind==='wait'||trialOffer.kind!==req.body?.offerKind||(trialOffer.endAt||null)!==(req.body?.offerEndsAt||null))return res.status(409).json({code:'checkout_unavailable'});
    }
    const session = await checkout({ userId: req.account.userId, email: req.account.email, interval,...(timed?{trialOffer,consent:req.body.consent}:{}) });
    // The report counts distinct accounts that actually received a Checkout URL.
    // A measurement outage must never prevent the user from opening Checkout.
    if (session?.url) void recordProductEvent({userId:req.account.userId,eventName:'upgrade_started'}).catch(() => {});

    res.set("Cache-Control", "no-store");
    return res.status(201).json(session);
  } catch (error) {
    const failure=billingFailure(error);console.error('Stripe Checkout error',failure);
    return res.status(failure.status).json({error:failure.code==='subscription_already_active'?'A Pro subscription is already active.':'Secure checkout is temporarily unavailable.',code:failure.code,reference:failure.reference});
  }
});

router.post("/portal-session", verifyAccount, async (req, res) => {
  try {
    const session = await portal({ userId: req.account.userId });
    res.set("Cache-Control", "no-store");
    return res.status(201).json(session);
  } catch (error) {
    const failure=billingFailure(error,'portal_unavailable');console.error('Stripe Portal error',failure);
    return res.status(failure.status).json({error:'Subscription management is temporarily unavailable.',code:failure.code,reference:failure.reference});
  }
});

return router;
}
export default createBillingRouter();
