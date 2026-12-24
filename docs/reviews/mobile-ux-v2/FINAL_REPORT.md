# ShineWord 手游级 UI/UX V2 最终验收报告

- **验收日期**：2026-12-24
- **仓库与基线**：`E:\AiWorkSpace\ShineWord`，分支 `main`，HEAD `6fea86975c72e420b10bca9610571c87b46d0c02`（未修改版本号 `1.3.1` / `versionCode 1030100`，未修改 `CHANGELOG.md`，未提交、未推送、未开 PR）
- **终版 Debug APK**：`dist/apk/debug/ShineWord-V1.3.1-debug.apk`
  - **SHA-256**：`bebc513828159b9e7c87518ccdc9f4ed1295f746fc7f1c6e6bbd4ee632d42760`（与 `emulator-5556` 设备端 `/data/app/.../base.apk` 实测哈希完全一致）
  - **历史快照对照**：基线 `5f12cafe...`（`test-logs/v2/baseline.apk`）、交接前 P2 快照 `93c429dd...`（原 `test-logs/v2/screens/` 独立留存，未与终包证据混用）
- **总结论**：**有条件通过（可进入人工审核与真机/W5 实测阶段；暂不建议直接发对外 Release）**。全部本地自动化门禁 100% 绿灯，模拟器终包全量 48/48 视觉矩阵与离线/书库/皮肤隔离/本机 mock 联网/战局沙盘核心路径跑通；物理真机 60fps 与声振听感、API 24 真机降级、W5 真人观察、真实付费模型及签名 Release 包均如实标为 `NOT RUN` / `BLOCKED`。

---

## 一、红线与不可回归项核验

| 红线约束 | 核验方式 | 结论 |
|---|---|---|
| `save-10` 存档协议、SQLite 基线 101（`src/infra/sqlite/builtinMigrations.ts`）、`ActionContract` 主版本、`llmLedger`、Keychain-only 策略 | `git status` / `git diff` 核对 + `verify:core` 全量回归 | **PASS**（均未改动） |
| 骰点先持久化 `RollRecord` 再调叙事模型；恢复复用同骰绝不重掷；前端不造假/不重掷 | `tests/m2-loop.test.cjs`、`tests/phase6-campaign-style.test.cjs` + 终包离线与本机 mock 实机验证 | **PASS** |
| 强杀后 `outcome_unknown` 禁止自动重放，保留逐项人工授权 | `tests/play-recovery.test.cjs`（`PlayScreen` `approve-attempt-*` 逐项勾选） | **PASS** |
| 离线与联网控制器隔离（离线绝不挂载联网控制器） | 代码审计 `HarborScreen.tsx` 仅调用 `createLocalSession` + `tests/mobile-ux-round2.test.cjs` | **PASS** |
| `playHeaderLayout.ts`（窄/矮/2.0× 长标题堆叠）与 `ProjectActionsMenu.tsx`（书库三步安全删除链） | 两文件零改动 + `tests/project-library-ui.test.cjs` | **PASS** |
| 组件零硬编码字面量色值 | 全目录正则扫描 `mobile/src/ui/**/*.tsx` 命中 0 处；仅 `theme/tokens.ts` 与 `brand/brand.ts` 保留色板 | **PASS** |
| 不调用真实付费模型、不读取私人小说、不泄露密钥或私人材料 | 全程仅使用合成世界包（`QA-V2-1224.zip`、`QA-V2-COMBAT.zip`、`QA-V2-1224.json`）与本机 `127.0.0.1:18591` mock 服务；所有截图抓包前执行密钥模式扫描 | **PASS** |
| 不卸载、不清库、不清存档、仅同签名 `adb install -r` | 全程在临时只读 `ShineQA` 实例 `emulator-5556` 执行 `adb install -r`，未卸载/未清数据，并实测验证损坏旧配置槽触发 `profile-recover-confirm` 保护 | **PASS** |

---

## 二、工程变更汇总（含本次接手补缺修复）

