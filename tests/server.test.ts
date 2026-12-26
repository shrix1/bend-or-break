/** The door of the online version (server/worker.ts), and the small server for this Mac (tools/serve.mjs). */
import { afterEach, beforeEach, mock, test } from 'node:test'; import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
import worker, { type Env } from '../server/worker.ts'; import { keep } from '../server/headers.ts';

const PASSWORD = 'steel: 100 % ünbent', HOUR = 3600_000, FILES: Record<string, string> = { '/': 'text/html', '/main-4XK2PQ7A.js': 'text/javascript', '/part-ABCDEFGH.css': 'text/css', '/track/vision_wasm_module_internal.wasm': 'application/wasm', '/fonts/anybody.woff2': 'font/woff2' };
let asked: string[] = [], ip = 0;
const env = (more: Partial<Env> = {}): Env => ({ PASSWORD, BUILD: 'mark-7', ASSETS: { async fetch(r) {
  const p = new URL(r.url).pathname; asked.push(p); if (p === '/index.html') return new Response(null, { status: 307, headers: { Location: '/' } });
  if (!FILES[p]) return new Response('nothing', { status: 404 }); if (r.headers.get('If-None-Match') === '"e"') return new Response(null, { status: 304, headers: { ETag: '"e"' } });
  return new Response(r.method === 'HEAD' ? null : `file ${p}`, { headers: { 'Content-Type': FILES[p], ETag: '"e"', 'Cache-Control': 'public, max-age=0' } });
} }, ...more });
const basic = (password: string, name = 'play') => `Basic ${Buffer.from(`${name}:${password}`, 'utf8').toString('base64')}`;
type Ask = { auth?: string; cookie?: string; method?: string; ip?: string; env?: Env; headers?: Record<string, string>; origin?: string };
/** every call comes from its own address unless it says otherwise */
const get = (p: string, o: Ask = {}) => worker.fetch(new Request((o.origin ?? 'https://bend.shrix1.com') + p, { method: o.method ?? 'GET', headers: { 'CF-Connecting-IP': o.ip ?? `10.0.${ip >> 8}.${ip++ & 255}`, ...(o.auth !== undefined ? { Authorization: o.auth } : {}), ...(o.cookie ? { Cookie: o.cookie } : {}), ...o.headers } }), o.env ?? env());
const cookieOf = (r: Response) => (r.headers.get('Set-Cookie') ?? '').split(';')[0];
const login = async (e?: Env) => { const c = cookieOf(await get('/', { auth: basic(e?.PASSWORD ?? PASSWORD), env: e })); assert.match(c, /^__Host-bob=\d{10}\.[0-9a-f]{64}$/); return c; };
function guarded(r: Response) {
  const h = (n: string) => r.headers.get(n) ?? '';
  assert.equal(h('Content-Security-Policy'), "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  assert.match(h('Permissions-Policy'), /(^|, )camera=\(self\)/); for (const f of ['microphone', 'geolocation', 'usb', 'display-capture', 'payment']) assert.ok(h('Permissions-Policy').includes(`${f}=()`), f);
  assert.equal(h('X-Content-Type-Options'), 'nosniff'); assert.equal(h('Referrer-Policy'), 'no-referrer'); assert.equal(h('X-Robots-Tag'), 'noindex'); assert.match(h('Strict-Transport-Security'), /^max-age=\d{8,}/);
}
async function closed(r: Response, status = 401) { assert.equal(r.status, status); guarded(r); assert.equal(r.headers.get('Set-Cookie'), null); assert.equal(r.headers.get('Cache-Control'), 'no-store'); const t = await r.text(); assert.ok(!t.includes(PASSWORD) && !t.includes('file /')); assert.deepEqual(asked, [], 'no file may be touched'); }

beforeEach(() => { asked = []; mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 26) }); });
afterEach(() => mock.timers.reset());

