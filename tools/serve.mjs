// The finished game on this Mac: node tools/serve.mjs [--open] [--port 5230] [--dir dist]
// Loopback only, no password, no internet. Same security headers as online (server/headers.ts). play.command starts this.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn, spawnSync } from 'node:child_process';
import { hashed, page, SECURITY } from '../server/headers.ts';
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; }, root = path.resolve(import.meta.dirname, '..'), dir = path.resolve(arg('--dir') ?? path.join(root, 'dist'));
// always the same port if it is free: the browser remembers the camera permission for exactly this address
const first = Number(arg('--port') ?? 5230);
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.webm': 'video/webm', '.mp4': 'video/mp4' };
const { 'Strict-Transport-Security': _, ...headers } = SECURITY; // there is no https on localhost
const mark = { ok: true, build: 'local', dir };

function answer(q, a) {
  const send = (status, body, more = {}) => { a.writeHead(status, { ...headers, 'Content-Type': type['.html'], 'Cache-Control': 'no-store', ...more }); a.end(q.method === 'HEAD' ? undefined : body); };
  // a foreign page can point its own name at this computer; it does not get in with it
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(q.headers.host ?? '')) return send(403, page('Not from here', 'Open the game as localhost.'));
  if (q.method !== 'GET' && q.method !== 'HEAD') return send(405, page('Not possible', 'This address only hands out files.'), { Allow: 'GET, HEAD' });
  let name; try { name = decodeURIComponent(new URL(q.url, 'http://localhost').pathname); } catch { return send(400, page('Not possible', 'This address is broken.')); }
  if (name === '/api/health') return send(200, JSON.stringify(mark), { 'Content-Type': type['.json'] });
  const file = path.join(dir, name.endsWith('/') ? `${name}index.html` : name), s = file.startsWith(dir + path.sep) && !name.includes('\0') ? fs.statSync(file, { throwIfNoEntry: false }) : null;
  if (!s?.isFile()) return send(404, page('Not found', 'There is nothing at this address.'));
  const tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`, h = { 'Content-Type': type[path.extname(file)] ?? 'application/octet-stream', ETag: tag, 'Cache-Control': hashed(name) ? 'private, max-age=31536000, immutable' : 'no-cache' };
  if (q.headers['if-none-match'] === tag) return send(304, undefined, h);
  a.writeHead(200, { ...headers, ...h, 'Content-Length': s.size }); if (q.method === 'HEAD') return a.end();
  fs.createReadStream(file).on('error', () => a.destroy()).pipe(a);
}

/** Chrome if it is there (tested best), else the usual browser. BOB_OPEN: another command, for tests. */
function open(url) {
  if (!process.argv.includes('--open')) return; if (process.env.BOB_OPEN) { spawn(process.env.BOB_OPEN, [url], { stdio: 'inherit' }); return; }
  if (spawnSync('open', ['-a', 'Google Chrome', url], { stdio: 'ignore' }).status !== 0) spawnSync('open', [url], { stdio: 'inherit' });
}
/** Is this very game already being served there? */
const ours = async (port) => { try { return (await (await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) })).json()).dir === dir; } catch { return false; } };
const listen = (host, port) => new Promise((ok) => { const s = http.createServer(answer); s.once('error', (e) => ok(e)); s.listen(port, host, () => ok(s)); });

if (!fs.existsSync(path.join(dir, 'index.html'))) { console.error('The game has not been built yet: npm run build'); process.exit(1); }
for (let port = first; ; port++) {
  if (port >= first + 20) { console.error(`No free port between ${first} and ${port - 1}.`); process.exit(1); }
  // "localhost" means both of these; a stranger on one of them would get the visitors of the other
  const s4 = await listen('127.0.0.1', port), s6 = s4 instanceof Error ? null : await listen('::1', port);
  const taken = s4 instanceof Error || s6?.code === 'EADDRINUSE', url = `http://localhost:${port}/`;
  if (!taken) { console.log(`\n  Bend or Break is running: ${url}\n  Close this window to stop it.\n`); open(url); break; }
  if (!(s4 instanceof Error)) s4.close();
  if (await ours(port)) { console.log(`Already running: ${url}`); open(url); break; }
}