### 2.1 P0–P2 主体架构改动（沿用并核查既有本地工作区）
- **P0 底座与动态舞台**：引入 `react-native-gesture-handler 2.31.1`、`react-native-reanimated 4.3.1`、`react-native-worklets 0.8.1`；扩展 `ShineWordResponseModule.kt` 与 `QuayResponse.ts`（合成短音、API 24+ 分级触感、静音拦截、三档演出节奏 `cinema / crisp / instant`）；扩展 `tokens.ts` 与 `ornaments/specs.ts` 的 `stage / dice / battle / audio` 四主题声明式配置；新建 `DynamicStage.tsx`、`StageParticles.tsx`、`StoryTheater.tsx`、`ThumbActionDock.tsx`、`JournalSheet.tsx`、`TimelineReview.tsx`，重构 `ChoiceList.tsx`、`DiceResult.tsx` 与 `HarborScreen.tsx`。
- **P1 联网阶段事件与战局沙盘**：`session.ts` 与 `v2Turn.ts` 透传纯只读 `onProgress` 回调（`planning` / `roll_committed` / `narrating` / `narrative_delta` / `committed`，数组浅拷贝、观测器异常隔离）；`usePlayController.ts`、`PlayScreen.tsx`、`NarrativeFeed.tsx`、`PlayActionArea.tsx`、`TurnCard.tsx` 接入动态舞台、半屏 `GameInfoPanel` 与 `encounter/*`（含新建 `board.ts`）可直点战局沙盘。
- **P2 四套皮肤与局外门面**：落齐墨 / 烛 / 漫 / 梭专属材质、微粒子、骰体与印章、战盘准星与受击动效、四题材头像映射与音色；更新 `AdventureShelf.tsx`、`CampaignsScreen.tsx`、`LibraryScreen.tsx`、`ProjectCard.tsx`、`OpeningScreen.tsx`、`QuickOpeningIdentity.tsx`、`QuickOpeningConfirm.tsx`、`ProfileScreen.tsx`、`SettingsSectionScreen.tsx`、`ThemeGalleryScreen.tsx`；内置 `mobile/src/assets/stage/` 下 27 张 `.webp`（7 离线场景 + 4 离线肖像 + 16 四主题氛围图，合计 `1,644,642` 字节）。

### 2.2 本次接手实证发现并修复的缺陷（已打入终包 `bebc5138`）
1. **「漫」主题爆裂印章图文错位（Visual Blocker）**：`mobile/src/ui/features/story/DiceResult.tsx` 原在带内边距的父容器内直接放 `<Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>`，导致 Fabric 下 SVG 按内容盒缩放偏移到左上角、文字「成功!」跑出黄色锯齿框外。已改为外层零内边距承载 SVG、内层包裹文字内边距，并在终包 `gallery-manga.png`、`grid-manga-360x640-1.0.png`、`grid-manga-360x640-2.0.png` 复测居中通过。
2. **`360×640` 小屏首屏 `DiceResult` 截断**：`DynamicStage.tsx`（`height < 700` 舞台高度由 `0.23×` / `147 dp` 调至 `max(114, 0.185×)` / `118 dp`）、`ThumbActionDock.tsx`（`height < 700` 上限由 `0.48` 调至 `0.42`）、`DiceResult.tsx`（微调外边距为 `8 dp`，保持「看骰式」`48×48 dp` 热区不变）与 `HarborScreen.tsx`（矮屏竖向内边距由 `14` 调至 `8`）。终包 `grid-ink/manga/scifi-360x640-1.0.png` 首屏完整呈现整张骰卡及首行后果正文。
   - **同步测试迁移登记**：`tests/mobile-ux-round2.test.cjs` 的 U07 高度断言从 `'640/1': 147` 同步迁移为 `'640/1': 118`；`tests/mobile-v2.test.cjs` 新增 `stageBudget` 小屏与 2.0× 预算回归测试。
3. **「漫」主题 `GameInfoPanel` 白底白字对比度缺陷（Contrast Blocker）**：`mobile/src/ui/features/play/panels/GameInfoPanel.tsx` 原在 `ScrollView` 使用 `backgroundColor: theme.bg.raised`（漫主题为 `#FFFFFF`），导致 `EmptyState` 的 `theme.text.primary`（`#F5F5F5`）几乎不可见。已改为 `theme.bg.base`，终包 `flow-play-journal-manga-items.png` 实测文字清晰可读，并新增静态回归断言。
4. **2.0× 大字号悬浮顶栏与状态栏贴边**：`mobile/src/ui/features/story/StoryHeader.tsx` 在 `floating` 模式下按 `fontScale >= 1.3` 补足顶部间距（`t.space.sm` / `t.space.xs`），缓解大字号顶栏图标紧贴系统状态栏。
5. **联网 `narrative_delta` / 整段正文返回后的演出体验与跳播清理**：
   - 核实底层 `LlmProvider.complete` 对结构化 JSON 采用全量缓冲校验，因此 `v2Turn.ts` 仅在提交后对已校验正文按句派发 `narrative_delta`（不泄露原始 SSE、推理或失败候选）。此前 `PlayScreen` 在 `finally` 立即清空 `pendingBeat`，而 `TurnCard` 仅按 `\n+` 分段且对所有历史回合均触发淡入动画，导致单段正文无渐显且翻看历史闪烁。
   - 已改造 `PlayScreen.tsx`、`NarrativeFeed.tsx`、`TurnCard.tsx`：仅对当次新提交的 `freshTurnId` 按句（`splitProseSentences`）错峰淡入，历史回合静态零闪烁；同时在 `DiceResult.tsx` 补齐 `cancelAnimation` 并在 `PlayScreen.tsx` 允许 `skip-beat` 一键快进骰盘或正文渐显。终包 `flow-mock-play-turn-1-rolled.png` 实测捕获到落骰结果与右下角 `轻点快进 »`。

