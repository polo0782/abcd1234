// 受け・しのぎの問題を探す。攻める側の局面をランダムに作り、180度回転して先手を受け側にする
const { mk } = require('./mk');
const { chromium } = require('playwright');
const fs = require('fs');
const T = {
  mino: { g: '82K 72S 61G 52G 91L 81N 93P 83P 73P 64P 54P', kf: 8, name: '美濃囲い' },
  yagura: { g: '22K 32G 43G 33S 11L 21N 13P 24P 34P 44P', kf: 2, name: '矢倉囲い' },
  funa: { g: '32K 41G 52G 42S 11L 21N 13P 23P 33P 43P', kf: 3, name: '舟囲い' },
  ana: { g: '91K 92L 81N 82S 71G 72G 93P 83P 73P 63P', kf: 9, name: '穴熊' },
  center: { g: '51K 41G 61G 11L 91L 43P 53P 63P', kf: 5, name: '居玉' }
};
const ATK = '59K 69G 49G 79S 39S 67P 57P 47P';
const PCS = ['+R', '+R', '+B', '+P', 'P', 'S', 'G', 'N', 'L'];
const HANDS = ['G', 'S', 'GS', 'GG', 'SN', 'GN', 'GP', 'SP', 'R', 'B', 'RG', 'BS', 'NP'];
const DHANDS = ['P', 'G', 'S', 'GP', 'SP', 'PP', 'GS', 'GG', 'SS'];
let seed = +process.argv[2] || 1;
const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
function sample(t) {
  const occ = new Set((t.g + ' ' + ATK).split(' ').map(x => x.slice(0, 2)));
  const pcs = []; const n = 1 + rnd(2);
  for (let i = 0; i < n; i++) {
    const pc = PCS[rnd(PCS.length)];
    for (let k = 0; k < 20; k++) {
      const f = Math.min(9, Math.max(1, t.kf - 3 + rnd(7))), r = 1 + rnd(5), sq = `${f}${r}`;
      if (occ.has(sq) || ((pc === 'P' || pc === 'L') && r === 1) || (pc === 'N' && r <= 2)) continue;
      occ.add(sq); pcs.push(sq + pc); break;
    }
  }
  return mk({ g: t.g, s: ATK + ' ' + pcs.join(' '), sh: HANDS[rnd(HANDS.length)], gh: DHANDS[rnd(DHANDS.length)] });
}
function rot(sfen) {
  const [b, , h] = sfen.split(' ');
  const rows = b.split('/').map(row => { const cells = []; let pro = false; for (const ch of row) { if (/\d/.test(ch)) { for (let i = 0; i < +ch; i++) cells.push(null); continue; } if (ch === '+') { pro = true; continue; } cells.push((pro ? '+' : '') + ch); pro = false; } return cells; });
  const nr = rows.reverse().map(r => r.reverse().map(c => c && (c.toUpperCase() === c ? c.toLowerCase() : c.toUpperCase())));
  const enc = nr.map(r => { let s = '', e = 0; for (const c of r) { if (!c) { e++; continue; } if (e) { s += e; e = 0; } s += c; } if (e) s += e; return s; }).join('/');
  const hand = h === '-' ? '-' : h.replace(/[A-Za-z]/g, x => x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase());
  return `${enc} b ${hand} 1`;
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file:///home/user/abcd1234/index.html');
  const res = [];
  for (const [name, t] of Object.entries(T)) {
    const sfens = []; for (let i = 0; i < (+process.argv[3] || 200); i++) sfens.push(rot(sample(t)));
    const r = await p.evaluate(sfens => {
      const D = window.__dev, out = [];
      const kind = (pos, m) => m.from && pos.board[m.from[0]][m.from[1]].t === 'K' ? 'king' : m.drop ? 'drop' : pos.board[m.to[0]][m.to[1]] ? 'capture' : 'move';
      for (const sfen of sfens) {
        const pos = D.parseSfen(sfen);
        if (D.inCheck(pos, 0) || D.inCheck(pos, 1) || !D.kingSq(pos, 0)) continue;
        if (D.mateIn1(pos, 1)) continue; // すでに1手詰めがある局面は除く
        const gm = D.legalMoves(pos, 1);
        for (const g of gm) {
          const q = D.after(pos, g, 1);
          const check = D.inCheck(q, 0);
          if (D.isMate(q, 0)) continue;
          if (!check && !D.mateIn1(q, 1)) continue; // 王手でも詰めろでもない
          const replies = D.legalMoves(q, 0);
          const surv = replies.filter(m => !D.mateIn1(D.after(q, m, 0), 1));
          if (!surv.length) continue; // 受けなし
          if (check ? (surv.length > 2 || replies.length < 3) : (surv.length > 10)) continue;
          const th = check ? null : D.mateIn1(q, 1);
          out.push({ sfen, first: D.moveKey(g), fn: D.notate(pos, g, 1, null), check, threat: th && D.notate(q, th, 1, g.to), nrep: replies.length,
            surv: surv.map(m => ({ k: D.moveKey(m), n: D.notate(q, m, 0, g.to), t: kind(q, m) })), ksq: D.kingSq(q, 0).join('') });
        }
      }
      return out;
    }, sfens);
    r.forEach(x => x.t = name); res.push(...r);
  }
  fs.writeFileSync(process.argv[4] || 'uke.json', JSON.stringify(res));
  console.log(res.length);
  await b.close();
})();
