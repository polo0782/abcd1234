// 詰将棋・詰回避・必至回避の解説データを作る
// node explain.js <tsume|tsumi|hisshi> <入力json> <出力json>
'use strict';
const fs = require('fs');
const { Pos, Solver, moveKey, idx } = require('./tsume-engine.js');
const [mode, inFile, outFile] = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(inFile));
const W = 11;
const parse = (p, k) => {
  const NAMES = { P: 1, L: 2, N: 3, S: 4, G: 5, B: 6, R: 7 };
  if (k[1] === '*') return { drop: NAMES[k[0]], to: idx(+k[2], +k[3]) };
  return { from: idx(+k[0], +k[1]), to: idx(+k[2], +k[3]), promo: k[4] === '+' };
};
const rotK = k => k[1] === '*' ? k.slice(0, 2) + (10 - +k[2]) + (10 - +k[3]) : `${10 - +k[0]}${10 - +k[1]}${10 - +k[2]}${10 - +k[3]}${k.slice(4)}`;
function rotSfen(sfen) {
  const rows = sfen.split(' ')[0].split('/').map(row => { const c = []; let pro = false; for (const ch of row) { if (/\d/.test(ch)) { for (let i = 0; i < +ch; i++) c.push(''); continue; } if (ch === '+') { pro = true; continue; } c.push((pro ? '+' : '') + ch); pro = false; } return c; });
  const sw = c => c && c.replace(/[A-Za-z]/, x => (x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase()));
  const r2 = rows.reverse().map(r => r.reverse().map(sw));
  const enc = r2.map(r => { let s = '', e = 0; for (const c of r) { if (!c) { e++; continue; } if (e) { s += e; e = 0; } s += c; } if (e) s += e; return s; }).join('/');
  const h = sfen.split(' ')[2];
  return `${enc} b ${h === '-' ? '-' : h.replace(/[A-Za-z]/g, x => (x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase()))} 1`;
}
const mated = (p, d) => new Solver(p, 300000).or(d);
const mateLen = (p, max) => { for (let d = 1; d <= max; d += 2) if (mated(p, d)) return d; return 0; };
function firstMate(p, d) { // d手以内に詰ます初手
  const sv = new Solver(p, 300000);
  for (const m of p.checks()) { p.make(m, 0); const ok = sv.and(d - 1); p.unmake(m, 0); if (ok) return m; }
  return null;
}
function hisshiMove(p) {
  for (const m of p.legal(0)) {
    p.make(m, 0);
    if (p.inCheck(1) || !mated(p, 3)) { p.unmake(m, 0); continue; }
    const ds = p.legal(1); let all = ds.length > 0;
    for (const d of ds) { p.make(d, 1); const lose = mated(p, 3); p.unmake(d, 1); if (!lose) { all = false; break; } }
    p.unmake(m, 0);
    if (all) return m;
  }
  return null;
}
const sqDist = (a, b) => Math.max(Math.abs(a % W - b % W), Math.abs(((a / W) | 0) - ((b / W) | 0)));
const out = [];
let n = 0;
for (const prob of data) {
  n++;
  if (mode === 'tsume') {
    const p = Pos.fromSfen(prob.sfen), pv = prob.pv, steps = [];
    let d = pv.length;
    for (let i = 0; i < pv.length; i += 2) {
      const m = parse(p, pv[i]), tags = [];
      const kingBefore = p.king[1];
      // 不成が正解か
      if (!m.drop && !m.promo) { const pm = { ...m, promo: true }; if (p.checks().some(c => !c.drop && c.from === m.from && c.to === m.to && c.promo)) tags.push('nonpromo'); }
      // 他の王手と、その逃れ方（自然な手を優先して最大2つ）
      const sv = new Solver(p, 300000);
      const alts = [];
      const cands = p.checks().filter(c => moveKey(c) !== pv[i] && !(c.from === m.from && c.to === m.to && !c.drop && !m.drop));
      cands.sort((a, b) => sqDist(a.to, kingBefore) - sqDist(b.to, kingBefore) || ((b.drop ? 1 : 0) - (a.drop ? 1 : 0)));
      for (const c of cands) {
        if (alts.length >= 2) break;
        p.make(c, 0);
        let ref = null;
        for (const e of p.evasions(1)) { p.make(e, 1); const ok = !sv.or(d - 2); p.unmake(e, 1); if (ok) { ref = e; break; } }
        p.unmake(c, 0);
        if (ref) alts.push([moveKey(c), moveKey(ref)]);
      }
      // 打ち歩詰めになる歩打ち
      let uchifu = null;
      if (p.hand[0][1]) {
        for (let r = 1; r <= 9 && !uchifu; r++) for (let f = 1; f <= 9; f++) {
          const to = idx(f, r); if (!p.canDrop(0, 1, to)) continue;
          const mv = { drop: 1, to }; p.make(mv, 0);
          if (p.inCheck(1) && !p.evasions(1).length) uchifu = `P*${f}${r}`;
          p.unmake(mv, 0); if (uchifu) break;
        }
      }
      p.make(m, 0);
      // 両王手・開き王手
      const checkers = p.attackers(p.king[1], 0);
      if (checkers.length >= 2) tags.push('double');
      else if (checkers.length === 1 && checkers[0] !== m.to) tags.push('discover');
      let reply = null;
      if (i + 1 < pv.length) {
        reply = parse(p, pv[i + 1]);
        if (reply.to === m.to) tags.push(reply.from === p.king[1] ? 'sute-king' : 'sute');
        // 玉方の別の応手（早く詰む）を1つ
        let other = null;
        for (const e of p.evasions(1)) { if (moveKey(e) === pv[i + 1]) continue; p.make(e, 1); const L = mateLen(p, d - 2); p.unmake(e, 1); if (L && L < d - 1) { other = [moveKey(e), L]; break; } }
        steps.push({ tags, alts, uchifu, other });
        p.make(reply, 1);
      } else steps.push({ tags, alts, uchifu, other: null });
      d -= 2;
    }
    out.push({ ...prob, exp: steps });
  } else {
    // 受けの問題: 表示用（受け側＝先手）を回して、攻め方＝先手の向きで調べる
    const p = Pos.fromSfen(rotSfen(prob.sfen));
    p.make(parse(p, rotK(prob.first)), 0);
    const steps = [];
    for (let i = 0; i < prob.pv.length; i += 2) {
      const right = rotK(prob.pv[i]);
      const wrong = [];
      const rs = p.inCheck(1) ? p.evasions(1) : p.legal(1);
      for (const r of rs) {
        if (moveKey(r) === right) continue;
        if (wrong.length >= 6 && (mode !== 'hisshi' || wrong.some(w => w[1] === 'hisshi'))) break;
        p.make(r, 1);
        const L = mateLen(p, 7);
        if (L) { const fm = firstMate(p, L); wrong.push([rotK(moveKey(r)), 'mate', L, rotK(moveKey(fm))]); }
        else if (mode === 'hisshi') { const h = hisshiMove(p); if (h) wrong.push([rotK(moveKey(r)), 'hisshi', 0, rotK(moveKey(h))]); }
        p.unmake(r, 1);
      }
      // 間違いのうち、必至のひっかけを優先して見せる
      wrong.sort((a, b) => (b[1] === 'hisshi') - (a[1] === 'hisshi'));
      wrong.splice(3);
      const rm = parse(p, right);
      const kind = rm.from === p.king[1] ? 'king' : rm.drop ? 'drop' : p.b[rm.to] ? 'capture' : 'move';
      steps.push({ kind, wrong });
      p.make(rm, 1);
      if (i + 1 < prob.pv.length) p.make(parse(p, rotK(prob.pv[i + 1])), 0);
    }
    out.push({ ...prob, exp: steps });
  }
  if (n % 50 === 0) console.error(mode, n);
}
fs.writeFileSync(outFile, JSON.stringify(out));
console.log(mode, 'done', out.length);
