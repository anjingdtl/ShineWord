# ShineWord 手游交互 V2 第三轮复测结论

2026-12-28 · 基线 `ef536f8` · Android Debug V1.3.2

**工程与 ShineQA 模拟器复测部分通过，整体未通过。** 九条路径 8 条 PASS、1 条 FAIL。共 78 个子步骤 PASS、3 个 FAIL、1 个 N/A。D2 专项 PASS。**发布尚未放行。** 下列结果只覆盖冻结源码、指定 Debug APK 和 ShineQA 模拟器。外部验证条件见第九节。

[设备逐项记录](DEVICE_QA.md) · [修复前基线](BASELINE.md) · [根因与修改](FIX_MATRIX.md) · [工作包状态](PROGRESS.md) · [证据哈希](evidence/SHA256SUMS.json)

## 一、包身份与复测环境

前序清理 `incremental/packageDebug` 并强制重跑 `createBundleDebugJsAndAssets`，通过同签名 `adb install -r` 覆盖安装。收尾沿用同一份终包和既有模拟器数据，未修改产品源码、重新打包、卸载或清数据。前序记录的 APK v2 签名验证与 `zipalign -c 4` 均通过。

| 项目 | 结果 |
|---|---|
| V2 终包 | `dist/apk/debug/ShineWord-V1.3.2-debug.apk` · versionCode 1030200 · 52,380,613 B |
| SHA-256 | `87bdcd94dff840cb527117bd32091c54c31a355017a6a7cf54c1f763b31a7988` |
| 指定设备 | `emulator-5556` · AVD ShineQA · Android 17 / API 37。启动脚本断言 AVD，逐路径校验安装包，收尾再核 `base.apk` |
| 联网边界 | 仅使用 `http://127.0.0.1:18591/v1` 与合成材料。通过 [HTTP 请求汇总](evidence/mock-physical-summary.json) 和分支只读快照核对。未使用真实付费模型或操作私人书档 |
| 复原读数 | ShineQA 读回 1080×2400、420 dpi，均无 Override。字号、Animator、过渡动画、窗口动画均为 1.0。全局“主题 中国古典 · 墨（当前）”，原 `world-import-my10zn6t` 仍为 `manga`，激活配置为 LocalMock（mock-qa），18591 的 `mode=normal`。[设备读回](evidence/restoration.json) |

## 二、任务书与独立退回项

[独立验收原文](../INDEPENDENT_ACCEPTANCE_20261224.md)和[反例探针](../INDEPENDENT_PROBES.cjs)保持原样。旧基线八条反例包含预览两条、输入框轮廓三条和 TXT 三条。下表中 TXT 单列，设备短样本与主机专项分别给出证据。

