import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {starterCard} from '../scripts/civics-starter-card.mjs';
import {starterQuestions, loadStarter} from '../shared/civics-starter.mjs';

const script = readFileSync(new URL('../public/civics-starter.mjs', import.meta.url), 'utf8');
for (const lang of ['es', 'en']) {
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
