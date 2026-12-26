import assert from 'node:assert/strict'; import { test } from 'node:test';
import { Clock, Drift, Head } from '../src/sound/clock.ts'; import { EFFECTS, tapes, type Effect } from '../src/sound/effects.ts'; import { INSTRUMENTS, MACHINE, name, record, songs, type Note } from '../src/sound/songs.ts'; import type { Tape } from '../src/sound/synth.ts'; import { Sound } from '../src/sound.ts'; import { Announcer, choose, urgent } from '../src/sound/voice.ts';
const RATE = 24000, run = (list: Tape[]) => list.map((t) => { while (t.busy) t.step(); return t.d; }), peak = (d: Float32Array) => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const SPEED: Record<string, number> = { cubes: 112, 'sabers-1': 104, 'sabers-2': 120, 'sabers-3': 136 };

test('effects: all there, finite, at their level, start and end without a click', () => {
  for (const what of Object.keys(EFFECTS) as Effect[]) for (let k = 0; k < (EFFECTS[what].kinds ?? 1); k++) { const ears = run(tapes(what, k, 0, RATE)), top = Math.max(...ears.map(peak)); assert.equal(ears.length, 2); assert.ok(Math.abs(top / EFFECTS[what].level - 1) < 0.001, `${what} ${top}`); for (const d of ears) { assert.ok(d.every(Number.isFinite), what); assert.ok(Math.abs(d[0]) < 0.1 * top, `${what} starts hard`); assert.ok(Math.abs(d.at(-1)!) < 0.002, `${what} ends hard`); } }
});
test('effects that are repeated never sound the same twice', () => { for (const what of ['cube', 'swing', 'hit', 'plate'] as Effect[]) { assert.ok(EFFECTS[what].takes! >= 3); const [a] = run(tapes(what, 0, 0, RATE)), [b] = run(tapes(what, 0, 1, RATE)); assert.ok(a.some((v, i) => Math.abs(v - b[i]) > 0.01), what); } });
test('songs: tempo, length, every note inside the loop, order of time', () => {
  assert.deepEqual(Object.keys(songs()).sort(), Object.keys(SPEED).sort());
  for (const s of Object.values(songs())) {
    assert.equal(s.bpm, SPEED[s.id]); assert.equal(s.bars, 32); assert.equal(s.open.length, s.bars);
    s.notes.forEach((n, i) => { assert.ok(n.at >= 0 && n.at < s.bars * 16 && Number.isInteger(n.at), `${s.id} ${n.i} ${n.at}`); assert.ok(!i || n.at >= s.notes[i - 1].at); assert.ok(n.v > 0 && n.v <= 1.2 && Math.abs(n.pan) <= 1); }); assert.ok(s.count.every((n) => n.at >= -16 && n.at < 0));
  }
});
test('saber songs: a kick on every beat, except in the two fills; it builds up and is full after bar 16', () => {
  for (const id of ['sabers-1', 'sabers-2', 'sabers-3']) { const s = songs()[id], at = new Set(s.notes.filter((n) => n.i.startsWith('kick')).map((n) => n.at)), miss = Array.from({ length: 128 }, (_, b) => b).filter((b) => !at.has(b * 4)); assert.deepEqual(miss, [63, 127]);
    const force = (a: number, z: number) => s.notes.filter((n) => n.at >= a * 16 && n.at < z * 16).reduce((x, n) => x + n.v * INSTRUMENTS[n.i].vol, 0); assert.ok(force(0, 4) < force(4, 8) && force(4, 8) < force(8, 12) && force(8, 12) < force(24, 28), id); assert.ok(!s.notes.some((n) => n.i === 'lead' && n.at < 256)); }
});
test('the tune stays in its key', () => { for (const [id, scale] of [['sabers-1', [9, 11, 0, 2, 4, 5, 7]], ['sabers-2', [11, 1, 2, 4, 6, 7, 9]], ['sabers-3', [4, 6, 7, 9, 11, 0, 2]]] as const) for (const n of songs()[id].notes) if (['lead', 'bell', 'pad', 'stab', 'pluck', 'bass', 'bass2', 'bass3'].includes(n.i)) for (const m of n.n) assert.ok((scale as readonly number[]).includes(m % 12), `${id} ${n.i} ${m}`); });
test('drums and notes begin at once: the kick is heard within 3 ms of its step', () => {
  const seen = new Map<string, Note>(); for (const s of [...Object.values(songs()), ...MACHINE]) for (const n of s.notes) if (INSTRUMENTS[n.i].vol > 0.7 || ['clap', 'snare', 'hat', 'stick', 'gear', 'clank'].includes(n.i)) seen.set(name(n), n);
  for (const n of seen.values()) { const [d] = run(record(n, 0.125, RATE)), p = peak(d), first = d.findIndex((v) => Math.abs(v) > p * 0.25); assert.ok(first / RATE < 0.003, `${n.i} ${first / RATE}`); assert.ok(Math.abs(d.at(-1)!) < 0.002); }
});
test('clock: goes on, stands still in the background, never jumps', () => {
  let t = 100; const c = new Clock(() => t); assert.equal(c.time(), 100); t = 101; c.hold(false); assert.equal(c.time(), 101); c.hold(true); t = 150; assert.equal(c.time(), 101); c.hold(true); t = 160; c.hold(false); assert.equal(c.time(), 101); t = 161.5; assert.equal(c.time(), 102.5);
});
test('head: count-in, every step once and in time, also after a gap', () => {
  for (const bpm of Object.values(SPEED)) {
    const h = new Head(50, bpm); assert.ok(h.t0 - 50 >= 1.5 && h.t0 - 50 < 2.6); assert.ok(h.at(-16) > 50.05); const got: number[] = []; for (let t = 50; t < 60; t += 0.017) for (const n of h.due(t, t + 0.35)) { assert.ok(h.at(n) >= t - 0.02); got.push(n); } got.forEach((n, i) => assert.equal(n, i - 16));
    const later = [...h.due(75, 75.35)]; assert.ok(h.at(later[0]) >= 74.98 && h.at(later[0]) < 75 + h.step, 'goes on where the song is'); assert.equal(h.at(4 * 7), h.t0 + (7 * 60) / bpm);
  }
});
test('drift: ignores trembling and stumbles, follows a real change within a few pictures', () => {
  const d = new Drift(); d.feed(5); assert.ok(!d.sure); for (let i = 0; i < 400; i++) d.feed(5 + (i % 2 ? 0.004 : -0.004)); assert.ok(d.sure && Math.abs(d.value - 5) < 0.0005); d.feed(5.3); assert.ok(Math.abs(d.value - 5) < 0.0005); for (let i = 0; i < 6; i++) d.feed(5.033); assert.ok(Math.abs(d.value - 5.033) < 1e-6);
});
test('without sound: the same songs on the same clock, and nothing throws', () => {
  const s = new Sound(), a = performance.now() / 1000; assert.ok(Math.abs(s.time() - a) < 0.05);
  for (const [id, bpm] of Object.entries(SPEED)) { const m = s.music(id); assert.equal(m.bpm, bpm); assert.ok(m.t0 - s.time() >= 1.5 && m.t0 - s.time() < 2.6); }
  const before = s.time(); s.start(); s.play('strike'); s.say('three'); s.tick(); s.stop(); s.pause(true); const held = s.time(); assert.equal(s.time(), held); s.pause(false); assert.ok(s.time() >= held && s.time() - before < 0.2); assert.ok(s.music(null).bpm > 0); assert.ok(s.music('nothing like this').t0 > 0);
});
test('voice: a machine that lives on this computer; numbers, body parts and K.O. come first', () => {
  const v = (name: string, lang: string, localService = true) => ({ name, lang, localService, default: false }), all = [v('Albert', 'en_US'), v('Google US English', 'en-US', false), v('Anna', 'de-DE'), v('Samantha', 'en-US'), v('Fred', 'en-US')];
  assert.equal(choose(all)!.name, 'Fred'); assert.equal(choose(all.slice(0, 4))!.name, 'Samantha'); assert.equal(choose([v('Bells', 'en-US'), v('Someone', 'en-GB')])!.name, 'Someone'); assert.equal(choose([v('Anna', 'de-DE')]), null);
  for (const w of ['3', '2', '1', 'head', 'elbow', 'backside', 'k o']) assert.ok(urgent(w), w); for (const w of ['round 1', 'pick for your rival']) assert.ok(!urgent(w));
});
test('announcer: cuts off the old word, never queues, both players are named, silent without a voice', async () => {
  const said: string[] = [], g = globalThis as any; let cancelled = 0; class U { text: string; onstart = () => {}; onend = () => {}; constructor(t: string) { this.text = t; } } g.SpeechSynthesisUtterance = U;
  const synth = { speaking: false, pending: false, last: null as U | null, getVoices: () => [{ name: 'Fred', lang: 'en-US', localService: true, default: false }], addEventListener() {}, cancel() { cancelled++; this.speaking = false; }, speak(u: U) { assert.ok(!this.speaking, 'never two in the queue'); said.push(u.text); this.speaking = true; this.last = u; u.onstart(); } }, talk: boolean[] = [], a = new Announcer((on) => talk.push(on), synth as any), tick = () => new Promise((r) => setTimeout(r, 1));
  a.say('Round 2'); await tick(); a.say('3'); await tick(); assert.deepEqual(said, ['round 2', '3']); assert.equal(cancelled, 1); a.say('Hammer'); await tick(); assert.equal(said.length, 2, 'the count is not cut off by a title');
  a.say('ELBOW'); a.say('KNEE'); await tick(); assert.equal(said.at(-1), 'elbow, knee'); a.say('HEAD'); a.say('HEAD'); await tick(); assert.equal(said.at(-1), 'head'); a.say('K O'); await tick(); assert.equal(said.at(-1), 'K.O.');
  synth.last!.onend(); assert.equal(talk.at(-1), false); a.say('1'); a.hush(); await tick(); assert.equal(said.at(-1), 'K.O.'); synth.speak = () => { throw new Error('broken'); }; a.say('2'); await tick(); delete g.SpeechSynthesisUtterance; new Announcer(() => {}, null).say('1');
});
test('announcer: rather silent than a voice that sends the words to a server', async () => {
  const g = globalThis as any; g.SpeechSynthesisUtterance = class { text: string; constructor(t: string) { this.text = t; } }; let said = 0; const online = [{ name: 'Cloud Voice', lang: 'en-US', localService: false, default: true }];
  for (const voices of [online, []]) { const a = new Announcer(() => {}, { speaking: false, pending: false, getVoices: () => voices, addEventListener() {}, cancel() {}, speak() { said++; } } as any); a.say('Round 1'); await new Promise((r) => setTimeout(r, 2)); } delete g.SpeechSynthesisUtterance; assert.equal(said, 0);
});