---

## 三、自动化门禁实测结果（终版复跑）

所有日志保存在本机 `test-logs/v2/`（已被 `.gitignore` 忽略，不入库）。

| 门禁命令 | 结果 | 关键实测输出 | 日志路径 |
|---|---|---|---|
| `npm run verify:version` | **PASS** | `[verify:version] OK version=1.3.1 versionCode=1030100 (build 0)` | `test-logs/v2/final2-version-clean.log` |
| `npm run typecheck --prefix mobile` | **PASS** | `tsc --noEmit -p tsconfig.json` 0 errors | `test-logs/v2/final2-types-clean.log` |
| `npm run verify:core` | **PASS** | `tests 1525 / pass 1525 / fail 0 / skipped 0`（耗时 67.0s）注：此前并发高负载时 `tests/closeout-c3.test.cjs` 的 `90ms` 租约心跳用例曾偶发抖动，单跑 10/10 与终版干净全量 1525/1525 均通过 | `test-logs/v2/final2-core-clean.log` |
| 定向测试集（6 个文件） | **PASS** | `tests 47 / pass 47 / fail 0`（含 4 主题对比度最低文本：墨 4.604 / 烛 6.899 / 漫 4.574 / 梭 5.505；主按钮：墨 4.769 / 烛 8.561 / 漫 5.657 / 梭 12.715；`onProgress` 只读、`outcome_unknown` 零自动重放、战盘状态、世界覆盖隔离、小屏预算与单段分句） | `test-logs/v2/final2-targeted-clean.log` |
| `node tests/helpers/traceTicket.cjs` | **PASS** | `PASS: true`，终局 `457` 条（账房 `210`、渡工 `247`），无骰 `132` 条，`undecided 180` | `test-logs/v2/final2-trace-clean.log` |
| `npm run apk:debug` | **PASS** | `BUILD SUCCESSFUL in 1m 52s`，产出 `58,435,795` 字节（`55.73 MiB`） | `test-logs/v2/final2-apk.log` |

定向复跑命令：
```powershell
node --test tests/project-library-ui.test.cjs tests/mobile-ux-round2.test.cjs tests/mobile-v2.test.cjs tests/m2-loop.test.cjs tests/play-recovery.test.cjs tests/phase6-campaign-style.test.cjs
```

---

## 四、APK 体积口径对比（压缩 vs 解压）

实测脚本：`python test-logs/v2/inspect_apk.py`（日志：`test-logs/v2/final2-apk-inspect.log`）。两包均包含 `arm64-v8a` 与 `x86_64` 双 ABI。

| 指标口径 | V1.3.1 基线 (`test-logs/v2/baseline.apk`) | P2 交接快照 (`93c429dd`) | V2 终版 Debug (`bebc5138`) | 相对 V1.3.1 基线变化 |
|---|---:|---:|---:|---:|
| SHA-256（前 16 位） | `5f12cafe6b4d85e1` | `93c429ddd2a29088` | `bebc513828159b9e` | 新构建独立哈希 |
| APK 文件大小（压缩后） | `110,621,747 B` (`105.50 MiB`) | `58,435,127 B` (`55.73 MiB`) | `58,435,795 B` (`55.73 MiB`) | `-52,185,952 B`（因 `standaloneDebug` 开启 `useLegacyPackaging` 压缩 JNI） |
| ZIP 全部条目解压后总字节 | `117,187,442 B` (`111.76 MiB`) | `145,456,991 B` (`138.72 MiB`) | `145,457,659 B` (`138.72 MiB`) | **`+28,270,217 B`（`+26.96 MiB`）** |
| 其中 `lib/`（压缩 / 解压） | `85,195,688` / `85,195,688 B`（32 项） | `30,644,491` / `110,482,712 B`（38 项） | `30,644,491` / `110,482,712 B`（38 项） | 解压 `+25,287,024 B`（`+24.12 MiB`，新增 Reanimated / Worklets / GestureHandler 双 ABI `.so`） |
| 其中 `assets/`（JS Bundle） | `6,532,916 B` | `7,538,880 B` | `7,539,548 B` | **`+1,006,632 B`（`+0.96 MiB`）** |
| 其中 `res/`（压缩 / 解压） | `1,649,362` / `1,991,175 B` | `3,294,146` / `3,636,844 B` | `3,294,146` / `3,636,844 B` | 解压 **`+1,645,669 B`（`+1.57 MiB`）**（含 27 张 `assets_stage` WebP） |

