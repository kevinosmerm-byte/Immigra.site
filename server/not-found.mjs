const copy = {
 es: { title:'No encontramos esa página', message:'El enlace puede haber cambiado. Vuelve al inicio o elige qué quieres practicar.', home:'Volver al inicio', help:'Soporte', nav:'Herramientas de preparación', links:[['/ciudadania','Ciudadanía'],['/asilo','Asilo'],['/residencia','Residencia']] },
 en: { title:'We couldn’t find that page', message:'The link may have changed. Go back home or choose what you want to practice.', home:'Back to home', help:'Support', nav:'Preparation tools', links:[['/en/citizenship','Citizenship'],['/en/asylum','Asylum'],['/en/residency','Residency']] },
};

export function sendNotFound(req,res,pathname='') {
 const htmlRequest = ['GET','HEAD'].includes(req.method)
  && /(?:^|,)\s*text\/html(?:\s*[;,]|\s*$)/i.test(req.headers.accept||'')
  && !/^\/(?:api|assets|images|media|social|icons|modules)(?:\/|$)/.test(pathname)
  && !/\.[a-z\d]+\/?$/i.test(pathname);
 const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex','Vary':'Accept'};
 if(!htmlRequest){
  res.writeHead(404,{...headers,'Content-Type':'text/plain; charset=utf-8'});
  return res.end(req.method==='HEAD'?undefined:'Not found');
 }
 const lang=/^\/en(?:\/|$)/.test(pathname)?'en':'es';
 const {title,message,home,help,nav,links}=copy[lang];
 // Use only fixed copy and links; never interpolate the failed URL.
 const body=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | IMMIGRA.site</title><link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/not-found.css"></head><body><main><p class="brand">IMMIGRA.site · 404</p><h1>${title}</h1><p>${message}</p><a class="primary" href="/?lang=${lang}">${home}</a><nav aria-label="${nav}">${links.map(([href,label])=>`<a href="${href}">${label}</a>`).join('')}<a href="/${lang==='es'?'soporte':'support'}">${help}</a></nav></main></body></html>`;
 res.writeHead(404,{...headers,'Content-Type':'text/html; charset=utf-8','Content-Language':lang,'Content-Length':Buffer.byteLength(body)});
 return res.end(req.method==='HEAD'?undefined:body);
}
