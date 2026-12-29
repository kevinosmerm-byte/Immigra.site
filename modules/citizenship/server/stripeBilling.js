import Stripe from "stripe";
import {webTrialConfig,WEB_PRICING_VERSION} from "./webFreePractice.js";
import { PRO_PLAN } from "../shared/featureAccessConfig.js";
import { applyVerifiedEntitlementEvent, getBillingIdentity, reserveCheckoutAttempt, saveCheckoutAttempt } from "./accountService.js";

import { reservedCheckout } from "./checkoutReservations.js";

const PRICE_KEYS = Object.freeze({
  monthly: "STRIPE_PRICE_MONTHLY",
  annual: "STRIPE_PRICE_ANNUAL",
});

let stripeClient;

function isTrue(value) {
  return String(value || "").trim().toLowerCase() === "true";
}

export function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) throw new Error("Stripe is not configured.");
  if (!stripeClient) stripeClient = new Stripe(secretKey, { maxNetworkRetries: 2, timeout: 20_000 });
  return stripeClient;
}

export function priceIdForInterval(interval) {
  if (interval === "monthly") {
    const introductoryPrice = process.env.STRIPE_PRICE_MONTHLY_INTRO?.trim();
    if (introductoryPrice&&!isTrue(process.env.IMMIGRA_STRIPE_TRIAL_PRICING)) return introductoryPrice;
  }
  const environmentKey = PRICE_KEYS[interval];
  return environmentKey ? process.env[environmentKey]?.trim() || "" : "";
}

export function appBaseUrl() {
  const configured = process.env.APP_BASE_URL?.trim() || "https://immigra.site";
  try {
    const url = new URL(configured);
    if (!/^https?:$/.test(url.protocol)) throw new Error("Invalid protocol");
    return url.origin;
  } catch {
    return "https://immigra.site";
  }
}

export function getBillingConfiguration() {
  const configured = Boolean(
    process.env.STRIPE_SECRET_KEY?.trim()
    && process.env.STRIPE_WEBHOOK_SECRET?.trim()
    && priceIdForInterval("monthly")
    && priceIdForInterval("annual")
  );
  const trialPricing=isTrue(process.env.IMMIGRA_STRIPE_TRIAL_PRICING);
  return {
    provider: "stripe",
    enabled: configured && isTrue(process.env.STRIPE_BILLING_ENABLED),
    configured,
    trialDays: trialPricing?15:7,
    currency: PRO_PLAN.currency,
    monthlyPriceCents: trialPricing?399:PRO_PLAN.regularMonthlyPriceCents,
    introductoryMonthlyPriceCents: PRO_PLAN.introductoryMonthlyPriceCents,
    annualPriceCents: trialPricing?2999:PRO_PLAN.annualPriceCents,
    ...(trialPricing?{pricingVersion:WEB_PRICING_VERSION,automaticTax:isTrue(process.env.STRIPE_AUTOMATIC_TAX)}:{}),
    introductoryOfferEnabled: !trialPricing&&Boolean(process.env.STRIPE_PRICE_MONTHLY_INTRO?.trim()),
  };
}

export function mapStripeSubscription(subscription) {
  const providerStatus = subscription?.status || "incomplete";
  const active = providerStatus === "active" || providerStatus === "trialing";
  const grace = providerStatus === "past_due";
  const periods = Array.isArray(subscription?.items?.data)
    ? subscription.items.data.flatMap((item) => [item?.current_period_start, item?.current_period_end]).filter(Number.isFinite)
    : [];
  const directStart = Number.isFinite(subscription?.current_period_start) ? subscription.current_period_start : null;
  const directEnd = Number.isFinite(subscription?.current_period_end) ? subscription.current_period_end : null;
  const periodStartSeconds = directStart ?? (periods.length ? Math.min(...periods) : null);
  const periodEndSeconds = providerStatus==="trialing"&&Number.isFinite(subscription.trial_end)?subscription.trial_end:directEnd ?? (periods.length ? Math.max(...periods) : null);
  return {
    tier: active || grace ? "pro" : "free",
    status: active ? "active" : grace ? "grace" : providerStatus === "canceled" ? "revoked" : "expired",
    periodStart: periodStartSeconds ? new Date(periodStartSeconds * 1000).toISOString() : null,
    periodEnd: periodEndSeconds ? new Date(periodEndSeconds * 1000).toISOString() : null,
  };
}

