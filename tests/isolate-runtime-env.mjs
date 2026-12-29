// Render uses the same environment at build and runtime. Unit/integration tests
// must run with synthetic provider configuration, never live pricing/credentials.
for(const key of Object.keys(process.env)){
 if(/^(IMMIGRA_(OPEN_WEB_FREE|PAUSE_NEW_WEB_CHECKOUT|WEB_TRIAL_START_AT|STRIPE_TRIAL_PRICING|STRIPE_CREATE_TRIAL_PRICES|FEEDBACK_OWNER_EMAIL)|STRIPE_(SECRET_KEY|WEBHOOK_SECRET|PRICE_MONTHLY(_INTRO)?|PRICE_ANNUAL|BILLING_ENABLED|AUTOMATIC_TAX)|SUPABASE_(SECRET_KEY|URL|PUBLISHABLE_KEY)|OPENAI_API_KEY|CHECKOUT_RESERVATIONS_ENABLED)$/.test(key))delete process.env[key];
}