| 条目 | 验证内容 | 实现 | 对应测试 | 设备或专项证据 |
|---|---|---|---|---|
| A1 | 跨卡切换、返回与收起不提交，过期版本无效 | [PlayActionArea.tsx](../../../../mobile/src/ui/features/play/PlayActionArea.tsx)、[PlayScreen.tsx](../../../../mobile/src/ui/screens/PlayScreen.tsx) | [r3-action-confirmation.test.cjs](../../../../tests/r3-action-confirmation.test.cjs) | [P2 PASS](evidence/paths/p2-preview-guard.json) · [当前探针](evidence/r3-probes-current.json) |
| A2 | 260 ms 防穿透、450 ms 长按和单次提交。精确时窗由组件测试验证 | [ChoiceList.tsx](../../../../mobile/src/ui/features/story/ChoiceList.tsx)、[HarborScreen.tsx](../../../../mobile/src/ui/features/harbor/HarborScreen.tsx) | [r3-action-confirmation.test.cjs](../../../../tests/r3-action-confirmation.test.cjs) | [P1 PASS](evidence/paths/p1-offline-journey.json) · [P2 PASS](evidence/paths/p2-preview-guard.json) |
| B1 | 常态双卡、风险确认与大字单流 | [spaceBudget.ts](../../../../mobile/src/ui/features/story/spaceBudget.ts)、[ThumbActionDock.tsx](../../../../mobile/src/ui/features/story/ThumbActionDock.tsx)、[HarborScreen.tsx](../../../../mobile/src/ui/features/harbor/HarborScreen.tsx) | [r3-layout-and-battle.test.cjs](../../../../tests/r3-layout-and-battle.test.cjs) | [48 格](evidence/matrix-48.json) |
| B2 | 战报、战盘、2×2 指令、移动确认和键盘 | [EncounterHud.tsx](../../../../mobile/src/ui/features/play/encounter/EncounterHud.tsx)、[CombatActions.tsx](../../../../mobile/src/ui/features/play/encounter/CombatActions.tsx)、[CombatantCard.tsx](../../../../mobile/src/ui/features/play/encounter/CombatantCard.tsx)、[PlayScreen.tsx](../../../../mobile/src/ui/screens/PlayScreen.tsx) | [r3-layout-and-battle.test.cjs](../../../../tests/r3-layout-and-battle.test.cjs) | [P6 PASS](evidence/paths/p6-battle-matrix.json) |
| C1 | 按分支和局面存草稿，返回、恢复、提交清理 | [adventure.ts](../../../../mobile/src/adventure.ts)、[HarborScreen.tsx](../../../../mobile/src/ui/features/harbor/HarborScreen.tsx)、[sqliteTurnStore.ts](../../../../src/infra/sqlite/sqliteTurnStore.ts) | [r3-draft-and-journal.test.cjs](../../../../tests/r3-draft-and-journal.test.cjs) | [P3 PASS](evidence/paths/p3-draft-isolation.json) · [续玩卡](evidence/p3-back-to-lobby.png) |
| C2 | 长文案换行，检查关联按钮末字和边界 | [Button.tsx](../../../../mobile/src/ui/components/Button.tsx)、[JournalView.tsx](../../../../mobile/src/ui/features/story/JournalView.tsx) | [r3-draft-and-journal.test.cjs](../../../../tests/r3-draft-and-journal.test.cjs) | [P4 PASS](evidence/paths/p4-journal-bringback.json) · [字形](evidence/p4-evidence-link-buttons.png) |
| C3 | 凭据带回、物品组合、因果轴与分支。联网多选与转交的覆盖见组件测试和代码 | [InventoryPanel.tsx](../../../../mobile/src/ui/features/play/panels/InventoryPanel.tsx)、[OnlineReviewPanel.tsx](../../../../mobile/src/ui/features/play/panels/OnlineReviewPanel.tsx)、[TimelineReview.tsx](../../../../mobile/src/ui/features/story/TimelineReview.tsx)、[onlineItemIdeas.ts](../../../../src/application/campaign/onlineItemIdeas.ts) | [r3-draft-and-journal.test.cjs](../../../../tests/r3-draft-and-journal.test.cjs) | [P4 PASS](evidence/paths/p4-journal-bringback.json)（离线凭据） · [P5 PASS](evidence/paths/p5-online-journal-timeline.json)（联网回看） |
| D1 | 四拍跳过、迟到正文不重启。逐拍时序由组件测试覆盖 | [StoryTheater.tsx](../../../../mobile/src/ui/features/story/StoryTheater.tsx)、[DiceResult.tsx](../../../../mobile/src/ui/features/story/DiceResult.tsx)、[NarrativeFeed.tsx](../../../../mobile/src/ui/features/play/NarrativeFeed.tsx)、[PlayScreen.tsx](../../../../mobile/src/ui/screens/PlayScreen.tsx) | [r3-action-confirmation.test.cjs](../../../../tests/r3-action-confirmation.test.cjs) | [P1 PASS](evidence/paths/p1-offline-journey.json)（离线跳过） · [P5 PASS](evidence/paths/p5-online-journal-timeline.json)（联网阅读） |
| D2 | 风险提示只展示一次，保留具体代价 | [HarborScreen.tsx](../../../../mobile/src/ui/features/harbor/HarborScreen.tsx)、[ChoiceList.tsx](../../../../mobile/src/ui/features/story/ChoiceList.tsx) | [r3-action-confirmation.test.cjs](../../../../tests/r3-action-confirmation.test.cjs) | [D2 PASS](evidence/paths/d2-first-note-device.json) |
| D3 | 战报投影人名、招式、目标与气血变化 | [storyEntry.ts](../../../../src/application/campaign/storyEntry.ts)、[sqliteTurnStore.ts](../../../../src/infra/sqlite/sqliteTurnStore.ts) | [r3-story-entry-labels.test.cjs](../../../../tests/r3-story-entry-labels.test.cjs) | [P6 PASS](evidence/paths/p6-battle-matrix.json) · [攻击后](evidence/p6-after-attack-npc-turn.png) |
| D4 | SoundPool 预载与音振门控。设备主观体验另列 | [ShineWordResponseModule.kt](../../../../mobile/android/app/src/main/java/com/shineword/app/ShineWordResponseModule.kt) | [r3-theme-a11y-and-audio.test.cjs](../../../../tests/r3-theme-a11y-and-audio.test.cjs) | [32 个 OGG](evidence/d4-audio-manifest.json) |
| E1 | 四主题轮廓、字号与 48dp 热区 | [tokens.ts](../../../../mobile/src/ui/theme/tokens.ts)、[TextField.tsx](../../../../mobile/src/ui/components/TextField.tsx)、[Button.tsx](../../../../mobile/src/ui/components/Button.tsx) | [r3-theme-a11y-and-audio.test.cjs](../../../../tests/r3-theme-a11y-and-audio.test.cjs) | [轮廓探针](evidence/r3-probes-current.json) · [设备尺寸](evidence/matrix-48-summary.json) |
| E2 | 世界级主题、时钟和骰印，退出保留全局墨 | [PlayScreen.tsx](../../../../mobile/src/ui/screens/PlayScreen.tsx)、[PlayHeader.tsx](../../../../mobile/src/ui/features/play/PlayHeader.tsx)、[DynamicStage.tsx](../../../../mobile/src/ui/features/story/DynamicStage.tsx)、[DiceResult.tsx](../../../../mobile/src/ui/features/story/DiceResult.tsx) | [r3-theme-a11y-and-audio.test.cjs](../../../../tests/r3-theme-a11y-and-audio.test.cjs) | [P8 PASS](evidence/paths/p8-world-theme-override.json) · [恢复](evidence/restoration.json) |
| E3 | 构建开关及经典布局 | [build.gradle](../../../../mobile/android/app/build.gradle)、[v2UiMode.ts](../../../../mobile/src/ui/v2UiMode.ts) | [r3-theme-a11y-and-audio.test.cjs](../../../../tests/r3-theme-a11y-and-audio.test.cjs) | [独立回退包](evidence/classic-rollback/README.md) · [包身份](evidence/apk-sha256.json) |
| F1 | 登记、分窗与窗口来源。对应基线 F1–F3 | [bookRegistry.ts](../../../../src/application/world/bookRegistry.ts)、[txtDocumentAgent.ts](../../../../src/application/worldBuild/txtDocumentAgent.ts)、[runConfig.ts](../../../../src/application/worldBuild/runConfig.ts)、[types.ts](../../../../src/application/llm/types.ts) | [r3-txt-document-pipeline.test.cjs](../../../../tests/r3-txt-document-pipeline.test.cjs) | [新旧登记对照](evidence/r3-probes-compare.json) · [P7 PASS](evidence/paths/p7-txt-import-build.json) |
| F2 | TxtDocumentAgent 接入、预算、断点恢复、逐字核验与未知结果停机。对应基线 F4 | [coordinator.ts](../../../../src/application/worldBuild/coordinator.ts)、[sourceImport.ts](../../../../mobile/src/sourceImport.ts)、[txtDocumentAgent.ts](../../../../src/application/worldBuild/txtDocumentAgent.ts) | [r3-document-agent-production.test.cjs](../../../../tests/r3-document-agent-production.test.cjs)、[r3-txt-document-agent-resilience.test.cjs](../../../../tests/r3-txt-document-agent-resilience.test.cjs)、[r3-txt-canon-e2e.test.cjs](../../../../tests/r3-txt-canon-e2e.test.cjs) | [主机两段构建](evidence/host-http-e2e-result.json) · [P7 PASS](evidence/paths/p7-txt-import-build.json) |
| 保护项 | 物理请求账本、重启与复用原骰点 | [playRecovery.ts](../../../../src/application/campaign/playRecovery.ts)、[usePlayController.ts](../../../../mobile/src/ui/features/play/hooks/usePlayController.ts) | [play-recovery.test.cjs](../../../../tests/play-recovery.test.cjs) | [P9 FAIL](evidence/paths/p9-recovery-unknown.json) · [HTTP 汇总](evidence/mock-physical-summary.json) |

