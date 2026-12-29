import test from 'node:test';
import assert from 'node:assert/strict';
import {authCallbackKind,normalizeWebAuthCallback} from '../../../shared/authentication/callback.mjs';
import {moduleFromHash} from '../../../shared/navigation/routes.mjs';

test('implicit verification fragments resolve to account before a session is available',()=>{
  const hash='#access_token=fixture-only&refresh_token=fixture-only&type=magiclink';
  assert.equal(authCallbackKind({hash}),'session');
  assert.equal(moduleFromHash(hash),'account');
});
test('authorization-code returns resolve to account while preserving the selected plan',()=>{
  const location=new URL('https://immigra.site/?code=fixture-only&checkout=annual');
  assert.equal(authCallbackKind(location),'code');
  assert.equal(moduleFromHash(location.hash,location.search),'account');
  assert.equal(location.searchParams.get('checkout'),'annual');
  assert.equal(location.searchParams.get('code'),'fixture-only');
});
test('expired and rejected verification links resolve to account instead of not found',()=>{
  for(const location of [{hash:'#error=access_denied&error_code=otp_expired'},{search:'?error=access_denied'},{hash:'#error_code=otp_expired'}]){
    assert.equal(authCallbackKind(location),'error');
    assert.equal(moduleFromHash(location.hash,location.search),'account');
  }
});
test('module routes and unknown destinations retain their normal routing',()=>{
  for(const module of ['asylum','citizenship','residency','account','settings'])assert.equal(moduleFromHash('#/'+module+'/practice'),module);
  assert.equal(moduleFromHash(''),'');
  assert.equal(moduleFromHash('#/missing'),'missing');
  assert.equal(authCallbackKind({hash:'#/asylum/fiction?code=country'}),null);
  assert.equal(authCallbackKind({search:'?checkout=monthly'}),null);
});

function fakeBrowser(href){
 const browser={location:new URL(href),history:{state:{fixture:true},replaceState(state,_,href){assert.deepEqual(state,{fixture:true});browser.location=new URL(href,browser.location.origin);}}};
 return browser;
}
test('legacy OAuth account hash is normalized before the SDK reads synthetic credentials',()=>{
 const browser=fakeBrowser('https://immigra.site/?checkout=annual#/account#access_token=fixture-only&refresh_token=fixture-only&token_type=bearer');
 assert.equal(authCallbackKind(browser.location),'session');
 assert.equal(moduleFromHash(browser.location.hash,browser.location.search),'account');
 assert.equal(normalizeWebAuthCallback(browser),true);
 assert.equal(browser.location.hash,'#access_token=fixture-only&refresh_token=fixture-only&token_type=bearer');
 assert.equal(browser.location.search,'?checkout=annual');
 assert.equal(authCallbackKind(browser.location),'session');
 assert.equal(normalizeWebAuthCallback(browser),false);
});
test('legacy error and guest checkout return preserve their query and route',()=>{
 const browser=fakeBrowser('https://immigra.site/?guest_checkout=return&session_id=cs_test_Fixture123#/account#error=access_denied&error_code=fixture');
 assert.equal(normalizeWebAuthCallback(browser),true);
 assert.equal(authCallbackKind(browser.location),'error');
 assert.equal(browser.location.search,'?guest_checkout=return&session_id=cs_test_Fixture123');
});
test('legacy normalization leaves normal routes, valid callbacks, and unrelated hash fragments unchanged',()=>{
 for(const suffix of ['#/account','#/account#unrelated=1','#/citizenship#access_token=fixture','#access_token=fixture-only','#access_token=fixture-only&type=recovery','?code=fixture-only','#/asylum/fiction?code=country']){
  const browser=fakeBrowser('https://immigra.site/'+suffix);const original=browser.location.href;assert.equal(normalizeWebAuthCallback(browser),false);assert.equal(browser.location.href,original);
 }
});
