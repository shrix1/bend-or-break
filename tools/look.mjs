// Pictures of the running game, headless: node tools/look.mjs <url> <name> "<query>" <seconds> [seconds ...]
//   query e.g. "nocam&screen=play&mode=cubes&round=1&solo"; pictures go to $SHOTS or ./shots
import { chromium } from 'playwright-core'; import fs from 'node:fs'; const [, , url, name, q, ...at] = process.argv, dir = process.env.SHOTS ?? 'shots'; fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-speech-api'] }), p = await b.newPage({ viewport: { width: 1440, height: 844 } });
p.on('pageerror', (e) => console.log(name, 'ERR', e.message.slice(0, 400))); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().startsWith('INFO') && console.log(name, m.type(), m.text().slice(0, 300)));
await p.goto(`${url}?${q}`); await p.waitForFunction(() => document.querySelector('.game.ready'), null, { timeout: 25000 }).catch(() => console.log(name, 'did not start')); const t0 = Date.now();
for (const [i, s] of at.entries()) { const left = s * 1000 - (Date.now() - t0); if (left > 0) await p.waitForTimeout(left); await p.screenshot({ path: `${dir}/${name}-${i}.jpg`, type: 'jpeg', quality: 82 }); }
console.log(name, 'pictures drawn', await p.evaluate('window.drawn'), 'in', ((Date.now() - t0) / 1000).toFixed(1), 's'); await Promise.race([b.close(), new Promise((r) => setTimeout(r, 1200))]); process.exit(0);
