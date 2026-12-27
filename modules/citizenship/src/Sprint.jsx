import {createPortal} from 'react-dom';
import {resolveCivicsQuestion} from './dynamicCivicsData.js';
import {civicsQuestionBank as bank} from './civicsQuestionBank.js';
import {useState,useRef,useEffect} from 'react';
import '../../../shared/design-system/Sprint.css';
import {gameCard} from './gameCard.js';
import {stats,mark,effect,fifty} from './arena.js';

const topics={principles:['Principios democráticos','Democratic principles'],government:['Gobierno de EE. UU.','U.S. government'],rights:['Derechos y deberes','Rights and responsibilities'],history:['Historia','History'],symbols:['Símbolos y días festivos','Symbols and holidays']};
function read(key,fallback){
 try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
}
function Glyph({name}){
 const paths={
 sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
 shuffle:'M2 6h4c5 0 7 12 12 12h4m-4-4 4 4-4 4M2 18h4q2 0 4-4m4-5q2-3 4-3h4m-4-4 4 4-4 4',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M4 7h16M4 17h16M12 2c-6 4-6 16 0 20 6-4 6-16 0-20',
 bulb:'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM9 20h6m-5 3h4',
 list:'M3 3h18v18H3zM7 8h10M7 12h10M7 16h7',play:'M5 3l15 9-15 9z'
 };
 return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><path d={paths[name]}/></svg>
}