F1 回归核对了共享“掌柜”的独立人物、同名异人、真实别名、旧检查点重算、标题和换行的预算占用、码点切窗的无损拼回，以及 declared、probed、fallback 三类窗口来源。F2 主机合成 TXT 经本机 HTTP Mock 完成两段构建，世界 ready、资料版本 2、四条已采用事实。两条核验任务分别记录四个有效区间、零个拒绝区间。移动导入的实测范围与结论见 P7，单次短文导入无法覆盖全部长文断点和预算分支。

## 三、主机门禁

| 检查 | 结果 | 依据 |
|---|---|---|
| 核心 | 1,580/1,580 PASS，零失败、零跳过 | 冻结源码 `test-logs/r3-verify-core-final.log` |
| 版本和移动端类型 | `verify:version` 与 `typecheck --prefix mobile` 均退出 0 | 收尾复跑。[门禁摘录及日志哈希](evidence/host-gates.json) |
| 定向回归 | 90/90 PASS，零跳过 | `test-logs/r3-targeted-independent.log`，与全量测试不累加 |
| 独立反例 | 当前代码默认 13/13 PASS，退出 0。`--compare-r1` 增加 `552a2b3` 的 R1 登记函数对照，单项 PASS，合计 14 项，退出 0 | [默认模式](evidence/r3-probes-current.json) · [带对照模式](evidence/r3-probes-compare.json) |
| traceTicket | PASS，457 条终局，分布为密核 17、当堂 80、让票 180、独渡 180 | `test-logs/r3-trace-ticket.log` 末行 |
| 声音资源 | 32 个 OGG 共 132,869 B，小于 250 KB。逐项核对包内字节与源码资源 | [逐文件 SHA-256](evidence/d4-audio-manifest.json) |

