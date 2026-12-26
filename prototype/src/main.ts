/** The plan page: the prototype on top, and what connects the page with it. */
import { Match } from './match.ts';
const $ = <E extends HTMLElement>(q: string) => document.querySelector<E>(q)!, all = (q: string) => [...document.querySelectorAll<HTMLElement>(q)];
const stage = $('.stage'), host = $('.game'), canvas = $<HTMLCanvasElement>('.game canvas'), m = new Match();
let scale = Math.min(devicePixelRatio || 1, 1.5), w = 0, h = 0, seen = true, running = false;
const fit = () => { const r = host.getBoundingClientRect(); if (!r.width || !r.height) return; w = Math.round(r.width); h = Math.round(r.height); m.size(w, h, scale); };
const press = (b: HTMLElement, on: boolean) => b.setAttribute('aria-pressed', String(on));

m.onScreen = (s, level) => { all('[data-go]').forEach((b) => { if (b.dataset.go === s) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); all('.lv').forEach((b) => b.classList.toggle('now', (s === 'fight' || s === 'pick') && Number(b.dataset.level) === level)); };
all('[data-go]').forEach((b) => b.addEventListener('click', () => void m.go(b.dataset.go!, b.dataset.go === 'pick' ? 3 : 0, 9)));
host.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-start],[data-solo],[data-shape]'); if (!b) return; if (b.dataset.shape) m.choose3(b.dataset.shape); else if (b.dataset.solo) { seats(b.dataset.solo === '1'); void m.go('start'); } else { const [a, z] = b.dataset.start === 'any' ? [-1, 9] : b.dataset.start!.split(',').map(Number); void m.go('step', a, z); } });
all('.lv').forEach((b) => b.addEventListener('click', () => { stage.scrollIntoView(); void m.go('fight', Number(b.dataset.level)); }));
const seats = (solo: boolean) => { m.players(solo); all('[data-players]').forEach((x) => press(x, (x.dataset.players === '1') === solo)); };
all('[data-players]').forEach((b) => b.addEventListener('click', () => { seats(b.dataset.players === '1'); void m.go('step', 0, 9); }));
$('[data-sound]').addEventListener('click', (e) => { const b = e.currentTarget as HTMLElement; if (m.sound.on) m.sound.stop(); else m.sound.start(); press(b, m.sound.on); b.textContent = m.sound.on ? 'Sound on' : 'Sound off'; });
$('[data-full]').addEventListener('click', () => void (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen?.()));

const typing = (e: Event) => e.target instanceof HTMLElement && /^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName);
addEventListener('keydown', (e) => { if (typing(e) || !seen || e.metaKey || e.ctrlKey || e.altKey) return; if (m.key(e.code, true)) e.preventDefault(); });
addEventListener('keyup', (e) => m.key(e.code, false)); addEventListener('blur', () => m.release());

// questions: collect the answers as text that can be pasted back
const answers = () => { const lines = all('.q').map((q) => `${q.dataset.name}: ${q.querySelector<HTMLInputElement>(':checked')?.value ?? '-'}`), more = $<HTMLTextAreaElement>('#more').value.trim(); return ['Bend or Break, my answers:', ...lines, ...(more ? [`Also: ${more}`, 'Read my note first, then build.'] : ['Go build it.'])].join('\n'); };
$('#copy').addEventListener('click', async (e) => { const b = e.currentTarget as HTMLElement, t = answers(); let ok = true; try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); ok = document.execCommand('copy'); a.remove(); } b.textContent = ok ? 'Copied. Paste it in the terminal' : 'Select and copy the text by hand'; if (!ok) $<HTMLTextAreaElement>('#more').value = t; setTimeout(() => (b.textContent = 'Copy my answers'), 4000); });

new IntersectionObserver(([e]) => { seen = e.intersectionRatio > 0.12; drive(); }, { threshold: [0, 0.12, 0.3] }).observe(host);
document.addEventListener('visibilitychange', () => drive());
let last = 0, slow = 0, count = 0, ready = false;
function drive() {
  const want = ready && seen && !document.hidden; if (want === running) return; running = want; last = performance.now(); slow = count = 0;
  m.gfx.renderer.setAnimationLoop(want ? () => { const t = performance.now(), dt = t - last; last = t; m.step(dt / 1000); m.gfx.render(); (window as any).drawn = ((window as any).drawn ?? 0) + 1;
    // a busy computer gets a slightly softer picture instead of a jerky one
    if (dt < 250) { slow += dt; if (++count === 90) { if (slow / count > 21 && scale > 0.8) { scale = Math.max(0.75, scale - 0.25); fit(); } slow = count = 0; } } } : null);
}
try {
  await Promise.all([document.fonts.load('900 40px BOB'), document.fonts.load('400 18px ARC')]);
  await m.init(canvas, host, new URLSearchParams(location.search).has('webgl')); fit(); await m.gfx.build(); ready = true; void m.go('start'); drive(); m.gfx.render(); host.classList.add('ready');
  let t = 0; new ResizeObserver(() => { clearTimeout(t); t = window.setTimeout(fit, 60); }).observe(host);
} catch (e) { console.error(e); host.classList.add('off', 'ready'); }
(window as any).m = m;
