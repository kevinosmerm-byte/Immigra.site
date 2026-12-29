import React,{useEffect,useState} from 'react';
import {useAccount} from '../modules/citizenship/src/accountContext.js';
import {isVerifiedPracticeAccess} from '../modules/citizenship/shared/trialPolicy.js';
const studyRoutes=new Set(['citizenship','asylum','residency','preparation','first-practice']);
export default function StudyAccessGate({page,lang,children}){
 const {webTrialAccess,session,usage,refreshUsage}=useAccount();
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{if(!webTrialAccess||!session)return;const tick=()=>setNow(Date.now());const timer=setInterval(tick,1000*15);window.addEventListener('focus',tick);return()=>{clearInterval(timer);window.removeEventListener('focus',tick);};},[webTrialAccess,session?.user?.id]);
 if(!webTrialAccess||!studyRoutes.has(page))return children;
 const es=lang==='es',t=(a,b)=>es?a:b,access=usage?.access,deadline=Date.parse(access?.accessEndsAt);
 const active=session&&!session.isEmailTrial&&webTrialAccess.ready&&isVerifiedPracticeAccess(access)&&(!Number.isFinite(deadline)||deadline>now);
 if(active)return children;
 const signedIn=session&&!session.isEmailTrial;
 return <section className="member-account" aria-labelledby="study-gate-title"><div className="member-eyebrow">IMMIGRA · {t('ACCESO DE ESTUDIO','STUDY ACCESS')}</div>
 <h1 id="study-gate-title">{!signedIn?t('Comienza tus 15 días gratis','Start your 15-day free trial'):!access?t('Comprobamos tu acceso','Checking your access'):access.status==='trial_expired'?t('Tu prueba gratuita terminó','Your free trial ended'):t('Activa tu acceso de estudio','Activate your study access')}</h1>
 <p>{!signedIn?t('Crea tu cuenta, verifica tu correo y elige un plan en Stripe.','Create your account, verify your email and choose a plan in Stripe.'):t('Visita tu cuenta para elegir un plan o comprobar tu suscripción.','Go to your account to choose a plan or check your subscription.')}</p>
 <p>{t('Incluye ciudadanía, asilo, residencia, juegos, archivos descargables y práctica con IA. El plan mensual cuesta $3.99 y el anual $29.99, más impuestos aplicables. Para nuevos suscriptores, el primer cobro será al terminar los 15 días gratuitos si no cancelan antes.','Includes citizenship, asylum, residency, games, downloads and AI practice. Monthly $3.99 or annual $29.99 plus applicable taxes. For new subscribers, the first charge is after the 15-day free trial unless canceled beforehand.')}</p>
 <a className="member-primary" href="#/account">{signedIn?t('Mi cuenta y planes','My account and plans'):t('Crear cuenta o iniciar sesión','Create an account or sign in')}</a>
 {signedIn&&<button className="member-secondary" type="button" onClick={()=>{setNow(Date.now());refreshUsage();}}>{t('Comprobar acceso','Check access')}</button>}
 <a href="#/">{t('Volver al inicio','Back to home')}</a></section>;
}
