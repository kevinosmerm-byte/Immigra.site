import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {stat,readFile} from 'node:fs/promises';
import {sendNotFound} from '../server/not-found.mjs';
import {publicPages} from '../scripts/public-pages.mjs';

test('missing HTML pages keep HTTP 404 and offer bilingual working route targets', async t=>{
 const server=createServer((req,res)=>sendNotFound(req,res,new URL(req.url,'http://127.0.0.1').pathname));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const url='http://127.0.0.1:'+server.address().port;
 const html={Accept:'text/html,application/xhtml+xml;q=0.9'};
 const paths=new Set(publicPages.map(([path])=>'/'+path));
 paths.add('/');
 for(const [missing,lang,title] of [['/pagina-inexistente','es','No encontramos'],['/en/page-not-found','en','couldn’t find']]){
  const response=await fetch(url+missing+'?not-reflected=1',{headers:{...html,Range:'bytes=0-12','If-None-Match':'*'}});
  assert.equal(response.status,404);assert.equal(response.headers.get('content-language'),lang);
  assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(response.headers.get('x-robots-tag'),'noindex');
  const body=await response.text();assert.ok(body.includes(title));assert.ok(body.includes('lang="'+lang+'"'));
  assert.doesNotMatch(body,/not-reflected|<script|page-not-found|pagina-inexistente/);
  for(const [,link] of body.matchAll(/<a[^>]+href="([^"]+)"/g))assert.ok(paths.has(link.split('?')[0]),link);
 }
 const head=await fetch(url+'/missing',{method:'HEAD',headers:html});
 assert.equal(head.status,404);assert.equal(await head.text(),'');assert.ok(Number(head.headers.get('content-length'))>0);
 for(const [missing,options] of [['/api/missing',{headers:html}],['/assets/missing.css',{headers:html}],['/missing',{headers:{Accept:'application/json'}}],['/missing',{method:'POST',headers:html}]]){
  const response=await fetch(url+missing,options);
  assert.equal(response.status,404);assert.match(response.headers.get('content-type'),/^text\/plain/);
 }
});

test('public web images stay inside their size budget and existing originals remain available',async()=>{
 const budgets={
  'media/web-background-v2.webp':60_000,
  'social/immigra-preview-20261205.jpg':330_000,
  'images/home/citizenship-background-card.webp':180_000,
  'images/home/asylum-scene-card.webp':180_000,
  'images/home/residency-scene-card.webp':180_000,
 };
 for(const [file,limit] of Object.entries(budgets)){
  const {size}=await stat(new URL('../public/'+file,import.meta.url));
  assert.ok(size>0&&size<=limit,`${file}: ${size}/${limit} bytes`);
 }
 await stat(new URL('../public/media/web-background.png',import.meta.url));
 await stat(new URL('../public/social/immigra-preview-20261015.png',import.meta.url));
 const css=await readFile(new URL('../src/ImmigraHome.css',import.meta.url),'utf8');
 for(const file of Object.keys(budgets).filter(file=>file.includes('/home/')))assert.ok(css.includes('/'+file),file);
});

test('white text on the home CTA and module study actions keeps at least 4.5:1 contrast',async()=>{
 const css=await readFile(new URL('../src/ImmigraHome.css',import.meta.url),'utf8');
 const darkStops=css.match(/\.ih-start\{[^}]*linear-gradient\(110deg,(#[a-f\d]{6}),(#[a-f\d]{6})\)/i)?.slice(1);
 assert.ok(darkStops);
 const moduleAccent=Array.from(css.matchAll(/--study-accent:(#[a-f\d]{6})/gi), m=>m[1]);
 assert.equal(moduleAccent.length,3);
 for(const hex of [...darkStops,...moduleAccent]){
  const [r,g,b]=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
  assert.ok(1.05/(.2126*r+.7152*g+.0722*b+.05)>=4.5,hex);
 }
});
