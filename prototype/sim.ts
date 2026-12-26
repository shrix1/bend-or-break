// 40,000 matches of made-up players for a few versions of the points
const R = { start: 60, clear: 10, hit: 20, floor: 10, cap: 150 };
function match(pa: number[], pb: number[], r: typeof R, rnd = Math.random) {
  let la = 0, lb = 0, ko = [0, 0, 0], strikes = 0, behind = false, sudden = 0, ties = 0, capped = 0;
  for (let round = 0; round < 3; round++) {
    let a = r.start, b = r.start, out = false;
    for (let l = 0; l < 3 && !out; l++) for (let s = 0; s < 3 && !out; s++) { strikes++; const w = s === 2 ? 2 : 1, last = l === 2; const f = (v: number, p: number) => (rnd() < p ? Math.min(r.cap, v + r.clear * w) : Math.max(last ? 0 : r.floor, v - r.hit * w)); a = f(a, pa[round]); b = f(b, pb[round]); if (a === 0 || b === 0) out = true; }
    if (a === r.cap && b === r.cap) capped++;
    if (out) ko[round]++; const worth = round === 2 ? 2 : 1; if (a > b) la += worth; else if (b > a) lb += worth; else { ties++; la += worth; lb += worth; }
    if (round === 1 && Math.abs(la - lb) === 2) behind = true;
  }
  if (la === lb) sudden = 1; const winA = la === lb ? rnd() < pa[2] * (1 - pb[2]) / (pa[2] * (1 - pb[2]) + pb[2] * (1 - pa[2])) : la > lb;
  return { winA, ko, strikes, sudden, ties, behind, capped };
}
const run = (name: string, pa: number[], pb: number[], r = R) => { const N = 40000; let win = 0, s = 0, sd = 0, ties = 0, cap = 0; const ko = [0, 0, 0]; for (let i = 0; i < N; i++) { const m = match(pa, pb, r); win += +m.winA; s += m.strikes; sd += m.sudden; ties += m.ties; cap += m.capped; m.ko.forEach((k, j) => (ko[j] += k)); } console.log(name.padEnd(44), `A wins ${(win / N * 100).toFixed(0)}%  strikes ${(s / N).toFixed(1)}  K.O. easy/medium/hard ${ko.map((k) => (k / N * 100).toFixed(0)).join('/')}%  sudden death ${(sd / N * 100).toFixed(0)}%  equal rounds ${(ties / N).toFixed(2)} per match  both at the cap ${(cap / N * 100).toFixed(0)}%`); };
const equal = [0.85, 0.68, 0.55], better = [0.92, 0.78, 0.66], pro = [0.97, 0.9, 0.82];
for (const [n, r] of [['60, +10/-20, cap 150', R], ['60, +10/-20, cap 120', { ...R, cap: 120 }], ['50, +10/-15, cap 100', { start: 50, clear: 10, hit: 15, floor: 10, cap: 100 }], ['100, +10/-20, cap 200', { start: 100, clear: 10, hit: 20, floor: 10, cap: 200 }]] as [string, typeof R][]) { console.log('\n' + n); run('  equal friends', equal, equal, r); run('  one a bit better', better, equal, r); run('  two very good players', pro, pro, r); run('  pro against beginner', pro, equal, r); }
