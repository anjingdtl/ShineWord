# V1.3.1 移动端第二轮（round2）独立复验报告

2026-12-17 ｜ ShineWord ｜ `main@57743ca` ｜ Android Debug 1.3.1 / 1030100

**独立复验结论为 FAIL，暂缓整体放行。** 第二轮针对首轮 U01–U07 的大部分修复已实测落地：U02 预览切换/防绕过、U03 自写预览防误触、U05 回看刷新与分叉、U06 返回层级与来源保持、U07 热区与大字手记页签、V1.3.0→V1.3.1 同签名保留数据升级、E2 继续耗时，以及 B15 联网回合回放与 `outcome_unknown` 零自动重放 / 复用持久化 `RollRecord` 显式恢复均独立复验通过。但本轮新发现 **3 项代码/交互缺陷（R2-1 改端点静默复用旧凭据、R2-2 全局错误卡死空书库入口、R2-3 360×640@2.0 联网键盘遮裁输入框）**，且复验确认**联网 PlayScreen 叙事区挤压在无提示横幅的普通回合后依然不可读（11 px）**，叠加原未闭合项（E1 性能 FAIL、A8 美术 FAIL、B11 准备阶段 BLOCKED、F1–F4 真人试玩 NOT RUN），尚不满足放行条件。

本轮复验依据 [09_CLOSEOUT_PROMPT](09_CLOSEOUT_PROMPT.md)、[08_INDEPENDENT_ACCEPTANCE_20261217](08_INDEPENDENT_ACCEPTANCE_20261217.md) 与 [round2 交付目录](round2/00_README.md) 执行。**生产源码、既有测试、历史验收报告与交付 APK 均未改动**；全程仅使用隔离 ShineQA 实例与本机回环假服务，未调用付费模型、未读取真实密钥或私人小说。

---

## 1　工程门禁、构建与性能数据独立核验

| 核验对象 | 结果 | 一手证据与说明 |
|---|---|---|
| 核心门禁 `npm run verify:core` | **PASS** | 1511 / 1511 通过，0 失败 0 跳过（47,975.97 ms）；与 round2 报告一致。[gates.txt](evidence/independent-r2-20261217/gates.txt) |
| 版本一致性 `npm run verify:version` | **PASS** | `OK version=1.3.1 versionCode=1030100 (build 0)`，六处一致。 |
| 移动端类型 `npm run typecheck --prefix mobile` | **PASS** | 退出码 0。 |
| 规则推演 `node tests/helpers/traceTicket.cjs` | **PASS** | `terminal 457`（private 17 / public 80 / give 180 / alone 180）。 |
| 定向回归（`profile-store` + `mobile-ux-round2`） | **PASS** | 38 / 38 通过（21 + 17），0 失败。 |
| 独立打包与交付 APK 核对 | **PASS** | `assembleDebug` 退出码 0，输出 APK 与 `dist/apk/debug/ShineWord-V1.3.1-debug.apk` 同 SHA-256 `8CA3C8AAD8763F798A3879384D97719366B61BCB83F70A1B6FEA850D8E3E9419`、内置 bundle 同 SHA-256 `4B00A3109D7103FE0CD57887390F0BD0DD96A65583F899A5E54CA1F3189CD6F2`；`apksigner verify` 0、`zipalign -c -P 16 4` 0。 |
| E1/E2 原始 trace 独立重算 | **E1 FAIL / E2 PASS** | [perf-recalc.cjs](evidence/independent-r2-20261217/perf-recalc.cjs) 从 `round2/evidence/perf/*.logcat.txt` 逐条重算全部 8 个条件：`rawEqual=true`、`errors=0`、`unpaired=0`，与 [round2/03_PERFORMANCE.md](round2/03_PERFORMANCE.md) 数值逐项一致。修后 E1 p95 942 / 895 / 1848 / 1499 ms（> 800 ms，FAIL）；修后 E2 p95 515 / 463 / 1053 / 628 ms（≤ 3000 ms，PASS）。环境为模拟器 swiftshader + Debug 包，实体机/Release 未测。 [perf-recalc.json](evidence/independent-r2-20261217/perf-recalc.json) |
| 首轮 U01 / U04 探针复跑 | **PASS（限原探针场景）** | `profile-probe.cjs` 四组故障均 `accepted=false`、保留原 2 条配置、零复用/改写旧凭据槽（[p1-profile.jsonl](evidence/independent-r2-20261217/p1-profile.jsonl)）；`keyboard-probe.cjs` 四组键盘弹出后 `input=1, submit=1`（[p1-keyboard.jsonl](evidence/independent-r2-20261217/p1-keyboard.jsonl)）。但两项均在扩展边界测出新缺陷（见第 2 节 R2-1、R2-3）。 |

