/** What the players read from three metres away. Every size is a share of the picture height. */
import type { Bar } from './judge.ts';
import { figure, sign } from './sign.ts';
import { POSES, type Pose } from './body.ts';

const el = (cls: string, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; };
import { RULES } from './rules.ts';
import { SHAPES, type ShapeId } from './course.ts';
import { mirror } from './body.ts';
import type { Choice, Shot } from './game.ts';
export const FULL = RULES.full;

export class Hud {
  readonly root = el('hud');
  private readonly sides = [0, 1].map((i) => el(`side p${i + 1}`, `<div class="bar"><i class="lost"></i><i class="fill"></i><i class="ticks"></i><u></u></div><div class="pts"></div><div class="lamps"></div>`));
  private readonly mid = el('mid', '<b></b><span></span>'); private readonly count = el('count');
  private readonly calls = [0, 1].map((i) => el(`call p${i + 1}`)); private readonly band = el('band'); private readonly layer = el('layer'); private readonly line = el('note');
  private shown = [0, 0];
  constructor(host: HTMLElement) { this.root.append(...this.sides, this.mid, this.count, ...this.calls, this.band, this.layer, this.line); host.append(this.root); }

  points(i: number, v: number, now = false) {
    const s = this.sides[i], fill = s.querySelector<HTMLElement>('.fill')!, lost = s.querySelector<HTMLElement>('.lost')!, k = Math.max(0, Math.min(1, v / FULL));
    const less = v < this.shown[i];
    s.classList.toggle('low', v <= 40); fill.style.transform = `scaleX(${k})`; lost.style.transitionDelay = less && !now ? '.55s' : '0s'; lost.style.transitionDuration = now || !less ? '0s' : '.35s'; lost.style.transform = `scaleX(${k})`;
    s.querySelector('.pts')!.textContent = String(v); this.shown[i] = v;
    if (!now) { s.classList.remove('up', 'down'); void s.offsetWidth; s.classList.add(less ? 'down' : 'up'); }
  }
  names(n: string[]) { this.sides.forEach((s, i) => s.setAttribute('data-name', n[i])); }
  /** round lamps: easy 1, medium 1, hard 2 */
  lamps(won: number[][]) { this.sides.forEach((s, i) => { s.querySelector('.lamps')!.innerHTML = [0, 1, 2].map((k) => `<i class="${won[i].includes(k) ? 'on' : ''}"></i>`).join(''); }); }
  level(n: number, word: string) { this.mid.innerHTML = `<b>${n}</b><span>${word}</span><em>${Array.from({ length: 9 }, (_, i) => `<i class="${i + 1 < n ? 'done' : i + 1 === n ? 'now' : ''}"></i>`).join('')}</em>`; }
  /** this strike counts double */
  double(on: boolean) { this.root.classList.toggle('x2', on); }
  board(on: boolean) { this.root.classList.toggle('board', on); }
  tick(n: number | '') { this.count.innerHTML = n === '' ? '' : `<b style="animation-duration:${1}s">${n}</b>`; }
  call(i: number, kind: 'clear' | 'hit' | 'info' | '', big = '', small = '') { const c = this.calls[i]; c.className = `call p${i + 1} ${kind}`; c.innerHTML = kind ? `<b>${big}</b>${small ? `<span>${small}</span>` : ''}` : ''; }
  banner(big = '', small = '', cls = '') { this.band.className = `band ${cls} ${big ? 'in' : ''}`; if (big) this.band.innerHTML = `<div><b>${big}</b>${small ? `<span>${small}</span>` : ''}</div>`; }
  /** any extra picture on top: title, cards, photo wall */
  extra(html = '', cls = '') { this.layer.className = `layer ${cls}`; this.layer.innerHTML = html; }
  /** small line for whoever sits at the computer */
  note(t: string, busy = false) { this.line.textContent = t; this.line.className = `note ${t ? 'in' : ''} ${busy ? 'busy' : ''}`; }
  /** what each player has to do to stand well */
  join(tips: { side: number; text: string; good: boolean; ghost: boolean }[]) { const h = tips.map((t) => `${t.ghost ? this.ghost(t.side) : ''}<div class="tip p${t.side + 1} ${t.good ? 'good' : ''}">${t.text}</div>`).join(''); if (h !== this.tips || !this.layer.classList.contains('join')) { this.tips = h; this.extra(h, 'join'); } }
  private tips = '';
  say(t: string) { return `<div class="say">${t}</div>`; }
  /** everything off that belongs to one moment */
  clear() { this.extra(); this.banner(); this.double(false); this.tick(''); this.call(0, ''); this.call(1, ''); }
  cards(pairs: [Bar[], string][][]) { this.extra(pairs.map((two, i) => `<div class="picks p${i + 1}">${two.map(([b, n], k) => `<div class="pick k${k}">${sign(b, null, n)}<s></s>${HAND}</div>`).join('')}</div>`).join(''), 'choose'); }
  chosen(i: number, k: number) { const n = this.layer.querySelectorAll(`.picks.p${i + 1} .pick`); n[k]?.classList.add('hold'); return () => { n[k]?.classList.add('fly'); n[1 - k]?.classList.add('gone'); }; }
  /** every steel shape there is, to choose one */
  wall(ids: ShapeId[], hands: boolean) { this.extra(`<div class="wall">${ids.map((id) => { const v = SHAPES[id], q = POSES[v.way]; return `<button data-shape="${id}" title="${v.name}">${sign(v.bars, v.way.endsWith('Left') ? mirror(q) : q, v.name)}</button>`; }).join('')}</div>${this.say(hands ? 'ONE HAND: NEXT. BOTH: TAKE IT' : 'CHOOSE ANY SHAPE')}<div class="after"><button data-start="menu">Menu</button></div>`, 'live'); }
  /** the shape that would be taken now */
  point(id: string) { this.layer.querySelectorAll('[data-shape]').forEach((b) => b.classList.toggle('at', b.getAttribute('data-shape') === id)); }
  taken(id: string) { this.layer.querySelector(`[data-shape="${id}"]`)?.classList.add('on'); }
  /** the camera is on: hands can start the game from three metres away */
  hands(on: boolean) { this.layer.querySelector('.hands')?.toggleAttribute('hidden', !on); }
  /** browsers stay silent until somebody has clicked or pressed a key once */
  mute(on: boolean) { this.root.classList.toggle('mute', on); }
  /** start screen: what, who, how long */
  menu(c: Choice, camera: boolean, have: string[]) {
    const b = (attr: string, v: string, t: string, on: boolean) => `<button data-${attr}="${v}" class="${on ? 'on' : ''}">${t}</button>`, r = c.rounds.length > 1 ? 'all' : String(c.rounds[0]);
    return `<div class="menu"><div class="modes">${([['steel', 'Steel'], ['cubes', 'Cubes'], ['sabers', 'Sabers'], ['mix', 'Mix']] as const).filter(([v]) => have.length > 1 && (v === 'mix' ? have.length > 2 : have.includes(v))).map(([v, t]) => b('mode', v, t, c.mode === v)).join('')}</div><div class="opts">${b('solo', '1', '1 player', c.solo)}${b('solo', '0', '2 players', !c.solo)}<i></i>${b('rounds', 'all', 'Full match', r === 'all')}${b('rounds', '0', 'Easy', r === '0')}${b('rounds', '1', 'Medium', r === '1')}${b('rounds', '2', 'Hard', r === '2')}</div><div class="go"><button data-start="play">START</button><button data-start="any" class="small">Any steel shape</button><span class="hands"${camera ? '' : ' hidden'}>or raise both hands</span></div></div>`;
  }
  photos(shots: Shot[], title: string, cls: string) {
    this.extra(`<div class="score ${cls}">${title}</div><div class="sheet">${shots.map((s, i) => `<figure class="p${s.side + 1} ${s.hit ? 'hit' : 'clear'}" style="--i:${i}"></figure>`).join('')}</div><div class="say">HANDS UP: REMATCH</div><div class="after"><button data-start="save">Save the photos</button><button data-start="menu">Menu</button></div>`, 'photos live');
    this.layer.querySelectorAll('figure').forEach((f, i) => f.append(shots[i].canvas));
  }
  ghost(i: number, cls = '') { return `<div class="ghost p${i + 1} ${cls}"><svg viewBox="0 0 1.24 1.32">${figure([], POSES.stand, { body: '#fff', paper: 'transparent' })}</svg></div>`; }
}
const HAND = '<svg class="hand" viewBox="0 0 24 30"><path d="M7 29V17L3.4 12.6a2 2 0 0 1 3-2.6L8 11.6V4a1.8 1.8 0 0 1 3.6 0v6-7.4a1.8 1.8 0 0 1 3.6 0V10 4a1.8 1.8 0 0 1 3.6 0v7.4-3a1.7 1.7 0 0 1 3.4 0V19c0 3-1.2 4.600-2.200 6V29Z" fill="#fff" stroke="#101113" stroke-width="1.600" stroke-linejoin="round"/></svg>';
export const LOGO = `<div class="logo" aria-label="Bend or Break"><div class="bend">${[...'BEND'].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('')}</div><u></u><div class="or">OR</div><div class="break"><span>BREAK</span><span aria-hidden="true">BREAK</span></div></div>`;