核心、定向、默认探针和 traceTicket 复核前序冻结日志。收尾重新执行 `--compare-r1`，其中只有登记函数取自历史提交，其依赖来自当前构建，不能据此外推整个 R1。两个模式的当前代码断言结果逐项一致。

## 四、四主题 48 格

1.0×、1.3× 各 16/16 两卡加自写同屏免滚。2.0× 单流，首屏两卡 4/16、两卡加自写 0/16，滚后自写 16/16。风险确认键首屏可见高度 ≥48dp、具体代价、收起及数据库最大版本不变各 48/48。重复预览通用句 0/48，成功概率行 48/48。沿用终包既有矩阵，按 [48 格明细](evidence/matrix-48.json) 重新统计，未重跑。矩阵的零推进记录按全库 `MAX(state_version)` 逐格比较并检查收起状态，无法仅凭最大值排除较低版本分支前进。指定分支或全库四项计数另见 P2、P4。

## 五、九条路径

九条路径 8 条 PASS、1 条 FAIL。共 78 个子步骤 PASS、3 个 FAIL、1 个 N/A。每项按最终同包结果文件汇总，仅 `ok=true` 计入 PASS。可选条件未触发时列为 N/A。物理请求增量按各段起止计数，独立于脚本进程退出码。

| 路径与结果 | PASS | FAIL | N/A | 实测内容 |
|---|---:|---:|---:|---|
| [P1 PASS](evidence/paths/p1-offline-journey.json) | 12 | 0 | 0 | 大厅双身份卡同屏、渡工开局、空白轻点跳过、风险预览零消耗、长按掷骰、五步自然到结局、因果时间线回看与分叉不改旧历史 12/12 PASS。 |
| [P2 PASS](evidence/paths/p2-preview-guard.json) | 9 | 0 | 1 | 建议预览展开/跨卡切换观察/收起/硬件返回/连点全程 DB 与 Mock 零推进、单击拍板恰好提交 1 次（9 PASS）；当前场景无单一冲突入口，该附加子项标 N/A 未计 PASS。 |
| [P3 PASS](evidence/paths/p3-draft-isolation.json) | 9 | 0 | 0 | 自写草稿按分支+局面落库、系统返回收键盘→退编辑→回大厅重进完整恢复、另开分支零串词、提交后随 state_version 推进清理 9/9 PASS。 |
| [P4 PASS](evidence/paths/p4-journal-bringback.json) | 7 | 0 | 0 | 手记两列凭据卡多选零提交、「带回眼前看办法」末字「法」边界完整零裁切、带回仅展开预览不偷跑、取消零变化、再带回确认恰好推进 1 回合 7/7 PASS。 |
| [P5 PASS](evidence/paths/p5-online-journal-timeline.json) | 7 | 0 | 0 | 联网连续推进 3 回合（planner/narrator 各 +3）、上翻长文底栏折叠为「回到当前抉择」、联网手记「回看」呈真实骰点徽章、分叉保留原分支回合与骰点 7/7 PASS。 |
| [P6 PASS](evidence/paths/p6-battle-matrix.json) | 12 | 0 | 0 | 满血新局 `camp-my6u03se-main` 实测沙盘、点敌锁定、2×2 战术卡、360×640@1.0 战报 116dp 与键盘提交键高于键盘（56dp、610<682px）、2.0× 单流滚底、置顶移动确认与 DB 地块变更、攻击飘字与气血变更、全中文人话战报零内部 ID、撤离退战 12/12 PASS。 |
| [P7 PASS](evidence/paths/p7-txt-import-build.json) | 6 | 0 | 0 | HTTP `/sys` 走 SAF 选合成 TXT、点开始准备前 Mock 零增量、完善合成回包（26 条逐字事实 + 1 条事件）满足真实可玩性门禁后完成 4/4 步构建发布 `pkgRev=1`、开局并连续推进 2 回合 6/6 PASS。 |
| [P8 PASS](evidence/paths/p8-world-theme-override.json) | 11 | 0 | 0 | 世界级主题覆盖依次切 `fantasy`/`scifi`/`manga`，非战斗游玩页配色/横幅/世界时钟/骰印语汇全部同步切换，恢复跟随全局后全局仍为「中国古典 · 墨」11/11 PASS。 |
| [P9 FAIL](evidence/paths/p9-recovery-unknown.json) | 5 | 3 | 0 | 冷启复现原骰点零重发（5 PASS），但暴露**两项冻结终包真实产品缺陷**致 3 项 FAIL：① 断连瞬间 Android OkHttp 默认 `retryOnConnectionFailure(true)` 静默补发第 2 次物理 POST（`mockNarratorDelta=2`），绕过前端账本；② 恢复页 5 秒 `setInterval` 持续触发 `refresh()` 重建 `recovery` 引用清空 `consent` 勾选，致 `play-recover-turn` 无法稳定启用。 |

