// 詰将棋をランダムに作り、条件を満たすものだけを集める
// node tsume-gen.js <seed> <試行回数> <出力json>
'use strict';
const fs = require('fs');
const { Pos, Solver, moveKey, idx } = require('./tsume-engine.js');
let seed = +process.argv[2] || 1;
seed = (seed * 2654435761) >>> 0 || 1;
const rnd = n => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed % n; };
const pick = a => a[rnd(a.length)];
const TOTAL = { P: 18, L: 4, N: 4, S: 4, G: 4, B: 2, R: 2 };
const KING_SQ = ['11', '21', '31', '41', '51', '12', '22', '32', '42', '52', '13', '23', '33'];
const DEF = ['P', 'P', 'G', 'G', 'S', 'S', 'N', 'L'];
const ATK = ['P', 'L', 'N', 'S', 'G', 'B', 'R', '+R', '+B', '+P', 'S', 'G'];
const HAND = ['G', 'S', 'N', 'L', 'B', 'R', 'P', 'G', 'S'];
function sample() {
  const b = {}; // "fr" -> {s:+1/-1, p}
  let k = pick(KING_SQ); if (rnd(2)) k = `${10 - +k[0]}${k[1]}`;
  const kf = +k[0], kr = +k[1];
  b[k] = { s: -1, p: 'K' };
  const near = (rad, rmax) => { for (let i = 0; i < 30; i++) { const f = kf - rad + rnd(2 * rad + 1), r = kr - 1 + rnd(rmax); if (f >= 1 && f <= 9 && r >= 1 && r <= 9 && !b[`${f}${r}`]) return [f, r]; } return null; };
  const nd = 1 + rnd(4);
  for (let i = 0; i < nd; i++) { const sq = near(2, 4); if (!sq) continue; const p = pick(DEF); if ((p === 'P' || p === 'L') && sq[1] === 9) continue; if (p === 'N' && sq[1] >= 8) continue; b[sq.join('')] = { s: -1, p }; }
  const na = 1 + rnd(3);
  for (let i = 0; i < na; i++) { const p = pick(ATK); const far = 'BRL'.includes(p.replace('+', '')); const sq = near(far ? 4 : 2, far ? 8 : 5); if (!sq) continue; if ((p === 'P' || p === 'L') && sq[1] === 1) continue; if (p === 'N' && sq[1] <= 2) continue; b[sq.join('')] = { s: 1, p }; }
  const hand = []; const nh = 1 + rnd(3) + (rnd(2)); for (let i = 0; i < nh; i++) hand.push(pick(HAND));
  // 枚数チェックと玉方の持ち駒（残り全部）
  const used = { P: 0, L: 0, N: 0, S: 0, G: 0, B: 0, R: 0 };
  for (const v of Object.values(b)) if (v.p !== 'K') used[v.p.replace('+', '')]++;
  for (const h of hand) used[h]++;
  for (const t in used) if (used[t] > TOTAL[t]) return null;
  // 二歩チェック
  for (const s of [1, -1]) { const files = new Set(); for (const [sq, v] of Object.entries(b)) if (v.s === s && v.p === 'P') { if (files.has(sq[0])) return null; files.add(sq[0]); } }
  const gh = Object.entries(TOTAL).map(([t, n]) => [t, n - used[t]]).filter(([, n]) => n > 0);
  const rows = [];
  for (let r = 1; r <= 9; r++) { let row = '', e = 0; for (let f = 9; f >= 1; f--) { const v = b[`${f}${r}`]; if (!v) { e++; continue; } if (e) { row += e; e = 0; } row += v.s > 0 ? v.p : v.p.toLowerCase(); } if (e) row += e; rows.push(row); }
  const hs = {}; for (const h of hand) hs[h] = (hs[h] || 0) + 1;
  const ORDER = ['R', 'B', 'G', 'S', 'N', 'L', 'P'];
  const sh = ORDER.filter(t => hs[t]).map(t => (hs[t] > 1 ? hs[t] : '') + t).join('');
  const ghs = ORDER.map(t => gh.find(x => x[0] === t)).filter(Boolean).map(([t, n]) => (n > 1 ? n : '') + t.toLowerCase()).join('');
  return `${rows.join('/')} b ${sh + ghs || '-'} 1`;
}
// 正解手順（PV）を作り、一意性などを確認する
let WHY = '';
function analyze(sfen, n) {
  const p = Pos.fromSfen(sfen);
  const sv = new Solver(p, 400000);
  const pv = [];
  let d = n;
  while (true) {
    // 攻め方: d 手以内に詰む王手が1つだけ
    const mates = [];
    for (const m of p.checks()) { p.make(m, 0); const ok = sv.and(d - 1); p.unmake(m, 0); if (ok) mates.push(m); }
    if (mates.length !== 1) { WHY = 'multi' + pv.length; return null; }
    const m = mates[0]; pv.push(moveKey(m)); p.make(m, 0);
    const evs = p.evasions(1);
    if (!evs.length) { // 詰み
      if (d !== 1) { WHY = 'early'; return null; }
      if (p.hand[0].some(c => c > 0)) { WHY = 'amari'; return null; } // 駒余り
      return pv;
    }
    // 玉方: 最長の応手。合駒（打つ手）が最長になるものは除外
    let best = null, bestLen = -1;
    for (const e of evs) { p.make(e, 1); const L = sv.lenAfterDef(d - 2); p.unmake(e, 1); if (L > bestLen || (L === bestLen && best.drop && !e.drop)) { bestLen = L; best = e; } }
    if (bestLen !== d - 2) { WHY = 'len'; return null; }
    if (best.drop) { WHY = 'aigoma'; return null; }
    pv.push(moveKey(best)); p.make(best, 1);
    d -= 2;
  }
}
const N = +process.argv[3] || 2000, out = [], seen = new Set(), st = { tried: 0, mate: 0, rej: 0, nul: 0, chk: 0, why: {} };
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const sfen = sample(); if (!sfen || seen.has(sfen)) { st.nul++; continue; } seen.add(sfen);
  const p = Pos.fromSfen(sfen);
  if (p.inCheck(1)) { st.chk++; continue; }
  let n = 0;
  try { n = new Solver(p, 200000).mateLen(7); } catch (e) { continue; }
  st.tried++;
  if (!n) continue;
  st.mate++;
  let pv = null;
  try { pv = analyze(sfen, n); } catch (e) { continue; }
  if (!pv) { st.rej++; st.why[WHY] = (st.why[WHY] || 0) + 1; continue; }
  out.push({ sfen, n, pv });
  if (out.length % 5 === 0) fs.writeFileSync(process.argv[4] || 'tsume.json', JSON.stringify(out));
}
fs.writeFileSync(process.argv[4] || 'tsume.json', JSON.stringify(out));
const c = {}; for (const x of out) c[x.n] = (c[x.n] || 0) + 1;
console.log(JSON.stringify(st), 'found', out.length, JSON.stringify(c), ((Date.now() - t0) / 1000).toFixed(0) + 's');
