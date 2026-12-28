import {civicsQuestionBank as bank} from './civicsQuestionBank.js';
export function stats(marks){
 let streak=0,xp=0;
 marks.forEach(value=>{
  if(value===true){streak++;xp+=100+(streak%5===0?50:0)}
  else if(value===false)streak=0;
 });
 const medals=[...new Set(bank.map(q=>q.category))].filter(c=>bank.every((q,i)=>q.category!==c||marks[i]===true));
 return {xp,streak,medals,level:1+Math.floor(xp/1000),mastered:marks.filter(Boolean).length};
}
export function fifty(options,answer){
 const wrong=options.filter(x=>x!==answer);
 return wrong.slice(0,2);
}
export function mark(marks,index,value){
 if(index>marks.length||index>=128||marks[index]===true)return marks;
 const next=marks.slice();next[index]=value;return next;
}
