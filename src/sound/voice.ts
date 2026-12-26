/** The machine speaks: short, dry, one word at a time. A new word cuts off the old one; the count, body parts and orders always win. */
const PARTS = new Set(['head', 'neck', 'chest', 'belly', 'backside', 'shoulder', 'elbow', 'forearm', 'arm', 'hand', 'thigh', 'knee', 'shin', 'foot', 'leg', 'hip', 'body']);
/** orders that are only good if they come at once */
const ORDERS = new Set(['jump', 'duck', 'down', 'low', 'squat', 'lie down', 'flat', 'lean', 'step', 'left', 'right', 'lean left', 'lean right', 'step left', 'step right', 'side', 'get low', 'get small', 'step out', 'lean out', 'freeze', 'thin', 'sideways', 'stand', 'up', 'now', 'go']);
/** plain old computer voices first: they are on the computer, answer at once, and sound like a machine */
const LIKED = ['Fred', 'Ralph', 'Daniel', 'Alex', 'Microsoft David', 'Microsoft Mark', 'Samantha', 'Microsoft Zira', 'Karen'];
/** voices that sing, ring or whisper */
const ODD = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|grandma|grandpa|deranged|hysterical|princess|pipe/i;
export interface VoiceLike { name: string; lang: string; localService: boolean; default: boolean }
export function choose<V extends VoiceLike>(all: readonly V[]): V | null {
  const en = all.filter((v) => /^en([-_]|$)/i.test(v.lang) && !ODD.test(v.name)), home = en.filter((v) => v.localService);
  for (const n of LIKED) { const v = home.find((v) => v.name.startsWith(n)); if (v) return v; }
  return home.find((v) => v.default) ?? home[0] ?? null;
}
export const urgent = (text: string) => /^([0-9]|k\.? ?o\.?|double k\.? ?o\.?)$/.test(text) || PARTS.has(text) || ORDERS.has(text);

export class Announcer {
  private readonly synth: SpeechSynthesis | null; private readonly talk: (on: boolean) => void; private voice: SpeechSynthesisVoice | null = null;
  private next: string[] = []; private now: SpeechSynthesisUtterance | null = null; private first = false; private since = -9; private timer: ReturnType<typeof setTimeout> | undefined;
  /** `talk` is told when the machine starts and stops speaking, so that the music can step back */
  constructor(talk: (on: boolean) => void, synth = (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis ?? null) {
    this.talk = talk; this.synth = synth && typeof SpeechSynthesisUtterance !== 'undefined' ? synth : null;
    // the list of voices often arrives late
    try { this.synth?.getVoices(); this.synth?.addEventListener?.('voiceschanged', () => { this.voice = null; }); } catch { /* no voices, no words */ }
  }
  say(words: string) {
    if (!this.synth) return; const text = words.trim().toLowerCase(), hot = urgent(text); if (!text) return;
    if (this.next.length) { const old = this.next[0], both = PARTS.has(old) && PARTS.has(text); if (both) { if (!this.next.includes(text)) this.next.push(text); return; } if (urgent(old) && !hot) return; this.next = [text]; return; }
    if (this.now && this.first && !hot && performance.now() / 1000 - this.since < 0.6) return;
    // both players can be hit in the same moment: collect, then speak once
    this.next = [text]; queueMicrotask(() => this.speak());
  }
  private speak() {
    const s = this.synth, words = this.next; this.next = []; if (!s || !words.length) return;
    try {
      // only voices that live on this computer: words must not travel to a server to be spoken
      this.voice ??= choose(s.getVoices()); if (!this.voice) return;
      const hot = urgent(words[0]), u = new SpeechSynthesisUtterance(words.map((w) => w.replace(/k\.? ?o\.?$/, 'K.O.')).join(', ')); u.voice = this.voice; u.lang = this.voice.lang;
      u.rate = hot ? 1.2 : 1.08; u.pitch = 0.72; u.volume = 1; const over = () => { if (this.now === u) this.end(); };
      u.onstart = () => { if (this.now === u) this.talk(true); }; u.onend = over; u.onerror = over;
      if (s.speaking || s.pending) s.cancel(); this.now = u; this.first = hot; this.since = performance.now() / 1000; clearTimeout(this.timer); this.timer = setTimeout(over, 1200 + u.text.length * 110); s.speak(u);
    } catch { this.end(); }
  }
  private end() { clearTimeout(this.timer); this.now = null; this.talk(false); }
  hush() { this.next = []; if (!this.now) return; try { this.synth?.cancel(); } catch { /* it is quiet anyway */ } this.end(); }
}
