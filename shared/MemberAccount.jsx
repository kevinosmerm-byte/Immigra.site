import React,{useEffect,useRef,useState} from 'react';
import {useAccount} from '../modules/citizenship/src/accountContext.js';
import GoogleSignInButton from '../modules/citizenship/src/GoogleSignInButton.jsx';
import './design-system/member-account.css';
export function MemberAuth({language='es',modalRef,embedded,onClose}){
 const {webTrialAccess,webFreeAccess,signUpWithPassword,signInWithPassword,requestPasswordReset,sendMagicLink,session,signOut}=useAccount();
 const es=language==='es',t=(a,b)=>es?a:b;
 const [mode,setMode]=useState('create'),[email,setEmail]=useState(session?.user?.email||''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const running=useRef(false);
 async function submit(e){
  e.preventDefault();if(running.current)return;
  if(mode==='create'&&password!==confirm){setMessage(t('Las contraseñas no coinciden.','Passwords do not match.'));return;}
  running.current=true;setBusy(true);setMessage('');
  try{
   if(mode==='create'){await signUpWithPassword(email,password);setMessage(t('Revisa tu correo para confirmar la cuenta. Si ya tienes una, puedes ingresar o recuperar tu contraseña.','Check your email to confirm your account. If you already have one, sign in or reset your password.'));}
   if(mode==='login'){await signInWithPassword(email,password);setMessage(t('Verificando tu cuenta…','Verifying your account…'));}
   if(mode==='reset'){await requestPasswordReset(email);setMessage(t('Si existe una cuenta, recibirás un enlace para cambiar tu contraseña.','If an account exists, you will receive a password reset link.'));}
   if(mode==='link'){const {error}=await sendMagicLink(email.trim());if(error)throw error;setMessage(t('Busca el enlace seguro en tu correo.','Check your email for the secure link.'));}
  }catch{setMessage(t('No pudimos completar la solicitud. Verifica los datos o espera antes de intentar nuevamente.','We could not complete the request. Check your details or wait before retrying.'));}
  finally{setBusy(false);running.current=false;setPassword('');setConfirm('');}
 }
 const timed=Boolean(webTrialAccess);
 return <section ref={modalRef} role={embedded?'region':'dialog'} aria-modal={embedded?undefined:true} aria-labelledby="member-auth-title" className={'member-account member-auth'+(embedded?'':' member-auth-modal')}>
  {!embedded&&<button className="member-secondary" type="button" onClick={onClose}>{t('Cerrar','Close')}</button>}
  <div className="member-eyebrow">IMMIGRA · {t('MI CUENTA','MY ACCOUNT')}</div>
  <h1 id="member-auth-title">{timed?t('15 días para estudiar gratis','15 days to study for free'):t('Crea tu cuenta de IMMIGRA','Create your IMMIGRA account')}</h1>
  <p>{timed?t('Ciudadanía, asilo, residencia, juegos, PDF y práctica con IA. Verifica tu correo, elige un plan y registra tu tarjeta en Stripe. Para nuevos suscriptores elegibles, la primera facturación comienza después de los 15 días si no cancelas antes.','Citizenship, asylum, residency, games, PDFs and AI practice. Verify your email, choose a plan and register your card in Stripe. For eligible new subscribers, billing begins after 15 days unless you cancel before then.'):t('Guarda tu acceso y personaliza tu perfil. Verifica tu correo para practicar con IA.','Save your access and personalize your profile. Verify your email to practice with AI.')}</p>
  {timed&&<small>{t(`Pago seguro con Stripe: $3.99 al mes o $29.99 al año, más impuestos aplicables.`,`Secure Stripe payment: $3.99/month or $29.99/year, plus applicable taxes.`)}</small>}
  <div className="member-tabs" aria-label={t('Opciones de cuenta','Account options')}>{[['create',t('Crear cuenta','Create account')],['login',t('Iniciar sesión','Sign in')]].map(([id,label])=><button key={id} type="button" disabled={busy} aria-pressed={mode===id} onClick={()=>{setMode(id);setMessage('');setPassword('');setConfirm('');}}>{label}</button>)}</div>
  <form onSubmit={submit} aria-busy={busy}>
   <h2>{mode==='reset'?t('Recupera tu contraseña','Reset your password'):mode==='link'?t('Acceso por correo','Email sign-in'):mode==='create'?t('Tu cuenta personal','Your personal account'):t('Bienvenido de nuevo','Welcome back')}</h2>
   <label>{t('Correo electrónico (tu usuario)','Email address (your username)')}<input autoComplete="username" type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/></label>
   {['create','login'].includes(mode)&&<label>{t('Contraseña','Password')}<input type="password" autoComplete={mode==='create'?'new-password':'current-password'} minLength={mode==='create'?8:1} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></label>}
   {mode==='create'&&<label>{t('Confirma tu contraseña (mínimo 8 caracteres)','Confirm password (at least 8 characters)')}<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirm} onChange={e=>setConfirm(e.target.value)} disabled={busy}/></label>}
   <button type="submit" disabled={busy}>{busy?t('Un momento…','One moment…'):mode==='create'?t('Crear cuenta gratis','Create free account'):mode==='login'?t('Entrar','Sign in'):t('Enviar enlace seguro','Send secure link')}</button>
  </form>
  <div className="member-tabs"><button type="button" disabled={busy} onClick={()=>{setMode('reset');setMessage('');}}>{t('Olvidé mi contraseña','Forgot password')}</button><button type="button" disabled={busy} onClick={()=>{setMode('link');setMessage('');}}>{t('Entrar con enlace por correo','Sign in with email link')}</button></div>
  <GoogleSignInButton language={language} disabled={busy} onBusyChange={setBusy} accountGlass/>
  {session?.isEmailTrial&&<button type="button" className="member-secondary" onClick={()=>signOut().catch(()=>setMessage(t('No pudimos cerrar sesión.','Could not sign out.')))}>{t('Usar otra cuenta','Use another account')}</button>}
  {message&&<p role="status" className="member-status">{message}</p>}
  <p><a href={es?'/privacidad':'/privacy'}>{t('Privacidad','Privacy')}</a> · <a href={es?'/terminos':'/terms'}>{t('Términos de uso','Terms of use')}</a></p>
 </section>;
}
export function PasswordRecovery({language='es'}){
 const {completePasswordReset}=useAccount(),es=language==='es',t=(a,b)=>es?a:b;
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 return <section className="member-account"><h2>{t('Crea una contraseña nueva','Create a new password')}</h2><form onSubmit={async e=>{e.preventDefault();if(busy)return;if(password!==confirm){setMessage(t('Las contraseñas no coinciden.','Passwords do not match.'));return;}setBusy(true);try{await completePasswordReset(password);}catch{setMessage(t('No pudimos cambiar la contraseña. Solicita un enlace nuevo.','Could not change password. Request a new link.'));}finally{setPassword('');setConfirm('');setBusy(false);}}}><label>{t('Nueva contraseña','New password')}<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)}/></label><label>{t('Confirma la contraseña','Confirm password')}<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button disabled={busy}>{t('Guardar contraseña','Save password')}</button></form>{message&&<p role="status">{message}</p>}</section>;
}
async function resizedPhoto(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('Invalid file');
 const image=await createImageBitmap(file);
 try{const canvas=document.createElement('canvas');canvas.width=canvas.height=240;const side=Math.min(image.width,image.height);canvas.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,240,240);const photo=canvas.toDataURL('image/jpeg',.75);if(photo.length>87000)throw Error('Image too large');return photo;}finally{image.close();}
}
export function MemberProfile({language='es'}){
 const {session,requestPasswordReset}=useAccount();
 const es=language==='es',t=(a,b)=>es?a:b,token=session?.access_token;
 const [profile,setProfile]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[loadError,setLoadError]=useState(false),[note,setNote]=useState(''),[category,setCategory]=useState('suggestion'),[feedback,setFeedback]=useState(null),[feedbackMessage,setFeedbackMessage]=useState(''),[feedbackBusy,setFeedbackBusy]=useState(false);
 const reportId=useRef(null);
 const api=(path,options={})=>fetch(path,{...options,headers:{Authorization:'Bearer '+token,...options.headers},cache:'no-store',signal:AbortSignal.timeout(15000)});
 useEffect(()=>{let active=true;if(!token||session.isEmailTrial)return;api('/api/account/member-profile').then(async r=>{if(!r.ok)throw Error();const data=await r.json();if(active)setProfile(data);}).catch(()=>{if(active)setLoadError(true);});return()=>{active=false;};},[token,session?.user?.id,session?.isEmailTrial]);
 if(!token||session?.isEmailTrial)return <p><a href="#/account">{t('Inicia sesión para administrar tu perfil.','Sign in to manage your profile.')}</a></p>;
 async function save(e){e.preventDefault();if(busy)return;setBusy(true);setMessage('');try{const r=await api('/api/account/member-profile',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:profile.name,avatar:profile.avatar})});if(!r.ok)throw Error();const data=await r.json();setProfile(p=>({...p,...data}));setMessage(t('Perfil guardado.','Profile saved.'));}catch{setMessage(t('No pudimos guardar. Inténtalo otra vez.','Could not save. Try again.'));}finally{setBusy(false);}}
 async function submitFeedback(e){e.preventDefault();if(feedbackBusy)return;setFeedbackBusy(true);setFeedbackMessage('');try{reportId.current??=crypto.randomUUID();const r=await api('/api/ai-reports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reportId:reportId.current,category,module:'general',locale:es?'es':'en',note,includeResponse:false,responseExcerpt:''})});if(!r.ok)throw Error();setFeedbackMessage(t('Recibimos tu mensaje. ¡Gracias!','Your message was received. Thank you!'));setNote('');reportId.current=null;}catch{setFeedbackMessage(t('No se pudo enviar. Conservamos tu texto para reintentar.','Could not send. Your text remains here to retry.'));}finally{setFeedbackBusy(false);}}
 return <section className="member-account member-profile" aria-labelledby="member-profile-title">
  <div className="member-profile-details">
  <h2 id="member-profile-title">{t('Mi perfil','My profile')}</h2>
  <p>{session.user.email}</p>
  {loadError?<p role="alert">{t('No pudimos cargar tu perfil.','Could not load your profile.')}</p>:!profile?<p role="status">{t('Cargando perfil…','Loading profile…')}</p>:<form className="member-profile-form" onSubmit={save}>
   <div className="member-avatar">{profile.avatar?<img src={profile.avatar} alt={t('Tu foto de perfil','Your profile photo')}/>:<span aria-hidden="true">{(profile.name||session.user.email||'?')[0].toUpperCase()}</span>}</div>
   <div className="member-profile-fields">
   <label>{t('Nombre visible','Display name')}<input maxLength={60} value={profile.name} onChange={e=>setProfile(p=>({...p,name:e.target.value}))} disabled={busy}/></label>
   <label>{t('Foto de perfil (JPG, PNG o WebP)','Profile photo (JPG, PNG or WebP)')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setBusy(true);setMessage('');try{const avatar=await resizedPhoto(file);setProfile(p=>({...p,avatar}));}catch{setMessage(t('No pudimos cargar esa imagen. Elige otra de hasta 10 MB.','Could not load that image. Choose another up to 10 MB.'));}finally{setBusy(false);}}}/></label>
   </div>
   <div className="member-profile-actions">
   {profile.avatar&&<button className="member-secondary" type="button" disabled={busy} onClick={()=>setProfile(p=>({...p,avatar:''}))}>{t('Quitar foto','Remove photo')}</button>}
   <button type="submit" disabled={busy}>{t('Guardar perfil','Save profile')}</button>
   </div>
  </form>}
  <button type="button" className="member-secondary" disabled={busy} onClick={async()=>{setBusy(true);try{await requestPasswordReset(session.user.email);setMessage(t('Revisa tu correo para establecer o cambiar tu contraseña.','Check your email to set or change your password.'));}catch{setMessage(t('No pudimos enviar el enlace.','Could not send the link.'));}finally{setBusy(false);}}}>{t('Cambiar contraseña','Change password')}</button>
  {message&&<p role="status" className="member-status">{message}</p>}
  </div>
  <hr className="member-profile-divider"/>
  <div className="member-profile-feedback">
  <h2>{t('Sugerencias y comentarios','Suggestions and comments')}</h2>
  <p>{t('Tu mensaje llegará de forma privada al administrador. No se publica y se elimina periódicamente después de 30 días. Evita incluir información migratoria o personal.','Your message is sent privately to the administrator. It is not published and is periodically deleted after 30 days. Avoid including immigration or personal information.')}</p>
  <form onSubmit={submitFeedback}><label>{t('Tipo de mensaje','Message type')}<select value={category} onChange={e=>{setCategory(e.target.value);reportId.current=null;}}><option value="suggestion">{t('Sugerencia','Suggestion')}</option><option value="comment">{t('Comentario','Comment')}</option></select></label><label>{t('Tu mensaje','Your message')}<textarea required maxLength={1000} rows={4} value={note} onChange={e=>{setNote(e.target.value);reportId.current=null;}} disabled={feedbackBusy}/></label><button disabled={feedbackBusy||!note.trim()}>{feedbackBusy?t('Enviando…','Sending…'):t('Enviar mensaje','Send message')}</button></form>
  {feedbackMessage&&<p role="status" className="member-status">{feedbackMessage}</p>}
  </div>
  {profile?.feedbackOwner&&<div className="member-profile-inbox"><hr/><h2>{t('Bandeja privada de IMMIGRA','IMMIGRA private inbox')}</h2><button type="button" onClick={async()=>{try{const r=await api('/api/account/member-feedback');if(!r.ok)throw Error();setFeedback((await r.json()).items);}catch{setFeedbackMessage(t('No pudimos cargar los mensajes.','Could not load messages.'));}}}>{t('Actualizar mensajes','Refresh messages')}</button>{feedback&&(!feedback.length?<p>{t('No hay mensajes recientes.','No recent messages.')}</p>:<ul className="member-feedback-list">{feedback.map(item=><li key={item.reportId}><strong>{item.category==='suggestion'?t('Sugerencia','Suggestion'):t('Comentario','Comment')}</strong><time>{new Date(item.createdAt).toLocaleString(es?'es-US':'en-US')}</time><p>{item.note}</p></li>)}</ul>)}</div>}
 </section>;
}

export function TrialPlanPicker({language='es',usage,billing,openCheckout,onError}){
 const es=language==='es',t=(a,b)=>es?a:b;
 const [interval,setInterval]=useState('monthly'),[accepted,setAccepted]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const offer=usage?.checkoutOffer,eligible=offer?.kind==='trial'||offer?.kind==='transition_trial';
 const days=offer?.days??15,monthly=Number(billing.monthlyPriceCents||399)/100,yearly=Number(billing.annualPriceCents||2999)/100;
 const amount=(interval==='monthly'?monthly:yearly).toFixed(2);
 const when=offer?.kind==='transition_trial'?new Date(offer.endAt).toLocaleString(es?'es-US':'en-US'):null;
 return <section className="member-account" aria-labelledby="member-plan-title">
  <div className="member-eyebrow">IMMIGRA PRO</div><h2 id="member-plan-title">{eligible?t(`${days} días de acceso gratuito`,`${days} days of free access`):t('Elige tu suscripción','Choose your subscription')}</h2>
  <p>{t('Todos los módulos, juegos, PDF y práctica con IA.','All modules, games, PDFs and AI practice.')}</p>
  <div className="member-plan-grid" role="group" aria-label={t('Plan de suscripción','Subscription plan')}>
   {['monthly','annual'].map(id=><button key={id} type="button" disabled={busy} aria-pressed={interval===id} onClick={()=>{setInterval(id);setAccepted(false);}}><span>{id==='monthly'?t('Mensual','Monthly'):t('Anual','Annual')}</span><strong>${(id==='monthly'?monthly:yearly).toFixed(2)}</strong><small>{id==='monthly'?t('/ mes + impuestos','/ month + tax'):t('/ año + impuestos','/ year + tax')}</small>{id==='annual'&&<small>{t('Ahorra','Save')} {Math.floor((1-yearly/(monthly*12))*100)}%</small>}</button>)}
  </div>
  {offer?.kind==='wait'?<p role="status">{t('Tu acceso gratuito sigue activo hasta:', 'Your free access remains active until:')} {new Date(offer.endAt).toLocaleString(es?'es-US':'en-US')}. {t('Puedes contratar al finalizar.','You can subscribe when it ends.')}</p>:!offer?<p role="status">{t('Comprobando elegibilidad para la prueba…','Checking trial eligibility…')}</p>:<>
   <div className="member-status">{eligible?t('Hoy: $0 por la suscripción.','Today: $0 subscription charge.'):t(`Hoy: $${amount} más impuestos aplicables.`,`Today: $${amount} plus applicable taxes.`)} {eligible?(when?t(`Primer cobro el ${when}.`,`First charge on ${when}.`):t('Primer cobro después de 15 días.','First charge after 15 days.')):''} {t('Stripe mostrará el importe final antes de confirmar.','Stripe will show the final amount before confirmation.')}</div>
   <label className="member-consent"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)} disabled={busy}/><span>{t(`Acepto la suscripción de $${amount} ${interval==='monthly'?'al mes':'al año'} más impuestos aplicables, con renovación automática ${eligible?'al terminar la prueba gratuita':'desde hoy'}, hasta que la cancele. Puedo cancelar desde Mi cuenta antes del próximo cobro.`,`I agree to a $${amount} ${interval==='monthly'?'monthly':'annual'} subscription plus applicable taxes, renewing automatically ${eligible?'after the free trial':'starting today'} until canceled. I can cancel in My account before the next charge.`)} <a href={es?'/terminos':'/terms'} target="_blank" rel="noopener">{t('Términos','Terms')}</a>.</span></label>
   <button disabled={!accepted||busy||!billing.enabled} onClick={async()=>{setBusy(true);setMessage('');try{await openCheckout(interval,billing.pricingVersion,offer);}catch(error){onError?.(error);setMessage(t('No pudimos abrir Stripe. Reinténtalo o revisa si ya tienes un pago pendiente.','Could not open Stripe. Retry or check whether you already have a pending checkout.'));}finally{setBusy(false);}}}>{busy?t('Abriendo Stripe…','Opening Stripe…'):eligible?t('Iniciar prueba con Stripe','Start trial with Stripe'):t('Continuar a Stripe','Continue to Stripe')}</button>
  </>}
  {!billing.enabled&&<p role="status">{t('Los pagos todavía no están disponibles.','Payments are not available yet.')}</p>}
  {message&&<p role="alert">{message}</p>}
 </section>;
}
