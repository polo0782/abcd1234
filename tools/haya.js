const { chromium } = require('playwright');
const src = fs => fs;
const fs = require('fs');
const a = [...require('./cand7.json'), ...require('./cand13.json')];
function rot(sfen) {
  const [b, , h] = sfen.split(' ');
  const rows = b.split('/').map(row => { const cells = []; let pro = false; for (const ch of row) { if (/\d/.test(ch)) { for (let i = 0; i < +ch; i++) cells.push(null); continue; } if (ch === '+') { pro = true; continue; } cells.push((pro ? '+' : '') + ch); pro = false; } return cells; });
  const nr = rows.reverse().map(r => r.reverse().map(c => c && (c.toUpperCase() === c ? c.toLowerCase() : c.toUpperCase())));
  const enc = nr.map(r => { let s = '', e = 0; for (const c of r) { if (!c) { e++; continue; } if (e) { s += e; e = 0; } s += c; } if (e) s += e; return s; }).join('/');
  const hand = h === '-' ? '-' : h.replace(/[A-Za-z]/g, x => x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase());
  return `${enc} b ${hand} 1`;
}
const rotMove = k => k[1] === '*' ? k.slice(0, 2) + (10 - k[2]) + (10 - k[3]) : `${10 - k[0]}${10 - k[1]}${10 - k[2]}${10 - k[3]}${k.slice(4)}`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file:///home/user/abcd1234/index.html');
  const seen = new Set();
  for (const x of a) {
    const rs = rot(x.sfen), first = rotMove(x.move);
    if (seen.has(rs + first)) continue; seen.add(rs + first);
    const r = await p.evaluate(({ rs, first }) => {
      const D = window.__dev, pos = D.parseSfen(rs); const fm = D.parseMove(first);
      const fn = D.notate(pos, fm, 1, null); D.applyMove(pos, fm, 1);
      if (D.inCheck(pos, 0)) return null;
      const th = D.mateIn1(pos, 1);
      const defs = D.legalMoves(pos, 0).filter(m => !D.mateIn1(D.after(pos, m, 0), 1));
      const kd = defs.filter(m => m.from && pos.board[m.from[0]][m.from[1]].t === 'K');
      return { fn, th: D.notate(pos, th, 1, fm.to), all: defs.length, king: kd.map(m => D.moveKey(m) + D.notate(pos, m, 0, null)) };
    }, { rs, first });
    if (r && r.king.length) console.log(x.t, rs, first, r.fn, '→', r.th, 'defs', r.all, 'king', r.king.join(' '));
  }
  await b.close();
})();
