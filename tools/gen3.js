const { mk } = require('./mk');
const { chromium } = require('playwright');
const theme = process.argv[2];
const T = theme === 'hara' ? [
  { g: '51K 41G 61G 11L 91L 43P 53P 63P', kf: 5, kr: 1 },
  { g: '42K 32G 31S 11L 21N 13P 23P 33P 53P', kf: 4, kr: 2 },
  { g: '32K 41G 52G 42S 11L 21N 13P 23P 33P 43P', kf: 3, kr: 2 },
  { g: '22K 32G 31S 11L 21N 13P 23P 33P', kf: 2, kr: 2 },
  { g: '62K 72G 71S 91L 81N 93P 83P 73P 63P 53P', kf: 6, kr: 2 },
] : [
  { g: '12K 11L 21N 22S 32G 23P 33P', kf: 1, kr: 2 },
  { g: '12K 11L 21N 32G 22S 23P 33P 14P', kf: 1, kr: 2 },
  { g: '13K 11L 21N 22G 23S 24P 33P', kf: 1, kr: 3 },
  { g: '11K 21N 22G 12L 23P 32S 13P', kf: 1, kr: 1 },
  { g: '92K 91L 81N 82G 72S 83P 73P', kf: 9, kr: 2 },
];
const SENTE = '59K 69G 49G 79S 39S 67P 57P 47P';
const PCS = theme === 'hara' ? ['+R', '+B', '+P', 'S', 'G', 'N', 'L', 'P'] : ['+R', '+B', 'L', 'N', 'S', 'G', '+P', 'P'];
const HANDS = theme === 'hara' ? ['S', 'G', 'GS', 'SS', 'SN', 'SP'] : ['P', 'GP', 'SP', 'NP', 'LP', 'RP'];
const list = [];
for (const t of T) {
  const occ = new Set((t.g + ' ' + SENTE).split(' ').map(x => x.slice(0, 2)));
  for (const pc of PCS) for (let f = Math.max(1, t.kf - 3); f <= Math.min(9, t.kf + 3); f++) for (let r = 1; r <= 5; r++) {
    const sq = `${f}${r}`; if (occ.has(sq)) continue;
    if ((pc === 'P' || pc === 'L') && r === 1) continue; if (pc === 'N' && r <= 2) continue;
    for (const h of HANDS) list.push(mk({ g: t.g, s: SENTE + ' ' + sq + pc, sh: h }));
  }
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file:///home/user/abcd1234/index.html');
  const out = [];
  for (let i = 0; i < list.length; i += 200) {
    const r = await p.evaluate(({ sfens, theme }) => {
      const D = window.__dev, out = [];
      for (const sfen of sfens) {
        const pos = D.parseSfen(sfen);
        if (D.inCheck(pos, 1) || D.inCheck(pos, 0) || D.mateIn1(pos, 0)) continue;
        const ts = D.legalMoves(pos, 0).filter(m => D.isTsumero(pos, m));
        if (!ts.length || ts.length > 2) continue;
        const k = D.kingSq(pos, 1);
        const ok = m => theme === 'hara'
          ? (m.drop && 'SG'.includes(m.drop) && m.to[1] === k[1] && Math.abs(m.to[0] - k[0]) === 1)
          : ((m.drop === 'P' || (m.from && pos.board[m.from[0]][m.from[1]].t === 'P' && !pos.board[m.from[0]][m.from[1]].pr)) && (m.to[0] === 1 || m.to[0] === 9));
        if (!ts.every(ok)) continue;
        const m = ts[0], q = D.after(pos, m, 0), mm = D.mateIn1(q, 0);
        out.push(`${ts.map(D.moveKey).join(',').padEnd(10)} ${D.notate(pos, m, 0, null).padEnd(7)} → ${D.notate(q, mm, 0, m.to).padEnd(8)} ${D.moveKey(mm).padEnd(6)} ${sfen}`);
      }
      return out;
    }, { sfens: list.slice(i, i + 200), theme });
    out.push(...r);
  }
  console.log(list.length + ' searched'); console.log(out.join('\n'));
  await b.close();
})();
