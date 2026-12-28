import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import worker from '../dist-pages/_worker.js';

const site = 'https://vidgrab-byvlm.pages.dev';
const api = 'https://vidgrab-api-t9o7.onrender.com';
const config = readFileSync('dist-pages/js/config.js', 'utf8');
assert.equal(runInNewContext(config + '\nAPI + ":" + MEDIA_API', {location: new URL(site)}), '/api:/api');
assert.deepEqual(JSON.parse(readFileSync('dist-pages/_routes.json')).include, ['/api/*']);
const request = (path, options) => worker.fetch(new Request(site + '/api/' + path, options), {});
globalThis.fetch = async (url, init) => {
  assert.equal(new URL(url).origin, api);
  if (init.method === 'POST') assert.equal(init.headers.get('Origin'), site);
  return new Response(url, {headers: {'Content-Disposition': 'attachment'}});
};
for (const path of ['health', 'info?url=test', 'download?url=test&format=mp4']) {
  const response = await request(path);
  assert.equal(await response.text(), api + '/' + path);
  assert.equal(response.headers.get('Content-Disposition'), 'attachment');
}
assert.equal((await request('report/prepare', {method:'POST', headers:{Origin:site,'Content-Type':'application/json'}, body:'{}'})).status, 200);
assert.equal((await request('health', {headers:{Origin:'https://example.org'}})).status, 403);
assert.equal((await request('other')).status, 404);
assert.equal((await request('report/prepare')).status, 404);
console.log('Configuration et relais Cloudflare vérifiés.');

