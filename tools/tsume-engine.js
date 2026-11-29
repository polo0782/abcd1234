// 詰将棋用の高速エンジン（11x11 の番兵つき盤面、指して戻す方式）
// 駒: 1歩 2香 3桂 4銀 5金 6角 7飛 8玉, 成駒は +8（9と 10成香 11成桂 12成銀 14馬 15龍）。先手は正、後手は負。
'use strict';
const WALL = 99, W = 11;
const idx = (f, r) => r * W + f;
const STEP = {}, SLIDE = {};
const GOLD = [-11, -12, -10, -1, 1, 11];
STEP[1] = [-11]; STEP[2] = []; SLIDE[2] = [-11];
STEP[3] = [-23, -21]; STEP[4] = [-11, -12, -10, 10, 12]; STEP[5] = GOLD;
STEP[6] = []; SLIDE[6] = [-12, -10, 10, 12]; STEP[7] = []; SLIDE[7] = [-11, 11, -1, 1];
STEP[8] = [-11, -12, -10, -1, 1, 11, 10, 12];
for (const t of [9, 10, 11, 12]) STEP[t] = GOLD;
STEP[14] = [-11, 11, -1, 1]; SLIDE[14] = SLIDE[6]; STEP[15] = [-12, -10, 10, 12]; SLIDE[15] = SLIDE[7];
for (const t of [1, 3, 4, 5, 8, 9, 10, 11, 12]) SLIDE[t] = [];
const BASE = t => (t > 8 ? t - 8 : t);
const PROMOTABLE = t => t === 1 || t === 2 || t === 3 || t === 4 || t === 6 || t === 7;
// 方向ごとに「その方向に1歩で利く駒の種類」「その方向に走る駒の種類」を前計算
const stepHas = [new Map(), new Map()], slideHas = [new Map(), new Map()];
for (let side = 0; side < 2; side++) {
  const sg = side === 0 ? 1 : -1;
  for (let t = 1; t <= 15; t++) {
    if (!STEP[t]) continue;
    for (const v of STEP[t]) { const k = v * sg; if (!stepHas[side].has(k)) stepHas[side].set(k, new Set()); stepHas[side].get(k).add(t); }
    for (const v of SLIDE[t]) { const k = v * sg; if (!slideHas[side].has(k)) slideHas[side].set(k, new Set()); slideHas[side].get(k).add(t); }
  }
}
const ALLDIR = [-11, -12, -10, -1, 1, 11, 10, 12, -23, -21, 23, 21];
// Zobrist
let seed = 12345;
const rnd32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
const ZB = []; for (let i = 0; i < 121; i++) { ZB.push([]); for (let p = 0; p < 31; p++) ZB[i].push([rnd32(), rnd32()]); }
const ZH = []; for (let s = 0; s < 2; s++) { ZH.push([]); for (let t = 0; t < 8; t++) { ZH[s].push([]); for (let c = 0; c < 19; c++) ZH[s][t].push([rnd32(), rnd32()]); } }