---

## 2　本轮新发现缺陷与加重的已有阻断

### R2-1（高 · 安全/凭据隔离）编辑已有配置改换端点时，空密钥静默复用旧端点凭据 · **FAIL**

- **复现**：[profile-edit.cjs](evidence/independent-r2-20261217/profile-edit.cjs) 先用合成密钥保存端点 `https://first.invalid/v1`，随后按同一 `id` 编辑该记录并将 `endpoint` 改为 `https://other.invalid/v1`、密钥留空 `""`。实测 [profile-edit.jsonl](evidence/independent-r2-20261217/profile-edit.jsonl) 输出：
  - `rename`（同端点改名、空密钥）：`accepted=true, endpointChanged=false, unchangedRef=true`（预期允许）。
  - `create`（`id=null` 新端点、空密钥）：`accepted=false`（预期拒绝）。
  - `edit-endpoint`（同 `id` 改新端点、空密钥）：**`accepted=true, endpointChanged=true, unchangedRef=true, credentialAvailable=true`**。
- **根因**：[mobile/src/profileStore.ts](../../../mobile/src/profileStore.ts#L328-L329) 与 [L403-L416](../../../mobile/src/profileStore.ts#L403-L416) 仅以 `existing` 是否存在（`ownsRef`）决定是否沿用 `keyRef`，未校验 `endpoint` 是否变化。玩家把已有配置的端点改成另一服务商地址且未重填密钥时，旧服务商的 Keychain 密钥会被静默带往新端点，违背跨端点凭据隔离要求。
- **修复标准**：修改 `endpoint`（规范化后与原端点不同）时，禁止沿用原凭据槽或允许空密钥通过；必须分配新 `keyRef` 并要求重新输入密钥，或显式拒绝并提示另建配置。

### R2-2（高 · 交互死路）导入缺依赖存档触发的全局错误无法清除，并导致空书库操作入口全部消失 · **FAIL**

- **设备复现**（隔离 `emulator-5554`，360×720 @1.0）：
  1. 在空书库状态下，进入「冒险 → 所有进度 → 选择存档文件」导入依赖 `world w` 的合成存档 `replay.json`。应用正确拒绝并提示英文错误 `Missing dependency: world w is not present on this device. Import the matching world package first.`（[B25-imported.png](evidence/independent-r2-20261217/B25-imported.png)）。
  2. 切回「书库」准备按提示先导入世界包时，页面顶部仍挂着该错误条，且**整个空态卡片与「导入小说 TXT / 导入世界包（不需要模型）」按钮全部消失**（[B28-library.png](evidence/independent-r2-20261217/B28-library.png)）；下拉刷新、来回切换 Tab 均无法清除错误条或恢复按钮。
  3. 仅在强停重开应用后，「还没有项目 / 导入小说 TXT / 导入世界包」才恢复显示（[B34-library-after-restart.png](evidence/independent-r2-20261217/B34-library-after-restart.png)）。
- **根因**：[AllProgressScreen.tsx](../../../mobile/src/ui/screens/AllProgressScreen.tsx#L37) 与 [LibraryScreen.tsx](../../../mobile/src/ui/screens/LibraryScreen.tsx#L42) 共用全局 `AppSessionContext.error`，且无关闭按钮、切页/刷新不清理；同时 [LibraryScreen.tsx](../../../mobile/src/ui/screens/LibraryScreen.tsx#L228) 定义 `const empty = projectsLoaded && !hasProjects && !busy && !error`，只要全局 `error` 非空，空书库渲染条件即失效，形成「报错提示先导入世界包，但报错本身把导入世界包按钮藏掉了」的死路。此外缺失依赖报错直接暴露了英文原文。
- **修复标准**：屏幕级导入错误不得污染全局会话错误或阻塞空书库入口渲染；错误横幅需可关闭且在成功刷新/切页时清理；缺失世界依赖提示改用清晰中文并直接给出前往导入世界包的路径。

### R2-3（中/高 · U04 大字短屏设备缺陷）360×640 @2.0 联网页键盘弹起时，`play-composer` 输入框被顶出视口外 · **FAIL**

- **设备复现**：将模拟器切至 `720×1280`（360×640 dp）+ `font_scale=2.0`，在联网战役 `PlayScreen` 点「自己写」再聚焦输入框弹起软键盘（`mInputShown=true`）。实测 [B65-play-big-kb.png](evidence/independent-r2-20261217/B65-play-big-kb.png) 的 UI 树边界显示：
  - `play-composer` 边界倒置为 `[92,334][628,273]`（顶 334 > 底 273，整块输入框被滚出滚动区顶部不可见）；
  - 键盘上方仅剩计费提示 `[64,334][656,517]` 与「先不写了 / 提交行动」`[64,533][656,634]`。
- **对比**：常规 360×720 @1.0 下（[B51-online-kb-up.png](evidence/independent-r2-20261217/B51-online-kb-up.png)），`play-composer` `[60,456][660,556]` 与 `play-submit` `[236,692][688,790]` 均完整位于键盘上方。说明大字短屏的滚动页脚在 `campaign-progress-card` 随键盘隐藏后未将输入框对齐回可视区。

### R2-4（高 · 已有风险加重确认）联网 PlayScreen 叙事区在常规 360×720 @1.0 普通回合后仍被压至不可读 · **FAIL**

- round2 [04_REMAINING_RISKS.md](round2/04_REMAINING_RISKS.md) 将该问题限定在「异常/提示横幅 + 3–4 行建议」场景；本轮独立设备实测确认其影响更广：
  - **B14 新开本地基线战役**（[B41-b14-play.png](evidence/independent-r2-20261217/B41-b14-play.png)）：进度卡 `[300..550]` + 提示条 `[550..682]` + 操作区 `[683..1405]`，叙事区仅剩 **1 px**（`682..683`）。
  - **B15 导入战役首回合提交后**（[B54-online-turn1.png](evidence/independent-r2-20261217/B54-online-turn1.png)）：此时**已无提示横幅**，进度卡 `[256..506]` 与操作区 `[517..1296]` 之间仅留 **11 px（5.5 dp）**，刚落盘的「你的选择 / 行动结果 / 3d6 取高 6 6 6 / 故事」全部节点边界倒置（`[66,506][654,482]`），玩家提交后完全看不到结果与剧情。
  - **强停重开 / 显式恢复后**（[B57-restart-play.png](evidence/independent-r2-20261217/B57-restart-play.png)、[B62-explicit-recover-ok.png](evidence/independent-r2-20261217/B62-explicit-recover-ok.png)）：叙事区仍仅剩 **107 px**（`506..613`），仅露末尾 1 行故事，选择与骰点卡片仍被裁切；仅在编辑态（[B50]）或恢复条态（[B60-hold-recovery.png](evidence/independent-r2-20261217/B60-hold-recovery.png)）操作列表让位后叙事才完整可见。

---

## 3　U01–U07 与升级 / B11 / B14 / B15 逐项独立复验结果

设备环境：隔离 ShineQA（`emulator-5554`，API 37 x86_64，320 dpi），实测 360×720 @1.0 与 360×640 @2.0；先安装 V1.3.0 玩至检定失败残局（`old07-dice`），再以最终包 `ShineWord-V1.3.1-debug.apk` 执行同签名 `adb install -r` 覆盖升级（[upgrade.log](evidence/independent-r2-20261217/upgrade.log)），未卸载、未清数据。

| 项 | 复验结果 | 一手证据与说明 |
|---|---|---|
| V1.3.0 → V1.3.1 覆盖升级续档 | **PASS** | V1.3.0 残局（账房票柜、3/1 检定失败、剩 1 号）升级后直接从 `harbor-continue` 续玩并走完「密核补票」结局，状态无丢失、无重掷（[old07-dice.png](evidence/independent-r2-20261217/old07-dice.png) → [N02-continued.png](evidence/independent-r2-20261217/N02-continued.png)）。 |
| U01 配置与凭据隔离 | **FAIL（原 4 项 PASS，新出 R2-1）** | 原瞬时读失败/损坏记录 4/4 通过（[p1-profile.jsonl](evidence/independent-r2-20261217/p1-profile.jsonl)）；但已有配置改端点留空密钥触发跨端点凭据复用（见 R2-1）。 |
| U02 预览与执行分离 | **PASS** | 展开 `查票根` → 改点 `具结调底账` 仅切换预览 → 再点 `具结调底账` 标题仅收起，余号维持 2 件，未误提交（[N22-verify.png](evidence/independent-r2-20261217/N22-verify.png) → [N23-switch.png](evidence/independent-r2-20261217/N23-switch.png) → [N24-toggle.png](evidence/independent-r2-20261217/N24-toggle.png)）。 |
| U03 自写候选防误触 | **PASS** | 输入 `具结调底账` → 点候选进预览（显示 `你的原话 / 改字会让这条预览失效` + `收起 / 就这么做`）→ 一次返回收起预览、二次返回离开编辑并保留草稿 `改改我的想法`，余号维持 2 件（[N29-preview.png](evidence/independent-r2-20261217/N29-preview.png) → [N30-preview-back.png](evidence/independent-r2-20261217/N30-preview-back.png) → [N31-edit-back.png](evidence/independent-r2-20261217/N31-edit-back.png)）。 |
| U04 联网键盘 | **PARTIAL（常规屏 PASS，大字短屏 R2-3 FAIL）** | 360×720 @1.0 实测键盘弹起时输入框与提交键完整可见、收起保留草稿、提交回建议行（[B51-online-kb-up.png](evidence/independent-r2-20261217/B51-online-kb-up.png) → [B53-online-kb-down.png](evidence/independent-r2-20261217/B53-online-kb-down.png)）；360×640 @2.0 键盘弹起时 `play-composer` 被顶出可视区（见 R2-3）。 |
| U05 回看与分叉 | **PASS** | 结局点因果锚点直达第 4 步「托她去印房递状」，点「看完整记录」一次展开全部记录并可另开分支；进度页中性命名为「账房 · 另一条路线 · 封簿之前，你先办什么？」，原结局「账房 · 主线 · 密核补票」保留（[N18-focused.png](evidence/independent-r2-20261217/N18-focused.png) → [N19-entire.png](evidence/independent-r2-20261217/N19-entire.png) → [N20-fork.png](evidence/independent-r2-20261217/N20-fork.png)）。 |
| U06 返回层级与来源 | **PASS（限可观测行为；真实 TalkBack NOT RUN）** | 离线展开 `move-copy` 后打开手记：第 1 次返回关手记恢复原预览，第 2 次返回收起预览（[N04-journal.png](evidence/independent-r2-20261217/N04-journal.png) → [N05-back1.png](evidence/independent-r2-20261217/N05-back1.png) → [N06-back2.png](evidence/independent-r2-20261217/N06-back2.png)）。源码 [HarborScreen.tsx](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L443-L445) 已设 `pointerEvents="none"`、`importantForAccessibility="no-hide-descendants"`、`accessibilityElementsHidden` 与 `accessibilityViewIsModal`（注：`uiautomator` 仍枚举底层 View，真实 TalkBack 读屏隔离维持 NOT RUN）。联网页 `story-back` 实测保留来源：从项目页进入返回项目页（[B42-b14-back.png](evidence/independent-r2-20261217/B42-b14-back.png)），从首页进入返回首页。 |
| U07 热区与大字手记 | **PASS（所测路径）** | 「看骰式」由 V1.3.0 的 78×96 px（39×48 dp）修复为 V1.3.1 的 126×96 px（63×48 dp，[N02-continued.png](evidence/independent-r2-20261217/N02-continued.png)）；360×640 @2.0 下手记五个页签自动分两行全部可见且高度 ≥ 48 dp（[B71-harbor-big-journal.png](evidence/independent-r2-20261217/B71-harbor-big-journal.png)）。 |
| B13 模型配置保存返回 | **PASS（合成回环配置）** | 填写 `isolated-qa`（`127.0.0.1:18631/v1`、`local-mock-model`、思考协议自动映射）保存后正常返回书库（[B09-saved.png](evidence/independent-r2-20261217/B09-saved.png)）。 |
| B11 小说选书与世界包导入 | **部分 PASS / 准备阶段 BLOCKED / 新出 R2-2** | 选 `sampleA.txt` → 换 `sampleB.txt` → 换书取消全程 0 请求、提示清晰（[B13-first.png](evidence/independent-r2-20261217/B13-first.png) → [B19-cancel.png](evidence/independent-r2-20261217/B19-cancel.png)）；导入 `standalone-world.zip` 成功进项目页（[B37-world.png](evidence/independent-r2-20261217/B37-world.png)）。但缺世界时导入存档触发 R2-2 卡死空书库；准备阶段需真实/完整抽取映射端点，维持 **BLOCKED**。 |
| B14 开局向导 | **PASS（本地快速开局；叙事挤压见 R2-4）** | 2 步快捷开局（原创旅人 `Recheck`）即时生成本地基线战役进入游戏页（[B41-b14-play.png](evidence/independent-r2-20261217/B41-b14-play.png)）；后台后续主线准备发出 2 次 mock 请求并按预期受合同拦截（[requests.jsonl](evidence/independent-r2-20261217/requests.jsonl) n=1,2）。高级 4 步向导与 AI 定制主线未测。 |
| B15 联网回合、强停回放与未知恢复 | **核心状态机 PASS / 叙事可读性 FAIL（R2-4）** | 1) 回合 1（`surveycheckalley`）：假服务记录 Planner 200 + Narrator 200（[requests.jsonl](evidence/independent-r2-20261217/requests.jsonl) n=5,6），3d6 取高 6/6/6 结算落盘；强停重开后逐字回放且零新请求（总计仍 6 条，[B57-restart-play.png](evidence/independent-r2-20261217/B57-restart-play.png)）。2) 回合 2 注入 `PHASE95_HOLD_NARRATOR=1`：Planner 200、Narrator 挂起时强停，重开显示「有一回合尚未完成 / 上次云端生成结果未知」恢复条，**持续静置 > 30 秒零自动重放**（[requests-hold.jsonl](evidence/independent-r2-20261217/requests-hold.jsonl) 仅 3 行含 `client_disconnected`，[B60-hold-recovery.png](evidence/independent-r2-20261217/B60-hold-recovery.png)）。3) 解除挂起后显式点击「确认再发一次」：假服务**仅收到 1 次 Narrator 200（0 次 Planner、无重掷）**，复用原持久化 `RollRecord` 完成第 2 回合结算（[requests-recover.jsonl](evidence/independent-r2-20261217/requests-recover.jsonl)、[B62-explicit-recover-ok.png](evidence/independent-r2-20261217/B62-explicit-recover-ok.png)）。未测：冲突/多目标、训练、物品、休息、预算授权、真实付费模型。 |

