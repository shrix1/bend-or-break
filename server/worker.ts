/**
 * Bend or Break online: the built game behind one password. Every request comes through here (run_worker_first), so no file leaves without it.
 * The password is the secret PASSWORD. It is never logged, never sent back, and not written down anywhere in this project.
 */
import { keep, page, SECURITY } from './headers.ts';

export interface Env { ASSETS: { fetch(request: Request): Promise<Response> }; PASSWORD?: string; /** mark of the deploy, set by tools/deploy.sh */ BUILD?: string }

const COOKIE = '__Host-bob', DAYS = 30, TRIES = 20, WINDOW = 10 * 60_000, LONGEST = 1024;
const text = new TextEncoder();

/** an answer that no cache may keep */
const answer = (status: number, body: string | null, headers: Record<string, string> = {}) => new Response(body, { status, headers: { ...SECURITY, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

// ------------------------------------------------------------ password
/** Same work for every guess: always all LONGEST bytes, whatever is wrong and wherever. */
function same(a: Uint8Array, b: Uint8Array): boolean {
  const full = (v: Uint8Array) => { const f = new Uint8Array(LONGEST); f.set(v.subarray(0, LONGEST)); return f; }, x = full(a), y = full(b);
  let diff = a.length ^ b.length; for (let i = 0; i < LONGEST; i++) diff |= x[i] ^ y[i];
  return diff === 0 && a.length <= LONGEST;
}
/** the password inside `Basic <base64 of name:password>`, null if it is not one */
function given(header: string): Uint8Array | null {
  const m = /^basic +([A-Za-z0-9+/]+={0,2})$/i.exec(header.trim()); if (!m || m[1].length > 4096) return null;
  let raw: string; try { raw = atob(m[1]); } catch { return null; }
  const colon = raw.indexOf(':'); return colon < 0 ? null : Uint8Array.from(raw.slice(colon + 1), (c) => c.charCodeAt(0));
}

// ------------------------------------------------------------ cookie: <end in seconds>.<HMAC of it>
let made: { password: string; key: Promise<CryptoKey> } | null = null;
/** key made from the password: another password, another key, and every old cookie is worthless */
function key(password: string): Promise<CryptoKey> {
  if (made?.password !== password) made = { password, key: (async () => {
    const base = await crypto.subtle.importKey('raw', text.encode(password), 'HKDF', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: text.encode('bend-or-break'), info: text.encode('cookie v1') }, base, 256);
    return crypto.subtle.importKey('raw', bits, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  })() };
  return made.key;
}
async function cookie(password: string): Promise<string> {
  const end = String(Math.floor(Date.now() / 1000) + DAYS * 86400), mac = new Uint8Array(await crypto.subtle.sign('HMAC', await key(password), text.encode(end)));
  return `${COOKIE}=${end}.${Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
async function known(request: Request, password: string): Promise<boolean> {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const m = /^__Host-bob=(\d{10})\.([0-9a-f]{64})$/.exec(part.trim()); if (!m || Number(m[1]) * 1000 <= Date.now()) continue;
    const mac = Uint8Array.from(m[2].match(/../g)!, (h) => parseInt(h, 16));
    if (await crypto.subtle.verify('HMAC', await key(password), mac, text.encode(m[1]))) return true; // compares in constant time
  }
  return false;
}

// ------------------------------------------------------------ guessing
/** wrong passwords per address, in the memory of this isolate */
const wrong = new Map<string, { n: number; end: number }>();
/** one home has a whole /64 of IPv6 addresses: they count as one */
function caller(request: Request): string {
  const ip = request.headers.get('CF-Connecting-IP') ?? '?'; if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.toLowerCase().split('::'), h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  return (tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t]).slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}
/** seconds this address still has to wait, 0 if it may try */
function blocked(who: string): number { const w = wrong.get(who); return w && w.n >= TRIES && w.end > Date.now() ? Math.ceil((w.end - Date.now()) / 1000) : 0; }
function miss(who: string) {
  const now = Date.now(), w = wrong.get(who); if (w && w.end > now) { w.n++; return; }
  if (wrong.size >= 5000) { for (const [k, v] of wrong) if (v.end <= now) wrong.delete(k); if (wrong.size >= 5000) wrong.delete(wrong.keys().next().value!); }
  wrong.set(who, { n: 1, end: now + WINDOW });
}

// ------------------------------------------------------------ the door
async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url), password = env.PASSWORD, header = request.headers.get('Authorization');
  if (!password || text.encode(password).length > LONGEST) return answer(503, page('Closed', 'No password has been set on the server yet.'));
  const inside = await known(request, password);
  // a link checker asks for the headers of the start page and wants a 200; it learns nothing else
  if (!inside && header === null && request.method === 'HEAD' && url.pathname === '/' && !url.search) return answer(200, null);
  // never ask for the password on an open line
  if (url.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) { url.protocol = 'https:'; return answer(308, null, { Location: url.href }); }
  let fresh = '';
  if (!inside) {
    if (header !== null) {
      // no await between looking and counting: a thousand guesses at once are still a thousand guesses
      const who = caller(request), wait = blocked(who); if (wait) return answer(429, page('Too many wrong passwords', `Try again in ${Math.ceil(wait / 60)} minutes.`), { 'Retry-After': String(wait) });
      const guess = given(header); if (guess && same(guess, text.encode(password))) fresh = await cookie(password); else miss(who);
    }
    if (!fresh) return answer(401, page('Bend or Break', 'This game is private. Reload the page and enter the password.'), { 'WWW-Authenticate': 'Basic realm="Bend or Break", charset="UTF-8"' });
  }
  const r = await inner(request, env, url.pathname);
  if (fresh) r.headers.append('Set-Cookie', fresh); return r;
}

/** behind the door */
async function inner(request: Request, env: Env, path: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return answer(405, page('Not possible', 'This address only hands out files.'), { Allow: 'GET, HEAD' });
  if (path === '/api/health') return answer(200, JSON.stringify({ ok: true, build: env.BUILD ?? 'local' }), { 'Content-Type': 'application/json' });
  const file = await env.ASSETS.fetch(request);
  if (file.status === 404) return answer(404, page('Not found', 'There is nothing at this address.'));
  const r = new Response(file.body, file); for (const [k, v] of Object.entries(SECURITY)) r.headers.set(k, v);
  r.headers.set('Cache-Control', file.ok || file.status === 304 ? keep(path) : 'no-store'); return r;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try { return await handle(request, env); } catch (e) { console.error('failed', e instanceof Error ? e.name : 'unknown'); return answer(500, page('Something broke', 'Please try again in a moment.')); }
  },
};
