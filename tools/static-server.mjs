// Statický server nad dist/ pro bránu (gate.mjs, gate-quick.mjs). Astro 7 nepustí druhý `astro preview`
// pro stejný projekt (lock), brána proto běží na vlastním serveru nezávisle na preview vývojáře.
// BASE_PATH se odřízne, adresář → index.html, chybějící soubor → 404 (dist/404.html, je-li); textové typy gzip.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
};

/** spustí server nad dist na portu (nebo dalším volném); vrátí { base, close } */
const COMPRESS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.xml', '.txt', '.webmanifest']);

export async function serveDist(dist, port = 4400) {
  const basePath = (process.env.BASE_PATH || '/').replace(/\/?$/, '/');
  const gz = new Map();
  const server = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.startsWith(basePath)) p = '/' + p.slice(basePath.length);
    let f = normalize(join(dist, p));
    if (!f.startsWith(normalize(dist))) { res.writeHead(403); res.end(); return; }
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!existsSync(f)) {
      const nf = join(dist, '404.html');
      res.writeHead(404, { 'content-type': TYPES['.html'] });
      res.end(existsSync(nf) ? readFileSync(nf) : 'Not found');
      return;
    }
    const ext = extname(f).toLowerCase();
    const type = TYPES[ext] ?? 'application/octet-stream';
    // gzip textových typů jako hosting (GitHub Pages): bez komprese by váhy a Lighthouse vycházely hůř než naostro
    if (COMPRESS.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      let body = gz.get(f);
      if (!body) { body = gzipSync(readFileSync(f), { level: 9 }); gz.set(f, body); }
      res.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip', vary: 'accept-encoding' });
      res.end(body);
      return;
    }
    res.writeHead(200, { 'content-type': type });
    res.end(readFileSync(f));
  });
  const listen = (p) => new Promise((ok, ko) => { server.once('error', ko); server.listen(p, () => ok(p)); });
  let used = port;
  for (;;) {
    try { await listen(used); break; } catch (e) { if (e.code !== 'EADDRINUSE') throw e; used++; }
  }
  return { base: `http://localhost:${used}${basePath === '/' ? '' : basePath.replace(/\/$/, '')}`, close: () => server.close() };
}
