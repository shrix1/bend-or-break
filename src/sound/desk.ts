/** The mixing desk: effects and music meet here and leave through a compressor and a limiter. Works on a live and on an offline context. */
import { EFFECTS, tapes, type Effect } from './effects.ts';
import { INSTRUMENTS, name, record, type Note, type Song } from './songs.ts';
import type { Tape } from './synth.ts';
type Ctx = BaseAudioContext;
/** the two dynamics processors hold the sound back by 6 ms each; music is started that much earlier */
export const LATE = 0.012;
/** music lies about 9 dB below the effects */
const MUSIC = 0.34, FX = 0.9;

export class Desk {
  readonly c: Ctx; readonly fx: GainNode; readonly music: GainNode; private readonly quiet: GainNode; private readonly talk: GainNode; private readonly gate: GainNode;
  private readonly shelf = new Map<string, AudioBuffer>(); private readonly todo: { key: string; make: () => Tape[]; tapes?: Tape[] }[] = []; private readonly live = new Set<{ s: AudioBufferSourceNode; t: number; to: AudioNode }>();
  private readonly take = new Map<string, number>(); private readonly last = new Map<string, number>();
  constructor(c: Ctx, open = true) {
    this.c = c; const g = (v: number, to?: AudioNode) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    this.gate = g(open ? 1 : 0, c.destination);
    // last guard: straight up to 0.8, then round; nothing ever leaves louder than 0.97
    const guard = c.createWaveShaper(), curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x) * 2; curve[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.17 * Math.tanh((a - 0.8) / 0.17)); } guard.curve = curve; guard.connect(this.gate); const half = g(0.5, guard);
    const press = (threshold: number, knee: number, ratio: number, attack: number, release: number, to: AudioNode) => { const n = c.createDynamicsCompressor(); n.threshold.value = threshold; n.knee.value = knee; n.ratio.value = ratio; n.attack.value = attack; n.release.value = release; n.connect(g(1 / makeup(threshold, knee, ratio), to)); return n; };
    const limit = press(-3, 3, 20, 0.0015, 0.11, half), glue = press(-15, 10, 2, 0.012, 0.16, limit);
    this.fx = g(FX, limit); this.quiet = g(1, glue); this.talk = g(1, this.quiet); this.music = g(MUSIC, this.talk);
  }
  open(on: boolean) { const p = this.gate.gain, t = this.c.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(on ? 1 : 0, t, on ? 0.03 : 0.012); }
  /** the machine is speaking: music steps back */
  speaking(on: boolean) { this.talk.gain.setTargetAtTime(on ? 0.6 : 1, this.c.currentTime, on ? 0.04 : 0.18); }

  // ------------------------------------------------------------ recordings, made a little at a time
  private finish(key: string, tapes: Tape[]) { const b = this.c.createBuffer(tapes.length, tapes[0].d.length, this.c.sampleRate); tapes.forEach((t, i) => b.getChannelData(i).set(t.d)); this.shelf.set(key, b); return b; }
  private order(key: string, make: () => Tape[]) { if (!this.shelf.has(key) && !this.todo.some((x) => x.key === key)) this.todo.push({ key, make }); }
  /** works for about `ms` milliseconds; false = nothing left to do */
  work(ms: number) {
    const until = performance.now() + ms;
    while (this.todo.length) { const j = this.todo[0]; j.tapes ??= j.make(); const t = j.tapes.find((t) => t.busy); if (t) t.step(); else { this.finish(j.key, j.tapes); this.todo.shift(); } if (performance.now() >= until) break; }
    return this.todo.length > 0;
  }
  /** has everything ready that a game needs, the first ones first */
  stock() { for (const w of ['title', 'pick', 'clear', 'count', 'shape', 'wind', 'strike', 'hit', 'plate', 'cube', 'swing', 'ignite', 'zap', 'rush', 'charge', 'shatter', 'dark', 'win', 'ko'] as Effect[]) { const e = EFFECTS[w]; for (let k = 0; k < (e.kinds ?? 1); k++) for (let t = 0; t < (e.takes ?? 1); t++) this.order(`${w}/${k}/${t}`, () => tapes(w, k, t, this.c.sampleRate)); } }
  /** the notes of a song in the order in which they are needed, before anything else */
  learn(notes: Note[], step: number, tag: string, first = true) { const wait = first ? this.todo.splice(0) : []; for (const n of notes) { const key = `${tag}/${name(n)}`; this.order(key, () => record(n, step, this.c.sampleRate)); } this.todo.push(...wait.filter((j) => !this.todo.some((x) => x.key === j.key))); }
  /** throws the recordings of a song away */
  forget(tag: string) { for (const k of [...this.shelf.keys()]) if (k.startsWith(tag + '/')) this.shelf.delete(k); for (let i = this.todo.length; i--; ) if (this.todo[i].key.startsWith(tag + '/')) this.todo.splice(i, 1); }

  // ------------------------------------------------------------ playing
  start(b: AudioBuffer, t: number, vol: number, rate: number, pan: AudioNode | number, to: AudioNode) {
    const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); if (pan) { const p = typeof pan === 'number' ? c.createStereoPanner() : pan; if (typeof pan === 'number') (p as StereoPannerNode).pan.value = pan; g.connect(p).connect(to); } else g.connect(to);
    const own = { s, t, to }; this.live.add(own); s.onended = () => { this.live.delete(own); g.disconnect(); }; s.start(Math.max(t, c.currentTime)); return s;
  }
  /** takes back the music that has not begun yet */
  recall(from = this.c.currentTime) { for (const x of [...this.live]) if (x.to !== this.fx && x.t > from) { try { x.s.stop(0); } catch { /* already over */ } this.live.delete(x); } }
  /** ends everything that still sounds on these buses */
  end(bus: AudioNode[]) { for (const x of [...this.live]) if (bus.includes(x.to)) { try { x.s.stop(); } catch { /* already over */ } } }
  get count() { return this.live.size; }
  effect(what: Effect, k: number, pan: number, t: number) {
    const e = EFFECTS[what]; if (!e) return; const id = `${what}${Math.sign(Math.round(pan * 4))}`, again = this.last.get(id) ?? -9; if (t - again < 0.014 && t >= again) return; this.last.set(id, t); if (this.live.size > 90 && what === 'cube') return;
    const kind = Math.max(0, Math.min((e.kinds ?? 1) - 1, Math.round(k))), many = e.takes ?? 1, take = ((this.take.get(what) ?? -1) + 1 + (many > 2 && Math.random() < 0.4 ? 1 : 0)) % many; this.take.set(what, take);
    const key = `${what}/${kind}/${take}`; let b = this.shelf.get(key); if (!b) { const made = tapes(what, kind, take, this.c.sampleRate); for (const m of made) while (m.busy) m.step(); b = this.finish(key, made); const j = this.todo.findIndex((x) => x.key === key); if (j >= 0) this.todo.splice(j, 1); }
    // tuned sounds stay in tune, all others vary a little
    const tuned = what === 'clear' || what === 'win' || what === 'pick', up = e.up ? e.up[Math.max(0, Math.min(e.up.length - 1, Math.round(k)))] : 0, rate = 2 ** (up / 12) * (tuned ? 1 : 1 + (Math.random() - 0.5) * 0.05), vol = 0.92 + Math.random() * 0.16, p = Math.max(-1, Math.min(1, pan));
    if (what === 'swing') { const n = this.c.createStereoPanner(), dir = Math.random() < 0.5 ? -1 : 1, clip = (x: number) => Math.max(-1, Math.min(1, x)); n.pan.setValueAtTime(clip(p - 0.55 * dir), t); n.pan.linearRampToValueAtTime(clip(p + 0.55 * dir), t + e.len / rate); this.start(b, t, vol, rate, n, this.fx); } else this.start(b, t, vol, rate, p * 0.85, this.fx);
    if (e.duck) { const q = this.quiet.gain; q.setTargetAtTime(e.duck, t, 0.008); q.setTargetAtTime(1, t + 0.12 + (1 - e.duck) * 0.3, 0.16); }
  }
  note(n: Note, t: number, tag: string, to: AudioNode, vol = 1) { const b = this.shelf.get(`${tag}/${name(n)}`); if (b) this.start(b, t, n.v * vol, 1, n.pan, to); }
}
/** The browser makes a compressor louder by itself, by this much; taken out again, so that quiet sounds pass unchanged. */
function makeup(threshold: number, knee: number, ratio: number) {
  // the curve of the Web Audio standard, taken at full level
  const lin = (d: number) => 10 ** (d / 20), db = (x: number) => 20 * Math.log10(x), T = lin(threshold), end = threshold + knee, curve = (x: number, k: number) => (x < T ? x : T + (1 - Math.exp(-k * (x - T))) / k), slope = (x: number, k: number) => (x < T ? 1 : (db(curve(x * 1.001, k)) - db(curve(x, k))) / (db(x * 1.001) - db(x)));
  let lo = 0.1, hi = 10000, k = 5; for (let i = 0; i < 15; i++) { if (slope(lin(end), k) < 1 / ratio) hi = k; else lo = k; k = Math.sqrt(lo * hi); }
  return (1 / lin(db(curve(lin(end), k)) + (0 - end) / ratio)) ** 0.6;
}

