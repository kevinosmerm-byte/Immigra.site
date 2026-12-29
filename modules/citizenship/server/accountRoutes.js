import {requestWebFreeConfig, requestWebTrialConfig, webCheckoutPaused} from './webFreePractice.js';
import {isFeedbackOwner} from './memberProfile.js';
import {fileURLToPath} from 'node:url';
import {citizenshipDownloadableResources} from '../src/downloadableResources.js';
import {isVerifiedPracticeAccess} from '../shared/trialPolicy.js';
import {createAccountDeletionHandler} from './accountDeletion.js';
import { Router } from "express";
import { randomUUID,createHash } from "node:crypto";
import {
  restoreWebSession, exchangeWebSession, logoutWebSession,
  deleteAccount,
  exportAccountData,
  finishAiSession,
  getAccountConfiguration,
  getPublicAccountConfiguration,
  getPublicAiFeatureAvailability,
  getUsageSnapshot,
  getMemberProfile, saveMemberProfile, listMemberFeedback, getClientPracticeAccess,
  isPromotionalAiAccessAllowed,
  isPracticePolicyReady,
  recordProductEvent,
  recordPublicPracticeCount,
  requireAccount,
  requireVerifiedAccount,
  registerEmailTrial,
  getEmailTrialSession,
  clearEmailTrialSession,
  consumeDistributedRateLimit,
  startAiSession,
  getPrivateProfileConfiguration,
  getAccountBrainProfile,
  setAccountBrainProfile,
  deleteAccountBrainProfile,
} from "./accountService.js";
import { getAiFeatureConfig } from "../shared/featureAccessConfig.js";
import { cancelWebRenewalForDeletion, getBillingConfiguration } from "./stripeBilling.js";
import { getSavedQuestions, setSavedQuestion } from "./accountService.js";
import { getCivicsQuestion } from "../src/civicsQuestionBank.js";
import { DEFAULT_TEST_VERSION } from "../src/civicsVersions.js";

const router = Router();
const IDEMPOTENCY_KEY_PATTERN = /^[a-zA-Z0-9._:-]{12,128}$/;

router.get("/status", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(getAccountConfiguration());
});

router.get("/public-config", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const [promotionAccess, aiFeatures] = await Promise.all([
    isPromotionalAiAccessAllowed(),
    getPublicAiFeatureAvailability(),
  ]);
  const policyReady = await isPracticePolicyReady();
  const billing = getBillingConfiguration();
  const trial=requestWebTrialConfig(req);
  const free=policyReady&&!trial?requestWebFreeConfig(req):null;
  res.json({
    ...getPublicAccountConfiguration(),
    promotionAccess,
    aiFeatures,
    billing: { ...billing, trialDays:trial?15:billing.trialDays, enabled: billing.enabled && policyReady && !webCheckoutPaused(), portalAvailable: billing.enabled && policyReady },
    webTrialAccess:trial?{days:15,dailyActions:trial.daily,startsAt:trial.startAt,ready:policyReady}:null,
    webFreeAccess:free?{dailyActions:free.daily}:null,
    practicePolicyReady: policyReady,
    trialPolicy: trial?{days:15,start:"stripe_checkout_or_transition",unlimited:false,requiresAccount:true,emailOnly:false,verificationRequiredForPrivateAccount:true}:free?{days:null,unlimited:false,requiresAccount:true,emailOnly:false,verificationRequiredForPrivateAccount:true}:{ days: 7, start: "first_premium_use", unlimited: true, requiresAccount: false, emailOnly: true, verificationRequiredAfterTrial: false, verificationRequiredForPrivateAccount: true },
  });
});