---

## 4　仍阻断放行的清单（汇总）

| 优先级 | 阻塞项 | 状态 | 说明 |
|---|---|---|---|
| P0 | **R2-1** 改端点空密钥复用旧 `keyRef` | **FAIL（新发现）** | `profileStore.ts` 按 `existing` 而非同端点判定凭据复用，存在跨端点泄露旧 Key 风险 |
| P0 | **R2-2** 全局错误卡死空书库入口 | **FAIL（新发现）** | `AllProgressScreen` 缺世界导入失败的英文报错滞留全局且令 `LibraryScreen` 隐藏导入按钮，需强停才能恢复 |
| P0 | **R2-4** 联网 `PlayScreen` 叙事区挤压 | **FAIL（加重确认）** | 360×720 @1.0 普通回合后（无提示横幅）叙事区仅剩 11 px，结果与剧情不可读 |
| P1 | **R2-3** 联网大字短屏键盘裁切输入框 | **FAIL（新发现）** | 360×640 @2.0 弹起键盘时 `play-composer` 坐标 `[92,334][628,273]` 落出可视区 |
| P1 | **E1** 离线提交到可读 p95 ≤ 800 ms | **FAIL（已核实）** | 模拟器 swiftshader + Debug 四条件 p95 895–1848 ms；实体机与 Release 包 NOT RUN |
| P1 | **A8** 美术品质 | **FAIL（未改动）** | 仍为原生扁平矢量 `SceneArt.tsx`，弱于手绘概念图 |
| P2 | **B11** 小说准备阶段 | **BLOCKED** | 抽取/映射/审查/发布需授权真实模型或完整合同替身，本轮未调用付费模型 |
| P2 | **F1–F4** 真人试玩 | **NOT RUN** | 纸面 0/3、手机 0/8（模板已备妥，未采集、不代填） |
| P2 | 其余未覆盖项 | **NOT RUN** | 实体机、真实 TalkBack、声音/轻振、其余三主题（烛/漫/梭）全路径、长标题/断网/后台/低内存/冲突多目标/训练/物品/休息/旧档迁移 |

