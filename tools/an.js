const { chromium } = require('playwright');
const C = {
  kihon2: '5g1nl/4gsk2/5pppp/9/9/9/3PPP3/9/2SGKGS2 b GG 1',
  kihon3: '5g1nl/4gsk2/5pppp/9/9/9/3PPP3/9/2SGKGS2 b GS 1',
  kihon4: 'l2gkg2l/9/2Nppp3/9/9/9/3PPP3/9/2SGKGS2 b R 1',
  ryu2: '5g1nl/4gsk2/5pppp/9/8+R/9/3PPP3/9/2SGKGS2 b G 1',
  ryu3: 'kng6/lsg6/pppp5/+R8/L8/9/3PPP3/9/2SGKGS2 b GS 1',
  ryu4: '5+R1nl/6gk1/5gs1p/5ppp1/9/9/3PPP3/9/2SGKGS2 b SS 1',
  shib2: 'l1Ggkg2l/9/3ppp3/9/2+R6/9/3PPP3/9/2SGKGS2 b GP 1',
  shib3: '5g1nl/4gsk2/5pppp/9/6+B2/9/3PPP3/9/2SGKGS2 b GP 1'
};
// 180度回転して先後を入れ替える
function rot(sfen) {
  const [b, , h] = sfen.split(' ');
  const rows = b.split('/').map(row => { const cells = []; let pro = false; for (const ch of row) { if (/\d/.test(ch)) { for (let i = 0; i < +ch; i++) cells.push(null); continue; } if (ch === '+') { pro = true; continue; } cells.push((pro ? '+' : '') + ch); pro = false; } return cells; });
  const nr = rows.reverse().map(r => r.reverse().map(c => c && (c.replace(/[a-z]/, x => x.toUpperCase()) === c ? c.toLowerCase() : c.toUpperCase())));
  const enc = nr.map(r => { let s = '', e = 0; for (const c of r) { if (!c) { e++; continue; } if (e) { s += e; e = 0; } s += c; } if (e) s += e; return s; }).join('/');
  const hand = h === '-' ? '-' : h.replace(/[A-Za-z]/g, x => x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase());
  return `${enc} b ${hand} 1`;
}
const rotMove = k => k[1] === '*' ? k.slice(0, 2) + (10 - k[2]) + (10 - k[3]) : `${10 - k[0]}${10 - k[1]}${10 - k[2]}${10 - k[3]}${k.slice(4)}`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file:///home/user/abcd1234/index.html');
  for (const [name, sfen] of Object.entries(C)) {
    const r = await p.evaluate(({ sfen }) => {
      const D = window.__dev, pos = D.parseSfen(sfen);
      const ts = D.legalMoves(pos, 0).filter(m => D.isTsumero(pos, m));
      const m = ts[0], q = D.after(pos, m, 0);
      const kq = D.kingSq(q, 1);
      // 受けにならない後手の手（玉から遠い順）
      const replies = D.legalMoves(q, 1).filter(g => D.mateIn1(D.after(q, g, 1), 0))
        .map(g => ({ g, d: Math.abs((g.from || g.to)[0] - kq[0]) + (g.drop ? 5 : 0) + (g.from && q.board[g.from[0]][g.from[1]].t === 'K' ? 9 : 0) }))
        .sort((a, b) => b.d - a.d).slice(0, 4).map(x => D.moveKey(x.g) + ' ' + D.notate(q, x.g, 1, m.to));
      const mates = {};
      for (const rk of replies) { const g = D.parseMove(rk.split(' ')[0]); const q2 = D.after(q, g, 1); const mm = D.mateIn1(q2, 0); mates[rk] = D.moveKey(mm) + ' ' + D.notate(q2, mm, 0, g.to); }
      return { ts: ts.map(D.moveKey), n: D.notate(pos, m, 0, null), threat: D.notate(q, D.mateIn1(q, 0), 0, m.to), mates };
    }, { sfen });
    const rs = rot(sfen), first = rotMove(r.ts[0]);
    const d = await p.evaluate(({ rs, first }) => {
      const D = window.__dev, pos = D.parseSfen(rs); D.applyMove(pos, D.parseMove(first), 1);
      if (D.inCheck(pos, 0)) return 'check!';
      const th = D.mateIn1(pos, 1);
      const defs = D.legalMoves(pos, 0).filter(m => !D.mateIn1(D.after(pos, m, 0), 1));
      return { threat: th && D.moveKey(th), defs: defs.map(D.moveKey) };
    }, { rs, first });
    console.log(name, JSON.stringify(r), '\n   rot', rs, 'first', first, JSON.stringify(d));
  }
  await b.close();
})();
