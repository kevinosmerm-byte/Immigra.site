import test from 'node:test';
import assert from 'node:assert/strict';
import {gameCard} from '../src/gameCard.js';
import {civicsQuestionBank} from '../src/civicsQuestionBank.js';
test('128 game rounds offer four distinct options and one matching answer',()=>{
 assert.equal(civicsQuestionBank.length,128);
 for(const q of civicsQuestionBank){
  if(q.isDynamic)assert.equal(gameCard(q).options.length,0);
  const model=q.isDynamic?{...q,acceptedAnswers:['Example local answer']}:q;
  const {options,answer}=gameCard(model);
  assert.equal(options.length,4);
  assert.equal(new Set(options).size,4);
  assert.ok(options.every(Boolean)&&options.includes(answer));
  assert.equal(answer.split(' · ').length,model.minimumAnswersRequired);
  for(const option of options)if(option!==answer)assert.ok(!model.acceptedAnswers.includes(option),String(q.questionId));
 }
});
import {stats,mark,fifty} from '../src/arena.js';
test('arena rewards mastery once and resets streak on misses',()=>{
 const a=Array(5).fill(true);
 assert.equal(stats(a).xp,550);
 assert.equal(stats(mark(a,0,true)).xp,550);
 assert.equal(stats([...a,false]).streak,0);
 assert.equal(stats(Array(128).fill(true)).medals.length,5);
 for(const key of ['A','B','C','D']){
  const removed=fifty(['A','B','C','D'],key);
  assert.equal(removed.length,2);
  assert.ok(!removed.includes(key));
 }
});