**口径结论**：
- 仅计应用侧新增资源（`assets/` JS Bundle `+0.96 MiB` + `res/` 27 张 WebP 美术 `+1.57 MiB` = **`+2.53 MiB`**），位于方案 `≤ 3.5 MB` 增量预算内；
- 但计入新引入原生动效/手势库（`reanimated` / `worklets` / `gesture-handler`）双 ABI 原生 `.so` 后，同解压口径总增量达 **`+26.96 MiB`**（且正式 Release 未开启 `useLegacyPackaging` 直接 mmap 时安装包体积将明显高于 V1.3.1，单 ABI / AAB 分包下预计约增 12–14 MiB）。因此方案中「整包增幅 ≤ 3.5 MB」在双 ABI 完整解压口径下 **未达标（FAIL/超标）**，需在 Release 发布前按 AAB 分包或架构评估后决策。

---

## 五、设备取证与截图索引（终包 `bebc5138`）

- **测试设备**：`emulator-5556`（`ShineQA` 只读临时实例，物理 1080×2400 / 420 dpi，测试后已恢复 `1080×2400`、`420 dpi`、`font_scale=1.0`、`animator_duration_scale=1.0` 并清理 `adb reverse`）。
- **证据隔离**：旧构建（`93c429dd`）截图完整保留在 `test-logs/v2/screens/` 未改动；终包（`bebc5138`）全部新建于 `test-logs/v2/screens-final/`，共 **124 张 PNG + 128 份 JSON/报告**。

### 5.1 终包视觉矩阵（48/48 组 + 16 组 2.0× 补图 + 8 组主题画廊）
全部 48 组矩阵自动校验分辨率 100% 精准匹配（`w×2 × h×2` @ 320 dpi，零缺失、零分辨率错位）：

| 主题 | 1.0× (4 尺寸) | 1.3× (4 尺寸) | 2.0× (4 尺寸 + `-choices`) | 主题画廊 | 文件前缀 (`test-logs/v2/screens-final/`) |
|---|---|---|---|---|---|
| 墨 (`ink`) | 4/4 | 4/4 | 4/4 + 4 | `gallery-ink`, `gallery-roll-ink` | `grid-ink-{360x640,360x720,390x844,412x915}-{1.0,1.3,2.0}.png` |
| 烛 (`fantasy`) | 4/4 | 4/4 | 4/4 + 4 | `gallery-fantasy`, `gallery-roll-fantasy` | `grid-fantasy-{360x640,360x720,390x844,412x915}-{1.0,1.3,2.0}.png` |
| 漫 (`manga`) | 4/4 | 4/4 | 4/4 + 4 | `gallery-manga`, `gallery-roll-manga` | `grid-manga-{360x640,360x720,390x844,412x915}-{1.0,1.3,2.0}.png` |
| 梭 (`scifi`) | 4/4 | 4/4 | 4/4 + 4 | `gallery-scifi`, `gallery-roll-scifi` | `grid-scifi-{360x640,360x720,390x844,412x915}-{1.0,1.3,2.0}.png` |

### 5.2 终包核心功能与实操截图索引（`test-logs/v2/screens-final/`）

