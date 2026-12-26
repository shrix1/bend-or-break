/**
 * How sharp the picture may be. Down when the pictures come too slowly, up again when there has been room for a while (at most three times, so that it cannot swing).
 * If even the lowest resolution gains nothing, something else holds the pictures up, and the sharp picture comes back.
 */
export class Pace {
  scale: number; readonly high: number; readonly low: number; private first = 0; private stuck = false; private easy = 0; private ups = 0; private calm = -1;
  constructor(high: number, low = 0.75) { this.scale = this.high = high; this.low = low; }
  /** loading and warming up say nothing: do not judge for so many milliseconds */
  wait(now: number, ms: number) { this.calm = now + ms; }
  /** average time per picture over the last 90. True if the scale has changed. */
  judge(ms: number, now: number): boolean {
    if (this.calm < 0) this.wait(now, 4000); if (now < this.calm) return false; const was = this.scale;
    if (ms > 21) {
      this.easy = 0; if (this.stuck) return false;
      if (this.scale > this.low) { this.first ||= ms; this.scale = Math.max(this.low, this.scale - 0.25); } else if (this.first && ms > this.first * 0.9) { this.scale = this.high; this.stuck = true; this.first = 0; }
    } else if (ms > 17.5) this.easy = 0;
    else if (++this.easy > 12) { this.easy = 0; if (this.stuck) this.stuck = false; else if (this.scale < this.high && this.ups < 3) { this.ups++; this.first = 0; this.scale = Math.min(this.high, this.scale + 0.25); } }
    return this.scale !== was;
  }
}
