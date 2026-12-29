export const TRIAL_POLICY_VERSION = "seven_day_first_use_v1";
export const TRIAL_DAYS = 7;

export function isVerifiedPracticeAccess(access) {
  return [TRIAL_POLICY_VERSION,"fifteen_day_web_v1"].includes(access?.policyVersion) && access.allowed === true
    && ["trial_active", "subscribed", "web_free"].includes(access.status);
}

export function premiumFeatureForScreen(screen, mode = "full") {
  if (screen === "interview") return mode === "full" ? "realInterview" : "classicInterview";
  return ({ coach: "coach", writing: "writing", reading: "speaking" })[screen] || null;
}