### 未通过和未触发的子步骤

- P9 · Narrator 发送后断连：本地已落库原骰点（RollRecord +1）且 narrator 物理请求只发出 1 次未自动重发（mockNarratorDelta=2 rollRecords 8->9 ledgerStatuses=[('outcome_unknown', 'network_unknown', 1), ('succeeded', None, 21)]）
- P9 · 未知计费结果在应用内观察 10s 期间零自动重放请求（mock 物理请求数不变）（naTotalDelta=2）
- P9 · 人工授权后仅补发 1 次叙事请求、恢复原回合提交完成且复用原骰点绝不重掷（recBtn enabled state=False）
- P2 · 预览展开时点「进入冲突」也只切换预览不开战（设备实测）（当前场景未提供单一冲突入口（story-choice-enter-scene-conflict 不在屏），该子项 N/A 不计 PASS）

### 复核说明

**P9 两项真实产品缺陷（冻结包 `87bdcd94…` 实测暴露，未改代码、未放宽断言）：**
1. **Android OkHttp 静默重试绕过物理账本（P9 子步骤 4、5 FAIL）**：`src/application/llm/requestLedger.ts` 与 `mobile/src/fetchTransport.ts` 仅派发了 1 次逻辑与 JS 请求，`llm_request_attempts` 亦仅落库 1 条 `outcome_unknown` 记录（`narrator:camp-my18ovpf-main:turn-0010#a1`）。但 `mobile/android/` 未自定义关闭 OkHttp 的 `retryOnConnectionFailure`；当服务端在 keep-alive 连接收完请求体后断连（`req.socket.destroy()`），Android 原生 OkHttp 在 1.192 秒后静默补发了第 2 次完全相同的物理 `POST /v1/chat/completions`（[HTTP 汇总](evidence/mock-physical-summary.json) `n=22` 与 `n=23`）。断连落库 `outcome_unknown` 后，应用内观察与冷启动重启期间均未再自动补发（冷启 `autoNarratorDelta=0`）。
2. **恢复页 5 秒轮询清空授权勾选（P9 子步骤 8 FAIL）**：`mobile/src/ui/features/play/hooks/usePlayController.ts`（304–314 行）在 `recovery?.intent` 非空时每 5 秒轮询 `maintainSegmentContent`；对非分段世界恒返回 `{ pending: false }`，导致每 5 秒弹出「资料已就绪，可以继续已保留的原行动。」并调用 `refresh()` 生成新的 `recovery` 对象引用，进而触发 `mobile/src/ui/screens/PlayScreen.tsx`（263 行）的 `useEffect(() => { setConsent([]); }, [recovery])`，每 5 秒清空一次用户勾选的 `approve-attempt-0` 并重新禁用 `play-recover-turn`。

