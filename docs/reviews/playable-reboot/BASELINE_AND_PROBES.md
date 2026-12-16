# 可玩性重构调研记录 · 首局七条路径

[返回重构方案](../../Shine-TRPG_PLAYABLE_REBOOT_PLAN.md) · 2026-12-15 · `main@2c63ac2c1eed57d1bbe1b0eafe03b857407850d7` · V1.1.2

## 这次验证到了哪里

初始工作树干净。Node v24.18.0。运行 `npm run verify:core` 通过 1435/1435，失败、跳过、取消均为 0。`npm run verify:version` 返回 V1.1.2、1010200。`npm run typecheck --prefix mobile` 退出码 0。未构建 APK，未连接设备、真实模型、玩家存档或私人小说。以下为主机合成路径，真人决定计数为 0。

每组用 [phase9CampaignFixture](../../../tests/helpers/phase9CampaignFixture.cjs) 和独立内存 SQLite。先从合成世界取得真实开局上下文，生成短篇本地模型并用 `compileAndValidateCandidate` 检查。再将同一模型交给新 fixture 重编译、采用，调用正式 `CampaignSession.ensureDecisionPointGuidance` 和 `playTurn`，从提交后的快照读结果。两次编译的 ID 可以不同。没有模拟手机点击、在线模型质量、后台重规划或完整长篇。脚本里的 Narrator 是 fixture 内的固定响应，调用记录不代表网络请求。固定随机源仅用于实验。

## 结果

A–D 使用仓库的本地开局模型。E–G **只改内存中的候选内容**，给直接结案增加证据条件，调查无论成败都获知箱子在场，从而关掉同一调查，失败后可用耗时路线。另有请人作保路线。两组使用相同的引擎代码。

| 组 | 输入及固定骰面 | 经过的游戏秒数 | 已提交事实 | 第一个主线节点与建议 |
|---|---|---:|---|---|
| A | 直接点首条「着手处理眼前的事」，免骰 | 900 | 现场 resolved，counters 为空 | 仍 active。只剩 observe、talk、short_rest |
| B | 查看现场，每颗 6 → 着手处理 | 1500 | evidence=1，现场 resolved | succeeded，第二节点 available。未验证后继内容 |
| C | 连续两次查看现场，每颗 2 | 600 → 1200 | 两次 failure，现场 active，counters 均为空 | 每次仍列原三项，顺序一致 |
| D | 自由输入「我不想查看现场，先在门口等一等」，每颗 6 | 600 | success，evidence=1 | 未经过 Planner，走了调查 |
| E | 变体，调查成功 → 提交证据 | 1500 | evidence=1，无值守承诺 | succeeded。初始无证据时直接结案不可用 |
| F | 变体，调查失败 → 请林凡具名作保 | 1200 | seen=1，evidence=1，watch/open | succeeded。值守承诺已记录，未验证日后兑现 |
| G | 同 F 的失败，手输「逐箱抄录封签，再查存根」 | 2700 | seen=1，evidence=1，无值守承诺 | succeeded。调查后建议中没有此法，手输可执行 |

A 的首条推荐与 B 的第二步相同。当前[完成条件](../../../src/application/campaignPlan/localBaselinePlan.ts)要求现场已解决且至少一份证据。A 证明存在一条推荐会耗尽此局面的方法且节点未完成，未排除其他模块或重规划另行恢复的可能。C 只对主线、局面与建议作比较，不声称两回合全部状态相同。D 是一个明确的误绑定反例，不能估算真实发生率。

F 和 G 的同一失败快照都给出 `-baseline-engage,-baseline-survey,surety`。减号代表需准备。G 走的是第四个已编写方法。现场有两条可行路，建议只露出一条。对照 [packet](../../../src/application/guidance/packet.ts)、[组装逻辑](../../../src/application/guidance/validate.ts)和[显示数量](../../../src/application/guidance/types.ts)，需要同时测可执行集合、到达玩家的集合和最终提交。F/G 表明可以用时间换人情，只验证到首节点退出，尚未证明新玩法受欢迎。

另一个编写细节见 [conditions.ts](../../../src/domain/situations/conditions.ts)。缺失的计数器求值为 unknown，取反仍为 unknown。最初试写的「非（已有证据或已查过）」导致初次调查显示需准备。下方脚本改用已发布的可发现线索做一次性条件。不要把全部缺失字段在运行时补成 0。

## 复现

在仓库根目录先执行 `npm run build:core`。以下 JavaScript 可直接通过 PowerShell 从本页提取后交给 Node，仅使用仓库测试内容。脚本对 G 中旧建议遗漏有断言，修复后应将它替换为可点选断言。调研脚本不加入正式测试或运行时。

```powershell
$OutputEncoding = [System.Text.Encoding]::UTF8
$page = Get-Content -Raw -Encoding utf8 -LiteralPath 'docs/reviews/playable-reboot/BASELINE_AND_PROBES.md'
[regex]::Match($page, '(?s)`{3}javascript\r?\n(.*?)\r?\n`{3}').Groups[1].Value | node
```