---

## 5　证据与环境收尾

- 精选脱敏证据已归档至 [docs/reviews/mobile-ux-rebuild/evidence/independent-r2-20261217/](evidence/independent-r2-20261217/)（含门禁输出、探针、性能重算脚本与结果、回环假服务脱敏请求日志、32 张关键设备截图）；完整本地过程日志与 XML 树保留在本机 `test-logs/ux-recheck-r2-20261217/`（不入库）。
- 隔离模拟器 `emulator-5554` 已关闭，`adb reverse` 与回环假服务进程已全部停止清理。

---

## 6　R2-1～R2-4 修复落地与最终包实机复测（2026-12-17 续）

经用户授权直接修复上述 4 项本轮新发现/加重缺陷，补齐 3 条回归测试，并重新打包最终 Debug APK 在隔离只读 `emulator-5556`（ShineQA）上逐项实测通过。

### 最终修复包

- 路径：`E:\AiWorkSpace\ShineWord\dist\apk\debug\ShineWord-V1.3.1-debug.apk`
- 大小：`110,621,747` 字节；版本：`1.3.1 / 1030100`（`verify:version` OK）
- SHA-256：`5F12CAFE6B4D85E109876EBB9745C19D414AB17A5C79C930B333EFD72AB1DDD4`

### 四项修复与复测结果