router.get('/session',async(req,res)=>{res.set('Cache-Control','no-store');try{res.json({session:await restoreWebSession(req,res)});}catch{res.status(503).json({error:'Session temporarily unavailable'});}});
router.post('/session',async(req,res)=>{res.set('Cache-Control','no-store');try{res.json({session:await exchangeWebSession(req,res)});}catch(error){res.status(error.status||503).json({error:'Session could not be verified'});}});
router.delete('/session',async(req,res)=>{res.set('Cache-Control','no-store');await logoutWebSession(req,res);res.status(204).end();});
router.get('/email-trial/session',async(req,res)=>{
 res.set('Cache-Control','no-store');
 try{res.json({session:await getEmailTrialSession(req)});}catch{res.status(503).json({error:'Trial session unavailable',code:'trial_unavailable'});}
});
router.delete('/email-trial/session',(_req,res)=>{clearEmailTrialSession(res);res.status(204).end();});
router.post('/email-trial',async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(requestWebFreeConfig(req))return res.status(403).json({code:'verification_required'});
 try{
  if(!await isPracticePolicyReady())return res.status(503).json({error:'Trial access is not ready.',code:'access_policy_unavailable'});
  const subjectHash=await consumeDistributedRateLimit({bucket:'email-trial-registration',subjectHash:createHash('sha256').update(req.ip||'unknown').digest('hex'),limit:5,windowSeconds:600});
  if(!subjectHash?.allowed)return res.status(429).json({error:'Please wait before trying again.',code:'trial_rate_limit'});
  const session=await registerEmailTrial(req,res,req.body?.email);res.status(201).json({session});
 }catch(error){res.status(error.status||503).json({error:error.status?error.message:'Trial registration unavailable',code:error.code||'trial_unavailable'});}
});
// Count only consented public interactions. Do not attach cookies, advertising
// identifiers, email, IP addresses or answers to the measurement record.
router.post('/public-practice-count', async (req,res) => {
  const {stage,language,source}=req.body||{};
  if(req.get('origin')!=='https://immigra.site' || !['visit','answered'].includes(stage) ||
    !['es','en'].includes(language) || !['ads','other'].includes(source)) return res.sendStatus(400);
  try {
    const quota=await consumeDistributedRateLimit({bucket:'public-civics-count',subjectHash:createHash('sha256').update(req.ip||'unknown').digest('hex'),limit:60,windowSeconds:60});
    if(!quota?.allowed)return res.sendStatus(429);
    await recordPublicPracticeCount(stage,language,source);
    return res.sendStatus(204);
  } catch { return res.sendStatus(503); }
});
router.use(requireAccount);
router.use((req,res,next)=>{
 const publicTrialPath=(req.method==='GET'&&req.path==='/usage')||(req.method==='POST'&&(req.path==='/sessions'||req.path==='/events'||/^\/sessions\/[0-9a-f-]+\/finish$/i.test(req.path)));
 return req.account?.emailTrial&&!publicTrialPath?requireVerifiedAccount(req,res,next):next();
});

router.get('/member-profile',requireVerifiedAccount,async(req,res)=>{
 res.set('Cache-Control','no-store');
 try{res.json({...await getMemberProfile(req.account.userId),feedbackOwner:isFeedbackOwner(req.account)});}catch{res.status(503).json({code:'profile_unavailable'});}
});
router.put('/member-profile',requireVerifiedAccount,async(req,res)=>{
 res.set('Cache-Control','no-store');
 try{
  const quota=await consumeDistributedRateLimit({bucket:'member-profile-update',subjectHash:createHash('sha256').update(req.account.userId).digest('hex'),limit:10,windowSeconds:3600});
  if(!quota?.allowed)return res.sendStatus(429);
  res.json(await saveMemberProfile(req.account.userId,req.body));
 }catch(error){res.status(error.status===400?400:503).json({code:'profile_unavailable'});}
});
router.get('/member-feedback',requireVerifiedAccount,async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(!isFeedbackOwner(req.account))return res.sendStatus(403);
 try{res.json({items:await listMemberFeedback()});}catch{res.status(503).json({code:'feedback_unavailable'});}
});
router.get('/downloads/:id',requireVerifiedAccount,async(req,res)=>{
 res.set('Cache-Control','private, no-store');
 const resource=citizenshipDownloadableResources.find(item=>item.id===req.params.id);
 if(!resource)return res.sendStatus(404);
 try{
  if(requestWebTrialConfig(req)&&!isVerifiedPracticeAccess(await getClientPracticeAccess(req.account.userId,req)))return res.sendStatus(403);
  res.download(fileURLToPath(new URL('../../../dist/modules/citizenship'+resource.file,import.meta.url)),resource.filename);
 }catch{res.sendStatus(503);}
});