class Pos {
  constructor() {
    this.b = new Int8Array(121).fill(WALL);
    for (let r = 1; r <= 9; r++) for (let f = 1; f <= 9; f++) this.b[idx(f, r)] = 0;
    this.hand = [new Int8Array(8), new Int8Array(8)];
    this.king = [-1, -1];
    this.h1 = 0; this.h2 = 0;
  }
  static fromSfen(sfen) {
    const p = new Pos(); const [bd, , hd] = sfen.split(' ');
    const MAP = { P: 1, L: 2, N: 3, S: 4, G: 5, B: 6, R: 7, K: 8 };
    bd.split('/').forEach((row, ri) => {
      let c = 0, pro = false;
      for (const ch of row) {
        if (/\d/.test(ch)) { c += +ch; continue; }
        if (ch === '+') { pro = true; continue; }
        const t = MAP[ch.toUpperCase()] + (pro ? 8 : 0), s = ch === ch.toUpperCase() ? 1 : -1;
        p.put(idx(9 - c, ri + 1), s * t); pro = false; c++;
      }
    });
    if (hd && hd !== '-') { let n = ''; for (const ch of hd) { if (/\d/.test(ch)) { n += ch; continue; } const side = ch === ch.toUpperCase() ? 0 : 1; const t = MAP[ch.toUpperCase()]; for (let i = 0; i < (n ? +n : 1); i++) p.addHand(side, t, 1); n = ''; } }
    return p;
  }
  put(i, v) { const o = this.b[i]; if (o) this.zb(i, o); this.b[i] = v; if (v) { this.zb(i, v); if (Math.abs(v) === 8) this.king[v > 0 ? 0 : 1] = i; } }
  zb(i, v) { const z = ZB[i][v + 15]; this.h1 ^= z[0]; this.h2 ^= z[1]; }
  addHand(side, t, d) { const c = this.hand[side][t]; let z = ZH[side][t][c]; this.h1 ^= z[0]; this.h2 ^= z[1]; this.hand[side][t] = c + d; z = ZH[side][t][c + d]; this.h1 ^= z[0]; this.h2 ^= z[1]; }
  key() { return this.h1 * 4294967296 + this.h2; }
  attacked(sq, side) { // side(0先手/1後手)の駒が sq に利いているか
    const sg = side === 0 ? 1 : -1, b = this.b;
    for (const v of ALLDIR) {
      const s = sq - v, x = b[s];
      if (x && x !== WALL && (x > 0) === (sg > 0)) { const set = stepHas[side].get(v); if (set && set.has(Math.abs(x))) return true; }
    }
    for (const v of [-11, 11, -1, 1, -12, -10, 10, 12]) {
      const set = slideHas[side].get(v); if (!set) continue;
      let s = sq - v;
      while (b[s] === 0) s -= v;
      const x = b[s];
      if (x && x !== WALL && (x > 0) === (sg > 0) && set.has(Math.abs(x))) return true;
    }
    return false;
  }
  inCheck(side) { const k = this.king[side]; return k >= 0 && this.attacked(k, 1 - side); }
  pseudo(side) {
    const sg = side === 0 ? 1 : -1, b = this.b, out = [];
    for (let r = 1; r <= 9; r++) for (let f = 1; f <= 9; f++) {
      const i = idx(f, r), x = b[i];
      if (!x || (x > 0) !== (sg > 0)) continue;
      const t = Math.abs(x);
      const add = to => {
        const tr = (to / W) | 0, fr = r;
        const zone = side === 0 ? (tr <= 3 || fr <= 3) : (tr >= 7 || fr >= 7);
        const depth = side === 0 ? tr : 10 - tr;
        const forced = ((t === 1 || t === 2) && depth === 1) || (t === 3 && depth <= 2);
        if (!forced) out.push({ from: i, to, promo: false });
        if (zone && PROMOTABLE(t)) out.push({ from: i, to, promo: true });
      };
      for (const v of STEP[t]) { const to = i + v * sg, y = b[to]; if (y === WALL || (y && (y > 0) === (sg > 0))) continue; add(to); }
      for (const v of SLIDE[t]) { let to = i + v * sg; while (true) { const y = b[to]; if (y === WALL || (y && (y > 0) === (sg > 0))) break; add(to); if (y) break; to += v * sg; } }
    }
    const h = this.hand[side];
    let pawnFiles = null;
    for (let t = 1; t <= 7; t++) {
      if (!h[t]) continue;
      if (t === 1 && !pawnFiles) { pawnFiles = new Set(); for (let r = 1; r <= 9; r++) for (let f = 1; f <= 9; f++) if (b[idx(f, r)] === sg) pawnFiles.add(f); }
      for (let r = 1; r <= 9; r++) {
        const depth = side === 0 ? r : 10 - r;
        if ((t === 1 || t === 2) && depth === 1) continue;
        if (t === 3 && depth <= 2) continue;
        for (let f = 1; f <= 9; f++) { if (b[idx(f, r)]) continue; if (t === 1 && pawnFiles.has(f)) continue; out.push({ drop: t, to: idx(f, r) }); }
      }
    }
    return out;
  }
  make(m, side) {
    const sg = side === 0 ? 1 : -1;
    if (m.drop) { this.addHand(side, m.drop, -1); this.put(m.to, sg * m.drop); m.cap = 0; return; }
    const x = this.b[m.from], y = this.b[m.to];
    m.cap = y;
    if (y) this.addHand(side, BASE(Math.abs(y)), 1);
    this.put(m.from, 0);
    this.put(m.to, m.promo ? x + 8 * sg : x);
  }
  unmake(m, side) {
    if (m.drop) { this.put(m.to, 0); this.addHand(side, m.drop, 1); return; }
    const x = this.b[m.to], sg = side === 0 ? 1 : -1;
    this.put(m.to, m.cap);
    if (m.cap) this.addHand(side, BASE(Math.abs(m.cap)), -1);
    this.put(m.from, m.promo ? x - 8 * sg : x);
  }
  legal(side) {
    const out = [];
    for (const m of this.pseudo(side)) {
      this.make(m, side);
      let ok = !this.inCheck(side);
      if (ok && m.drop === 1 && this.inCheck(1 - side) && !this.hasMove(1 - side)) ok = false; // 打ち歩詰め
      this.unmake(m, side);
      if (ok) out.push(m);
    }
    return out;
  }
  hasMove(side) {
    for (const m of this.pseudo(side)) { this.make(m, side); const ok = !this.inCheck(side); this.unmake(m, side); if (ok) return true; }
    return false;
  }
  attackers(sq, side) { // side の駒で sq に動ける駒のマス一覧
    const sg = side === 0 ? 1 : -1, b = this.b, out = [];
    for (const v of ALLDIR) {
      const s = sq - v, x = b[s];
      if (x && x !== WALL && (x > 0) === (sg > 0)) { const set = stepHas[side].get(v); if (set && set.has(Math.abs(x))) out.push(s); }
    }
    for (const v of [-11, 11, -1, 1, -12, -10, 10, 12]) {
      const set = slideHas[side].get(v); if (!set) continue;
      let s = sq - v, first = true;
      while (b[s] === 0) { s -= v; first = false; }
      const x = b[s];
      if (x && x !== WALL && (x > 0) === (sg > 0) && set.has(Math.abs(x)) && !(first && out.includes(s))) out.push(s);
    }
    return out;
  }
  addMove(out, from, to, side) {
    const x = Math.abs(this.b[from]), fr = (from / W) | 0, tr = (to / W) | 0;
    const zone = side === 0 ? (tr <= 3 || fr <= 3) : (tr >= 7 || fr >= 7);
    const depth = side === 0 ? tr : 10 - tr;
    const forced = ((x === 1 || x === 2) && depth === 1) || (x === 3 && depth <= 2);
    if (!forced) out.push({ from, to, promo: false });
    if (zone && PROMOTABLE(x)) out.push({ from, to, promo: true });
  }
  canDrop(side, t, to) {
    const r = (to / W) | 0, depth = side === 0 ? r : 10 - r;
    if (this.b[to]) return false;
    if ((t === 1 || t === 2) && depth === 1) return false;
    if (t === 3 && depth <= 2) return false;
    if (t === 1) { const f = to % W, sg = side === 0 ? 1 : -1; for (let rr = 1; rr <= 9; rr++) if (this.b[idx(f, rr)] === sg) return false; }
    return true;
  }
  evasions(side) { // 王手されている側の合法手
    const k = this.king[side], sg = side === 0 ? 1 : -1, b = this.b, cand = [];
    for (const v of STEP[8]) { const to = k + v, y = b[to]; if (y === WALL || (y && (y > 0) === (sg > 0))) continue; cand.push({ from: k, to, promo: false }); }
    const ch = this.attackers(k, 1 - side);
    if (ch.length === 1) {
      const c = ch[0];
      for (const a of this.attackers(c, side)) if (a !== k) this.addMove(cand, a, c, side);
      // 間に入る
      const d = c - k, dirs = [-11, 11, -1, 1, -12, -10, 10, 12];
      let step = 0;
      for (const v of dirs) { if (d % v === 0 && d / v > 1) { let s = k + v, ok = true; while (s !== c) { if (b[s] !== 0) { ok = false; break; } s += v; } if (ok && s === c) { step = v; break; } } }
      if (step) {
        for (let s = k + step; s !== c; s += step) {
          for (const a of this.attackers(s, side)) if (a !== k) this.addMove(cand, a, s, side);
          for (let t = 1; t <= 7; t++) if (this.hand[side][t] && this.canDrop(side, t, s)) cand.push({ drop: t, to: s });
        }
      }
    }
    const out = [];
    for (const m of cand) { this.make(m, side); const ok = !this.inCheck(side); this.unmake(m, side); if (ok) out.push(m); }
    return out;
  }
  checks() { // 先手の王手（合法）だけ
    const out = [], k = this.king[1], b = this.b, cand = [];
    for (let r = 1; r <= 9; r++) for (let f = 1; f <= 9; f++) {
      const i = idx(f, r), x = b[i];
      if (!(x > 0) || x === WALL) continue;
      const t = x;
      for (const v of STEP[t]) { const to = i + v, y = b[to]; if (y === WALL || y > 0) continue; this.addMove(cand, i, to, 0); }
      for (const v of SLIDE[t]) { let to = i + v; while (true) { const y = b[to]; if (y === WALL || y > 0) break; this.addMove(cand, i, to, 0); if (y) break; to += v; } }
    }
    for (let t = 1; t <= 7; t++) {
      if (!this.hand[0][t]) continue;
      const sqs = new Set();
      for (const v of STEP[t]) { const s = k - v; if (b[s] === 0) sqs.add(s); }
      for (const v of SLIDE[t]) { let s = k - v; while (b[s] === 0) { sqs.add(s); s -= v; } }
      for (const s of sqs) if (this.canDrop(0, t, s)) cand.push({ drop: t, to: s });
    }
    for (const m of cand) {
      this.make(m, 0);
      let ok = this.inCheck(1) && !this.inCheck(0);
      if (ok && m.drop === 1 && !this.evasions(1).length) ok = false; // 打ち歩詰め
      this.unmake(m, 0);
      if (ok) out.push(m);
    }
    return out;
  }
  checksOld() { // 先手の王手（合法）だけ
    const out = [];
    for (const m of this.pseudo(0)) {
      this.make(m, 0);
      let ok = this.inCheck(1) && !this.inCheck(0);
      if (ok && m.drop === 1 && !this.hasMove(1)) ok = false;
      this.unmake(m, 0);
      if (ok) out.push(m);
    }
    return out;
  }
}
const sqStr = i => `${i % W}${(i / W) | 0}`;
const NAMES = ['', 'P', 'L', 'N', 'S', 'G', 'B', 'R'];
const moveKey = m => m.drop ? `${NAMES[m.drop]}*${sqStr(m.to)}` : `${sqStr(m.from)}${sqStr(m.to)}${m.promo ? '+' : ''}`;