| 场景类别 | 截图文件（同名 `.json` 记录控件边界） | 实测观察摘要 |
|---|---|---|
| 离线开局与五步通关 | `flow-home-resume.png`, `flow-home-roles.png`, `flow-step-1.png`, `flow-step-2.png`, `flow-step-2-risk.png`, `flow-beat-skip-visible.png`, `flow-step-2-rolled.png`, `flow-step-3-risk.png`, `flow-step-3-done.png`, `flow-step-4-done.png`, `flow-step-5-risk.png`, `flow-step-5-done.png`, `flow-ending.png` | 完整从新局账房走通 5 步至「当堂正名」尾声；450ms 长按蓄力触发提交；成功在动画窗内捕获 `flow-beat-skip-visible.png`（`3/6/成` + 右下角 `轻点快进 »`）并点击跳过 |
| 离线自写、返回与手账 | `flow-freeform-open.png`, `flow-freeform-after-back.png`, `flow-journal-evidence.png`, `flow-journal-evidence-picked.png`, `flow-journal-evidence-combo.png`, `flow-journal-evidence-try-visible.png` | 硬件返回键逐层收起键盘/编辑器/风险预览且不丢失状态；半屏手账可展示实体凭据卡并支持多选（注：在步 2 票柜幕未触发「印房」组合动作，未在步 3 补录 `try-*` 跳转至预览，见第六节） |
| 因果时间线与另开路线 | `flow-ending-timeline.png`, `flow-fork-ready.png`, `flow-forked-branch.png`, `flow-all-progress-preserved.png` | 结局点击「回看关键决定」高亮锚点决策，点击「从这次选择前另开一条路」生成新分支并弹出保留提示；「所有进度」中确认原结局与新分支同时保留 |
| 书库、创角与单世界皮肤隔离 | `flow-library-empty.png`, `flow-project-hub-combat.png`, `flow-world-theme-override-manga.png`, `flow-library-book-card-manga.png`, `flow-opening-identity-manga.png`, `flow-opening-confirm-manga.png`, `flow-play-screen-manga-override.png`, `flow-play-journal-manga.png`, `flow-play-journal-manga-items.png`, `flow-global-theme-isolated.png` | 无模型书库三出口清晰；损坏旧配置槽正确弹出 `profile-recover-confirm`；合成世界包 `QA-V2-COMBAT.zip` 导入成功；在资料页设单世界为「漫」后，`PlayScreen` 与 `GameInfoPanel` 完整切换为「漫」主题且白/黑对比度正常，返回冒险/我的页全局保持「墨」主题零污染（注：`flow-opening-*-manga.png` 因脚本执行顺序拍于设置覆盖之前，实际呈现全局「墨」主题；且 `ProjectCard` 书脊在圆角裁切下视觉不可见，见第七节） |
| 本机 mock 联网与长篇回看 | `flow-save-imported-all-progress.png`, `flow-mock-play-preview.png`, `flow-mock-play-turn-1-rolled.png`, `flow-mock-play-turn-2.png`, `flow-mock-play-turn-3.png`, `flow-mock-play-review-scroll.png`, `flow-mock-play-review-returned.png` | 指向 `http://127.0.0.1:18591/v1`（`final2-mock.jsonl` 实录 10 次请求，零外网调用）；完成技能检定（`1/6/5 成` + `轻点快进 »`）、自由输入（`5/4/6 成`）与对话共 3 回合；上滑历史后顶舞台收拢、底部折为 `回到当前抉择 ↓` 且不抢回滚动位置，点击可返回决策台 |
| 遭遇战可直点沙盘 | `flow-battle-board.png`, `flow-battle-target-locked.png`, `flow-battle-after-attack.png`, `flow-battle-enemy-card.png`, `flow-battle-zone-selected.png`, `flow-battle-after-zone-move.png`, `flow-battle-inrange-attack.png` | 顶舞台原地切为战局沙盘（第 1 轮头像顺位轨 + 连通地块 `巷口` / `可移 → 空地` + 敌我棋子与血条）；实测 NPC 首动造成 `-2` 飘字、点敌切换准星锁敌、长按敌方打开半屏角色卡、点可达地块 `可移 → 空地` 弹出「疾行→空地（消耗主要行动）」与「LuXing 消耗移动行动 → 空地」（注：自动脚本点疾行按钮未触发位移，近距实打扣血未实机走完，见第六节） |
| 节奏、Reduce Motion 与声振 | `flow-settings-reading.png`, `flow-settings-reading-cues-on.png`, `flow-settings-reduce-motion.png`, `gfxinfo.txt`, `logcat-audio-errors.txt` | 三档演出节奏与轻振铃声开关可切换保存，`logcat` 零 `ShineWordResponse` / `AudioTrack` / `AndroidRuntime` 异常；模拟器软件渲染 `gfxinfo`：`3278` 帧，`Janky 485 (14.80%)`，P50 `34ms` / P90 `53ms` / P95 `61ms` / P99 `93ms` |

---

## 六、总验收矩阵（PASS / FAIL / BLOCKED / NOT RUN）