test('without a password nothing comes out', async () => {
  for (const p of ['/', '/index.html', '/main-4XK2PQ7A.js', '/track/vision_wasm_module_internal.wasm', '/api/health', '/nothing', '/?x', '//', '/%2e%2e/main-4XK2PQ7A.js']) { const r = await get(p); assert.match(r.headers.get('WWW-Authenticate') ?? '', /^Basic realm=/); await closed(r); }
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) await closed(await get('/', { method }));
});
test('wrong and malformed passwords', async () => {
  const b = (s: string) => `Basic ${Buffer.from(s, 'latin1').toString('base64')}`;
  for (const auth of [basic(''), basic('wrong'), basic(PASSWORD + 'x'), basic(PASSWORD.slice(0, -1)), basic(PASSWORD.toUpperCase()), basic(PASSWORD + '\0'), basic('x'.repeat(2000)), basic('y'.repeat(9000)), b('no colon'), '', 'Basic', 'Basic ', 'Basic !!!!', 'Basic a', 'Basic YQ==YQ==', `Bearer ${PASSWORD}`, `${basic(PASSWORD)} x`, basic(PASSWORD).replace('Basic ', '')]) await closed(await get('/', { auth }));
});
test('the right password opens, whatever the user name, and brings a cookie', async () => {
  for (const auth of [basic(PASSWORD), basic(PASSWORD, ''), basic(PASSWORD, 'Ann'), basic(PASSWORD).replace('Basic', 'bAsIc')]) {
    const r = await get('/', { auth }); assert.equal(r.status, 200); guarded(r); assert.equal(await r.text(), 'file /'); const c = r.headers.get('Set-Cookie') ?? '';
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=2592000']) assert.ok(c.includes(`; ${part}`), part); assert.ok(!c.includes('Domain') && !c.includes(PASSWORD));
  }
});
test('the cookie opens without the password, also for files loaded by workers', async () => {
  const cookie = await login(); for (const p of Object.keys(FILES)) { const r = await get(p, { cookie: `a=b; ${cookie}; c=d` }); assert.equal(r.status, 200, p); guarded(r); assert.equal(r.headers.get('Set-Cookie'), null); }
  // the cookie counts even if a browser sends an old password beside it
  assert.equal((await get('/', { cookie, auth: basic('old') })).status, 200);
});
test('a changed or invented cookie is refused', async () => {
  const cookie = await login(), [end, mac] = cookie.slice('__Host-bob='.length).split('.'); asked = [];
  const last = mac.at(-1) === '0' ? '1' : '0', bad = [`${Number(end) + 1}.${mac}`, `${end}.${mac.slice(0, -1)}${last}`, `${end}.${mac.slice(0, -2)}`, `${end}.${'0'.repeat(64)}`, `${end}.`, end, `9999999999.${mac}`, `${end}.${mac}.x`, `x${end}.${mac}`, ''];
  for (const c of bad) await closed(await get('/', { cookie: `__Host-bob=${c}` })); await closed(await get('/', { cookie: `bob=${end}.${mac}` }));
});
test('the cookie ends after 30 days', async () => {
  const cookie = await login(); mock.timers.tick(30 * 24 * HOUR - 2000); assert.equal((await get('/', { cookie })).status, 200); asked = []; mock.timers.tick(2000); await closed(await get('/', { cookie }));
});
test('a new password makes old cookies and the old password worthless', async () => {
  const cookie = await login(), other = env({ PASSWORD: 'another one' }); asked = [];
  await closed(await get('/', { cookie, env: other })); await closed(await get('/', { auth: basic(PASSWORD), env: other }));
  assert.equal((await get('/', { cookie: await login(other), env: other })).status, 200); assert.equal((await get('/', { cookie })).status, 200, 'and the first one still fits its own password');
});
test('without the secret the door stays shut', async () => {
  const cookie = await login(); asked = [];
  for (const PASSWORD of [undefined, '']) for (const o of [{}, { auth: basic('') }, { auth: basic('undefined') }, { cookie }, { method: 'HEAD' }] as Ask[]) await closed(await get('/', { ...o, env: env({ PASSWORD }) }), 503);
});
test('guessing: 20 wrong tries in 10 minutes, then nothing but waiting', async () => {
  const me = '203.0.113.9'; for (let i = 0; i < 20; i++) await closed(await get('/', { ip: me, auth: basic(`guess ${i}`) }));
  mock.timers.tick(60_000); const r = await get('/', { ip: me, auth: basic('guess') }); assert.equal(r.headers.get('Retry-After'), '540'); await closed(r, 429);
  await closed(await get('/', { ip: me, auth: basic(PASSWORD) }), 429); // else guessing would go on unseen
  await closed(await get('/', { ip: me })); // no password at all is not a guess
  assert.equal((await get('/', { ip: '203.0.113.10', auth: basic(PASSWORD) })).status, 200, 'others are not touched'); assert.equal((await get('/', { ip: me, cookie: await login() })).status, 200, 'nor is who is already inside');
  mock.timers.tick(9 * 60_000); assert.equal((await get('/', { ip: me, auth: basic(PASSWORD) })).status, 200);
});
test('guessing: right passwords and missing ones do not count, many at once do', async () => {
  const me = '203.0.113.20'; for (let i = 0; i < 40; i++) { assert.equal((await get('/', { ip: me, auth: basic(PASSWORD) })).status, 200); assert.equal((await get('/', { ip: me })).status, 401); }
  const all = await Promise.all(Array.from({ length: 60 }, (_, i) => get('/', { ip: me, auth: basic(`g${i}`) }))); assert.equal(all.filter((r) => r.status === 401).length, 20); assert.equal(all.filter((r) => r.status === 429).length, 40);
});
test('guessing: a home with IPv6 is one address', async () => {
  for (let i = 0; i < 20; i++) assert.equal((await get('/', { ip: i % 2 ? `2001:db8:0:7:${i}::1` : `2001:db8::7:0:0:${i}:1`, auth: basic('no') })).status, 401);
  assert.equal((await get('/', { ip: '2001:0db8:0000:0007:aaaa:bbbb:cccc:dddd', auth: basic('no') })).status, 429); assert.equal((await get('/', { ip: '2001:db8:0:8::1', auth: basic('no') })).status, 401);
});
test('HEAD / answers a link checker, and only that', async () => {
  const r = await get('/', { method: 'HEAD' }); assert.equal(r.status, 200); guarded(r); assert.equal(r.body, null); assert.equal(r.headers.get('Set-Cookie'), null); assert.equal(r.headers.get('ETag'), null); assert.deepEqual(asked, []);
  for (const p of ['/index.html', '/?a=1', '//', '/api/health', '/main-4XK2PQ7A.js']) await closed(await get(p, { method: 'HEAD' })); await closed(await get('/', { method: 'HEAD', auth: basic('wrong') }));
  assert.equal((await get('/', { method: 'HEAD', auth: basic(PASSWORD) })).status, 200);
});
test('how long things are kept, and what is not there', async () => {
  const cookie = await login(), kept = async (p: string, headers = {}) => { const r = await get(p, { cookie, headers }); guarded(r); return [r.status, r.headers.get('Cache-Control')]; };
  assert.deepEqual(await kept('/'), [200, 'private, no-cache, no-transform']); assert.deepEqual(await kept('/', { 'If-None-Match': '"e"' }), [304, 'private, no-cache, no-transform']); assert.deepEqual(await kept('/index.html'), [307, 'no-store']);
  for (const p of ['/main-4XK2PQ7A.js', '/part-ABCDEFGH.css']) assert.deepEqual(await kept(p), [200, 'private, max-age=31536000, immutable']);
  for (const p of ['/fonts/anybody.woff2', '/track/vision_wasm_module_internal.wasm']) assert.deepEqual(await kept(p), [200, 'private, max-age=86400']);
  assert.equal(keep('/track-1.5.0-59929e1d/vision_wasm_module_internal.wasm'), 'private, max-age=31536000, immutable'); assert.equal(keep('/track-1.5.0/x.wasm'), 'private, max-age=86400');
  for (const p of ['/gone-4XK2PQ7A.js', '/nothing', '/api/other']) assert.deepEqual(await kept(p), [404, 'no-store']);
  const r = await get('/', { cookie, method: 'POST' }); assert.equal(r.status, 405); guarded(r);
});
test('health, plain http, and a broken file store', async () => {
  const cookie = await login(), r = await get('/api/health', { cookie }); assert.deepEqual(await r.json(), { ok: true, build: 'mark-7' }); guarded(r); assert.equal(r.headers.get('Cache-Control'), 'no-store'); asked = [];
  const plain = await get('/a?b=c', { origin: 'http://bend.shrix1.com', auth: basic(PASSWORD) }); assert.equal(plain.headers.get('Location'), 'https://bend.shrix1.com/a?b=c'); await closed(plain, 308); assert.equal((await get('/', { origin: 'http://localhost:8787', cookie })).status, 200); asked = [];
  const said = mock.method(console, 'error', () => {}); await closed(await get('/', { auth: basic(PASSWORD), env: env({ ASSETS: { fetch: async () => { throw new Error(PASSWORD); } } }) }), 500); assert.ok(!JSON.stringify(said.mock.calls.map((c) => c.arguments)).includes('steel')); said.mock.restore();
});