```javascript
const assert = require('node:assert/strict');
const { fixture, NOW } = require('./tests/helpers/phase9CampaignFixture.cjs');
const { buildPlanningContext } = require('./dist/application/campaignPlan/planningService');
const { buildLocalBaselineModel } = require('./dist/application/campaignPlan/localBaselinePlan');
const { frozenPlanJob } = require('./dist/application/campaignPlan/jobFreeze');
const { compileAndValidateCandidate } = require('./dist/application/campaignPlan/candidateCompile');

function alternative(model) {
  const methods = model.firstSituation.methods;
  const [look, close] = methods;
  const atLeast = counterId => ({ kind: 'counter_at_least', situationId: 'self', counterId, minimum: 1 });
  const inc = counterId => ({ template: 'situation_counter', situationId: 'self', counterId, delta: 1 });
  close.requires.condition = atLeast('evidence');
  look.requires.condition = { kind: 'not', of: [{ kind: 'knowledge_known', entryId: 'lore-crates' }] };
  for (const outcome of Object.values(look.outcomes)) {
    outcome.effects.push({ template: 'grant_knowledge', entryId: 'lore-crates' });
  }
  for (const grade of ['failure', 'severe_failure']) {
    look.outcomes[grade].resultFact = '巷尾的确有货箱，但你没认出货主。';
    look.outcomes[grade].effects.push(inc('seen'));
  }
  const trade = structuredClone(close);
  trade.methodId = 'surety';
  trade.title = '请林凡具名作保';
  trade.goal = '让知情人指认货箱';
  trade.firstStep = { intent: '请林凡指认货箱，答应替他守夜', actionKind: 'talk' };
  trade.tradeoffs = '欠林凡一夜值守';
  trade.requires = {};
  for (const grade of ['success', 'full_success']) {
    trade.outcomes[grade].resultFact = '林凡认出了货箱。今晚你替他值守。';
    trade.outcomes[grade].effects.push(inc('evidence'), {
      template: 'promise_create', situationId: 'self', promiseId: 'watch',
      promisorActorId: 'pc', promiseeActorId: 'tpl-lin', description: '替林凡值守一夜'
    });
  }
  const slow = structuredClone(close);
  slow.methodId = 'copy';
  slow.title = '逐箱抄录封签';
  slow.goal = '用封签存根查出货主';
  slow.firstStep.intent = '逐箱抄录封签，再查存根';
  slow.tradeoffs = '比直接交证多花二十分钟';
  slow.requires.condition = atLeast('seen');
  for (const grade of ['success', 'full_success']) {
    slow.outcomes[grade].resultFact = '封签存根上有货主的落款。';
    slow.outcomes[grade].effects.push(inc('evidence'), { template: 'clock_advance', minutes: 20 });
  }
  methods.push(trade, slow);
}

async function probe(name, die, picks, change = false) {
  const seed = await fixture();
  let model;
  try {
    const { intent } = await seed.planStore.getSetup('setup-t');
    const { ctx } = await buildPlanningContext({
      worldStore: seed.worlds, intent, protagonistSkills: ['skill-observation']
    });
    model = buildLocalBaselineModel({ ctx, intent, anchorTitle: '开局', worldTitle: 'P9' });
    if (change) alternative(model);
    const frozen = frozenPlanJob(intent, seed.profile, { system: '', user: '' }, ctx);
    const { errors } = compileAndValidateCandidate(frozen, model, {
      jobId: 'probe', setupId: intent.setupId, branchId: null, now: () => NOW, committedEvents: []
    });
    assert.deepEqual(errors, []);
  } finally { seed.db.close(); }

  const calls = [];
  const f = await fixture({ model, includeGuidance: true,
    random: { nextIntInclusive: (_, high) => Math.min(die, high) },
    onRequest: req => calls.push(req.role) });
  const ids = { campaignId: f.campaignId, branchId: f.branchId };
  async function show(grade) {
    const s = await f.turns.getState(f.branchId);
    const g = await f.session.ensureDecisionPointGuidance({
      ...ids, sourceTurnId: 'probe', localOnly: true
    });
    const row = s.situations[0];
    console.log(name, s.stateVersion, grade, s.clockSeconds, row.status, row.counters,
      row.promises.map(p => p.promiseId + '/' + p.status),
      s.campaignRuntime.nodeStates.map(n => n.status).join('/'),
      g.steps.map(x => (x.availability === 'available' ? '' : '-') + x.candidateRef.split(':').pop()).join(','), calls.splice(0));
    return g;
  }
  try {
    let g = await show('start');
    for (const pick of picks) {
      const step = g.steps.find(x => x.candidateRef.endsWith(':' + pick));
      if (pick === 'copy') assert.equal(step, undefined);
      else if (!pick.startsWith('我')) assert.equal(step?.availability, 'available', pick);
      const typed = pick === 'copy' ? '逐箱抄录封签，再查存根' : pick;
      const r = await f.session.playTurn({ ...ids, intent: step?.firstStepIntent ?? typed,
        ...(step ? { guidanceChoice: { decisionPoint: g.decisionPoint, candidateRef: step.candidateRef } } : {}) });
      g = await show(r.grade);
    }
  } finally { f.db.close(); }
}
(async () => {
  const look = 'baseline-survey', close = 'baseline-engage';
  await probe('A', 6, [close]);
  await probe('B', 6, [look, close]);
  await probe('C', 2, [look, look]);
  await probe('D', 6, ['我不想查看现场，先在门口等一等']);
  await probe('E', 6, [look, close], true);
  await probe('F', 2, [look, 'surety'], true);
  await probe('G', 2, [look, 'copy'], true);
})().catch(e => { console.error(e); process.exitCode = 1; });
```

