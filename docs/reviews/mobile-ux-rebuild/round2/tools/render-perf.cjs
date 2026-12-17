/**
 * Render the E1/E2 sampling results (post + pre, four conditions each) into
 * evidence/perf/summary.md. ASCII console output; markdown is UTF-8.
 */
const fs = require('fs');
const path = require('path');
const dir = path.resolve(__dirname, '../evidence/perf');
const conds = ['exclusive-cold', 'exclusive-warm', 'stressed-cold', 'stressed-warm'];
const E1 = 800;
const E2 = 3000;
const rows = [];
for (const pkg of ['post', 'pre']) {
  for (const c of conds) {
    const file = path.join(dir, pkg + '-' + c + '.json');
    if (!fs.existsSync(file)) { rows.push({ pkg, c, missing: true }); continue; }
    const j = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    rows.push({ pkg, c, j });
  }
}
const num = (v) => (v == null ? '-' : String(Math.round(v * 10) / 10));
const lines = [];
lines.push('# E1 / E2 采样汇总（自动生成）');
lines.push('');
lines.push('> 由 \'tools/render-perf.cjs\' 从 \'evidence/perf/<label>.json\' 生成。时间单位 ms。');
lines.push('');
lines.push('| 包 | 条件 | 安装版本 | 提交 n | 提交 p50 | 提交 p95 | 提交 max | E1≤' + E1 + ' | 继续 n | 继续 p50 | 继续 p95 | 继续 max | E2≤' + E2 + ' | 未可操作 | quay_error | 进程段 | 主机受压进程 |');
lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  if (r.missing) {
    lines.push('| ' + r.pkg + ' | ' + r.c + ' | - | 缺失 | - | - | - | - | - | - | - | - | - | - | - | - | - |');
    continue;
  }
  const j = r.j;
  const a = j.commitToReadable || {};
  const b = j.continueToPlayable || {};
  const e1 = a.p95 == null ? '-' : (a.p95 <= E1 ? 'PASS' : 'FAIL');
  const e2 = b.p95 == null ? '-' : (b.p95 <= E2 ? 'PASS' : 'FAIL');
  lines.push('| ' + r.pkg + ' | ' + r.c + ' | ' + (j.package || '?') + '/' + (j.versionCode || '?') + ' | ' + (a.n ?? 0)
    + ' | ' + num(a.p50) + ' | ' + num(a.p95) + ' | ' + num(a.max) + ' | ' + e1
    + ' | ' + (b.n ?? 0) + ' | ' + num(b.p50) + ' | ' + num(b.p95) + ' | ' + num(b.max) + ' | ' + e2
    + ' | ' + (j.continuePairsNotPlayable ?? '-') + ' | ' + (j.quayErrors ?? '-') + ' | ' + (j.processRuns ?? '-')
    + ' | ' + (j.hostLoadProcesses ?? '-') + ' |');
}
function pool(pkg, field, stat) {
  const all = [];
  for (const r of rows) {
    if (r.pkg !== pkg || r.missing) continue;
    const s = r.j[field] && r.j[field].samples ? r.j[field].samples : null;
    const arr = r.j[field === 'commitToReadable' ? 'commitSamples' : 'continueSamples'] || [];
    for (const v of arr) if (typeof v === 'number' && v >= 0) all.push(v);
  }
  all.sort((x, y) => x - y);
  if (!all.length) return null;
  const pick = (p) => all[Math.max(0, Math.ceil(p * all.length) - 1)];
  return { n: all.length, p50: pick(0.5), p95: pick(0.95), max: all[all.length - 1] };
}
lines.push('');
lines.push('## 四条件合并（仅汇总，不替代逐条件）');
lines.push('');
lines.push('| 包 | 提交 n | 提交 p50 | 提交 p95 | 提交 max | E1≤' + E1 + ' | 继续 n | 继续 p50 | 继续 p95 | 继续 max | E2≤' + E2 + ' |');
lines.push('|---|---|---|---|---|---|---|---|---|---|---|');
for (const pkg of ['post', 'pre']) {
  const a = pool(pkg, 'commitToReadable');
  const b = pool(pkg, 'continueToPlayable');
  lines.push('| ' + pkg + ' | ' + (a ? a.n : '-') + ' | ' + num(a && a.p50) + ' | ' + num(a && a.p95) + ' | ' + num(a && a.max) + ' | ' + (a ? (a.p95 <= E1 ? 'PASS' : 'FAIL') : '-')
    + ' | ' + (b ? b.n : '-') + ' | ' + num(b && b.p50) + ' | ' + num(b && b.p95) + ' | ' + num(b && b.max) + ' | ' + (b ? (b.p95 <= E2 ? 'PASS' : 'FAIL') : '-') + ' |');
}
const out = path.join(dir, 'summary.md');
fs.writeFileSync(out, lines.join('\n') + '\n', 'utf8');
console.log('wrote ' + out + ' rows=' + rows.length);
