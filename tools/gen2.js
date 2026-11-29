// テーマ別に終盤局面を探す: hara(腹銀・腹金), hashi(端歩)
const { mk } = require('./mk');
const { chromium } = require('playwright');
const theme = process.argv[2];
const T = theme === 'hara' ? {
  center: { g: '51K 41G 61G 11L 91L 43P 53P 63P', kf: 5, kr: 1 },
  k42: { g: '42K 32G 52S 11L 21N 13P 23P 33P 43P 53P', kf: 4, kr: 2 },
  k62: { g: '62K 72G 71S 91L 81N 93P 83P 73P 63P 53P', kf: 6, kr: 2 },
  funa: { g: '32K 41G 52G 42S 11L 21N 13P 23P 33P 43P', kf: 3, kr: 2 },
} : {
  e12: { g: '12K 11L 21N 22S 32G 13P 23P 33P', kf: 1, kr: 2 },
  e92: { g: '92K 91L 81N 82G 72S 93P 83P 73P', kf: 9, kr: 2 },
  e13: { g: '13K 11L 21N 22G 23S 14P 24P 33P', kf: 1, kr: 3 },
};
const SENTE = '59K 69G 49G 79S 39S 67P 57P 47P';
const PCS = theme === 'hara' ? ['+R', '+B', '+P', 'P', 'S', 'G', 'N', 'L', '+R'] : ['+R', '+B', 'L', 'N', 'S', 'G', '+P', 'P'];
const HANDS = theme === 'hara' ? ['S', 'G', 'GS', 'SS', 'SN', 'SP', 'GP', 'GG', 'SL', 'RS', 'BS'] : ['P', 'GP', 'SP', 'NP', 'LP', 'PP', 'GSP', 'RP', 'BP'];
let seed = +process.argv[3] || 1;
const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
function sample(t) {
  const occ = new Set((t.g + ' ' + SENTE).split(' ').map(x => x.slice(0, 2)));
  const pcs = []; const n = rnd(3);
  for (let i = 0; i < n; i++) {
    const pc = PCS[rnd(PCS.length)];
    for (let k = 0; k < 20; k++) {
      const f = Math.min(9, Math.max(1, t.kf - 3 + rnd(7))), r = 1 + rnd(6), sq = `${f}${r}`;
      if (occ.has(sq) || ((pc === 'P' || pc === 'L') && r === 1) || (pc === 'N' && r <= 2)) continue;
      occ.add(sq); pcs.push(sq + pc); break;
    }
  }
  return mk({ g: t.g, s: SENTE + ' ' + pcs.join(' '), sh: HANDS[rnd(HANDS.length)] });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file:///home/user/abcd1234/index.html');
  const res = [];
  for (const [name, t] of Object.entries(T)) {
    const sfens = []; for (let i = 0; i < (+process.argv[4] || 150); i++) sfens.push(sample(t));
    const r = await p.evaluate(({ sfens, theme }) => {
      const D = window.__dev, out = [];
      for (const sfen of sfens) {
        const pos = D.parseSfen(sfen);
        if (D.inCheck(pos, 1) || D.inCheck(pos, 0) || D.mateIn1(pos, 0)) continue;
        const ts = D.legalMoves(pos, 0).filter(m => D.isTsumero(pos, m));
        const keys = [...new Set(ts.map(m => D.moveKey(m).replace('+', '')))];
        if (keys.length !== 1) continue;
        const m = ts[0], k = D.kingSq(pos, 1);
        if (theme === 'hara' && !(m.drop && 'SG'.includes(m.drop) && m.to[1] === k[1] && Math.abs(m.to[0] - k[0]) === 1)) continue;
        if (theme === 'hashi' && !(((m.drop === 'P') || (m.from && pos.board[m.from[0]][m.from[1]].t === 'P')) && (m.to[0] === 1 || m.to[0] === 9))) continue;
        const q = D.after(pos, m, 0), mm = D.mateIn1(q, 0);
        out.push({ sfen, move: D.moveKey(m), n: D.notate(pos, m, 0, null), threat: D.notate(q, mm, 0, m.to), mate: D.moveKey(mm) });
      }
      return out;
    }, { sfens, theme });
    r.forEach(x => x.t = name); res.push(...r);
  }
  const seen = new Set();
  for (const x of res) { const k = x.t + x.n + x.threat; if (seen.has(k)) continue; seen.add(k); console.log(x.t.padEnd(7), x.n.padEnd(8), '→', x.threat.padEnd(9), x.mate.padEnd(6), x.sfen); }
})().then(() => process.exit(0));