| 编号 | 代码改动 | 主机回归与探针 | 隔离设备实测（`emulator-5556`） |
|---|---|---|---|
| **R2-1** 改端点凭据隔离 | [profileStore.ts](../../../mobile/src/profileStore.ts)：编辑已有配置时若 `endpoint` 变更，不再沿用原 `keyRef`，分配全新凭据槽并拒绝空密钥 | `profile-edit.cjs` `edit-endpoint` 由 `accepted=true` 转为 `accepted=false`；新增 `tests/profile-store.test.cjs` 回归用例（含写失败回滚与同端点改名复用） | **PASS**：编辑已存配置改端点留空密钥被拒并提示「更换端点后不能沿用原密钥，请重新输入新端点的 API Key」（[F16-r21-rejected.png](evidence/independent-r2-20261217/post-fix/F16-r21-rejected.png)） |
| **R2-2** 全局错误与书库入口 | [AllProgressScreen.tsx](../../../mobile/src/ui/screens/AllProgressScreen.tsx)、[LibraryScreen.tsx](../../../mobile/src/ui/screens/LibraryScreen.tsx)、[CampaignsScreen.tsx](../../../mobile/src/ui/screens/CampaignsScreen.tsx)：收归页面局部错误状态、可点「知道了」关闭；翻译缺失世界依赖为中文指引；移除空书库 `!error` 隐藏条件；有项目时同步保留「导入世界包（不需要模型）」 | 新增 `tests/mobile-ux-round2.test.cjs` 两条 R2-2 回归用例 | **PASS**：缺世界导入存档显示中文指引与「知道了」按钮（[F06b-r22-full.png](evidence/independent-r2-20261217/post-fix/F06b-r22-full.png)）；切回「书库」零泄漏且导入按钮立即可达（[F08-r22-library.png](evidence/independent-r2-20261217/post-fix/F08-r22-library.png)）；有项目后「导入世界包」仍可见（[F38-lib-has-pkg.png](evidence/independent-r2-20261217/post-fix/F38-lib-has-pkg.png)） |
| **R2-4** 联网叙事区挤压 | [PlayScreen.tsx](../../../mobile/src/ui/screens/PlayScreen.tsx)、[NarrativeFeed.tsx](../../../mobile/src/ui/features/play/NarrativeFeed.tsx)：全尺寸下进度卡入 `header`、操作区入 `footer` 随叙事同滚；新回合落盘后定位至最新 `TurnCard` 顶部而非滚过正文 | 扩展 `tests/mobile-ux-round2.test.cjs` U04/R2-4 断言；`keyboard-probe.cjs` 4/4 `input=1, submit=1` | **PASS**：360×720 @1.0 初始空态 `故事还没开始` 完整可见（[F29-r24-initial.png](evidence/independent-r2-20261217/post-fix/F29-r24-initial.png)）；第 1/2 回合提交后完整展示选择、3d6 骰点与故事（y=290..792，**502 px** 完整可读，下方紧接建议行，[F33-r24-turn1.png](evidence/independent-r2-20261217/post-fix/F33-r24-turn1.png)、[F36-r24-turn2.png](evidence/independent-r2-20261217/post-fix/F36-r24-turn2.png)） |
| **R2-3** 360×640 @2.0 键盘裁切 | [StoryHeader.tsx](../../../mobile/src/ui/features/story/StoryHeader.tsx)、[PlayHeader.tsx](../../../mobile/src/ui/features/play/PlayHeader.tsx)、[PlayActionArea.tsx](../../../mobile/src/ui/features/play/PlayActionArea.tsx)、[NarrativeFeed.tsx](../../../mobile/src/ui/features/play/NarrativeFeed.tsx)：键盘弹起时页头收起第二行、计费说明置于输入框上方、`minLines=1` 且在 IME 动画完成后二次 `scrollToEnd` 对齐 | 扩展 `tests/mobile-ux-round2.test.cjs` `compact` / `minLines` / 顺序断言 | **PASS**：360×720 @1.0（[F35-kb720.png](evidence/independent-r2-20261217/post-fix/F35-kb720.png)）与 360×640 @2.0（[F37-r23-kb640.png](evidence/independent-r2-20261217/post-fix/F37-r23-kb640.png)）键盘弹起（`mInputShown=true`）下，计费提示 `[32,252][688,388]`、`play-composer` `[60,424][660,497]` 与 `play-submit` `[332,533][688,634]` 均完整位于键盘上方、零倒置裁切 |

### 修复后剩余阻断项（未在本轮范围）

R2-1、R2-2、R2-3、R2-4 已全部闭环并实机复测通过；整体发布仍受以下既有外部/非本轮项约束：**E1**（模拟器 Debug 包 p95 超 800 ms，真机/Release 未测）、**A8**（原生矢量美术未改造）、**B11**（小说准备阶段需授权真实模型）、**F1–F4**（真人试玩 0/3 与 0/8 未采集）及实体机/真实 TalkBack/其余三主题全路径等 NOT RUN 项。

