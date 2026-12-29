import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { citizenshipDownloadableResources } from '../modules/citizenship/src/downloadableResources.js';
import { appRouteHash, readAppRoute } from '../modules/citizenship/routes.mjs';

const digest = data => createHash('sha256').update(data).digest('hex');
test('downloads route remains within citizenship and can reload', () => {
  assert.equal(appRouteHash('downloads'), '#/citizenship/downloads');
  assert.equal(readAppRoute('#/citizenship/downloads').screen, 'downloads');
  const local = citizenshipDownloadableResources.map(x => x.id);
  assert.deepEqual(local, ['writing-workbook', 'official-civics-guide']);
});

test('each listed PDF is bundled identically in standalone and unified public paths', async () => {
  for (const resource of citizenshipDownloadableResources) {
    const modulePdf = await readFile(new URL('../modules/citizenship/public' + resource.file, import.meta.url));
    const webPdf = await readFile(new URL('../public/modules/citizenship' + resource.file, import.meta.url));
    assert.equal(modulePdf.subarray(0,5).toString(), '%PDF-');
    assert.equal(digest(modulePdf), digest(webPdf));
    assert.match(resource.filename, /\.pdf$/);
    if (resource.id === 'writing-workbook') assert.equal((webPdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 36);
  }
});

const require = createRequire(import.meta.url);
const output = await build({
  stdin: {
    contents: "export {default} from './modules/citizenship/src/DownloadableResources.jsx'",
    resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'jsx',
  },
  bundle: true, write: false, jsx: 'automatic', platform: 'node', format: 'cjs',
  external: ['react','react-dom','react/jsx-runtime'], loader: {'.css':'empty'},
});
const module = {exports:{}};
new Function('require','module','exports',output.outputFiles[0].text)(require,module,module.exports);
const Downloads = module.exports.default;
test('bilingual resource screen exposes native downloadable links with filenames and accessible return', () => {
  for (const language of ['es','en']) {
    const html = renderToStaticMarkup(React.createElement(Downloads, {language,onBack:()=>{}}));
    assert.match(html, language === 'es' ? /Archivos descargables/ : /Downloadable resources/);
    assert.match(html, language === 'es' ? /Volver a Ciudadanía/ : /Back to Citizenship/);
    assert.match(html, language === 'es' ? /Cuaderno de caligrafía/ : /Handwriting workbook/);
    assert.match(html, language === 'es' ? /36 páginas/ : /36 pages/);
    assert.equal((html.match(/ download="/g) || []).length,2);
    for (const resource of citizenshipDownloadableResources) {
      assert.ok(html.includes('href="' + resource.file + '"'));
      assert.ok(html.includes('download="' + resource.filename + '"'));
    }
    assert.match(html,/aria-labelledby="citizen-downloads-title"/);
  }
});

test('citizenship overview has a direct card and download screen is not behind an AI gate', async () => {
  const home = await readFile(new URL('../modules/citizenship/PlatformHome.jsx',import.meta.url),'utf8');
  const app = await readFile(new URL('../modules/citizenship/src/App.jsx',import.meta.url),'utf8');
  assert.match(home,/\['downloads',t\('Archivos descargables','Downloadable resources'\).*onNavigate\('downloads'\)/);
  assert.match(app,/if \(screen === "downloads"\) return <DownloadableResources language=\{language\} onBack=\{\(\) => goBack\("home"\)\}/);
});
