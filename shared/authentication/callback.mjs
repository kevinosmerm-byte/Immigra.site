const LEGACY_ACCOUNT_PREFIX='#/account#';
const callbackHash=hash=>hash.startsWith(LEGACY_ACCOUNT_PREFIX)?hash.slice(LEGACY_ACCOUNT_PREFIX.length-1):hash;

export function authCallbackKind({hash='',search=''}={}) {
  const callback=callbackHash(hash);
  const fragment = new URLSearchParams(callback.startsWith('#/') ? '' : callback.replace(/^#/, ''));
  const query = new URLSearchParams(search);
  if (fragment.has('error') || fragment.has('error_code') || query.has('error') || query.has('error_code')) return 'error';
  if (fragment.get('type')==='recovery'&&fragment.has('access_token')) return 'recovery';
  if (fragment.has('access_token') || fragment.has('refresh_token')) return 'session';
  if (query.has('code')) return 'code';
  return null;
}

// Repair already-issued OAuth returns before constructing the SDK client. Keep
// the fragment intact for SDK validation, preserve the purchase query, and do
// not persist credentials or treat the presence of a token as authentication.
export function normalizeWebAuthCallback(browser=window) {
  const {hash,search,pathname}=browser.location;
  if(!hash.startsWith(LEGACY_ACCOUNT_PREFIX))return false;
  const normalized=callbackHash(hash);
  if(!authCallbackKind({hash:normalized}))return false;
  browser.history.replaceState(browser.history.state,'',pathname+search+normalized);
  return true;
}