export async function createCheckoutSession({ userId, email, interval, trialOffer, consent }, { identityLookup = getBillingIdentity, createSession = (payload, options) => getStripe().checkout.sessions.create(payload, options), retrieveSession = id => getStripe().checkout.sessions.retrieve(id), reserve = reserveCheckoutAttempt, save = saveCheckoutAttempt } = {}) {
  const billing = getBillingConfiguration();
  if (!billing.enabled) throw new Error("Billing is not enabled.");
  const price = priceIdForInterval(interval);
  if (!price) throw new Error("Unknown billing interval.");

  const identity = await identityLookup(userId);
  if (identity?.tier === "pro" && ["active", "grace"].includes(identity.status)) {
    const error = new Error("A Pro subscription is already active.");
    error.code = "subscription_already_active";
    throw error;
  }

  const newTrial=Boolean(webTrialConfig());
  if(newTrial&&(!billing.automaticTax||billing.pricingVersion!==WEB_PRICING_VERSION||consent!==WEB_PRICING_VERSION||!trialOffer||trialOffer.kind==='wait'))throw Object.assign(Error('Subscription consent or trial unavailable'),{code:'checkout_unavailable'});
  const trial= newTrial&&!identity?.providerEntitlementId && ['trial','transition_trial'].includes(trialOffer.kind);
  const trialParams=trial?(trialOffer.kind==='trial'?{trial_period_days:15}:{trial_end:Math.floor(Date.parse(trialOffer.endAt)/1000)}):{};
  const trialMetadata=newTrial?{pricing_version:WEB_PRICING_VERSION,renewal_consent:'accepted',trial_kind:trial?trialOffer.kind:'paid'}:{};
  const baseUrl = appBaseUrl();
  const customer = identity?.provider === "stripe" ? identity.providerCustomerId : null;
  const payload = {
    mode: "subscription",
    line_items: [{ price, quantity: 1 }],
    client_reference_id: userId,
    ...(customer ? { customer } : { customer_email: email || undefined }),
    metadata: { user_id: userId, product_key: PRO_PLAN.productKey, interval,...trialMetadata },
    payment_method_collection: "always",
    subscription_data: {metadata:{ user_id:userId,product_key:PRO_PLAN.productKey,interval,...trialMetadata},...trialParams,...(trial?{trial_settings:{end_behavior:{missing_payment_method:'cancel'}}}:{})},
    ...(newTrial?{payment_method_types:['card'],billing_address_collection:'required',...(customer?{customer_update:{address:'auto'}}:{}),custom_text:{submit:{message:trial?(trialOffer.kind==='trial'?'No subscription charge today. Your selected plan renews automatically after the 15-day trial, plus applicable tax. Cancel before the trial ends to avoid the first charge.':'No subscription charge today. The plan renews automatically on the date displayed above, plus applicable tax. Cancel before then to avoid the charge.'):'Your selected plan renews automatically at the price shown, plus applicable tax. Cancel in your account to stop future renewals.'}}}:{}),
    allow_promotion_codes: !newTrial,
    automatic_tax: { enabled: isTrue(process.env.STRIPE_AUTOMATIC_TAX) },
    success_url: `${baseUrl}/?billing=success&session_id={CHECKOUT_SESSION_ID}#/account`,
    cancel_url: `${baseUrl}/?billing=cancelled#/account`,
  };
  const session = newTrial||isTrue(process.env.CHECKOUT_RESERVATIONS_ENABLED)
    ? await reservedCheckout({ scope: newTrial?`account:${userId}:${WEB_PRICING_VERSION}:${identity?.providerEntitlementId||"first"}`:`account:${userId}`, payload, reserve, save, create: createSession, retrieve: retrieveSession })
    : await createSession(payload);
  return { url: session.url };
}

export async function createPortalSession({ userId }) {
  const billing = getBillingConfiguration();
  if (!billing.enabled) throw new Error("Billing is not enabled.");
  const identity = await getBillingIdentity(userId);
  if (identity?.provider !== "stripe" || !identity.providerCustomerId) {
    const error = new Error("No Stripe subscription was found for this account.");
    error.code = "stripe_customer_not_found";
    throw error;
  }
  const session = await getStripe().billingPortal.sessions.create({
    customer: identity.providerCustomerId,
    return_url: `${appBaseUrl()}/`,
  });
  return { url: session.url };
}

export async function applyStripeEvent(event) {
  if (!["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    return { received: true, handled: false };
  }

  const subscription = event.data.object;
  const userId = subscription?.metadata?.user_id;
  // Stripe's dashboard fixtures and subscriptions created outside this app do
  // not carry our account metadata. They are valid signed events, but they must
  // not create entitlements or trigger repeated webhook retries.
  if (!userId) return { received: true, handled: false, reason: "missing_account_identity" };
  const mapped = mapStripeSubscription(subscription);
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
  const result = await applyVerifiedEntitlementEvent({
    provider: "stripe",
    providerEventId: event.id,
    userId,
    eventType: event.type,
    tier: mapped.tier,
    status: mapped.status,
    providerCustomerId: customerId || null,
    providerEntitlementId: subscription.id,
    periodStart: mapped.periodStart,
    periodEnd: mapped.periodEnd,
    occurredAt: new Date(event.created * 1000).toISOString(),
  });
  return { received: true, handled: true, applied: result?.applied === true, duplicate: result?.duplicate === true };
}

export async function handleStripeWebhook(rawBody, signature) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) throw new Error("Stripe webhook signing is not configured.");
  const event = getStripe().webhooks.constructEvent(rawBody, signature, webhookSecret);
  return applyStripeEvent(event);
}

export async function cancelWebRenewalForDeletion(userId,{identityLookup=getBillingIdentity,client=getStripe}={}){
 const identity=await identityLookup(userId);
 if(identity?.provider!=='stripe'||!['active','grace'].includes(identity.status))return;
 if(!identity.providerEntitlementId||!identity.providerCustomerId)throw Error('Subscription identity unavailable');
 const stripe=client(),subscription=await stripe.subscriptions.retrieve(identity.providerEntitlementId);
 const customer=typeof subscription.customer==='string'?subscription.customer:subscription.customer?.id;
 if(subscription.metadata?.user_id!==userId||customer!==identity.providerCustomerId)throw Error('Subscription ownership mismatch');
 if(subscription.status!=='canceled'&&!subscription.cancel_at_period_end)await stripe.subscriptions.update(subscription.id,{cancel_at_period_end:true});
}