export default function Sprint({lang,userKey,profile}){
 const es=lang==='es',t=(a,b)=>es?a:b;
 const key='immigra.sprint.quiz.v2.'+userKey;
 const [marks,setMarks]=useState(()=>{
  const a=read(key,[]);
  return Array.isArray(a)&&a.length<=128&&a.every(x=>typeof x==='boolean'||x===null)?a:[];
 });
 const [sound,setSound]=useState(()=>read(key+'.sound',true));
 const [review,setReview]=useState(null),[result,setResult]=useState(null);
 const [translation,translate]=useState(es),[hint,setHint]=useState(false),[hidden,hide]=useState([]);
 const [warning,warn]=useState(''),[speechError,setSpeechError]=useState(false);
 const modal=useRef(null),audio=useRef(null),lock=useRef(false),voice=useRef(null),heading=useRef(null);
 const stop=()=>{if(voice.current){window.speechSynthesis?.cancel();voice.current=null}};
 useEffect(()=>()=>{stop();audio.current?.close()},[]);
 function play(kind,enabled=sound){
  if(!enabled||!window.AudioContext)return;
  try{const ctx=audio.current??=new AudioContext();ctx.resume().catch(()=>setSound(false));effect(ctx,kind)}catch{setSound(false)}
 }
 function store(k,v){
  try{localStorage.setItem(k,JSON.stringify(v))}catch{warn(t('Solo en esta sesión','Session only'))}
 }
 const i=result?.i??(review?review[0]??128:marks.length);
 const q=bank[i],resolved=q&&resolveCivicsQuestion(q,{profile});
 const card=q&&gameCard(resolved),score=stats(marks);
 const answered=marks.filter(value=>value!==null).length;
 const progress=answered/bank.length*100+'%';
 const pending=marks.flatMap((x,n)=>x===true?[]:[n]);
 function reset(){
  stop();lock.current=false;setResult(null);translate(es);hide([]);setHint(false);setSpeechError(false);
  modal.current.scrollTop=0;heading.current?.focus({preventScroll:true});
 }
 function answer(choice){
  if(lock.current)return;
  lock.current=true;stop();
  const hit=choice===card.answer,next=mark(marks,i,hit),after=stats(next);
  const reward=after.medals.length>score.medals.length?'medal':after.level>score.level?'level':after.xp-score.xp>100?'bonus':'win';
  setResult({choice,hit,i,delta:after.xp-score.xp,reward});
  setMarks(next);store(key,next);play('tap');play(hit?reward:'miss');
  if(sound&&navigator.vibrate)navigator.vibrate(hit?20:35);
 }
 function advance(){
  if(!result&&!card.answer&&i===marks.length){const next=mark(marks,i,null);setMarks(next);store(key,next)}
  if(review)setReview(review.slice(1));
  play((review?review.length===1:i===127)?'end':'tap');reset();
 }
 function listen(){
  stop();setSpeechError(false);
  if(!window.speechSynthesis)return setSpeechError(true);
  const u=new SpeechSynthesisUtterance(q.question);u.lang='en-US';u.rate=.9;
  voice.current=u;u.onerror=()=>{if(voice.current===u)setSpeechError(true)};
  window.speechSynthesis.speak(u);
 }
 const label=t('Repasar','Review');
 return <><button type="button" className="arena-entry" aria-haspopup="dialog" aria-label={`Civic Arena · ${answered}/${bank.length} · ${score.xp} XP`} onClick={event=>{
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
     event.currentTarget.animate?.([0,-3,3,-2,2,0].map(x=>({translate:x+'px 0'})),180);
     if(sound)navigator.vibrate?.(18);
    }
    modal.current.showModal();play('open')}}>
  <img src={import.meta.env.BASE_URL+'civic-arena.png'} alt="" width="1818" height="865"/>
  <div className="arena-coin" aria-hidden="true"><div>★</div></div>
  <span>{t('Juego cívico','Civics game')} · {answered}/{bank.length} · {score.xp} XP
   <i><b style={{width:progress}}/></i>
  </span>
 </button>
 {createPortal(<dialog id="arena" ref={modal} onClose={stop} aria-labelledby="arena-heading">
 <header><div className="arena-brand"><i/>IMMIGRA<small>CIVIC ARENA</small></div>
 <button aria-pressed={sound} onClick={()=>{store(key+'.sound',!sound);setSound(!sound);play('open',!sound)}}><Glyph name={sound?"sound":"mute"}/> {t('Sonido','Sound')}</button>
 <button aria-label={t('Cerrar','Close')} onClick={()=>modal.current.close()}>×</button></header>
 <div className="arena-stats"><span>{review?label:t('Pregunta','Question')} {Math.min(i+1,128)} / 128</span><b key={score.xp}>★ {score.xp.toLocaleString('en-US')} XP</b><span>🔥 {score.streak}</span></div>
 <div className="arena-track"><i style={{width:progress}}/></div>
 {warning&&<p>{warning}</p>}
 {q?<div key={i}>
 <section className="arena-question"><div className="prism" aria-hidden="true"/><strong>{t(...topics[q.category])}</strong>
 <h2 id="arena-heading" ref={heading} tabIndex={-1}>{translation?q.questionSpanish:q.question}</h2>
 {translation&&<p lang="en">{q.question}</p>}</section>
 {card.answer?<div className={'arena-answers'+(card.options.some(x=>x.length>58)?' tall':'')}>
 {card.options.map((x,n)=><button lang="en" key={x} disabled={!!result||hidden.includes(x)} className={hidden.includes(x)?'gone':result&&x===card.answer?'yes':result?.choice===x?'no':''} onClick={()=>answer(x)}><b>{result&&x===card.answer?'✓':result?.choice===x?'×':'ABCD'[n]}</b>{hidden.includes(x)?'—':x}</button>)}</div>:<p>{t('Faltan datos de tu localidad. Continúa sin penalización.','Local information unavailable. Continue without penalty.')}</p>}
 <div role="status" className={result?.hit?'arena-win':result?'arena-miss':''}>{result?result.hit?'★ '+t('¡Correcto!','Correct!')+' +'+result.delta+' XP '+({medal:t('🏅 Categoría dominada','🏅 Category mastered'),level:t('Nuevo nivel','Level up'),bonus:t('¡Racha!','Streak!')}[result.reward]||''):t('Para repasar · ','Review · ')+card.answer:card.answer?t('Selecciona tu respuesta','Choose your answer'):null}</div>
 {result&&resolved.acceptedAnswers.length>q.minimumAnswersRequired&&<details><summary>{t('Respuestas aceptadas','Accepted answers')}</summary>{resolved.acceptedAnswers.join(' / ')}</details>}
 {result||!card.answer?<button className="arena-next" autoFocus onClick={advance}>{t('Siguiente','Next')} →</button>:<div className="arena-tools">
 <button disabled={!!hidden.length} onClick={()=>{hide(fifty(card.options,card.answer));play('help')}}><Glyph name="shuffle"/>50:50</button>
 <button onClick={listen}><Glyph name="play"/>{t('Escuchar','Listen')}</button>
 <button aria-pressed={translation} onClick={()=>translate(!translation)}><Glyph name="globe"/>ES / EN</button>
 <button aria-pressed={hint} onClick={()=>setHint(!hint)}><Glyph name="bulb"/>{t('Pista','Hint')}</button></div>}
 {speechError&&<p>{t('Voz no disponible','Speech unavailable')}</p>}
 {hint&&!result&&<p>{q.minimumAnswersRequired>1?t('Busca un grupo de ','Find a group of ')+q.minimumAnswersRequired:t('Fíjate en la palabra clave en inglés — ','Focus on the English keyword — ')+q.question.replace(/[^a-zA-Z ]/g,'').split(' ').sort((a,b)=>b.length-a.length)[0]}</p>}
 </div>:<section className="arena-question"><h2 id="arena-heading">{score.mastered===128?t('🏆 ¡Dominaste las 128!','🏆 All 128 mastered!'):t('Ronda completada','Round complete')}</h2><p>{score.mastered}/128 · {pending.length} {t('pendientes','remaining')}</p>
 {review&&<button onClick={()=>{setReview(null);reset()}}>{t('Volver','Back')}</button>}
 {!review&&marks.length===128&&<button onClick={()=>{store(key,[]);setMarks([]);reset()}}>{t('Nueva ronda','New round')}</button>}</section>}
 <footer><span>{t('Nivel','Level')} {score.level} · 🏅 {score.medals.length}/5</span>
 {review&&q?<button onClick={()=>{setReview(null);reset()}}>{t('Volver','Back')}</button>:pending.length>0&&!result?<button onClick={()=>{setReview(pending);reset()}}><Glyph name="list"/>{label} ({pending.length})</button>:null}</footer>
 </dialog>,document.body)}</>
}
