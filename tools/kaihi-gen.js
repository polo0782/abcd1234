// 詰回避・必至回避の問題を作る（攻め方＝先手の視点で探索し、最後に盤を180度回して受け側を先手にする）
// node kaihi-gen.js <tsumi|hisshi> <seed> <試行回数> <出力json>
'use strict';
const fs = require('fs');
const { Pos, Solver, moveKey } = require('./tsume-engine.js');
const type = process.argv[2], OUT = process.argv[5];
let seed = ((+process.argv[3] || 1) * 2654435761) >>> 0 || 1;
const rnd = n => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed % n; };
const pick = a => a[rnd(a.length)];
const TOTAL = { P: 18, L: 4, N: 4, S: 4, G: 4, B: 2, R: 2 };
const KING_SQ = ['11', '21', '31', '41', '51', '12', '22', '32', '42', '52', '13', '23', '33'];
const DEF = ['P', 'P', 'G', 'G', 'S', 'S', 'N', 'L'];
const ATK = ['P', 'L', 'N', 'S', 'G', 'B', 'R', '+R', '+B', '+P', 'S', 'G'];
const HAND = ['G', 'S', 'N', 'L', 'B', 'R', 'P', 'G', 'S'];
const DHAND = ['', '', 'P', 'G', 'S', 'GP', 'SP', 'N', 'L'];
function sample() {
  const b = {};
  let k = pick(KING_SQ); if (rnd(2)) k = `${10 - +k[0]}${k[1]}`;
  const kf = +k[0], kr = +k[1];
  b[k] = { s: -1, p: 'K' };
  const near = (rad, rmax) => { for (let i = 0; i < 30; i++) { const f = kf - rad + rnd(2 * rad + 1), r = kr - 1 + rnd(rmax); if (f >= 1 && f <= 9 && r >= 1 && r <= 9 && !b[`${f}${r}`]) return [f, r]; } return null; };
  const nd = 1 + rnd(4);
  for (let i = 0; i < nd; i++) { const sq = near(2, 4); if (!sq) continue; const p = pick(DEF); if ((p === 'P' || p === 'L') && sq[1] === 9) continue; if (p === 'N' && sq[1] >= 8) continue; b[sq.join('')] = { s: -1, p }; }
  const na = 1 + rnd(3);
  for (let i = 0; i < na; i++) { const p = pick(ATK); const far = 'BRL'.includes(p.replace('+', '')); const sq = near(far ? 4 : 2, far ? 8 : 5); if (!sq) continue; if ((p === 'P' || p === 'L') && sq[1] === 1) continue; if (p === 'N' && sq[1] <= 2) continue; b[sq.join('')] = { s: 1, p }; }
  const hand = []; const nh = 1 + rnd(3); for (let i = 0; i < nh; i++) hand.push(pick(HAND));
  const dh = pick(DHAND).split('').filter(Boolean);
  const used = { P: 0, L: 0, N: 0, S: 0, G: 0, B: 0, R: 0 };
  for (const v of Object.values(b)) if (v.p !== 'K') used[v.p.replace('+', '')]++;
  for (const h of hand.concat(dh)) used[h]++;
  for (const t in used) if (used[t] > TOTAL[t]) return null;
  for (const s of [1, -1]) { const files = new Set(); for (const [sq, v] of Object.entries(b)) if (v.s === s && v.p === 'P') { if (files.has(sq[0])) return null; files.add(sq[0]); } }
  const rows = [];
  for (let r = 1; r <= 9; r++) { let row = '', e = 0; for (let f = 9; f >= 1; f--) { const v = b[`${f}${r}`]; if (!v) { e++; continue; } if (e) { row += e; e = 0; } row += v.s > 0 ? v.p : v.p.toLowerCase(); } if (e) row += e; rows.push(row); }
  const ORDER = ['R', 'B', 'G', 'S', 'N', 'L', 'P'];
  const enc = (arr, low) => { const c = {}; for (const h of arr) c[h] = (c[h] || 0) + 1; return ORDER.filter(t => c[t]).map(t => (c[t] > 1 ? c[t] : '') + (low ? t.toLowerCase() : t)).join(''); };
  return `${rows.join('/')} b ${(enc(hand) + enc(dh, true)) || '-'} 1`;
}
const LIMIT = 150000;
// 攻め方（先手）番の局面で、d手以内に詰むか（探索しきれなければ例外）
const mated = (p, d) => { const sv = new Solver(p, LIMIT); return sv.or(d); };
// 攻め方番: 王手でない一手で、受け方がどう指しても3手以内に詰む（必至）手があるか
function hasHisshi(p) {
  for (const m of p.legal(0)) {
    p.make(m, 0);
    if (p.inCheck(1)) { p.unmake(m, 0); continue; }
    // 必至なら少なくとも詰めろ（受け方が何もしなければ3手以内に詰む）のはず
    if (!mated(p, 3)) { p.unmake(m, 0); continue; }
    const ds = p.legal(1);
    // 玉の手・取る手を先に調べると早く反証できる
    ds.sort((a, b) => ((b.from === p.king[1]) - (a.from === p.king[1])) || ((b.cap ? 1 : 0) - (a.cap ? 1 : 0)));
    let all = ds.length > 0;
    for (const d of ds) { p.make(d, 1); const lose = mated(p, 3); p.unmake(d, 1); if (!lose) { all = false; break; } }
    p.unmake(m, 0);
    if (all) return moveKey(m);
  }
  return null;
}
// 受け方番の局面で、安全な応手（詰まない／必至もかからない）を最大2つまで集める
function safeReplies(p, needHisshi) {
  const rs = p.inCheck(1) ? p.evasions(1) : p.legal(1), safe = [];
  let trap = false; // 詰みはしないが必至がかかる応手があるか
  // まず3手詰めで安く絞り、残ったものだけ7手まで読む
  const cand = rs.filter(r => { p.make(r, 1); const m = mated(p, 3); p.unmake(r, 1); return !m; });
  if (!cand.length) return { safe, n: rs.length, trap };
  for (const r of cand) {
    p.make(r, 1);
    let ok = !mated(p, 7);
    if (ok && needHisshi) { const h = hasHisshi(p); if (h) { ok = false; trap = true; } }
    p.unmake(r, 1);
    if (ok) { safe.push(r); if (safe.length > 1) break; }
  }
  return { safe, n: rs.length, trap };
}
const out = [], seen = new Set(), st = { tried: 0, cand: 0, found: 0, lim: 0 };
const N = +process.argv[4] || 1000, t0 = Date.now();
for (let it = 0; it < N; it++) {
  const sfen = sample(); if (!sfen || seen.has(sfen)) continue; seen.add(sfen);
  const p = Pos.fromSfen(sfen);
  if (p.inCheck(1)) continue;
  st.tried++;
  // 攻め方の一手目（王手、または詰めろ）を探す
  let found = null;
  const firsts = p.checks();
  for (let i = firsts.length - 1; i > 0; i--) { const j = rnd(i + 1); [firsts[i], firsts[j]] = [firsts[j], firsts[i]]; }
  try {
    for (const a1 of firsts.slice(0, 60)) {
      p.make(a1, 0);
      const chk = p.inCheck(1);
      const sr = safeReplies(p, type === 'hisshi');
      if (sr.safe.length === 1 && sr.n >= 2 && (type !== 'hisshi' || sr.trap)) {
        st.cand++;
        // 連続でしのぐ手順を作る
        const pv = [moveKey(sr.safe[0])]; const made = [[sr.safe[0], 1]];
        p.make(sr.safe[0], 1);
        for (let k = 0; k < 2; k++) {
          let next = null;
          for (const c of p.checks()) {
            p.make(c, 0);
            const s2 = safeReplies(p, type === 'hisshi');
            if (s2.safe.length === 1 && s2.n >= 2) { next = [c, s2.safe[0]]; p.unmake(c, 0); break; }
            p.unmake(c, 0);
          }
          if (!next) break;
          pv.push(moveKey(next[0]), moveKey(next[1]));
          p.make(next[0], 0); p.make(next[1], 1); made.push([next[0], 0], [next[1], 1]);
        }
        for (let i = made.length - 1; i >= 0; i--) p.unmake(made[i][0], made[i][1]);
        found = { sfen, first: moveKey(a1), check: chk, pv, n: (pv.length + 1) / 2 };
        p.unmake(a1, 0);
        break;
      }
      p.unmake(a1, 0);
    }
  } catch (e) { st.lim++; continue; }
  if (found) { out.push(found); st.found++; if (out.length % 3 === 0) fs.writeFileSync(OUT, JSON.stringify(out)); }
}
fs.writeFileSync(OUT, JSON.stringify(out));
const c = {}; for (const x of out) c[x.n] = (c[x.n] || 0) + 1;
console.log(type, JSON.stringify(st), JSON.stringify(c), ((Date.now() - t0) / 1000).toFixed(0) + 's');
