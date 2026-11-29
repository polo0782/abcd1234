// 王手で逃れる手を受けから除いて候補を作り直す
const { chromium } = require('playwright');
const fs = require('fs');
const all = [...JSON.parse(fs.readFileSync('uke1.json')), ...JSON.parse(fs.readFileSync('uke2.json'))];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file:///home/user/abcd1234/index.html');
  const out = await p.evaluate(all => {
    const D = window.__dev;
    return all.map(x => {
      const pos = D.parseSfen(x.sfen), g = D.parseMove(x.first), q = D.after(pos, g, 1);
      x.surv = x.surv.filter(s => !D.inCheck(D.after(q, D.parseMove(s.k), 0), 1));
      return x;
    }).filter(x => x.surv.length);
  }, all);
  // 同じ初手・同じ囲いの重複を除く
  const seen = new Set();
  const uniq = out.filter(x => { const k = x.t + x.first + x.surv.map(s => s.k).join(); if (seen.has(k)) return false; seen.add(k); return true; });
  fs.writeFileSync('uke_ref.json', JSON.stringify(uniq));
  console.log(all.length, '→', uniq.length);
  await b.close();
})();
