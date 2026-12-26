/** The camera: on from the first screen. Asks for it, keeps the tracker busy with the newest picture, and guides people into their places. */
import type { Game } from '../game.ts';
import { COLOURS } from '../rules.ts';
import type { Player, Side } from '../types.ts';
import { advise, type Advice } from './measure.ts';
import { Person } from './person.ts';

const WORDS: Record<Advice, string> = { ok: 'GOOD', nobody: 'STEP IN HERE', dark: 'MORE LIGHT', back: 'STEP BACK', closer: 'COME CLOSER', middle: 'TO THE MIDDLE', apart: 'MOVE APART', up: 'TILT CAMERA UP', down: 'TILT CAMERA DOWN', straight: 'STAND STRAIGHT' };

const Q = new URLSearchParams(location.search);
/**
 * To be called first thing: asks for the camera and fetches the tracker's big files while the hall is being built.
 * They are unpacked only when `begin` is called, after the hall stands: on a busy computer both at once kept each other waiting for half a minute.
 */
export function prepare() {
  const stream = navigator.mediaDevices?.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30, max: 60 }, facingMode: 'user' } }).then((s) => s, (e: DOMException) => e.name) : Promise.resolve('NoCamera');
  let got = 0; const base = new URL('.', location.href).href, file = async (n: string) => { const r = await fetch(`${base}${TRACK}/${n}`); if (!r.ok || !r.body) throw new Error(`${n}: ${r.status}`); const all: BlobPart[] = [], from = r.body.getReader(); for (;;) { const { done, value } = await from.read(); if (done) break; all.push(value as BlobPart); got += value.length; } return new Blob(all, { type: r.headers.get('Content-Type') ?? '' }); };
  const parts = Promise.all([file('vision_wasm_module_internal.wasm'), file(`pose_landmarker_${Q.get('model') ?? 'full'}.task`)]); parts.catch(() => {}); // told below
  const begin = () => [0, 1].map((lane) => { const w = new Worker(TRACKER, { type: 'module' }), ready = new Promise<string>((ok) => { w.onmessage = (e) => ok(e.data.error ?? ''); w.onerror = (e) => ok(e.message || 'worker'); parts.then(([wasm, model]) => w.postMessage({ init: true, lane, base, wasm, model, delegate: Q.get('track') === 'gpu' ? 'GPU' : 'CPU' }), (e) => ok(String(e))); }); return { w, ready }; });
  return { stream, begin, /** 0..1: how much of the big files is here */ loaded: () => Math.min(1, got / TRACKSIZE) };
}
export async function open(g: Game, ahead: ReturnType<typeof prepare>) {
  /** no camera (any more): the dummies take over, and the small line says why */
  const without = (why: string) => { gone = true; g.eyes = null; g.coming = ''; g.cameraReady(); g.hud.note(why); }; let gone = false;
  const got = await ahead.stream;
  if (typeof got === 'string') { without(`${got === 'NotAllowedError' ? 'The camera is blocked. Click the camera sign in the address bar, allow it, and reload.' : got === 'NotFoundError' ? 'No camera found. Plug one in and reload.' : got === 'NoCamera' ? 'This browser gives this page no camera.' : 'Another program is using the camera. Close it and reload.'} Until then the dummies play, with the keys A S D W and the arrows.`); return; }
  g.coming = 'CAMERA IS STARTING';
  const stream = got, workers = ahead.begin();
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = stream; await v.play();
  const people = g.sides.map((p) => new Person(p, COLOURS[p.i], g.gfx.scene)); let ready = false, light = 128, aspect = 16 / 9, solo = g.choice.solo, stamp = 0; const stats = { took: 0, late: 0, rate: 0, /** camera pictures there were, sent to the trackers, answered, and given up on */ shown: 0, sent: 0, back: 0, lost: 0 };
  const failed = (why: string) => { console.error('tracker', why); if (!gone) without(`The body tracking ${ready ? 'stopped' : 'did not start'}. Reload the page; if that does not help, use a current Chrome. Until then the dummies play.`); };
  // the first visit has to fetch the tracker, later ones have it already
  const tell = () => { const k = Math.floor(ahead.loaded() * 100); g.hud.note(k < 100 ? `Loading the body tracking: ${k} %` : 'Looking for you ...', true); }; tell(); const telling = setInterval(() => { if (ready || gone) clearInterval(telling); else tell(); }, 250);
  // one worker per player, side by side on the processor: the graphics card belongs to the game
  const crew = people.map((person, lane) => {
    const { w, ready: start } = workers[lane], c = { w, person, loaded: false, busy: false, bad: 0, sent: 0, lastAt: 0, frame: null as VideoFrame | null };
    void start.then((why) => { if (why) { failed(why); return; } c.loaded = true; w.onerror = (e) => failed(e.message); w.onmessage = (e) => {
      const d = e.data; c.busy = false; stats.back++; if (gone) return; if (d.error) { if (++c.bad > 8) failed(d.error); return; } c.bad = 0; aspect = d.aspect; if (lane === 0) light = d.light;
      const now = performance.now(); if (!lane) { stats.took += (d.took - stats.took) * 0.1; stats.late += (now - d.at - stats.late) * 0.1; if (c.lastAt) stats.rate += (1000 / Math.max(1, now - c.lastAt) - stats.rate) * 0.06; c.lastAt = now; }
      person.see(d.p, d.at); if (!ready) { ready = true; g.coming = ''; g.eyes = eyes; g.cameraReady(); g.hud.note(''); g.sound.wake(); }
    }; });
    return c;
  });
  // always the newest picture, never a queue
  const next = (now: number, meta: VideoFrameCallbackMetadata) => {
    stats.shown++;
    const free = document.hidden || gone ? [] : crew.filter((c, i) => c.loaded && !c.busy && !(solo && i));
    if (free.length) { const t = performance.now(), at = Math.min((meta as { captureTime?: number }).captureTime ?? now, t); stamp = Math.max(stamp + 1, t); const first = new VideoFrame(v, { timestamp: Math.round(stamp * 1000) }); free.forEach((c, i) => { c.busy = true; c.sent = t; c.frame = i ? first.clone() : first; }); for (const c of free) { const frame = c.frame!; c.frame = null; stats.sent++; c.w.postMessage({ frame, at, stamp, players: solo ? 1 : 2 }, [frame as unknown as Transferable]); } }
    v.requestVideoFrameCallback(next);
  };
  v.requestVideoFrameCallback(next);
  // a frame can get lost when the computer sleeps
  setInterval(() => { for (const c of crew) if (ready && c.busy && performance.now() - c.sent > 4000) { c.busy = false; stats.lost++; } }, 1000);
  stream.getVideoTracks()[0].addEventListener('ended', () => without('The camera was switched off. Reload the page to go on.'));

  const eyes = {
    get ready() { return ready; }, stats, people, video: v,
    players(s: boolean) { if (s !== solo) for (const p of people) p.forget(); solo = s; },
    sides(s: boolean): [Player | null, Player | null] { return [people[0], s ? null : people[1]]; },
  };
  const part = (p: Side): [number, number, 'left' | 'right' | 'both'] => (solo ? [0, aspect, 'both'] : p.i ? [aspect / 2, aspect, 'right'] : [0, aspect / 2, 'left']);

  g.joinPeople = async (who) => {
    const state = who.map(() => ({ good: 0, hand: 0, said: '' as Advice | '', since: 0 })); for (const p of who) people[p.i].forget();
    for (let spoken = '', then = performance.now(); ; ) {
      // the wall clock, not the game's: on a slow computer a raised hand must not have to stay up longer
      await g.wait(0.05); const now = performance.now(), dt = Math.min(0.4, (now - then) / 1000); then = now; let all = true, worst = 'ok' as Advice;
      const tips = who.map((p, k) => {
        const q = people[p.i], s = state[k], m = q.present() ? q.m : null, a = advise(m, light, ...part(p)); if (s.hand < 0.5 && a !== 'ok' && !(a === 'straight' && s.good > 0.9)) { s.good = a === 'straight' ? s.good : 0; s.hand = 0; } else { if (a === 'ok') { s.good += dt; q.settle(); } const h = q.hand(); s.hand = s.hand >= 0.5 ? s.hand : s.good > 0.9 && h ? s.hand + dt : 0; }
        if (s.good <= 0.9) worst = a === 'ok' ? worst : a; if (s.hand < 0.5) all = false; return { side: p.i, text: s.good > 0.9 ? (s.hand >= 0.5 ? 'READY' : 'HAND UP') : a === 'ok' ? 'STAND STILL' : WORDS[a], good: s.good > 0.9, ghost: a === 'nobody' };
      });
      g.hud.join(tips); const word = worst === 'ok' ? (all ? '' : 'Hand up to start') : WORDS[worst].toLowerCase(); if (word && word !== spoken) { const was = word; spoken = word; g.aside(async () => { await g.wait(0.7); if (spoken === was) g.sound.say(was); }); }
      if (all) { g.sound.play('clear'); g.hud.join(tips); await g.wait(0.7); for (const p of who) people[p.i].settle(); return; }
    }
  };
}
