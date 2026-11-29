// 終盤テンプレートからランダムに局面を作り、詰めろが一意な問題を探す
const { mk } = require('./mk');
const { chromium } = require('playwright');
const T = {
  mino: { g: '82K 72S 61G 52G 91L 81N 93P 83P 73P 64P 54P', kf: 8 },
  yagura: { g: '22K 32G 43G 33S 11L 21N 13P 24P 34P 44P', kf: 2 },
  funa: { g: '32K 41G 52G 42S 11L 21N 13P 23P 33P 43P', kf: 3 },
  ana: { g: '91K 92L 81N 82S 71G 72G 93P 83P 73P 63P', kf: 9 },
  center: { g: '51K 41G 61G 11L 91L 43P 53P 63P', kf: 5 }
};
const SENTE = '59K 69G 49G 79S 39S 67P 57P 47P';
const PCS = ['+R', '+R', '+B', '+P', 'P', 'S', 'G', 'N', 'L'];
const HANDS = ['G', 'S', 'GS', 'GG', 'SS', 'GN', 'SN', 'GP', 'SP', 'R', 'B', 'GL', 'NN', 'RG', 'BS'];
let seed = +process.argv[2] || 1;
const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
function sample(t) {
  const occ = new Set((t.g + ' ' + SENTE).split(' ').map(x => x.slice(0, 2)));
  const pcs = [];
  const n = rnd(3);
  for (let i = 0; i < n; i++) {
    const pc = PCS[rnd(PCS.length)];
    for (let k = 0; k < 20; k++) {
      const f = Math.min(9, Math.max(1, t.kf - 3 + rnd(7))), r = 1 + rnd(5);
      const sq = `${f}${r}`;
      if (occ.has(sq)) continue;
      if ((pc === 'P' || pc === 'L') && r === 1) continue;
      if (pc === 'N' && r <= 2) continue;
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
    const sfens = []; for (let i = 0; i < +process.argv[3] || i < 250; i++) sfens.push(sample(t));
    const r = await p.evaluate(sfens => {
      const D = window.__dev, out = [];
      const esc = pos => { const k = D.kingSq(pos, 1); return D.targets(pos, ...k).filter(to => D.isLegal(pos, { from: k, to, promote: false }, 1)).length; };
      for (const sfen of sfens) {
        const pos = D.parseSfen(sfen);
        if (D.inCheck(pos, 1) || D.inCheck(pos, 0) || D.mateIn1(pos, 0)) continue;
        const ts = D.legalMoves(pos, 0).filter(m => D.isTsumero(pos, m));
        const keys = [...new Set(ts.map(m => D.moveKey(m).replace('+', '')))];
        if (keys.length !== 1) continue;
        const m = ts[0], q = D.after(pos, m, 0), mm = D.mateIn1(q, 0);
        out.push({ sfen, move: D.moveKey(m), n: D.notate(pos, m, 0, null), threat: D.notate(q, mm, 0, m.to), mate: D.moveKey(mm), e0: esc(pos), e1: esc(q) });
      }
      return out;
    }, sfens);
    r.forEach(x => x.t = name); res.push(...r);
  }
  console.log(JSON.stringify(res));
  await b.close();
})();
