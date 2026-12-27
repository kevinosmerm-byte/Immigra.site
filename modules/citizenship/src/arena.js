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
export function effect(ctx,kind){
 const tones={open:430,tap:350,win:720,miss:230,bonus:940,level:1080,medal:1250,end:1420,help:520};
 const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();
 osc.frequency.value=tones[kind];
 osc.frequency.exponentialRampToValueAtTime(tones[kind]*(kind==='miss'?.55:1.35),now+.1);
 gain.gain.setValueAtTime(.05,now);
 gain.gain.exponentialRampToValueAtTime(.0001,now+(kind==='tap'?.045:.29));
 osc.connect(gain).connect(ctx.destination);osc.start();osc.stop(now+.3);
}