**目视复核同步实录的次要视觉与文案瑕疵（未掩盖，供下一轮一并收口）：**
- 联网游玩页「观察周围环境」行动卡右侧胶囊标签在 P2/P5/P7 多帧截字仅显示「先看办」（缺末字「法」且胶囊右侧留白）；
- 420 dpi（1080×2400）下 P8 联网游玩页顶栏右上角书本图标下方截字仅见单字「手」（缺「记」）；
- `p8-detail-fantasy.png`「世界资料概览」暴露内部 ID `camp-my18ovpf` / `camp-my18ovpf-main`，`p8-global-still-ink.png` 说明文案出现字段名 `worldId`；
- 多帧滚动视口边界（如 `p1-after-fork`、`p3-fork-branch-no-leak`、`p7-play-ready`）可见末行文字或卡片顶边被容器边缘半行裁切。

**脚本与测试夹具说明（均仅调整 `test-logs/v2-r3/` 下脚本与本地 Mock，零改动产品源码）：**
- P6 首次运行因脚本向上翻阅战报触发折叠浮条 `return-to-choice` 后漏点恢复，修正脚本并在旧分支气血归零后按正常 UI 开满血新局 `camp-my6u03se-main` 复跑，12/12 全通过；
- P7 初次构建被真实产品可玩性门禁正常拦截（`mock_server.cjs` 原仅返回 4 条事实且无事件，门禁要求 ≥20 条 Canon 事实与带场景来源事件），完善 `mock_server.cjs` 合成抽取/时间线回包并修复等待回合结算态后 6/6 全通过。

## 六、D2 首次风险提示

