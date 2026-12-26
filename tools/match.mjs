// Whole matches with dummies, many times faster than real time and without drawing: node tools/match.mjs <url> <mode> [matches] [solo]
// Checks that every match reaches the result, that nothing of a mode stays behind, and prints how the matches went.
import { chromium } from 'playwright-core'; const [, , url, mode, n = 3, solo] = process.argv, bad = [];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-speech-api'] }), p = await b.newPage({ viewport: { width: 480, height: 290 } });
p.on('pageerror', (e) => bad.push(e.message.slice(0, 300))); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && bad.push(m.text().slice(0, 200)));
await p.goto(`${url}?nocam&screen=start&dpr=0.5${solo ? '&solo' : ''}`); await p.waitForFunction(() => document.querySelector('.game.ready'), null, { timeout: 30000 });
const r = await p.evaluate(async ([mode, n]) => {
  g.gfx.renderer.setAnimationLoop(null); let now = g.clock; g.sound.time = () => now; const ch = new MessageChannel(); let go = null; ch.port1.onmessage = () => go?.(); const breathe = () => new Promise((ok) => { go = ok; ch.port2.postMessage(0); });
  const seen = () => { const v = []; g.gfx.scene.traverseVisible((o) => { if (o.isMesh || o.isPointLight || o.isSprite) v.push(o.name || o.type); }); return v.length; };
  const run = async (until, most) => { const from = g.clock; for (let i = 0; !until() && g.clock - from < most; i++) { now += 1 / 40; g.step(1 / 40); await breathe(); if (i % 4 === 0) await breathe(); } return g.clock - from; };
  void g.go('start'); await run(() => false, 1.5); const still = seen(), out = [];
  for (let k = 0; k < n; k++) {
    g.choice.mode = mode; g.choice.rounds = [0, 1, 2]; let strikes = 0, kos = 0; const s = g.strike.bind(g); g.strike = async (q) => { strikes++; const e = await s(q); if (e.ko) kos++; return e; }; const h0 = g.sides.map((x) => x.hits), rounds = []; const lamps = g.hud.lamps.bind(g.hud); g.hud.lamps = (w) => { if (w[0].length + w[1].length) rounds.push(g.sides.map((x) => x.pts).join(':')); lamps(w); };
    void g.go('play'); const s1 = await run(() => g.screen === 'result', 700); g.strike = s; g.hud.lamps = lamps; const text = g.hud.root.querySelector('.band b')?.textContent; await run(() => false, 6); out.push(`${s1.toFixed(0)} s, ${strikes} strikes, hits ${g.sides.map((x, i) => x.hits - h0[i]).join(':')}, rounds ${rounds.join(' ')}, K.O. ${kos}, end: ${g.screen === 'result' || g.screen === 'start' ? text : 'NEVER REACHED, ' + g.screen}`); void g.go('start'); await run(() => false, 3); if (seen() !== still) out.push(`  LEFT BEHIND: ${seen()} things visible instead of ${still}`);
  }
  // equal after a round that lasts no time: sudden death has to find a winner, or end as a draw after six strikes
  const ids = mode === 'mix' ? ['steel', 'cubes', 'sabers'] : [mode], was = ids.map((m) => g.modes[m].round), ends = []; ids.forEach((m) => { g.modes[m].round = async () => {}; }); g.choice.mode = mode; g.choice.rounds = mode === 'mix' ? [0, 1, 2] : [2];
  for (let k = 0; k < 4; k++) { let strikes = 0; const s = g.strike.bind(g); g.strike = async (q) => { strikes++; return s(q); }; void g.go('play'); const t = await run(() => g.screen === 'result', 200); g.strike = s; ends.push(`${strikes} strikes in ${t.toFixed(0)} s ${g.screen === 'result' ? g.hud.root.querySelector('.band b')?.textContent : 'NEVER REACHED ' + g.screen}`); void g.go('start'); await run(() => false, 2.5); if (seen() !== still) ends.push(`LEFT BEHIND ${seen()} instead of ${still}`); } out.push(`sudden death: ${ends.join(', ')}`); ids.forEach((m, i) => { g.modes[m].round = was[i]; });
  // leaving in the middle of everything
  for (const t of [1, 4.3, 7.1, 9.6, 12.2, 15.7, 21.3]) { void g.go('play'); await run(() => false, t); void g.go('start'); await run(() => false, 2.5); if (seen() !== still) out.push(`  LEFT BEHIND after leaving at ${t} s: ${seen()} instead of ${still}`); }
  return out;
}, [mode, Number(n)]);
console.log(`${mode}${solo ? ' solo' : ''}\n  ${r.join('\n  ')}\n  ${bad.length ? `PROBLEMS ${[...new Set(bad)].join(' | ')}` : 'no errors'}`); await Promise.race([b.close(), new Promise((r) => setTimeout(r, 1000))]); process.exit(bad.length ? 1 : 0);
