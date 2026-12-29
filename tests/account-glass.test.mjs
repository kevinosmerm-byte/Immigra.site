import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('web account buttons share a touch-friendly liquid glass material',()=>{
 const css=read('shared/design-system/liquid-glass.css');
 const account=css.slice(css.indexOf('/* IMMIGRA web account controls:'));
 assert.match(account,/html\[data-experience=web\]/);
 assert.match(account,/--account-control-min:60px/);
 assert.match(account,/min-block-size:var\(--account-control-min\)/);
 assert.match(account,/--account-button-surface:radial-gradient/);
 assert.match(account,/--account-button-selected:radial-gradient/);
 assert.match(account,/--account-button-danger/);
 for(const preference of ['prefers-reduced-motion:reduce','prefers-reduced-transparency:reduce','forced-colors:active','focus-visible',':disabled'])assert.ok(account.includes(preference));
});

test('account layouts align actions and retain a distinct plan selector',()=>{
 const css=read('shared/design-system/member-account.css');
 assert.match(css,/Uniform full-width web account actions/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/\.member-plan-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 const component=read('shared/MemberAccount.jsx');
 assert.match(component,/GoogleSignInButton[^\n]*accountGlass/);
 assert.match(component,/disabled=\{!accepted\|\|busy\|\|!billing\.enabled\}/);
 const google=read('modules/citizenship/src/GoogleSignInButton.jsx');
 assert.match(google,/accountGlass=false/);
 assert.match(google,/accountGlass\?"member-google-action"/);
 assert.match(google,/onClick=\{signIn\}/);
});

test('private profile uses a compact accessible disclosure dashboard with responsive controls',()=>{
 const css=read('shared/design-system/member-account.css');
 const dashboard=css.slice(css.indexOf('/* Social-style private account:'));
 assert.match(dashboard,/\.member-profile-tabs\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(dashboard,/@media\(max-width:740px\)\{\s*\.member-profile-tabs\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(dashboard,/\.member-profile-panel\[hidden\]\{display:none!important\}/);
 assert.match(dashboard,/#root:has\(#main \.account-social-sheet\) citizenship-companion\.platform-study-companion\{display:none!important\}/);
 const component=read('shared/MemberAccount.jsx');
 assert.match(component,/\[expanded,setExpanded\]=useState\(null\)/);
 assert.match(component,/aria-expanded=\{expanded===id\}/);
 assert.match(component,/aria-controls=\{group\+'-panel-'\+id\}/);
 assert.match(component,/hidden=\{expanded!==id\}/);
 assert.match(component,/current===id\?null:id/);
 for(const section of ['personal','subscription','usage','security','feedback','inbox'])assert.ok(component.includes(`id:'${section}'`));
 assert.match(component,/profile\?\.feedbackOwner\?\[/);
 assert.match(component,/className="member-profile-form" onSubmit=\{save\}/);
 assert.match(component,/<form onSubmit=\{submitFeedback\}>/);
 const account=read('modules/citizenship/src/Account.jsx');
 assert.match(account,/compactWebAccount=Boolean\(embedded&&session&&!session.isEmailTrial&&!Capacitor.isNativePlatform\(\)\)/);
 assert.match(account,/management=\{managementSection\}/);
 assert.match(account,/deleteConfirmation !== "DELETE" \|\| deleting/);
 assert.match(read('src/main.jsx'),/page==='profile'&&isNativeExperience/);
 assert.match(read('src/main.jsx'),/page==='account'\|\|page==='profile'/);
});