[专项结果](evidence/paths/d2-first-note-device.json)的 3 个子步骤通过。停进程后按主库与 WAL 一起合并，仅清除首看标记，Storage 从 12 行变为 11 行。[第一次展开](evidence/d2-first-preview-note-shown.png)可见“收起不会用掉机会。”，[收起后再次展开](evidence/d2-second-preview-note-shown.png)不再出现。两次均显示 75% 成功机会、骰式、用掉一个号还剩一个号，以及完整的收起和确认键。

## 七、Classic 构建回退

复核既有独立回退演练。Classic 包 SHA-256 为 `18635bcb1deec110d0eeee131a9a68552dd06d81155268cc8876def5f07a1c16`。三组[回退图与节点](evidence/classic-rollback/README.md)均无 `story-art`，离线展开后有 `harbor-confirm`，联网合成世界呈经典布局。回退布局与预览证据通过，静态图没有记录取消后的 DB 差值。当前设备已核实为 V2 终包且舞台恢复。[两包清单](evidence/apk-sha256.json)分开登记，回退证据不并入终包路径。

## 八、修复前后索引

| 项目 | 独立验收原图 | 冻结包复核 |
|---|---|---|
| 常态双卡 | [旧票柜](../evidence/independent-ef536f8/grid-360x720-1.0.png) | [墨 360×720](evidence/normal-ink-360x720-1.0.png) |
| 风险拍板 | [旧半键](../evidence/independent-ef536f8/risk-360x640-1.0.png) | [墨 360×640](evidence/risk-ink-360x640-1.0.png) |
| 战局小屏 | [旧大字底部](../evidence/independent-ef536f8/B13-third-scroll.png) | [大字单流](evidence/p6-battle-2.0-bottom.png) · [常规字号键盘](evidence/p6-battle-keyboard-open.png) |
| 移动 | [旧面板](../evidence/independent-ef536f8/B18-move-options.png) | [实测面板](evidence/p6-move-confirm-panel.png) |
| 草稿 | [旧返回后](../evidence/independent-ef536f8/E1-hardware-after.png) | [恢复](evidence/p3-draft-restored.png) · [新分支](evidence/p3-fork-branch-no-leak.png) |
| 凭据 | [旧裁字](../evidence/independent-ef536f8/D5-link.png) | [末字与边界](evidence/p4-evidence-link-buttons.png) |
| 战报 | [旧内部标识](../evidence/independent-ef536f8/F-battle-manga.png) | [攻击后](evidence/p6-after-attack-npc-turn.png) |

精选 67 张 PNG（含独立 Classic 三张）及同名节点。原始矩阵与路径资料保留在本机 `test-logs/v2-r3/final-evidence/`。逐图结论见 [DEVICE_QA 第九节](DEVICE_QA.md)。

## 九、未验证的发布条件

| 项目 | 状态 | 边界 |
|---|---|---|
| 物理真机 60fps | NOT RUN | 模拟器截图不能推导物理帧率 |
| 真机扬声器听感与振动手感 | NOT RUN | 仅核验资源与程序门控 |
| API 24 真机降级 | NOT RUN | 本轮设备为 API 37 |
| 完整 TalkBack 真屏阅读审计 | NOT RUN | 节点树和对比度测试不足以判定真实朗读顺序 |
| W5 首轮 8 名真人试玩 | BLOCKED | 本轮没有真人样本 |
| 真实付费模型长程 | NOT RUN | 限用本机 Mock |
| 签名 Release 构建与验证 | NOT RUN | 本轮只核验 Debug，未构建 Release |

## 十、结论

**V1.3.2 冻结包（`87bdcd94…`）工程与 ShineQA 模拟器复测部分通过，整体未通过（P9 两项缺陷阻断）。** 随后针对 P9 两项缺陷与两处目视截字完成精准修复并升版至 **V1.4.0**（见第十一节补验）。独立验收材料与既有证据保持原样，根进度和索引仅插入本轮入口。

## 十一、V1.4.0 定点修复与复验补记（2026-12-28）

