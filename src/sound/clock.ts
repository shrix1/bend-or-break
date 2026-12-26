/**
 * The clock that songs and obstacles share. It is the clock of the browser, not of the sound card, so nothing changes when the sound is switched on or off.
 * It stands still while the game is in the background, because then the game stands still too.
 */
export class Clock {
  private lost = 0; private held: number | null = null; private readonly now: () => number;
  constructor(now = () => performance.now() / 1000) { this.now = now; }
  time() { return (this.held ?? this.now()) - this.lost; }
  hold(away: boolean) { const t = this.now(); if (away) this.held ??= t; else if (this.held !== null) { this.lost += t - this.held; this.held = null; } }
}
/** Where a song is: steps are sixteenths, step 0 is the first beat, the count-in is negative. */
export class Head {
  readonly t0: number; readonly step: number; readonly bpm: number; next = -16;
  constructor(now: number, bpm: number) { this.bpm = bpm; this.step = 15 / bpm; this.t0 = now + Math.max(1.6, 16 * this.step + 0.15); }
  at(n: number) { return this.t0 + n * this.step; }
  /** forget what was missed: go on with the next step after `now` */
  seek(now: number) { this.next = Math.max(-16, Math.ceil((now - this.t0) / this.step - 1e-6)); }
  /** the steps that begin before `until`, each one exactly once; steps that are already over are left out */
  *due(now: number, until: number) { if (this.at(this.next) < now - 0.02) this.seek(now); while (this.at(this.next) < until) { const n = this.next++; yield n; } }
}
/** Follows the distance between two clocks: averages at first, then calmly. A few odd readings are a stumble; if they stay, the distance really is another one. */
export class Drift {
  value = NaN; private n = 0; private odd = 0;
  reset() { this.n = this.odd = 0; this.value = NaN; }
  /** enough readings to play by? */
  get sure() { return this.n >= 6; }
  feed(x: number) {
    const e = x - this.value; if (this.n && Math.abs(e) > 0.012) { if (++this.odd > 5) this.reset(); else return this.value; } else this.odd = 0;
    this.n++; this.value = this.n === 1 ? x : this.value + e * Math.max(0.03, 1 / this.n); return this.value;
  }
}
