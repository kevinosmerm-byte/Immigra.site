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

test('desktop account and profile use horizontal grids without changing native or narrow-screen layout',()=>{
 const css=read('shared/design-system/member-account.css');
 const dashboard=css.slice(css.indexOf('/* Web profile dashboard:'));
 assert.match(dashboard,/@media\(min-width:960px\)/);
 assert.match(dashboard,/html\[data-experience=web\][^\n]*\.member-profile\{\s*width:100%;max-width:none;margin:0;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(dashboard,/\.account-management-grid\{\s*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(dashboard,/\.member-profile-inbox\{grid-column:1\/-1\}/);
 const component=read('shared/MemberAccount.jsx');
 for(const section of ['member-profile-details','member-profile-feedback','member-profile-inbox','member-profile-fields','member-profile-actions'])assert.ok(component.includes(section));
 assert.match(component,/className="member-profile-form" onSubmit=\{save\}/);
 assert.match(component,/<form onSubmit=\{submitFeedback\}>/);
});
