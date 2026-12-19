import '../../../shared/design-system/email-trial-account.css';
import PlanArtwork from './PlanArtwork.jsx';
import GoogleSignInButton from './GoogleSignInButton.jsx';
import PasswordSignIn from './PasswordSignIn.jsx';
import {saveCheckoutIntent,readCheckoutIntent,clearCheckoutIntent,pendingGuestCheckout,resumeGuestCheckout} from "./checkoutIntent.mjs";
import {lastAccountEmail,rememberAccountEmail} from "./accountStorage.js";
import {PRO_PLAN} from "../shared/featureAccessConfig.js";
import {billingErrorMessage} from "./billingMessages.mjs";
import {useRef,useState} from 'react';
import {useEmailLinkDelivery} from '../../../shared/useEmailLinkDelivery.js';

const focus='focus-visible:outline-2! focus-visible:outline-offset-4! focus-visible:outline-blue-600!';
const button=`trial-glass-button min-h-12! disabled:opacity-50! ${focus}`;
export default function EmailTrialAccount({language='es',session,usage,billing={},webFreeAccess,webBillingEnabled,openCheckout,switchGuestCheckout,startEmailTrial,sendMagicLink,signOut,onContinue,modalRef,embedded,onClose,signInError=false}){
 const es=language==='es',t=(a,b)=>es?a:b;
 const billingReturn=new URLSearchParams(window.location.search).get('billing');
 const free=Boolean(webFreeAccess);
 const expired=!free&&usage?.access?.status==='trial_expired';
 const trialEnd=!free&&usage?.access?.trialEndsAt?new Date(usage.access.trialEndsAt):null;
 const [email,setEmail]=useState(session?.user?.email||lastAccountEmail()),[verify,setVerify]=useState(()=>Boolean(signInError)),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [selectedPlan,setSelectedPlan]=useState(()=>readCheckoutIntent(session?.user?.email||lastAccountEmail()));
 const signingIn=free||verify;
 const linkDelivery=useEmailLinkDelivery();
 const inFlight=useRef(false);
 const [openingCheckout,setOpeningCheckout]=useState(false);
 const [billingReference,setBillingReference]=useState('');
 const [switchOffer,setSwitchOffer]=useState(null),[checkoutMessage,setCheckoutMessage]=useState('');
 const captureReference=error=>setBillingReference(/^req_[a-zA-Z0-9]{4,80}$/.test(error?.reference||'')?error.reference:'');
 async function submit(event){
  event.preventDefault();if(inFlight.current)return;inFlight.current=true;setBusy(true);setMessage('');setBillingReference('');
  try{
   if(signingIn){const plan=free?null:readCheckoutIntent(email);if(plan)saveCheckoutIntent(plan,email);if(await linkDelivery.send(()=>sendMagicLink(email.trim())))setMessage(t('Enlace enviado. Revisa tu correo y spam; abre el mensaje más reciente. Puedes corregir la dirección o reenviarlo cuando termine la espera.','Link sent. Check your inbox and spam; open the latest message. You can edit the address or resend after the wait.'));}
   else{await startEmailTrial(email.trim());onContinue();}
  }catch(error){
   captureReference(error);
   if(error.code==='verification_required'){setVerify(true);setMessage(t('Para un correo ya registrado o al cambiar de dispositivo, usa el enlace seguro. Así protegemos tu cuenta y conservamos las fechas de tu prueba.','For a registered email or a different device, use the secure link to protect your account and preserve your trial dates.'));}
   else setMessage(t('No pudimos continuar. Comprueba el correo y vuelve a intentarlo.','Could not continue. Check your email and try again.'));
  }finally{inFlight.current=false;setBusy(false);}
 }
 async function subscribe(interval){
  if(inFlight.current)return;
  saveCheckoutIntent(interval,email);setSelectedPlan(interval);setVerify(false);setMessage('');setBillingReference('');setSwitchOffer(null);setCheckoutMessage('');
  inFlight.current=true;setBusy(true);setOpeningCheckout(true);
  try{await openCheckout(interval);}catch(error){
   captureReference(error);setCheckoutMessage(billingErrorMessage({code:error.name==='TimeoutError'?'checkout_timeout':error.code},language));
   const offer=error.switchOffer;
   if(!session&&error.code==='checkout_in_progress'&&offer&&/^cs_(?:test_|live_)?[a-zA-Z0-9]{8,200}$/.test(offer.checkoutId)&&['monthly','annual'].includes(offer.fromInterval)&&offer.toInterval===interval&&offer.fromInterval!==interval){setSwitchOffer(offer);setCheckoutMessage(t('Ya hay un intento de pago de otro plan. Puedes conservarlo o confirmar el cambio aquí abajo.','A checkout attempt for another plan already exists. You can keep it or confirm the change below.'));}
  }
  finally{inFlight.current=false;setBusy(false);setOpeningCheckout(false);}
 }
 async function confirmGuestSwitch(){
  if(inFlight.current||session||!switchOffer||!switchGuestCheckout)return;
  inFlight.current=true;setBusy(true);setOpeningCheckout(true);setCheckoutMessage('');setBillingReference('');
  try{await switchGuestCheckout(switchOffer);}
  catch(error){captureReference(error);setCheckoutMessage(billingErrorMessage({code:error.name==='TimeoutError'?'checkout_switch_timeout':error.code},language));}
  finally{inFlight.current=false;setBusy(false);setOpeningCheckout(false);}
 }
 const monthlyCents=(billing.introductoryOfferEnabled?billing.introductoryMonthlyPriceCents:billing.monthlyPriceCents)??PRO_PLAN.regularMonthlyPriceCents;
 const annualCents=billing.annualPriceCents??PRO_PLAN.annualPriceCents;
 const annualSavings=Math.floor((1-annualCents/(monthlyCents*12))*100);
 const switchLabel=interval=>interval==='annual'?t('Anual','Annual'):t('Mensual','Monthly');
 const switchCents=switchOffer?.toInterval==='annual'?(billing.annualPriceCents??PRO_PLAN.annualPriceCents):((billing.introductoryOfferEnabled?billing.introductoryMonthlyPriceCents:billing.monthlyPriceCents)??PRO_PLAN.regularMonthlyPriceCents);
 const switchPrice=new Intl.NumberFormat(es?'es-US':'en-US',{style:'currency',currency:'USD'}).format(Number(switchCents)/100);
 const content=<section ref={modalRef} role={embedded?'region':'dialog'} aria-modal={embedded?undefined:true} aria-labelledby="email-trial-title" className={`email-trial-account mx-auto! my-6! space-y-5! rounded-3xl! border! border-white/50! p-5!  shadow-sm! backdrop-blur-md! sm:p-8! ${embedded?'':'fixed! inset-x-4! top-8! z-50! max-h-[85dvh]! overflow-y-auto!'}`}>
  {!embedded&&<button type="button" className={`min-h-11! rounded-xl! bg-slate-100! px-4! text-slate-800! ${focus}`} onClick={onClose}>{t('Cerrar','Close')}</button>}
  <h1 id="email-trial-title" className="m-0! text-3xl! font-bold! ">{free?t('Estudio e IA gratis','Free study and AI'):verify?t('Verifica tu correo para continuar','Verify your email to continue'):expired?t('Tu prueba gratuita terminó','Your free trial has ended'):t('Tu cuenta de Immigra','Your Immigra account')}</h1>
  <p className="text-base! leading-relaxed! ">{free?t('El acceso web no vence. Verifica tu correo para practicar con IA. No necesitas tarjeta.','Web access does not expire. Verify your email to practice with AI. No card required.'):!webBillingEnabled?t('Entra para consultar tu acceso a entrevistas e IA. El estudio gratuito sigue disponible.','Sign in to check your interview and AI access. Free study remains available.'):verify?t('Usa el enlace seguro para entrar o administrar una cuenta existente. Si elegiste un plan, continuaremos después de entrar.','Use the secure link to sign in or manage an existing account. If you selected a plan, we will continue after sign-in.'):expired?t('El estudio gratuito sigue disponible. Elige una suscripción para continuar con entrevistas e IA.','Free study remains available. Choose a subscription to continue interviews and AI.'):t('Crea tu cuenta para acceder a siete días de entrevistas con IA.','Create your account for seven days of AI interview practice.')}</p>
  {openingCheckout&&<p role="status" className="rounded-xl! bg-blue-50! p-4! font-semibold! text-blue-950!">{t('Abriendo el pago seguro de Stripe…','Opening secure Stripe checkout…')}</p>}
  {pendingGuestCheckout()&&<button type="button" className={button} disabled={busy} onClick={()=>resumeGuestCheckout()}>{t('Ya inicié una compra · comprobar pago','I started a purchase · check payment')}</button>}
  {billingReturn==='success'&&<div role="status" className="rounded-2xl! bg-emerald-50! p-4! text-emerald-950!">{usage?.tier==='pro'?t('Tu suscripción está activa. Ya puedes continuar.','Your subscription is active. You can continue now.'):t('Estamos comprobando tu suscripción con Stripe. El acceso se activa cuando el servidor confirma el pago.','We are checking your subscription with Stripe. Access activates when the server confirms payment.')}</div>}
  {billingReturn==='cancelled'&&!free&&<p role="status" className="rounded-2xl! bg-blue-50! p-4! text-blue-950!">{t('Puedes retomar el pago eligiendo tu plan.','You can resume checkout by choosing your plan.')}</p>}
  <div className={`trial-content-grid ${webBillingEnabled&&usage?.tier!=='pro'?'trial-content-grid--plans':''}`}>
  <div className="trial-access-column">
  {!free&&!session&&<div className="trial-access-choices" role="group" aria-label={t('Acceso a tu cuenta','Account access')}>
   <button type="button" className="trial-glass-button" disabled={busy} aria-pressed={!signingIn} onClick={()=>setVerify(false)}>{t('Crear cuenta','Create account')}</button>
   <button type="button" className="trial-glass-button" disabled={busy} aria-pressed={signingIn} onClick={()=>setVerify(true)}>{t('Iniciar sesión','Sign in')}</button>
  </div>}
  <div className="account-access-panel">
  {session&&!verify&&!free?<div className="space-y-3! rounded-2xl! bg-emerald-50! p-5! text-emerald-950!">
   <strong>{session.user.email}</strong><p>{usage?.tier==='pro'?t('Tu suscripción está activa.','Your subscription is active.'):expired?t('Elige un plan para continuar con entrevistas e IA.','Choose a plan to continue interviews and AI.'):usage?.access?.status==='trial_active'?t(`Prueba activa · ${usage.access.remainingDays??7} días restantes.`,`Trial active · ${usage.access.remainingDays??7} days remaining.`):t('Consulta aquí el estado de tu prueba de siete días al registrarte.','Check the status of your seven-day trial here after registering.')}</p>
   {trialEnd&&Number.isFinite(trialEnd.getTime())&&<p>{t('Fin de tu prueba: ','Your trial ends: ')}<time dateTime={trialEnd.toISOString()}>{trialEnd.toLocaleString(es?'es-US':'en-US')}</time></p>}
   {!expired&&<button type="button" className={button} disabled={busy} onClick={onContinue}>{t('Continuar practicando','Continue practicing')}</button>}
  </div>:<form onSubmit={submit} className="space-y-3!" aria-busy={busy}>
   {!signingIn&&<><h2 className="text-xl! font-bold! ">{t('Prueba gratis durante 7 días','Try free for 7 days')}</h2><p className="text-sm! ">{t('Los 7 días comienzan al registrar tu correo. Sin tarjeta ni cobros automáticos.','Your seven days start when you register your email. No card or automatic charges.')}</p></>}
   {signingIn&&<p className="text-base! ">{free?t('Te enviaremos un enlace seguro para verificar tu correo.','We will email you a secure verification link.'):t('Para acceder a una cuenta existente, confirma tu identidad con el enlace seguro. Después de los siete días, las entrevistas y funciones de pago requieren una suscripción activa.','To access an existing account, verify your identity with a secure link. After seven days, interviews and paid features require an active subscription.')}</p>}
   <label htmlFor="email-trial-email" className="block! font-semibold!">{t('Correo electrónico','Email address')}</label>
   <input id="email-trial-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event=>setEmail(event.target.value)} disabled={busy} className={`min-h-12! w-full! rounded-xl! border! px-4! py-3! text-base!  ${focus}`}/>
   <button type="submit" disabled={busy||(signingIn&&linkDelivery.remaining>0)} className={`${button} w-full!`}>{busy?t('Un momento…','One moment…'):signingIn&&linkDelivery.remaining>0?t(`Reenviar en ${linkDelivery.remaining} s`,`Resend in ${linkDelivery.remaining}s`):signingIn?t('Enviar enlace seguro','Send secure link'):t('Comenzar gratis con mi correo','Start free with my email')}</button>
  </form>}
  {message&&<p role="status" className="rounded-xl! bg-blue-50! p-4! text-sm! leading-relaxed! text-blue-950!">{message}</p>}
  {signingIn&&['error','limited'].includes(linkDelivery.status)&&<p role="status">{linkDelivery.status==='limited'?t('Espera antes de pedir otro enlace. Revisa si ya llegó el correo más reciente.','Wait before requesting another link. Check whether the latest email has arrived.'):t('No pudimos enviar el enlace. Revisa el correo y la conexión y vuelve a intentarlo.','We could not send the link. Check your address and connection, then try again.')}</p>}
  {(free||!session||verify)&&<GoogleSignInButton language={language} disabled={busy} onBusyChange={setBusy}/>}
  {(free||!session||verify)&&<PasswordSignIn language={language} disabled={busy} onBusyChange={setBusy}/>}
  </div>
  {!free&&<details className="trial-access-help"><summary>{t('Sobre tu acceso y la prueba gratuita','About your access and free trial')}</summary>
  <p className="text-sm! leading-relaxed! ">{t('Este dispositivo recordará tu acceso para que no tengas que escribir el correo cada vez. Si cierras sesión, borras los datos del navegador o cambias de dispositivo, tendrás que entrar otra vez. Esto no reinicia la prueba gratuita.','This device remembers your access so you do not need to enter your email every time. Signing out, clearing browser data or switching devices requires signing in again. This does not restart your free trial.')}</p>
  </details>}
  {!session&&email&&email===lastAccountEmail()&&<button type="button" onClick={()=>{clearCheckoutIntent();rememberAccountEmail('');setEmail('');setVerify(false);setSelectedPlan(null);setMessage('');document.getElementById('email-trial-email')?.focus();}} className={`min-h-11! rounded-xl! trial-text-action bg-transparent! px-2!  underline! ${focus}`}>{t('Usar otra cuenta','Use another account')}</button>}
  {signInError&&<p role="alert" className="rounded-xl! bg-amber-50! p-4! text-amber-950!">{t('El enlace de acceso venció o no es válido. Solicita uno nuevo y abre únicamente el correo más reciente.','The sign-in link expired or is invalid. Request a new link and open only the latest email.')}</p>}
  {billingReference&&<p className="text-sm! ">{t('Referencia para soporte: ','Support reference: ')}<code>{billingReference}</code></p>}
  <p className="text-sm! leading-relaxed! ">{free?t(`El estudio sigue disponible sin cuenta ni límite. Con tu cuenta puedes usar hasta ${webFreeAccess.dailyActions} acciones de IA por día.`,`Study without an account or limit. Your account includes up to ${webFreeAccess.dailyActions} AI actions per day.`):t('Después de la prueba necesitas una suscripción activa para continuar con entrevistas e IA. El estudio gratuito sigue disponible. No hay cobros automáticos al registrar tu correo.','After the trial, an active subscription is needed to continue interviews and AI. Free study remains available. Entering your email never creates automatic charges.')}</p>

  </div>
  {!free&&webBillingEnabled&&usage?.tier!=='pro'&&<section className="trial-plans" aria-labelledby="trial-plans-title">
   <header className="trial-plans-heading">
    <span className="trial-plans-eyebrow"><span aria-hidden="true">ϟ</span> {t('PLANES DE ESTUDIO','STUDY PLANS')}</span>
    <h2 id="trial-plans-title">{t('Elige tu plan y prepara tu entrevista','Choose your plan and prepare for your interview')}<br/>{t('con ','with ')}<span>{t('tecnología de IA','AI technology')}</span></h2>
    <p>{t('Practica, aprende y responde con ','Practice, learn and answer with ')}<strong>{t('confianza.','confidence.')}</strong></p>
   </header>
   <div className={`trial-plan-options ${session?'trial-plan-options--member':''}`}>
   {!session&&<button type="button" className={`${button} trial-plan`} data-plan="free" disabled={busy} onClick={()=>{clearCheckoutIntent();setSelectedPlan(null);setVerify(false);setMessage('');setCheckoutMessage('');setSwitchOffer(null);document.getElementById('email-trial-email')?.focus();}}>
    <PlanArtwork kind="free"/>
    <span className="trial-plan-label">Free</span>
    <span className="trial-plan-tagline">{t('Comienza hoy sin costo','Start today at no cost')}</span>
    <span className="trial-plan-price">$0</span>
    <span className="trial-plan-features">
     <span>{t('Estudio gratuito','Free study')}</span>
     <span>{t('Prueba de 7 días de entrevistas e IA','7-day interview and AI trial')}</span>
     <span>{t('Desde que registras tu correo','Starts when you register your email')}</span>
     <span>{t('Sin tarjeta. Sin cobros automáticos','No card. No automatic charges')}</span>
    </span>
    <span className="trial-plan-action">{t('Crear cuenta gratis','Create free account')} <span aria-hidden="true">→</span></span>
   </button>}
   {[['monthly',monthlyCents,t('Mensual','Monthly')],['annual',annualCents,t('Anual','Annual')]].map(([interval,cents,label])=><button type="button" key={interval} className={`${button} trial-plan`} data-plan={interval} disabled={busy} aria-pressed={selectedPlan===interval} onClick={()=>subscribe(interval)}>
    {interval==='annual'&&<span className="trial-plan-ribbon"><span aria-hidden="true">♛</span>{t('PLAN','ANNUAL')}<br/>{t('ANUAL','PLAN')}</span>}
    <PlanArtwork kind={interval}/>
    <span className="trial-plan-label">{selectedPlan===interval&&<span aria-hidden="true">✓ </span>}{label}</span>
    <span className="trial-plan-tagline">{interval==='monthly'?t('Flexibilidad para tu estudio','Flexibility for your study'):t('Un año para prepararte','A year to prepare')}</span>
    <span className="trial-plan-saving">{interval==='annual'&&annualSavings>0?<span>{t(`Ahorra ${annualSavings}% frente al mensual`,`Save ${annualSavings}% vs. monthly`)}</span>:null}</span>
    <span className="trial-plan-price">{new Intl.NumberFormat(es?'es-US':'en-US',{style:'currency',currency:'USD'}).format(Number(cents)/100)}<span className="trial-plan-interval">{interval==='monthly'?t(' /mes',' /mo'):t(' /año',' /yr')}</span></span>
    <span className="trial-plan-features">
     <span>{t('Práctica con IA','Practice with AI')}</span>
     <span>{t('Acceso a entrevistas','Interview access')}</span>
     <span>{interval==='monthly'?t('Cobro mensual','Billed monthly'):t('Un cobro por el año completo','One payment for the full year')}</span>
     <span>{t('Pago seguro con Stripe','Secure payment with Stripe')}</span>
    </span>
    <span className="trial-plan-action" role={openingCheckout&&selectedPlan===interval?'status':undefined}>{openingCheckout&&selectedPlan===interval?t('Abriendo Stripe…','Opening Stripe…'):interval==='annual'?t('Elegir plan anual','Choose annual plan'):t('Elegir plan','Choose plan')} <span aria-hidden="true">→</span></span>
   </button>)}</div>
   <div className="trial-plan-assurances">
    <span><span aria-hidden="true">♢</span>{t('Pago seguro con Stripe','Secure payment with Stripe')}</span>
    <span><span aria-hidden="true">⟳</span>{t('Renovación automática','Automatic renewal')}</span>
    <span><span aria-hidden="true">▤</span>{t('Revisa las condiciones antes de pagar','Review terms before paying')}</span>
   </div>
   {checkoutMessage&&<p role="alert" className="rounded-xl! bg-blue-50! p-4! text-sm! text-blue-950!">{checkoutMessage}</p>}
   {switchOffer&&!session&&<section className="rounded-xl! border! p-4! space-y-3!" aria-labelledby="checkout-switch-title">
    <h3 id="checkout-switch-title">{t('Confirma el cambio de plan','Confirm the plan change')}</h3>
    <p>{t(`Cerrar el intento ${switchLabel(switchOffer.fromInterval)} sin completar y abrir ${switchLabel(switchOffer.toInterval)} por ${switchPrice}${switchOffer.toInterval==='annual'?' al año':' al mes'}.`,`Close the unfinished ${switchLabel(switchOffer.fromInterval)} checkout and open ${switchLabel(switchOffer.toInterval)} for ${switchPrice}${switchOffer.toInterval==='annual'?' per year':' per month'}.`)}</p>
    <p>{t('El plan se renueva automáticamente. Este cambio no cobra ni cancela una suscripción activa. Si el pago anterior ya se completó, no haremos el cambio.','The plan renews automatically. This change does not charge you or cancel an active subscription. If the previous payment is already complete, we will not make the change.')}</p>
    <button type="button" className={button} disabled={busy} onClick={confirmGuestSwitch}>{busy?t('Comprobando y abriendo Stripe…','Checking and opening Stripe…'):t(`Confirmar cambio a ${switchLabel(switchOffer.toInterval)}`,`Confirm change to ${switchLabel(switchOffer.toInterval)}`)}</button>
    <button type="button" className={button} disabled={busy} onClick={()=>setSwitchOffer(null)}>{t('No cambiar','Do not change')}</button>
   </section>}
   <p className="text-sm! ">{t('Renovación automática del plan contratado. Revisa el importe y las condiciones antes de confirmar el pago.','Your purchased plan renews automatically. Review the amount and terms before confirming payment.')}</p>
  </section>}



  </div>
  {session&&!signingIn&&<button type="button" className={`min-h-11! rounded-xl! trial-text-action bg-transparent! px-2! font-semibold!  underline! ${focus}`} onClick={()=>{if(session){clearCheckoutIntent();setSelectedPlan(null);}setVerify(true);}}>{session?t('Verificar correo para administrar mi cuenta','Verify email to manage my account'):t('Ya tengo cuenta · Iniciar sesión','I already have an account · Sign in')}</button>}
  {session&&<button type="button" className={`min-h-11! rounded-xl! trial-text-action bg-transparent! px-2!  underline! ${focus}`} disabled={busy} onClick={async()=>{setBusy(true);setMessage('');try{await signOut();}catch{setMessage(t('No pudimos cerrar la sesión. Revisa la conexión y vuelve a intentarlo.','Could not sign out. Check your connection and try again.'));}finally{setBusy(false);}}}>{t('Salir de este dispositivo','Sign out on this device')}</button>}
  <a href="#/settings" className="inline-flex! min-h-11! items-center! text-sm!  underline!">{t('Privacidad y documentos legales','Privacy and legal documents')}</a>
 </section>;
 return content;
}
