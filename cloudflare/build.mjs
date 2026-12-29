import { cpSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const output = 'dist-pages';
// Un répertoire neuf évite de republier des fichiers supprimés.
mkdirSync(output);
cpSync('docs', output, { recursive: true });
for (const file of ['_worker.js', '_routes.json']) cpSync('cloudflare/' + file, output + '/' + file);
for (const file of readdirSync(output).filter(name => name.endsWith('.html'))) {
  const path = output + '/' + file;
  const html = readFileSync(path, 'utf8')
    .replaceAll('https://vidgrab-byvlm.vercel.app', 'https://vidgrab-byvlm.pages.dev')
    .replace(/<script\s+src="(?:js\/analytics-init\.js|\/_vercel\/insights\/script\.js)"\s+defer><\/script>/g, '')
    .replaceAll('src="js/config.js"', 'src="js/config.js?cf=1"');
  assert.doesNotMatch(html, /_vercel\/insights|js\/analytics-init\.js/);
  if (['index.html', 'signalement.html'].includes(file)) assert.ok(html.includes('js/config.js?cf=1'));
  writeFileSync(path, html);
}
// Conserver les autres réglages du frontend, et utiliser le relais de même origine.
const config = output + '/js/config.js';
const original = readFileSync(config, 'utf8');
const api = 'const PRODUCTION_API = "https://vidgrab-api-t9o7.onrender.com";';
assert.ok(original.includes(api), 'Vérifier la configuration API avant publication');
writeFileSync(config, original.replace(api, 'const PRODUCTION_API = "/api";'));