<a id="enumeration"></a>

## 《雾津，最后一张渡票》纸面枚举

这个小检查只枚举[提案](../../Shine-TRPG_PLAYABLE_REBOOT_PLAN.md#module)定义的有限选择及初始 2d6 对难度 4 的可达档位。它调用现有 `gradeMargin`。其余条件为设计假设，没有借此运行新战役、验证叙事、承诺履约、存档或证明正式 Session 能玩到结局。施工时应使用生产结算回放替代这段纸面检查，不能把它接入游戏充当第二套规则。

按身份、承诺、行动顺序、检定档位和最后两步选择区分路径。不合并同结果的不同顺序，也不按骰面加权。检查每次办事至少有两个可用选项，所有最终动作皆可达，并检查不存在“两人都走、药准时、没有公开证人、也无需值夜”的路径。后者让代价确实存在，属于本次样板设计约束。

| 离岸前路径 | 完整路径 | 没有检定的完整路径 | 让票 | 独渡 | 密核 | 公开 |
|---:|---:|---:|---:|---:|---:|---:|
| 180 | 457 | 132 | 180 | 180 | 17 | 80 |

在同一目录、同一构建下复现，读取下方第二个 JavaScript 块。

```powershell
$OutputEncoding = [System.Text.Encoding]::UTF8
$page = Get-Content -Raw -Encoding utf8 -LiteralPath 'docs/reviews/playable-reboot/BASELINE_AND_PROBES.md'
[regex]::Matches($page, '(?s)`{3}javascript\r?\n(.*?)\r?\n`{3}')[1].Groups[1].Value | node
```

```javascript
const assert = require('node:assert/strict');
const { gradeMargin } = require('./dist/domain/rules/roll');
const grades = [...new Set(Array.from({ length: 6 }, (_, i) => gradeMargin(i + 1 - 4)))];
const endings = new Map();
let prefixes = 0, minPrep = Infinity, noRoll = 0, finish = 0;
function prepare(job, pledge, history, flags) {
  const has = x => flags.includes(x);
  if (history.length < 2) {
    const moves = {};
    if (!history.includes('A') && !has('E')) {
      moves.A = grades.map(g => ({ success: 'E', failure: 'R', severe_failure: 'X' }[g]));
    }
    if (!history.includes('H')) {
      if (job === '渡工') moves.H = ['T'];
      else if (!has('E') && !has('R')) moves.H = ['ES'];
    }
    if (!history.includes('W')) moves.W = ['W'];
    if (!history.includes('K')) moves.K = ['K'];
    if (has('R') && !has('E')) moves.C = ['E'];
    minPrep = Math.min(minPrep, Object.keys(moves).length);
    for (const [pick, outputs] of Object.entries(moves)) for (const out of outputs) {
      assert.ok(out);
      prepare(job, pledge, history + pick, flags + out);
    }
    return;
  }
  for (const dispatch of ['M', 'J']) {
    prefixes++;
    const options = ['give', 'alone'];
    if (has('W')) options.push('public');
    if (pledge === 'P' && has('E') && dispatch === 'J') options.push('private');
    for (const end of options) {
      const saved = end !== 'alone';
      const onTime = dispatch === 'M' || end === 'alone';
      const kept = pledge !== 'P' || end !== 'public';
      const crossed = end !== 'give' || has('T');
      const worked = end === 'give' && has('T');
      assert.ok(!(saved && onTime && kept && crossed && !worked && end !== 'public'));
      if (!history.includes('A')) noRoll++;
      finish++;
      endings.set(end, 1 + (endings.get(end) || 0));
    }
  }
}
for (const job of ['账房', '渡工']) for (const promise of ['P', 'O']) prepare(job, promise, '', '');
assert.ok(minPrep >= 2);
assert.equal(endings.size, 4);
console.log({ grades, minPrep, prefixes, finish, noRoll, endings: Object.fromEntries(endings) });
```