针对 V1.3.2 终包复测暴露的 P9 两项真实缺陷与两处截字，实施以下定点修复并按 `docs/VERSIONING.md` 升 MINOR 至 **V1.4.0**（`versionCode 1040000`）：

1. **P9-1（OkHttp 禁静默重试）**：`mobile/android/app/src/main/java/com/shineword/app/MainApplication.kt` 在 `loadReactNative(this)` 前注册 `OkHttpClientProvider.setOkHttpClientFactory` 并显式设置 `.retryOnConnectionFailure(false)`，消除 keep-alive 断连后底层静默重发 `POST` 绕过 `LlmRequestLedger` 的风险。
2. **P9-2（恢复授权稳定）**：`mobile/src/ui/features/play/hooks/usePlayController.ts` 在存在 `unknownAttemptIds` 或非分段世界时不再启动 5 秒轮询并在就绪后清定时器；`mobile/src/ui/screens/PlayScreen.tsx` 授权勾选依赖稳定签名 `${expectedStateVersion}:${unknownAttemptIds.join(',')}`，消除每 5 秒清空勾选态。
3. **UI-1 / UI-2（两处截字）**：`mobile/src/ui/features/story/ChoiceList.tsx` 将胶囊样式移至外层 `View` 且仅对含数字徽章使用 `font.numeric`，修复「先看办法」截为「先看办」；`mobile/src/ui/features/story/StoryHeader.tsx` 的 `IconAction` 设 `minWidth: 54`、标签 `alignSelf: 'stretch'` 居中与 `numberOfLines={1}`，修复 420 dpi 下「手记」截为单字「手」。

**V1.4.0 复验结果：**
- **主机门禁**：`verify:core` **1,585/1,585 PASS**（含新增 `tests/r3-p9-and-ui-closeout.test.cjs` 5 项，0 失败、0 跳过）；`verify:version` OK（`1.4.0 / 1040000`）；`typecheck --prefix mobile` exit 0；`INDEPENDENT_PROBES.cjs --compare-r1` **14/14 PASS**（当前 13/13 + R1 对照 1/1）；`git diff --check` exit 0。
- **Debug 实机补验（ShineQA，`adb install -r` 同签名覆装，未卸载清数据）**：
  - Debug 包 `dist/apk/debug/ShineWord-V1.4.0-debug.apk`（`52,381,409` B，SHA-256 `3df62a21357819ca4cff110659f21f2ccae53cc764d417ec89299fc3874e9809`，与设备 `base.apk` 一致）。
  - `verify_v140_fixes.py` **7/7 PASS**：服务端 2.5 秒后断连物理 narrator 请求严格仅发 **1 次**（`mockNarratorDelta=1`），应用内静置 10 秒零重放；强杀冷启展示未知横幅、零「资料已就绪」误报、8 秒零自动重发、未勾选时按钮禁用；勾选授权静置 7 秒仍保持启用，点击恢复仅补发 1 次、完全复用原骰点（`rollsEqual=True`）并完成回合提交（`com=12->13`）。原图目视复核确认 420 dpi 与 390×844 下「手记」与「先看办法」均单行完整零截字。
- **签名 Release 包**：`dist/apk/release/ShineWord-V1.4.0-release.apk`（`58,981,013` B，SHA-256 `bc85806e12eabc893df28170bfd9453e3099b4834abce9bf0e493de32fbcbf6e`），内置 `aapt`、`apksigner verify`（预期证书 `017b3fbed4…`、单签名、v2 方案）与 `zipalign -c 4` 全部通过。因 Release 签名与 ShineQA 已装 Debug 包不同且严禁卸载/清数据，未在 ShineQA 上覆盖安装 Release 包。
- **边界声明**：V1.4.0 48 格全量矩阵与 P1–P8 路径沿用 V1.3.2 终包实测基线，本轮定点实机复验覆盖 P9 完整链路与 UI 截字两处改动；第九节所列外部条件（物理真机 60fps/声振听感、API 24 真机降级、完整 TalkBack、W5 真人试玩、真实付费模型长程）仍维持 `NOT RUN` / `BLOCKED`。