test('the server on this Mac: same headers, only its own files, only as localhost', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-')), out = path.join(dir, 'dist'); fs.mkdirSync(path.join(out, 'track'), { recursive: true }); fs.writeFileSync(path.join(dir, 'secret.txt'), 'secret'); fs.mkdirSync(`${out}-2`); fs.writeFileSync(path.join(`${out}-2`, 'x.txt'), 'secret');
  for (const f of ['index.html', 'main-4XK2PQ7A.js', 'track/a.wasm']) fs.writeFileSync(path.join(out, f), `file ${f}`);
  const kids: ChildProcess[] = [], start = (port: number) => new Promise<string>((ok, no) => { const c = spawn(process.execPath, [path.resolve(import.meta.dirname, '../tools/serve.mjs'), '--dir', out, '--port', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] }); kids.push(c); let t = ''; c.stdout!.on('data', (d) => { t += d; if (/http:\S+/.test(t)) ok(t); }); c.on('exit', () => no(new Error(`ended: ${t}`))); });
  const ask = (url: string, p: string, o: http.RequestOptions = {}) => new Promise<{ status: number; h: http.IncomingHttpHeaders; body: string }>((ok, no) => http.request(url, { path: p, ...o }, (r) => { let body = ''; r.on('data', (d) => (body += d)).on('end', () => ok({ status: r.statusCode!, h: r.headers, body })); }).on('error', no).end());
  try {
    const port = 20000 + Math.floor(Math.random() * 20000), url = /http:\S+/.exec(await start(port))![0]; assert.match(url, /^http:\/\/localhost:\d+\/$/);
    const r = await ask(url, '/'); assert.equal(r.status, 200); assert.equal(r.body, 'file index.html'); guarded(new Response('', { headers: { ...(r.h as Record<string, string>), 'Strict-Transport-Security': 'max-age=31536000' } })); assert.equal(r.h['strict-transport-security'], undefined); assert.equal(r.h['cache-control'], 'no-cache');
    assert.equal((await ask(url, '/', { headers: { 'If-None-Match': r.h.etag! } })).status, 304); assert.equal((await ask(url, '/track/a.wasm')).h['content-type'], 'application/wasm'); assert.match((await ask(url, '/main-4XK2PQ7A.js')).h['cache-control']!, /immutable/);
    for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/..%2fdist-2%2fx.txt', '/track', '/nothing', '/%00']) { const x = await ask(url, p); assert.equal(x.status, 404, p); assert.ok(!x.body.includes('secret')); } assert.equal((await ask(url, '/%zz')).status, 400);
    assert.equal((await ask(url, '/', { headers: { Host: 'evil.example' } })).status, 403); assert.equal((await ask(url, '/', { method: 'POST' })).status, 405); assert.equal(JSON.parse((await ask(url, '/api/health')).body).ok, true);
    assert.match(await start(Number(new URL(url).port)), /Already running/);
  } finally { for (const k of kids) k.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
});