router.use("/brain-profile", (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
router.get("/brain-profile/status", (_req, res) => res.json(getPrivateProfileConfiguration()));
router.get("/brain-profile", async (req, res) => {
  try { res.json(await getAccountBrainProfile(req.account.userId)); }
  catch { res.status(503).json({ error: "Your secure profile could not be restored. Your local profile is unchanged.", code: "profile_storage_unavailable" }); }
});
router.put("/brain-profile", async (req, res) => {
  if (req.body?.consent !== true || !req.body?.profile || typeof req.body.profile !== "object" || Array.isArray(req.body.profile)) {
    return res.status(400).json({ error: "Confirm cloud storage and provide a profile.", code: "profile_consent_required" });
  }
  try { res.json(await setAccountBrainProfile(req.account.userId, req.body.profile)); }
  catch { res.status(503).json({ error: "Secure profile storage is unavailable. Your profile remains on this device.", code: "profile_storage_unavailable" }); }
});
router.delete("/brain-profile", async (req, res) => {
  if (req.body?.confirmation !== "DELETE_PROFILE") return res.status(400).json({ error: "Confirm removal of your cloud profile.", code: "profile_deletion_confirmation_required" });
  try { res.json(await deleteAccountBrainProfile(req.account.userId)); }
  catch { res.status(503).json({ error: "Your cloud profile could not be removed. Please try again.", code: "profile_deletion_unavailable" }); }
});

router.get("/saved-questions", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try { res.json(await getSavedQuestions(req.account.userId)); }
  catch { res.status(503).json({ error: "Saved questions are temporarily unavailable." }); }
});

router.put("/saved-questions/:id", async (req, res) => {
  const version = req.body?.testVersion || DEFAULT_TEST_VERSION;
  const question = getCivicsQuestion(req.params.id, version);
  if (!question || typeof req.body?.saved !== "boolean") return res.status(400).json({ error: "A valid question and saved state are required." });
  try { await setSavedQuestion(req.account.userId, question.questionId, version, req.body.saved); res.status(204).end(); }
  catch { res.status(503).json({ error: "Your question remains saved on this device. Cloud sync is temporarily unavailable." }); }
});

router.post("/events", async (req, res) => {
  try {
    await recordProductEvent({
      userId: req.account.userId,
      eventName: typeof req.body?.eventName === "string" ? req.body.eventName.trim() : "",
      feature: typeof req.body?.feature === "string" ? req.body.feature.trim() : "",
    });
    return res.status(204).end();
  } catch (error) {
    const unsupported = error.message === "Unsupported product event.";
    if (!unsupported) console.error("Product event error", { message: error.message, cause: error.cause?.code });
    return res.status(unsupported ? 400 : 503).json({
      error: unsupported ? "Unsupported product event." : "Product analytics are temporarily unavailable.",
      code: unsupported ? "invalid_product_event" : "analytics_unavailable",
    });
  }
});

router.get("/usage", async (req, res) => {
  try {
    res.set("Cache-Control", "no-store");
    res.json(await getUsageSnapshot(req.account.userId,req));
  } catch (error) {
    console.error("Account usage error", { message: error.message, cause: error.cause?.code });
    res.status(503).json({ error: "AI usage is temporarily unavailable.", code: "usage_unavailable" });
  }
});

router.get("/export", async (req, res) => {
  try {
    const payload = await exportAccountData(req.account.userId);
    res.set({
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="immigra-account-${new Date().toISOString().slice(0, 10)}.json"`,
      "Content-Type": "application/json; charset=utf-8",
    });
    res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    console.error("Account export error", { message: error.message, cause: error.cause?.code });
    res.status(503).json({ error: "Your account data could not be exported.", code: "export_unavailable" });
  }
});

router.delete("/",createAccountDeletionHandler({cancelWebRenewal:cancelWebRenewalForDeletion,removeAccount:deleteAccount}));

router.post("/sessions", async (req, res) => {
  const feature = typeof req.body?.feature === "string" ? req.body.feature.trim() : "";
  const providedKey = typeof req.body?.idempotencyKey === "string" ? req.body.idempotencyKey.trim() : "";
  const idempotencyKey = providedKey || randomUUID();

  if (!getAiFeatureConfig(feature)) {
    return res.status(400).json({ error: "Unknown AI feature.", code: "invalid_feature" });
  }
  if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
    return res.status(400).json({ error: "Invalid idempotency key.", code: "invalid_idempotency_key" });
  }

  try {
    res.set("Cache-Control", "no-store");
    const decision = await startAiSession({ userId: req.account.userId, feature, idempotencyKey, req });
    return res.status(decision?.allowed ? 201 : 403).json(decision);
  } catch (error) {
    console.error("AI session start error", { feature, message: error.message, cause: error.cause?.code });
    return res.status(503).json({ error: "The AI session could not be started.", code: "session_start_unavailable" });
  }
});

router.post("/sessions/:sessionId/finish", async (req, res) => {
  const sessionId = req.params.sessionId;
  const outcome = req.body?.outcome;
  if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !["auto", "completed", "failed", "refunded"].includes(outcome)) {
    return res.status(400).json({ error: "Invalid session result.", code: "invalid_session_result" });
  }

  try {
    res.set("Cache-Control", "no-store");
    res.json(await finishAiSession({ userId: req.account.userId, sessionId, outcome }));
  } catch (error) {
    console.error("AI session finish error", { sessionId, message: error.message, cause: error.cause?.code });
    res.status(503).json({ error: "The AI session result could not be saved.", code: "session_finish_unavailable" });
  }
});

export default router;
