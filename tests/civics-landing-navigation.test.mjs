import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {starterCard} from '../scripts/civics-starter-card.mjs';
import {publicPages, publicPageHtml} from '../scripts/public-pages.mjs';
import {starterQuestions, loadStarter} from '../shared/civics-starter.mjs';

const script = readFileSync(new URL('../public/civics-starter.mjs', import.meta.url), 'utf8');
for (const lang of ['es', 'en']) {
  test(`the ${lang} citizenship sample describes the next step for each access mode`, () => {
    const page = publicPages.find(([path]) => path === (lang === 'es' ? 'ciudadania' : 'en/citizenship'));
    const free = lang === 'es' ? /sin registrarte/ : /without registering/;
    const account = lang === 'es' ? /Continuar con mi cuenta/ : /Continue with my account/;
    const enrollment = lang === 'es' ? /verifica tu correo.*plan.*tarjeta/ : /verify your email.*plan.*card/;
    for (const mode of [{}, {webFree:true}, {webTrial:true}]) {
      const html = publicPageHtml(page, '', mode);
      const [,next,fallback] = html.match(/<div class="starter-next" hidden>(.*?)<\/div>\s*<noscript>(.*?)<\/noscript>/s);
      for (const content of [next,fallback]) {
        assert.ok(content.includes(`href="/?lang=${lang}#/first-practice"`));
        if (mode.webTrial) {
          assert.match(content, account);
          assert.match(content, enrollment);
          assert.doesNotMatch(content, free);
        } else {
          assert.doesNotMatch(content, account);
          assert.doesNotMatch(content, enrollment);
        }
      }
      if (!mode.webTrial) assert.match(next, free);
    }
  });

  test(`the ${lang} guide offers the current language's practice link only for a recent sample`, () => {
    const now = 10000000;
    const [,href,textContent] = starterCard(lang).match(/class="starter-next" hidden><a class="cta" href="([^"]+)">([^<]+)/);
    for (const value of [
      {review: false, time: now}, {review: true, time: now - 3599999},
      {review: false, time: now - 3600000}, {review: true, time: now + 1},
      {review: 'yes', time: now}, {review: true, time: String(now)}, null, 'invalid', 'blocked'
    ]) {
      const localStorage = {getItem(key) {
        if (value === 'blocked') throw new Error('storage unavailable');
        if (key !== 'immigra.civics.sample.v1') return null;
        return value === 'invalid' ? '{' : JSON.stringify(value);
      }};
      const resume = loadStarter(null, localStorage, now).position === 1;
      const top = Object.assign(new EventTarget(), {href:'#first-question', textContent:'start'});
      const next = {hidden:true, querySelector:()=>({href,textContent})};
      const choices = {hidden:true, addEventListener(){}, querySelector:()=>null};
      const card = {scrollIntoView(){}, querySelector:s=>s==='.starter-next' ? next : choices};
      const document = {
        documentElement:{lang}, querySelector:s=>s==='[data-starter-card]' ? card : top
      };
      runInNewContext(script,{document, localStorage, Date:{now:()=>now}});
      assert.equal(top.href, resume ? `/?lang=${lang}#/first-practice` : '#first-question');
      assert.equal(top.textContent, resume ? textContent : 'start');
      assert.equal(top.dispatchEvent(new Event('click',{cancelable:true})), resume);
      assert.equal(choices.hidden, false);
      assert.equal(next.hidden, true);
    }
  });

  test(`the top link continues after either answer in ${lang}`, () => {
    const question = starterQuestions(lang)[0];
    const [,href,textContent] = starterCard(lang).match(/class="starter-next" hidden><a class="cta" href="([^"]+)">([^<]+)/);
    for (const correct of [true, false]) {
      const storage = new Map();
      const localStorage = {setItem:(key,value)=>storage.set(key,value), getItem:key=>storage.get(key)};
      const top = Object.assign(new EventTarget(), {href:'#first-question'});
      let focus;
      const link = {href, textContent, focus(){focus=this;}};
      const next = {hidden:true, querySelector:()=>link};
      const buttons = question.choices.map(() => ({dataset:{}, focus(){focus=this;}, closest(){return this;}}));
      const choices = {
        children:buttons,
        querySelector:selector=>selector.startsWith('button') ? buttons.find(b=>!b.disabled) : buttons[question.correct],
        addEventListener(type, handler){this[type]=handler;}
      };
      const card = {
        dataset:{correct:String(question.correct), answer:question.answer}, scrollIntoView(){},
        querySelector:selector=>({'.starter-choices':choices,'.starter-next':next}[selector] || {})
      };
      const document = Object.assign(new EventTarget(), {
        documentElement:{lang}, querySelector:selector=>selector==='[data-starter-card]' ? card : top
      });
      runInNewContext(script,{document, localStorage, Event});
      const click = () => top.dispatchEvent(new Event('click',{cancelable:true}));
      assert.equal(click(),false);
      assert.equal(focus,buttons[0]);
      choices.click({target:buttons[correct ? question.correct : (question.correct+1)%buttons.length]});
      assert.equal(focus,link);
      assert.equal(top.textContent,textContent);
      assert.equal(top.href,`/?lang=${lang}#/first-practice`);
      assert.equal(click(),true);
      assert.equal(loadStarter(null,localStorage).position,1);
      assert.deepEqual(loadStarter(null,localStorage).review,correct ? [] : [0]);
    }
  });
}