| 验收域 | 验收项 | 状态 | 一手证据与说明 |
|---|---|---|---|
| **自动化门禁** | `verify:core` / `verify:version` / `mobile typecheck` / 定向测试 / `traceTicket` / `apk:debug` | **PASS** | `1525/1525`、`1.3.1/1030100`、0 TS 错、`47/47`、`457` 终局、APK `bebc5138` 全部通过 |
| **红线保护** | `save-10` / SQLite 101 / `ActionContract` / `llmLedger` / Keychain / 防重掷 / 未知请求授权 / 控制器隔离 / 三步删除 | **PASS** | 源码零破坏 + 对应单测全绿 + 设备损坏配置槽保护实测 |
| **视觉矩阵** | 4 主题 × 4 尺寸 × 3 字体倍率（48/48 组）+ 4 主题画廊 | **PASS**（附 2 项 minor WARN） | 48/48 组完整采集；`360×640` 骰卡首屏截断与漫主题爆裂框偏移已修复实证；2.0× 下非滚动页首/尾正常折行，仅部分窄屏顶栏贴近状态栏与高屏补图脚本未二次滚动 |
| **离线《雾津》** | 终包开局至 5 步结局、真实骰面、450ms 长按蓄力、快进跳播、自写与返回栈、因果另开路线与原结局保留 | **PASS** | `flow-report.json` 全部关键布尔项为 `true`；`flow-beat-skip-visible.png`、`flow-ending-timeline.png`、`flow-all-progress-preserved.png` 实证 |
| **手账凭据联动** | 半屏手账展示两列实体凭据卡、多选勾选 | **PASS**（局部未闭环） | `flow-journal-evidence-combo.png` 证实两列凭据卡与多选正常；但本次未推进至第 3 步（印房）触发 `try-*` → 收起手账展开行内预览的实机闭环（由 `tests/mobile-ux-round2.test.cjs` 覆盖） |
| **联网与回看** | `onProgress` 只读钩子、本机 mock 3 回合落骰与正文提交、长篇上滑 `回到当前抉择 ↓` 折底不抢滚 | **PASS** | `final2-mock.jsonl` 10 次本地请求、`flow-mock-play-turn-1-rolled.png`、`flow-mock-play-review-scroll.png` 实证；底层响应缓冲，单段正文采用提交后按句淡入 |
| **遭遇战沙盘** | 顺位轨、连通地块、锁敌准星、NPC 伤害飘字 `-2`、敌方角色卡、点可达地块弹出移动/疾行菜单 | **PASS**（局部待补） | `flow-battle-board.png` / `flow-battle-zone-selected.png` / `flow-battle-enemy-card.png` 实证；脚本点击「疾行→空地」未完成跨地块位移后的近距实打扣血 |
| **局外门面与皮肤隔离** | 封面大厅、书库无模型引导、创角肖像与命运目标胶囊、单世界覆盖与全局隔离 | **PASS**（附 2 项视觉 WARN） | 覆盖隔离经 `flow-world-theme-override-manga.png`、`flow-play-screen-manga-override.png`、`flow-global-theme-isolated.png` 及单测双重证实；存在 `ProjectCard` 书脊被裁切、`flow-home-roles` 角花轻压末字、创角页底部 `AI 定制主线...` 截断三项待打磨 |
| **主题对比度与 48 dp 热区** | 四主题核心色对 ≥ `4.5:1` / 轮廓 ≥ `3:1`；V2 新增独立控件 ≥ `48×48 dp` | **PASS**（附既有控件说明） | `mobile-v2.test.cjs` 实测最低文本 `4.574`、主按钮 `4.769`；「漫」`GameInfoPanel` 白底白字已修复；124 组 JSON 扫描显示 V2 新增按钮均 ≥ 48 dp（既有 V1.3.1 `WorldDetailScreen` `world-tab.*` 视觉高 23.2 dp 依赖 `hitSlop`、`TextInput` 内部节点报字高、`review-earlier` 视觉高 45.7 dp 靠 `hitSlop` 补足 48 dp） |
| **Reduce Motion** | 代码层 `useReducedMotion()` 接入 `scale=0`；模拟器热改 `animator_duration_scale 0` | **WARN / PARTIAL** | `a11y.ts` 监听 `AccessibilityInfo.isReduceMotionEnabled()` + `reduceMotionChanged`，但模拟器在设置页打开状态下通过 `adb settings put global animator_duration_scale 0` 未即时触发 `reduceMotionChanged` 提示文案切换（需重进页面或真机系统辅助功能开关验证） |
| **APK 体积增幅（≤ 3.5 MB）** | 压缩后 `-49.77 MiB`；解压后总增 `+26.96 MiB`（仅 JS+WebP 为 `+2.53 MiB`） | **FAIL（解压口径超标）** | 新增 `reanimated` / `worklets` / `gesture-handler` 双 ABI `.so` 占 `+24.12 MiB` 解压增量 |
| **原生声振听感与触感** | `ShineWordResponseModule.kt` 零崩溃调用 | **BLOCKED / PARTIAL** | 模拟器日志零报错，但无头模拟器无法主观验收四主题合成音色听感、真实马达触感及低端机表现 |
| **性能（60fps）与 API 24 降级** | 真机 60fps 帧率与 Android 7.0 (API 24) 真机降级 | **NOT RUN** | 无物理真机与 API 24 设备；仅提供无头模拟器 SwiftShader `gfxinfo` 参考数据（P50 34ms / Janky 14.8%） |
| **W5 真人对比观察** | 冷启 60s 内首决策 ≥ 6/8、结局 180s 内改选 ≥ 5/8 | **NOT RUN** | 本轮为工程与模拟器验收，未组织真人试玩 |
| **真实付费模型与签名 Release** | 真实 GLM/DeepSeek 端点长程验证、签名 Release APK 构建 | **NOT RUN** | 红线禁止自动调用付费接口；未配置签名密钥与未执行 Release 构建 |