// 詰み探索（先手が攻め方）。nodes 上限を超えたら例外。
class Solver {
  constructor(pos, limit = 300000) { this.p = pos; this.tt = new Map(); this.nodes = 0; this.limit = limit; }
  or(d) { // 先手番: d 手以内に詰むか
    const k = this.p.key(), e = this.tt.get(k);
    if (e) { if (e.proof !== undefined && e.proof <= d) return true; if (e.dis !== undefined && e.dis >= d) return false; }
    if (++this.nodes > this.limit) throw new Error('limit');
    let res = false;
    for (const m of this.p.checks()) {
      this.p.make(m, 0); const r = this.and(d - 1); this.p.unmake(m, 0);
      if (r) { res = true; break; }
    }
    const ee = this.tt.get(k) || {};
    if (res) ee.proof = Math.min(ee.proof ?? 99, d); else ee.dis = Math.max(ee.dis ?? -1, d);
    this.tt.set(k, ee);
    return res;
  }
  and(d) { // 後手番（王手されている）: どう逃げても d 手以内に詰むか
    const ms = this.p.evasions(1);
    if (!ms.length) return true;
    if (d <= 0) return false;
    for (const m of ms) { this.p.make(m, 1); const r = this.or(d - 1); this.p.unmake(m, 1); if (!r) return false; }
    return true;
  }
  mateLen(max = 7) { for (let d = 1; d <= max; d += 2) if (this.or(d)) return d; return 0; }
  lenAfterDef(max) { for (let d = 1; d <= max; d += 2) if (this.or(d)) return d; return 99; }
}
module.exports = { Pos, Solver, moveKey, idx, sqStr };
