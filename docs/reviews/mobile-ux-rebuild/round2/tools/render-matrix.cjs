/**
 * Renders round2/evidence/matrix/matrix-extra.json into a markdown table.
 *
 * Two measurement rules matter here:
 *   - a node only counts as fully visible when it stays inside the content
 *     viewport, which ends 48 px above the screen height (system gesture bar);
 *   - a row that the scroll viewport clips is reported separately, because a
 *     clipped sliver is not a complete hot zone.
 * Usage: node docs/reviews/mobile-ux-rebuild/round2/tools/render-matrix.cjs
 */
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'evidence', 'matrix');
const rows = JSON.parse(fs.readFileSync(path.join(dir, 'matrix-extra.json'), 'utf8'));
const GESTURE_PX = 48;

// A node that ends exactly on the content bottom is still clipped: the
// scroll viewport cut it there, so its real box continues below the fold.
function visible(cell, screenPx) {
  if (!cell || !cell.found) return false;
  return cell.top >= 0 && cell.bottom < screenPx - GESTURE_PX - 2;
}

function dp(px) { return Math.round(px / 2 * 10) / 10; }

function size(cell) {
  if (!cell || !cell.found) return null;
  return { w: dp(cell.bottom - cell.top), h: dp(cell.bottom - cell.top) };
}

function minHotZone(row) {
  const screenPx = row.screenPx;
  const candidates = [];
  const push = (name, cell) => {
    if (!visible(cell, screenPx)) return;
    const h = dp(cell.bottom - cell.top);
    candidates.push({ name, h });
  };
  push('pledge', row.first?.pledge);
  push('reserve', row.first?.reserve);
  push('phrase', row.first?.phrase);
  push('confirm', row.preview?.confirm);
  push('cancel', row.preview?.cancel);
  push('composer', row.write?.words);
  push('editor-back', row.write?.back);
  if (!candidates.length) return '-';
  const min = candidates.reduce((a, b) => (a.h <= b.h ? a : b));
  return `${min.h} dp tall (${min.name})`;
}

function clipped(row) {
  const entries = [];
  for (const stage of ['first', 'cabinet', 'write', 'preview']) {
    const hot = row[stage]?.hot;
    if (!hot || !Array.isArray(hot.undersized)) continue;
    for (const item of hot.undersized) entries.push({ stage, id: item.id, h: item.hDp });
  }
  if (!entries.length) return 'none';
  const smallest = entries.reduce((a, b) => (a.h <= b.h ? a : b));
  return `${entries.length} clipped, thinnest ${smallest.h} dp (${smallest.id})`;
}

const lines = [];
lines.push('| 屏幕 dp | 字号 | 票口两答 | 自写入口 | 票柜完整行动 | 键盘 | 候选行 | 确认按钮 | 返回一次 | 手记页签 | 最小完整热区 | 被视口裁切的行 |');
lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const row of rows) {
  const screenPx = row.screenPx;
  const first = row.first || {};
  const cabinet = row.cabinet || {};
  const write = row.write || {};
  const candidate = row.candidate || {};
  const preview = row.preview || {};
  const back = row.backOnPreview || {};
  const pledge = visible(first.pledge, screenPx);
  const reserve = visible(first.reserve, screenPx);
  const phraseCell = first.phrase;
  let phrase = 'not on the first screen';
  if (phraseCell && phraseCell.found) {
    const shown = dp(phraseCell.bottom - phraseCell.top);
    phrase = visible(phraseCell, screenPx) ? `fully visible (${shown} dp)` : `clipped at the fold (${shown} dp shown)`;
  }
  const confirm = preview.confirm && preview.confirm.found
    ? `${dp(preview.confirm.bottom - preview.confirm.top)} dp tall, ${visible(preview.confirm, screenPx) ? 'fully visible' : 'clipped'}`
    : 'not found';
  lines.push([
    row.dp,
    row.font,
    `${pledge ? 'yes' : 'no'} / ${reserve ? 'yes' : 'no'}`,
    phrase,
    `${cabinet.rowsFullyVisible ?? '-'} of ${cabinet.rows ?? '-'}`,
    write.keyboard ?? '-',
    `${candidate.rows ?? '-'} rows`,
    confirm,
    `${back.expandedBefore ? 'expanded' : 'flat'} -> ${back.expandedAfter ? 'still expanded' : 'collapsed'}, story ${back.stillOnStory ? 'kept' : 'lost'}`,
    `${row.journalTabsVisible ?? '-'} of ${row.journalTabs ?? '-'}`,
    minHotZone(row),
    clipped(row),
  ].join(' | '));
}

const target = path.join(dir, 'matrix-extra.md');
fs.writeFileSync(target, lines.join('\n') + '\n', 'utf8');
console.log(`wrote ${target} with ${rows.length} rows`);
