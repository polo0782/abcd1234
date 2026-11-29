// 駒リストからSFENを作る。トークン: 筋段+駒 (例 "28R", "19+R")。s=先手, g=後手
function mk({ s = '', g = '', sh = '', gh = '' }) {
  const b = {};
  const put = (list, gote) => list.trim().split(/\s+/).filter(Boolean).forEach(t => {
    const f = +t[0], r = +t[1], pc = t.slice(2);
    const key = `${f}${r}`;
    if (b[key]) throw new Error('重複 ' + key);
    if (!/^\+?[PLNSGBRK]$/.test(pc)) throw new Error('駒 ' + t);
    b[key] = gote ? pc.toLowerCase() : pc;
  });
  put(s, false); put(g, true);
  const rows = [];
  for (let r = 1; r <= 9; r++) {
    let row = '', e = 0;
    for (let f = 9; f >= 1; f--) {
      const p = b[`${f}${r}`];
      if (!p) { e++; continue; }
      if (e) { row += e; e = 0; }
      row += p;
    }
    if (e) row += e;
    rows.push(row);
  }
  const hand = (sh + gh.toLowerCase()) || '-';
  return `${rows.join('/')} b ${hand} 1`;
}
const SENTE_BASE = '99L 89N 79S 69G 59K 49G 39S 29N 19L';
module.exports = { mk, SENTE_BASE };
