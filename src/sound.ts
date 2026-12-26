/**
 * Everything the players hear, made from nothing: no files, nothing from the internet.
 * sound/synth.ts makes tones, effects.ts and songs.ts say which, desk.ts mixes, voice.ts speaks, clock.ts keeps the beat.
 */
import { Clock, Drift, Head } from './sound/clock.ts';
import { Band, Desk, LATE } from './sound/desk.ts';
import type { Effect } from './sound/effects.ts';
import { MACHINE, songs } from './sound/songs.ts';
import { Announcer } from './sound/voice.ts';
export type { Effect } from './sound/effects.ts';

/** seconds of music that are handed to the sound card in advance: a picture may take that long without a gap in the song */
const AHEAD = 0.35;
export class Sound {
  on = false; muted = false;
  /** the slow machine under Steel: 0 = silent, 1 = easy, 2 = medium, 3 = hard. Stays silent while a song plays. */
  beat = 0;
  private ctx: AudioContext | null = null; private desk: Desk | null = null; private away = false; private timer: ReturnType<typeof setTimeout> | undefined; private ready = 0;
  private readonly clock = new Clock(); private readonly drift = new Drift(); private readonly voice = new Announcer((on) => this.desk?.speaking(on));
  private head: Head | null = null; private song: string | null = null; private band: Band | null = null; private known: string[] = [];
  private machine: { band: Band; level: number; at: number; n: number } | null = null;

  /** Seconds on the clock that music runs on: `performance.now() / 1000`, minus the time the game spent in the background. The same with sound and without; never jumps. */
  time() { return this.clock.time(); }
  /** the machine speaks: a new word cuts off the old one */
  say(text: string) { if (this.on && !this.muted && !this.away) this.voice.say(text); }
  /**
   * A song, or null for silence (fades out in 0.4 s). Returns when its first beat falls, on the clock of time(): four beats of count-in lie before it, at least 1.6 s.
   * Beat n is heard at t0 + n * 60 / bpm, for as long as the song runs, whether the sound is on or off.
   */
  music(song: string | null): { t0: number; bpm: number } {
    this.band?.fade(); this.band = null; this.head = null; this.song = null; const now = this.time(), s = song ? songs()[song] : null; if (!song || !s) return { t0: now + 0.1, bpm: 120 };
    this.quit(); this.song = song; this.head = new Head(now, s.bpm); if (this.desk) this.join(); return { t0: this.head.t0, bpm: s.bpm };
  }
  /** the game goes to the background and comes back */
  pause(away: boolean) { this.away = away; this.clock.hold(away); if (away) this.voice.hush(); this.settle(); }
  /** is it really to be heard? Browsers hold the sound card back until somebody has clicked, or, in Chrome, until the camera is on. */
  get live() { return this.on && this.ctx?.state === 'running'; }
  /** switch on, unless somebody has switched it off with M. Call it at every click and key, and when the camera comes on: whichever the browser accepts first. */
  wake() { if (this.muted) return; if (!this.on) this.start(); else if (this.ctx?.state === 'suspended' && !this.away) void this.ctx.resume(); }
  start() {
    if (!this.ctx) { try { this.ctx = new AudioContext(); } catch { return; } this.desk = new Desk(this.ctx, false); this.desk.stock(); this.desk.learn(MACHINE.flatMap((m) => m.notes), 0.25, 'machine', false); }
    this.on = true; this.muted = false; this.settle(); if (this.head && !this.band) this.join();
  }
  stop() { this.on = false; this.voice.hush(); this.settle(); }
  /** runs or rests: a resting sound card costs nothing */
  private settle() {
    const { ctx, desk } = this; if (!ctx || !desk) return; clearTimeout(this.timer); const run = this.on && !this.away; desk.open(run);
    if (run) { void ctx.resume(); this.ready = ctx.currentTime + 0.08; this.drift.reset(); } else { desk.recall(); this.quit(); this.timer = setTimeout(() => void ctx.suspend(), 90); }
  }
  /** the band learns the song (a little every picture) and plays from where the song is now. Two songs are remembered. */
  private join() {
    const id = this.song!, desk = this.desk!; this.known = [id, ...this.known.filter((k) => k !== id)]; for (const old of this.known.splice(2)) desk.forget(old);
    this.band = new Band(desk, songs()[id]); this.band.learn();
  }
  private quit() { this.machine?.band.fade(0.15); this.machine = null; }

  /**
   * An effect, now. `pan` -1 left .. 1 right.
   * `k`: count 0..2 climbs; pick 1 = confirmed; cube 0..10 climbs a scale; swing 0..2 = faster and higher. Repeated sounds vary by themselves.
   * Not everything is loudest at once: `wind` peaks after 0.3 s and ends after 0.38 s, `rush` peaks after 0.9 s, `swing` after 0.15 s, `charge` rises for 1 s and stops short, `shape` locks after 0.44 s.
   */
  play(what: Effect, k = 0, pan = 0) {
    const { ctx, desk } = this; if (!this.on || this.away || !ctx || !desk) return; const t = ctx.currentTime + 0.004; desk.effect(what, k, pan, t);
    // the count is the beat: the machine falls into step with it
    const m = this.machine; if (what === 'count' && m) { const beat = t + 1, off = ((m.at + (4 - (m.n % 4)) % 4 * 0.25 - beat + 0.5) % 1 + 1) % 1 - 0.5; if (Math.abs(off) < 0.07) m.at -= off; else { desk.recall(); m.at = t + 0.25; m.n = k * 4 + 1; } }
  }
  /** call every frame */
  tick() {
    const { ctx, desk } = this; if (!this.on || this.away || !ctx || !desk) return; desk.work(this.band ? 5 : 3); if (ctx.state !== 'running' || ctx.currentTime < this.ready) return;
    if (this.head && this.band) {
      const now = this.time(), off = this.drift.feed(this.heard() - now); if (this.drift.sure) for (const n of this.head.due(now, now + AHEAD)) this.band.step(n, this.head.at(n) + off);
    } else if (this.beat) {
      const now = ctx.currentTime, level = Math.max(1, Math.min(3, this.beat)); let m = this.machine;
      if (!m || m.level !== level) { this.quit(); const band = new Band(desk, MACHINE[level - 1], 'machine'); band.learn(); m = this.machine = { band, level, at: now + 0.1, n: 0 }; }
      if (m.at < now - 0.02) m.at += Math.ceil((now - m.at) / 0.25) * 0.25; while (m.at < now + 0.15) { m.band.step(m.n++, m.at); m.at += 0.25; }
    } else if (this.machine) this.quit();
  }
  /** the moment on the sound card's clock that has to be scheduled now to be heard now: speakers, above all wireless ones, are late */
  private heard() {
    const c = this.ctx!, s = c.getOutputTimestamp?.(), a = c.currentTime; let t = a - (c.baseLatency || 0) - (c.outputLatency || 0);
    if (s?.contextTime && s.performanceTime) { const x = s.contextTime + (performance.now() - s.performanceTime) / 1000; if (x <= a + 0.02 && x > a - 0.6) t = x; } return t - LATE;
  }
}
