const fs = require('fs');
const APP = '/home/user/abcd1234/app.html';
let s = fs.readFileSync(APP, 'utf8');
const A = s.indexOf('const LESSONS = ['), B = s.indexOf('/* ---------- 将棋のルール');
const lit = s.slice(A + 'const LESSONS = '.length, s.lastIndexOf('];', B) + 1);
let lessons = eval('(' + lit + ')');
// 旧形式 → problems形式
lessons = lessons.map(l => {
  if (l.problems) return l;
  const intro = [...l.intro];
  let desc = '';
  let di = intro.findIndex(t => /^局面：|^平手の初期配置/.test(t));
  if (l.id === 'tsumero-uke') di = 1;
  if (di >= 0) desc = intro.splice(di, 1)[0];
  const p = { sfen: l.sfen, desc, steps: l.steps };
  if (l.first) { p.first = l.first; p.firstNote = l.firstNote; }
  if (l.showEscapes) p.showEscapes = true;
  const out = { id: l.id, cat: l.cat, title: l.title, yomi: l.yomi, intro, outro: l.outro };
  if (l.guard) out.guard = l.guard;
  out.problems = [p];
  return out;
});
delete require.cache[require.resolve('./spec')];
const spec = require('./spec');
const seen = id => lessons.find(l => l.id === id);
for (const { after, lesson } of spec.newLessons) {
  if (seen(lesson.id)) { seen(lesson.id).problems = lesson.problems; Object.assign(seen(lesson.id), lesson); continue; }
  const i = lessons.findIndex(l => l.id === after);
  lessons.splice(i + 1, 0, lesson);
}
for (const { after, lesson } of spec.tail || []) {
  if (seen(lesson.id)) { Object.assign(seen(lesson.id), lesson); continue; }
  lessons.splice(lessons.findIndex(l => l.id === after) + 1, 0, lesson);
}
for (const [id, probs] of Object.entries(spec.extra)) {
  const l = seen(id); if (!l) throw new Error('no lesson ' + id);
  l.problems = [l.problems[0], ...probs];
}
for (const [id, f] of Object.entries(spec.patch || {})) Object.assign(seen(id), f);
for (const { id, after } of spec.relocate || []) {
  const l = lessons.splice(lessons.findIndex(x => x.id === id), 1)[0];
  lessons.splice(lessons.findIndex(x => x.id === after) + 1, 0, l);
}
for (const l of lessons) { if (!spec.LV[l.id]) throw new Error('level? ' + l.id); l.level = spec.LV[l.id]; }
const json = '[\n' + lessons.map(l => {
  if (!l.problems.some(p => p.pv)) return JSON.stringify(l, null, 2);
  const { problems, ...rest } = l;
  const head = JSON.stringify(rest, null, 2);
  return head.slice(0, -2) + ',\n  "problems": [\n' + problems.map(p => '    ' + JSON.stringify(p)).join(',\n') + '\n  ]\n}';
}).join(',\n') + '\n]';
s = s.slice(0, A) + 'const LESSONS = ' + json + ';\n\n' + s.slice(B);
fs.writeFileSync(APP, s);
console.log(lessons.map(l => `${l.title}:${l.problems.length}`).join(' '));
