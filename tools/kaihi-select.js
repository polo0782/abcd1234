// 詰回避・必至回避の生成結果を、受け側＝先手の向きに回して選ぶ
// node kaihi-select.js <ディレクトリ> <t|h> <最大数> <出力json>
'use strict';
const fs = require('fs');
const [dir, pre, maxS, outFile] = process.argv.slice(2);
let all = [];
for (const f of fs.readdirSync(dir)) if (f.startsWith(pre) && f.endsWith('.json')) all = all.concat(JSON.parse(fs.readFileSync(`${dir}/${f}`)));
const cells = sfen => sfen.split(' ')[0].split('/').map(row => { const c = []; let pro = false; for (const ch of row) { if (/\d/.test(ch)) { for (let i = 0; i < +ch; i++) c.push(''); continue; } if (ch === '+') { pro = true; continue; } c.push((pro ? '+' : '') + ch); pro = false; } return c; });
const enc = rows => rows.map(r => { let s = '', e = 0; for (const c of r) { if (!c) { e++; continue; } if (e) { s += e; e = 0; } s += c; } if (e) s += e; return s; }).join('/');
const swap = c => c && c.replace(/[A-Za-z]/, x => (x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase()));
function rotSfen(sfen) {
  const rows = cells(sfen).reverse().map(r => r.reverse().map(swap));
  const h = sfen.split(' ')[2];
  return `${enc(rows)} b ${h === '-' ? '-' : h.replace(/[A-Za-z]/g, x => (x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase()))} 1`;
}
const rotMove = k => k[1] === '*' ? k.slice(0, 2) + (10 - +k[2]) + (10 - +k[3]) : `${10 - +k[0]}${10 - +k[1]}${10 - +k[2]}${10 - +k[3]}${k.slice(4)}`;
const canon = sfen => { const a = cells(sfen).map(r => r.join(',')).join('/'), b = cells(sfen).map(r => r.reverse().join(',')).join('/'); return (a < b ? a : b) + sfen.split(' ')[2]; };
const uniq = new Map();
for (const x of all) { const k = canon(x.sfen) + x.first; if (!uniq.has(k)) uniq.set(k, x); }
let s = 777;
const rnd = n => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const by = { 1: [], 2: [], 3: [] };
for (const x of uniq.values()) by[x.n].push(x);
const max = +maxS;
// 長い手順を優先して入れ、残りを1手で埋める
let chosen = [...shuffle(by[3]), ...shuffle(by[2])].slice(0, Math.min(max, Math.round(max * 0.6)));
chosen = chosen.concat(shuffle(by[1]).slice(0, max - chosen.length));
if (chosen.length < max) chosen = chosen.concat([...by[3], ...by[2]].filter(x => !chosen.includes(x)).slice(0, max - chosen.length));
shuffle(chosen);
const kind = pre === 'h' ? 'hisshi' : 'tsumi';
fs.writeFileSync(outFile, JSON.stringify(chosen.map(x => ({ sfen: rotSfen(x.sfen), first: rotMove(x.first), pv: x.pv.map(rotMove), kaihi: kind }))));
console.log(kind, 'pool', all.length, 'unique', uniq.size, JSON.stringify(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length]))), 'chosen', chosen.length);