---

## 七、剩余风险与后续发布建议

### 7.1 剩余视觉与工程打磨项（建议在发版前小步修复）
1. **`ProjectCard` 书脊在书库页视觉不可见**：`ProjectCard.tsx` 将 `10 dp` 书脊绝对定位在 `left: -16, top: -16, bottom: -16`，在 `Card` / `Surface` 内部容器与 `overflow: 'hidden'` 叠加下未显露在卡片左沿；建议改由 `Card` `unpadded` 外包一层横向 `flexDirection: 'row'` 或将书脊置于 `padding` 内左侧 `width: 6` 圆角条。
2. **`AdventureShelf` 角色卡角花轻压末字**：`flow-home-roles.png` 中「账房」「渡工」卡片使用 `<Card padding={12} ornament>`，左下角 `24 dp` 角花轻压末行文字「庭。」「行。」，建议加大底部内边距至 `20 dp` 或缩小角花尺寸。
3. **`OpeningScreen` 底栏「AI 定制主线（较慢）」截断与禁用态对比度**：在 411 dp 宽屏与「开始故事」并排时截断为「AI 定制主线...」，且 `disabled` 透明度 0.4 时暗红底灰字可读性偏弱。
4. **`CombatantCard` 受击 `-2` 飘字短时遮挡 `(i)` 图标**：`1.4s` 飘字动画期间位于右上角与 `(i)` 轻度重叠，建议移至棋子头像左上角。
5. **Android `Reduce Motion` 热切换监听**：建议在 `AppState` 回到前台或页面聚焦时主动再查一次 `AccessibilityInfo.isReduceMotionEnabled()`，确保用户在系统设置改完动画缩放切回 App 后立即生效。
6. **体积决策**：正式对外发布前建议按 Android App Bundle (`.aab`) 分 ABI 分发，实测单 ABI Release 包体积增量并决定是否接受 `reanimated` + `worklets` 引入的原生库开销。

### 7.2 审核与发布前建议步骤
1. **人工审核本报告与 `test-logs/v2/screens-final/` 终包截图**，确认上述 5 项小打磨是否合并进本轮或留作 V2.0.1 补丁。
2. **真机补验**：在物理 Android 真机（含一台 API 24–28 旧机）安装验证 60fps 帧率、四主题合成音色听感、马达振感、系统 Reduce Motion 与实体输入法交互。
3. **W5 真人观察与真实模型冒烟**：按方案完成 W5 试玩观察，并在人工授权后用测试账号对真实流式端点做一次联网与 `outcome_unknown` 强杀恢复验收。
4. **升版与提交流程**：待全部真机/真人项签字通过后，再按 `docs/VERSIONING.md` 同步六处版本号、`CHANGELOG.md`、`README.md`，跑通 `verify:version` 与签名 Release 构建，最后再提交与推送。

---

## 八、工作区变更与未跟踪文件清单

当前工作区保留在本地未提交、未暂存（`HEAD = 6fea86975c72e420b10bca9610571c87b46d0c02`）。