/** plays one song (or the machine beat) into the desk */
export class Band {
  readonly song: Song; readonly desk: Desk; private readonly tag: string; private readonly vol: number; private readonly out: GainNode; private readonly bus: Record<'drum' | 'soft' | 'lead', AudioNode>; private readonly filter: BiquadFilterNode; private readonly ducks: [AudioParam, number][]; private readonly grid: Note[][]; private readonly intro: Note[][];
  constructor(desk: Desk, song: Song, tag = song.id) {
    this.desk = desk; this.song = song; this.tag = tag; const c = desk.c, step = 15 / song.bpm, g = (v: number, to?: AudioNode) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    this.vol = tag === 'machine' ? 1.7 : 1; this.out = g(this.vol, desk.music); const soft = g(1, this.out), lead = g(1, this.out), low = (this.filter = c.createBiquadFilter()); low.type = 'lowpass'; low.frequency.value = song.open[0]; low.Q.value = 0.9; low.connect(soft);
    // the tune echoes in dotted eighths, from ear to ear
    const l = c.createDelay(1), r = c.createDelay(1), dull = c.createBiquadFilter(), pl = c.createStereoPanner(), pr = c.createStereoPanner(), mono = g(0.3, dull); l.delayTime.value = step * 3; r.delayTime.value = step * 3; dull.type = 'bandpass'; dull.frequency.value = 1500; dull.Q.value = 0.4; pl.pan.value = -0.7; pr.pan.value = 0.7; lead.connect(mono); dull.connect(l); l.connect(pl).connect(this.out); l.connect(r); r.connect(pr).connect(this.out); r.connect(g(0.4, dull));
    this.bus = { drum: this.out, soft: low, lead }; this.ducks = [[soft.gain, song.pump], [lead.gain, song.pump * 0.4]];
    this.grid = Array.from({ length: song.bars * 16 }, () => []); for (const n of song.notes) this.grid[n.at].push(n); this.intro = Array.from({ length: 16 }, () => []); for (const n of song.count) this.intro[n.at + 16].push(n);
  }
  learn() { this.desk.learn([...this.song.count, ...this.song.notes], 15 / this.song.bpm, this.tag); }
  /** step n (negative = count-in) begins at time t of the sound card */
  step(n: number, t: number) {
    const { song, grid } = this, step = 15 / song.bpm, k = n < 0 ? 0 : n % grid.length, now = n < 0 ? this.intro[n + 16] ?? [] : grid[k];
    if (n % 2 === 0) { const b = k / 16, a = song.open[Math.floor(b)], z = song.open[(Math.floor(b) + 1) % song.bars]; this.filter.frequency.setTargetAtTime(z < a ? a : a * (z / a) ** (b % 1), t, 0.03); }
    for (const m of now) { const i = INSTRUMENTS[m.i]; this.desk.note(m, t, this.tag, this.bus[i.bus]); if (i.vol > 0.8) for (const [p, depth] of this.ducks) { p.setTargetAtTime(1 - depth * m.v, t - 0.001, 0.004); p.setTargetAtTime(1, t + 0.05, step * 0.85); } }
  }
  /** out in `s` seconds, then gone */
  fade(s = 0.4) { const t = this.desk.c.currentTime; this.out.gain.setValueAtTime(this.vol, t); this.out.gain.linearRampToValueAtTime(0, t + s); this.desk.recall(t + s); setTimeout(() => { this.desk.end(Object.values(this.bus)); this.out.disconnect(); }, (s + 0.3) * 1000); }
}
