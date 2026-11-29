// gen4の結果から、受けの問題を選んで spec 用の JS を出力する
const fs = require('fs');
const files = process.argv.slice(2);
const all = files.flatMap(f => JSON.parse(fs.readFileSync(f)));
const NAME = { mino: '美濃囲い', yagura: '矢倉囲い', funa: '舟囲い', ana: '穴熊', center: '居玉' };
const RK = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const sqT = k => `${k[0]}${RK[+k[1]]}`;
const hw = s => s.replace(/[１-９]/g, d => String('１２３４５６７８９'.indexOf(d) + 1)); // 文中は半角数字
const used = new Set();
function choose(filter, n, score) {
  const c = all.filter(filter).sort((a, b) => score(a) - score(b));
  const out = [], tcount = {};
  for (const x of c) {
    const key = x.sfen.split(' ')[0];
    if (used.has(key) || (tcount[x.t] || 0) >= Math.ceil(n / 3)) continue;
    used.add(key); tcount[x.t] = (tcount[x.t] || 0) + 1; out.push(x);
    if (out.length >= n) break;
  }
  return out;
}
const base = x => ({ sfen: x.sfen, first: x.first, desc: `局面：先手は${NAME[x.t]}（玉${sqT(x.ksq)}）。` });
const tsumeNote = x => `後手が${hw(x.fn)}と指してきました。次に${hw(x.threat)}で詰む、詰めろです！`;
const isType = (s, dt) => s.t === dt && !(dt === 'king' && s.n.includes('同'));
function typed(dt, prompt, hintHead) {
  return x => {
    const ok = x.surv.filter(s => isType(s, dt));
    return { ...base(x), firstNote: tsumeNote(x), steps: [{ kind: 'defend', defType: dt, move: ok[0].k, prompt,
      hint: `${hintHead}例えば${hw(ok[0].n)}で受かります。`, after: '詰めろを受けました！ これで後手はすぐには詰ませられません。' }] };
  };
}
const res = {};
res.toru = choose(x => !x.check && x.surv.some(s => s.t === 'capture'), 4, x => x.surv.length)
  .map(typed('capture', '攻めてきた駒を取って、詰めろを受けよう。', '詰めろの元になっている駒を取れないか探そう。'));
res.utsu = choose(x => !x.check && x.surv.some(s => s.t === 'drop'), 4, x => x.surv.length)
  .map(typed('drop', '持ち駒を打って、詰めろを受けよう。', '相手が詰ます駒を打つ場所や、玉の逃げ道に駒を足そう。'));
res.nige = choose(x => !x.check && x.surv.some(s => isType(s, 'king')), 3, x => x.surv.length)
  .map(typed('king', '玉を逃がして、詰めろを受けよう。', '玉を1マス動かして、詰まない場所を探そう。'));
res.any = choose(x => !x.check && x.surv.length <= 3, 3, x => x.surv.length).map(x => ({ ...base(x), firstNote: tsumeNote(x),
  steps: [{ kind: 'defend', move: x.surv[0].k, prompt: '後手の詰めろを防ぐ手を指そう。',
    hint: `受かる手は${x.surv.length}通りだけ。例えば${hw(x.surv[0].n)}です。`, after: '詰めろを受けました！ これで後手はすぐには詰ませられません。' }] }));
res.shinogi = choose(x => x.check, 6, x => x.surv.length * 10 - x.nrep).map(x => ({ ...base(x),
  firstNote: `後手が${hw(x.fn)}と王手をかけてきました！`,
  steps: [{ kind: 'defend', move: x.surv[0].k, prompt: '王手をしのいで、次に詰まされない手を指そう。',
    hint: x.surv.length === 1 ? `しのげる手は${hw(x.surv[0].n)}だけです。` : `しのげる手は${hw(x.surv[0].n)}か${hw(x.surv[1].n)}です。`,
    after: 'しのぎました！ これで後手はすぐには詰ませられません。' }] }));
for (const [k, v] of Object.entries(res)) console.error(k, v.length, v.map(p => p.steps[0].move + '/' + p.desc).join(' | '));
fs.writeFileSync('uke_pick.json', JSON.stringify(res, null, 1));
