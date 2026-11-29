// 生成した詰将棋を集め、重複（左右反転を含む）を除いて300問を選ぶ
// node tsume-select.js <結果jsonのディレクトリ> <出力json>
'use strict';
const fs = require('fs');
const dir = process.argv[2], outFile = process.argv[3];
let all = [];
for (const f of fs.readdirSync(dir)) if (/^r\d+\.json$/.test(f)) all = all.concat(JSON.parse(fs.readFileSync(`${dir}/${f}`)));
const mirror = sfen => sfen.split(' ')[0].split('/').map(row => { const cells = []; let pro = false; for (const ch of row) { if (/\d/.test(ch)) { for (let i = 0; i < +ch; i++) cells.push(''); continue; } if (ch === '+') { pro = true; continue; } cells.push((pro ? '+' : '') + ch); pro = false; } return cells.reverse().join(','); }).join('/');
const canon = sfen => { const a = sfen.split(' ')[0].split('/').map(row => { const cells = []; let pro = false; for (const ch of row) { if (/\d/.test(ch)) { for (let i = 0; i < +ch; i++) cells.push(''); continue; } if (ch === '+') { pro = true; continue; } cells.push((pro ? '+' : '') + ch); pro = false; } return cells.join(','); }).join('/'); const b = mirror(sfen); return (a < b ? a : b) + ' ' + sfen.split(' ')[2]; };
const uniq = new Map();
for (const x of all) { const k = canon(x.sfen); if (!uniq.has(k)) uniq.set(k, x); }
const by = { 1: [], 3: [], 5: [], 7: [] };
for (const x of uniq.values()) by[x.n].push(x);
const want = { 1: 70, 3: 110, 5: 80, 7: 40 };
let s = 20240601;
const rnd = n => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// 足りない手数の分は、ほかの手数で埋める（長い手数を優先）
const pickN = {};
let rest = 300;
for (const n of [7, 5, 3, 1]) { pickN[n] = Math.min(want[n], by[n].length); rest -= pickN[n]; }
for (const n of [5, 3, 7, 1]) { const add = Math.min(rest, by[n].length - pickN[n]); pickN[n] += add; rest -= add; }
let chosen = [];
for (const n of [1, 3, 5, 7]) chosen = chosen.concat(shuffle(by[n]).slice(0, pickN[n]));
shuffle(chosen);
fs.writeFileSync(outFile, JSON.stringify(chosen.map(x => ({ sfen: x.sfen, pv: x.pv }))));
console.log('pool', all.length, 'unique', uniq.size, 'available', JSON.stringify(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length]))), 'chosen', chosen.length, JSON.stringify(pickN));
