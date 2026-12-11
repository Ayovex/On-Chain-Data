// Inspect how a site's page gets and computes its data, to mirror a chart from it.
//
//   node tools/inspect-site.mjs <page url> [keyword ...]
//
// Downloads the page and every JavaScript file it loads (cached in tools/.cache), then lists:
//   - the site's own API paths (/api/...), and whether each answers without a login
//   - outside data hosts it calls (Hyperliquid, Hydromancer, DefiLlama, ...)
//   - Hyperliquid info request types it sends ({type: "..."})
// and, for each keyword (a chart title, a field name), the code around it, which shows the calculation.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const [page, ...keywords] = process.argv.slice(2);
if (!page) {
  console.log('Usage: node tools/inspect-site.mjs <page url> [keyword ...]');
  process.exit(1);
}
const cacheDir = new URL('./.cache/', import.meta.url);
await mkdir(cacheDir, { recursive: true });
const agent = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };

async function get(url) {
  const file = new URL(createHash('sha1').update(url).digest('hex').slice(0, 16) + '.txt', cacheDir);
  try { return await readFile(file, 'utf8'); } catch {}
  const response = await fetch(url, { headers: agent, redirect: 'follow' });
  const text = await response.text();
  if (response.ok) await writeFile(file, text);
  return text;
}

const html = await get(page);
const scripts = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+\.js[^"]*)"/g)].map(match => new URL(match[1], page).href))];
// Next.js pages also name chunks inside the HTML; pick those up too.
for (const match of html.matchAll(/(\/_next\/static\/chunks\/[A-Za-z0-9_.\-/]+\.js)/g)) scripts.push(new URL(match[1], page).href);
const sources = [['page', html]];
for (const src of [...new Set(scripts)]) sources.push([src, await get(src).catch(() => '')]);
const code = sources.map(([, text]) => text).join('\n');
console.log(`Page: ${page}\nScripts: ${sources.length - 1}, ${(code.length / 1e6).toFixed(1)} MB of code\n`);

const apiPaths = [...new Set([...code.matchAll(/["'`](\/api\/[A-Za-z0-9_\-/.]+)(?:\?[^"'`]*)?["'`]/g)].map(match => match[1]))].sort();
console.log(`Site API paths (${apiPaths.length}):`);
const origin = new URL(page).origin;
for (const path of apiPaths) {
  let status = '';
  try {
    const response = await fetch(origin + path, { headers: agent, redirect: 'follow', signal: AbortSignal.timeout(8_000) });
    const body = await response.text();
    status = response.ok ? `open (${response.headers.get('content-type')?.split(';')[0]})` : `HTTP ${response.status}${[401, 403].includes(response.status) ? ' · needs login' : ''}`;
  } catch (error) { status = error.name; }
  console.log(`  ${path}  →  ${status}`);
}

const hosts = [...new Set([...code.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})(\/[A-Za-z0-9_\-/.]*)?/gi)].map(match => match[1].toLowerCase()))]
  .filter(host => !/(w3\.org|reactjs|nextjs|google|gstatic|twitter|x\.com|github|fonts|schema\.org|mozilla)/.test(host)).sort();
console.log(`\nOutside hosts (${hosts.length}):\n  ${hosts.join('\n  ')}`);

const infoTypes = [...new Set([...code.matchAll(/type:\s*["']([a-zA-Z]+)["']/g)].map(match => match[1]))]
  .filter(type => /^[a-z][a-zA-Z]+$/.test(type) && type.length > 4).sort();
console.log(`\nRequest types sent as {type: ...} (Hyperliquid / Hydromancer info calls, among others):\n  ${infoTypes.join(', ')}`);

for (const keyword of keywords) {
  console.log(`\n=== "${keyword}" ===`);
  let shown = 0;
  for (const [name, text] of sources) {
    let index = -1;
    while ((index = text.indexOf(keyword, index + 1)) >= 0 && shown < 6) {
      console.log(`--- ${name.split('/').pop()} @${index}\n${text.slice(Math.max(0, index - 700), index + 900)}\n`);
      shown++;
      index += 900;
    }
  }
  if (!shown) console.log('  not found');
}