### 8.1 `git diff --stat`（55 个已跟踪文件，+2606 / -1448）
```text
 mobile/App.tsx                                     |   5 +-
 mobile/android/app/build.gradle                    |   4 +-
 .../com/shineword/app/ShineWordResponseModule.kt   |  69 +-
 mobile/babel.config.js                             |   1 +
 mobile/index.js                                    |   1 +
 mobile/package-lock.json                           | 456 +++++++-----
 mobile/package.json                                |   5 +-
 mobile/src/adventure.ts                            |  13 +
 mobile/src/runtime.ts                              |  17 +-
 mobile/src/ui/components/Button.tsx                |   8 +-
 mobile/src/ui/components/Chip.tsx                  |   2 +-
 mobile/src/ui/components/a11y.ts                   |   2 +-
 mobile/src/ui/features/harbor/AdventureShelf.tsx   |  71 +-
 mobile/src/ui/features/harbor/HarborScreen.tsx     | 821 +++++++++++++++------
 mobile/src/ui/features/harbor/QuayResponse.ts      |  99 ++-
 mobile/src/ui/features/library/ProjectCard.tsx     |  19 +-
 .../ui/features/opening/QuickOpeningConfirm.tsx    |  10 +-
 .../ui/features/opening/QuickOpeningIdentity.tsx   |  28 +-
 mobile/src/ui/features/play/NarrativeFeed.tsx      |  30 +-
 mobile/src/ui/features/play/PlayActionArea.tsx     | 282 ++++---
 mobile/src/ui/features/play/PlayHeader.tsx         |   2 +-
 mobile/src/ui/features/play/TurnCard.tsx           |  38 +-
 .../ui/features/play/encounter/CombatActions.tsx   | 202 ++---
 .../ui/features/play/encounter/CombatantCard.tsx   | 161 ++--
 .../ui/features/play/encounter/EncounterHud.tsx    | 120 +--
 .../ui/features/play/encounter/InitiativeStrip.tsx |  84 +--
 .../src/ui/features/play/encounter/ZoneTrack.tsx   | 152 ++--
 .../ui/features/play/hooks/usePlayController.ts    |  44 +-
 .../src/ui/features/play/panels/GameInfoPanel.tsx  |  32 +-
 mobile/src/ui/features/story/ChoiceList.tsx        | 199 +++--
 mobile/src/ui/features/story/DiceResult.tsx        | 246 ++++--
 mobile/src/ui/features/story/EndingView.tsx        |   4 +-
 mobile/src/ui/features/story/JournalView.tsx       |  54 +-
 mobile/src/ui/features/story/SceneArt.tsx          |  44 +-
 mobile/src/ui/features/story/StoryHeader.tsx       |   9 +-
 mobile/src/ui/navigation/AppNavigator.tsx          |  10 +-
 mobile/src/ui/screens/CampaignsScreen.tsx          |   7 +-
 mobile/src/ui/screens/LibraryScreen.tsx            |   2 +-
 mobile/src/ui/screens/OpeningScreen.tsx            |  14 +-
 mobile/src/ui/screens/PlayScreen.tsx               | 121 ++-
 mobile/src/ui/screens/ProfileScreen.tsx            |   7 +-
 mobile/src/ui/screens/SettingsSectionScreen.tsx    |  23 +-
 mobile/src/ui/screens/ThemeGalleryScreen.tsx       | 272 +++----
 mobile/src/ui/theme/ThemeContext.tsx               |  18 +-
 .../src/ui/theme/ornaments/BackgroundPattern.tsx   |   4 +-
 mobile/src/ui/theme/ornaments/specs.ts             |   5 +
 mobile/src/ui/theme/tokens.ts                      |  85 ++-
 mobile/src/version.json                            |   2 +-
 src/application/campaign/session.ts                |   4 +-
 src/application/game/v2Turn.ts                     |  46 ++
 tests/m2-loop.test.cjs                             |  26 +-
 tests/mobile-ux-round2.test.cjs                    |  25 +-
 tests/phase6-campaign-style.test.cjs               |  26 +
 tests/play-recovery.test.cjs                       |  16 +
 tests/project-library-ui.test.cjs                  |   7 +-
 55 files changed, 2606 insertions(+), 1448 deletions(-)
```

### 8.2 未跟踪文件清单（不含 `.gitignore` 已忽略的 `test-logs/` 与 `dist/`）
- **方案与交互原型**：
  - `docs/mobile-ux/V2_GAME_FEEL_PLAN.md`
  - `docs/ui-prototype/mobile-game-feel-prototype.html`
- **验收与交接文档**：
  - `docs/reviews/mobile-ux-v2/ART_PROMPTS.json`
  - `docs/reviews/mobile-ux-v2/HANDOFF_PROMPT.md`
  - `docs/reviews/mobile-ux-v2/PROGRESS.md`
  - `docs/reviews/mobile-ux-v2/FINAL_REPORT.md`（本报告）
- **新增组件与测试**：
  - `mobile/src/ui/features/play/encounter/board.ts`
  - `mobile/src/ui/features/story/DynamicStage.tsx`
  - `mobile/src/ui/features/story/JournalSheet.tsx`
  - `mobile/src/ui/features/story/StageParticles.tsx`
  - `mobile/src/ui/features/story/StoryTheater.tsx`
  - `mobile/src/ui/features/story/ThumbActionDock.tsx`
  - `mobile/src/ui/features/story/TimelineReview.tsx`
  - `tests/mobile-v2.test.cjs`
- **新增美术资产（27 张 `.webp`，共 `1,644,642` 字节）**：
  - `mobile/src/assets/stage/{ticket,counter,errand,depart,ending-two,ending-alone,ending-stay}.webp`
  - `mobile/src/assets/stage/{portrait-awei,portrait-xiaoman,portrait-clerk,portrait-hero}.webp`
  - `mobile/src/assets/stage/{ink,fantasy,manga,scifi}-{night,market,danger,dawn}.webp`
