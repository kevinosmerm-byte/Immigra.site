import {useState,useContext} from 'react';
import {AccountContext} from './accountContext.js';
import { SectionTitle } from '../../../shared/design-system/Components.jsx';
import { GlassCard, GlassIcon, GlassButton } from '../../../shared/design-system/Glass.jsx';
import { PremiumIcon } from '../../../shared/design-system/PremiumIcon.jsx';
import { citizenshipDownloadableResources } from './downloadableResources.js';
import '../../../shared/design-system/citizenship-downloads.css';

export default function DownloadableResources({language, onBack}) {
  const {webTrialAccess,session}=useContext(AccountContext)||{};
  const [error,setError]=useState(false),[busy,setBusy]=useState('');
  const download=async resource=>{
   setBusy(resource.id);setError(false);
   try{
    const response=await fetch('/api/account/downloads/'+resource.id,{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});
    if(!response.ok)throw Error('Download unavailable');
    const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');
    link.href=url;link.download=resource.filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
   }catch{setError(true);}finally{setBusy('');}
  };
  const locale = language === 'es' ? 'es' : 'en';
  const t = (es, en) => locale === 'es' ? es : en;
  return <section className="citizen-downloads" aria-labelledby="citizen-downloads-title">
    <GlassButton type="button" className="citizen-downloads-back" onClick={onBack}>
      <span aria-hidden="true">←</span> {t('Volver a Ciudadanía', 'Back to Citizenship')}
    </GlassButton>
    <SectionTitle eyebrow={t('CIUDADANÍA · RECURSOS', 'CITIZENSHIP · RESOURCES')}
      title={<span id="citizen-downloads-title">{t('Archivos descargables', 'Downloadable resources')}</span>}
      description={webTrialAccess?t('Materiales incluidos en tu acceso. Descarga, imprime y estudia a tu ritmo.','Materials included in your access. Download, print and study at your own pace.'):t('Materiales gratuitos para descargar, imprimir y estudiar a tu ritmo.', 'Free materials to download, print, and study at your own pace.')}/>
    <div className="citizen-downloads-grid">
      {citizenshipDownloadableResources.map(resource => (
        <GlassCard as="article" key={resource.id} className="citizen-download-card" aria-labelledby={'resource-title-' + resource.id}>
          <div className="citizen-download-card-heading">
            <span className="citizen-download-card-icon"><PremiumIcon name={resource.icon} library={resource.id === 'writing-workbook' ? 'fluent' : '3dicons'}/></span>
            <div>
              <span className="citizen-download-format">{resource.detail[locale]}</span>
              <h2 id={'resource-title-' + resource.id}>{resource.label[locale]}</h2>
            </div>
          </div>
          <p>{resource.description[locale]}</p>
          <small>{resource.source[locale]}</small>
          {webTrialAccess?<button type="button" disabled={Boolean(busy)} className="citizen-download-action" onClick={()=>download(resource)}><GlassIcon name="↓"/>{busy===resource.id?t('Descargando…','Downloading…'):t('Descargar PDF','Download PDF')}</button>:<a className="citizen-download-action" href={resource.file} download={resource.filename}
             aria-label={t('Descargar PDF: ', 'Download PDF: ') + resource.label[locale]}>
            <GlassIcon name="↓"/> {t('Descargar PDF', 'Download PDF')}
          </a>}
        </GlassCard>
      ))}
    </div>
    {error&&<p role="alert">{t("No se pudo descargar. Comprueba tu acceso e inténtalo nuevamente.","Download unavailable. Check your access and try again.")}</p>}
    <p className="citizen-downloads-note">{t('Si tu navegador abre el archivo en lugar de descargarlo, utiliza su opción de guardar o compartir.','If your browser opens the file instead of downloading it, use its save or share option.')}</p>
  </section>;
}
