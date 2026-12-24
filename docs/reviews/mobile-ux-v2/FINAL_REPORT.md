# ShineWord 手游级 UI/UX V2 最终验收报告（R2 收口版）

- **验收日期**：2026-12-24
- **仓库与基线**：`E:\AiWorkSpace\ShineWord`，分支 `main`，基于 HEAD `0b23a39bb6707b66d6d81f43f9ee531e4c7a2c2e`（在 V2 交付提交 `552a2b3` 之后）完成独立验收暴露出的全部 P0 阻断缺陷与 P1 打磨项修复；保留在本地工作区待人工终审（未修改版本号 `1.3.1` / `versionCode 1030100`，未修改 `CHANGELOG.md`，未 `git push` 或开 PR）
- **终版 Debug APK（R2）**：`dist/apk/debug/ShineWord-V1.3.1-debug.apk`
  - **SHA-256**：`338b24b8c97c5204ffc4063d0f29d2b856263a33ef456db83240348a7abfdd41`（与 `emulator-5556` 设备端 `/data/app/~~5JBKZw0QMYZRYM3b0oWATg==/com.shineword.app-2iTFBZjuDEkeSLH_A6LGTQ==/base.apk` 实测哈希完全一致）
  - **体积**：压缩 `58,470,383` B（`55.76 MiB`）；ZIP 全部条目解压 `145,492,443` B（`138.75 MiB`）
  - **历史快照严格隔离**：V1.3.1 基线 `5f12cafe...`（`test-logs/v2/baseline.apk`）、P2 快照 `93c429dd...`（`test-logs/v2/screens/`）、R1 初版终包 `bebc5138...`（`test-logs/v2/screens-final/`）均独立留存，不与本轮 R2 终包 `338b24b8...`（`test-logs/v2/screens-final-r2/`）混用
- **总结论**：**有条件通过（可进入人工终审与真机 / W5 实测阶段；暂不建议直接发对外 Release）**。本轮 R2 独立验收暴露的 5 项 P0 阻断缺陷与 3 项 P1 打磨项（含实机审图二次检出的 5 处细节瑕疵）已全部在 `338b24b8` 终包上修复、补测并目视复核通过，自动化门禁 100% 绿灯（`verify:core 1540/1540`、定向单测 `54/54`）；物理真机 60fps 与声振主观听感、API 24 真机降级、W5 真人试玩、真实付费模型、签名 Release 包及双 ABI 解压体积超 3.5 MB 预算仍如实保留为 `NOT RUN` / `BLOCKED` / 待决策项。

---

## 一、红线与不可回归项核验

| 红线约束 | 核验方式 | 结论 |
|---|---|---|
| `save-10` 存档协议、SQLite 基线 101（`src/infra/sqlite/builtinMigrations.ts`）、`ActionContract` 主版本、`llmLedger`、Keychain-only 策略 | `git status` / `git diff` 核对 + `verify:core` 全量回归（`1540/1540`） | **PASS**（均未改动） |
| 骰点先持久化 `RollRecord` 再调叙事模型；恢复复用同骰绝不重掷；前端不造假/不重掷 | `tests/m2-loop.test.cjs`、`tests/phase6-campaign-style.test.cjs` + 终包实机验证 | **PASS** |
| 强杀后 `outcome_unknown` 禁止自动重放，保留逐项人工授权 | `tests/play-recovery.test.cjs`（`PlayScreen` `approve-attempt-*` 逐项勾选） | **PASS** |
| 离线与联网控制器隔离（离线绝不挂载联网控制器） | `computeFitScrollY` 下沉至公共组件 `ThumbActionDock.tsx`，`HarborScreen.tsx` 仍仅调用 `createLocalSession` + `tests/mobile-ux-round2.test.cjs` | **PASS** |
| `playHeaderLayout.ts`（窄/矮/2.0× 长标题堆叠）与 `ProjectActionsMenu.tsx`（书库三步安全删除链） | 两文件零改动 + `tests/project-library-ui.test.cjs` | **PASS** |
| 组件零硬编码字面量色值 | 全目录正则扫描 `mobile/src/ui/**/*.tsx` 命中 0 处；所有新增禁用色板均收敛至 `mobile/src/ui/theme/tokens.ts` | **PASS** |
| 所有独立交互控件热区 ≥ 48×48 dp | `Button` / `ChoiceRow` / `CombatantCard` / `StoryHeader` 均保留 `minWidth/minHeight >= 48`（或 `useVerticalHitSlop` 补足） | **PASS** |
| 不调用真实付费模型、不读取私人小说、不卸载/不清设备数据 | 仅使用离线内置故事与合成世界包 `QA-V2-COMBAT.zip`，全程 `adb install -r` 同签名升级，所有截屏前执行密钥模式扫描 | **PASS** |

---

## 二、工程变更汇总（含 R2 独立验收阻断项与打磨项修复）

### 2.1 P0–P2 主体架构与 R1 补缺（已合并于 `552a2b3` / `0b23a39`）
- **P0–P2 主体**：引入 `react-native-gesture-handler 2.31.1`、`react-native-reanimated 4.3.1`、`react-native-worklets 0.8.1`；原生短音与触感桥接；四套主题（墨 / 烛 / 漫 / 梭）动态舞台、粒子、骰盘印章、战局沙盘与 27 张 WebP 美术资产；联网 `onProgress` 纯只读阶段回调与单世界皮肤覆盖隔离。
- **R1 修复（已入库）**：漫主题爆裂印章 SVG 零内边距居中、`360×640` 小屏舞台高度预算、漫 `GameInfoPanel` `bg.base` 对比度、单段缓冲正文提交后按句淡入与快进跳播清理。

### 2.2 本轮 R2 独立验收全部阻断项（P0）与打磨项（P1）修复（已打入终包 `338b24b8`）

1. **P0-1｜风险展开态上下腰斩**：
   - `mobile/src/ui/features/story/ThumbActionDock.tsx`：新增 `expanded?: boolean` 与可测纯函数 `dockRatio()`，风险展开时按屏高放宽上限（常规屏 `0.58`、`1.3×` `0.60`、`1.6×+` `0.62`、矮屏 `< 700 dp` `0.52`）；并新增共享纯函数 `computeFitScrollY()`。
   - `mobile/src/ui/features/harbor/HarborScreen.tsx` 与 `mobile/src/ui/features/play/PlayActionArea.tsx` / `PlayScreen.tsx`：传入 `expanded={!!open}` / `expanded={preview || Boolean(zone)}`，改用 `computeFitScrollY()` 定位——卡片可容纳时完整保底与保顶，超视口时优先贴齐卡片顶部，彻底消除标题行顶部腰斩与次选项半行露头。同步更新 U07 滚动单测并新增 `dockRatio`/`computeFitScrollY` 回归单测。
2. **P0-2｜战局沙盘四合一缺陷 + 禁用态对比度 + `OpeningScreen` 底栏**：
   - **三人不撞脸**：`mobile/src/ui/features/play/encounter/board.ts` 新增确定性无碰撞 `actorPortraitSlots()`（按 `actorId` 稳定排序，区分友方/敌方优先槽位并尊重主角开局所选 `playerSlot`，至多 10 人零撞脸），接入 `InitiativeStrip.tsx`、`ZoneTrack.tsx`、`CombatantCard.tsx`、`EncounterHud.tsx` 与 `PlayScreen.tsx`。
   - **清除冗余白卡**：`PlayActionArea.tsx` 新增 `filterEncounterOperationalChoices()`，在 `encounterActive` + `CombatActions` 生效时过滤重复的 `combatants` / `attack` / `rescue` / `retreat`，无其他特殊合法动作时不渲染「这一轮你能做的」重复区。
   - **移动与疾行规则一致**：`usePlayController.ts` 修正 `movementOptions` / `dashZones` 的区域出口方向判定（改为 `source.exits.includes(zone.zoneId)`）并为 `dashZones` 对齐后端 `actorCanRetreat` 撤离出口门槛，消除无撤离出口场景下的无效「疾行」按钮。
   - **飘字避让 `(i)` 与双棋子防裁切**：`CombatantCard.tsx` 将伤害飘字移至头像左上角（`top: 2, left: 2`，带 `damage-float-*` `testID`），与右侧 `48×48` `(i)` 图标零重叠；并收紧棋子纵向间距、`EncounterHud.tsx` 加 `overflow: 'hidden'` 与 `maxHeight: max(196, 0.36×H - 44)`，消除双棋子腰斩及与下方 `战役主线` 重叠。
   - **全主题高可读禁用态**：`tokens.ts` 为 4 套主题新增不透明 `disabled: { bg, border, text }` 语义色阶（实测对比度：墨 `6.22:1`、烛 `6.72:1`、漫 `6.79:1`、梭 `6.07:1`，均 ≥ `4.5:1`），`Button.tsx` 与 `TextField.tsx` 放弃低透明度 `opacity: 0.4 / 0.5` 并对漫风禁用按钮去硬阴影。
   - **`OpeningScreen` 底栏防截断与漫风暗字修复**：`OpeningScreen.tsx` 确认步底栏改为两行布局（第一行 `上一步` + 主按钮 `开始故事`，第二行通栏 `AI 定制主线（较慢）` 并全部开启 `wrapLabel`），360–412 dp 零省略号截断；修复 `anchor` 空地点拼接避免多余 `·`；`QuickOpeningIdentity.tsx` 为页底 `SectionHeader`（`身份卷宗`）与 `TextField`（`姓名`）补足 `tone="base"`，修复漫风深底黑字问题。
3. **P0-3｜静音/振动模式下触感被误拦截**：
   - `mobile/android/app/src/main/java/com/shineword/app/ShineWordResponseModule.kt`：分离音频门控 `audible()`（`RINGER_MODE_NORMAL && STREAM_MUSIC > 0`）与触感门控 `hapticAllowed()`（`ringerMode != RINGER_MODE_SILENT`），使振动模式或媒体音量为 0 时仍可正常触发轻振，仅真正静音模式拦截。
4. **P0-4｜藏书架书脊不可见 + 首页角色卡角花压末字 + 粒子高度不一致**：
   - `mobile/src/ui/features/library/ProjectCard.tsx`：改为 `<Card radiusSize="sm" unpadded>` 外包横向 `flexDirection: 'row'`，左侧真实渲染 `width: 10 dp` 世界主题双色书脊（`project-spine-*`，内层装饰条使用固定 `height: 44` 避开 Yoga `ScrollView` 内百分比高度膨胀），彻底脱离 `-16` 裁切区。
   - `mobile/src/ui/features/harbor/AdventureShelf.tsx`：统一 `SceneArt` 与 `StageParticles` 高度 `artHeight`；角色卡改为 `<Card padding={20} ornament>` + 内层 `paddingVertical: 4` 与居中对齐，四角纹饰完全退离「庭。」「行。」末字。
5. **P0-5｜矮屏 `360×640` / `2.0×` 边缘裁切 + 漫气泡角箭头压字 + `StoryHeader` 孤点**：
   - `ScreenShell.tsx`、`StoryHeader.tsx` 与 `HarborScreen.tsx`：为 `2.0×` 悬浮顶栏加大 `paddingTop`（`t.space.lg`），为底栏与合并滚动区补足 `insets.bottom` 缓冲；矮屏（`winH < 700`）统一收拢 `DynamicStage` 并微调 `ThumbActionDock` 矮屏预算（`0.43`）。
   - `TurnCard.tsx`、`StoryTheater.tsx` 与 `NarrativeFeed.tsx`：为漫主题 `TurnCard` 补足 `marginBottom: 12`、对齐底尖 `bottom: -5`、并将内边距增至 `t.space.xl`（`24 dp`）彻底避开四角速度线；为 `Speech` 补足 `marginBottom: 10`；为 `NarrativeFeed` 增加 `paddingBottom`。
   - `StoryHeader.tsx` 与 `PlayHeader.tsx`：新增 `formatHeaderLocation()` 清理孤点与重复 `·`，并将 `PlayHeader` 的 `世界名 · 主角名` 拆为顶行世界名 + 副行 `主角名 · 世界时钟`，消除换行孤点。
6. **P1-1..3｜三项打磨收口**：
   - `mobile/src/ui/components/a11y.ts`：`useReducedMotion()` 新增 `AppState` 回到 `active` 时复查 `AccessibilityInfo.isReduceMotionEnabled()` 并规范清理双监听。
   - `mobile/src/ui/theme/ornaments/specs.ts` 与 `DiceResult.tsx`：「烛」主题多面骰改为外圈斜角棱面线（`faceted_poly` 0.34 + `faceted_bevel` 0.26），中心数字完全无遮挡；火漆印章增加 `t.bg.overlay` 蜡封底色与双环压边。
   - `mobile/src/ui/components/EmptyState.tsx`：「漫」主题（`scheme === 'light'`）空态虚线边框改用 `theme.text.secondary`（`#9A9AA5` 于 `#16161E` 对比度 `6.4:1`），其余暗色主题改用 `theme.border.colorStrong`。

---

## 三、自动化门禁实测结果（R2 最终代码全量复跑）

所有日志保存在本机 `test-logs/v2/`（已 `.gitignore` 忽略，不入库）。

| 门禁命令 | 结果 | 关键实测输出 | 日志路径 |
|---|---|---|---|
| `npm run verify:version` | **PASS** | `[verify:version] OK version=1.3.1 versionCode=1030100 (build 0)` | `test-logs/v2/r2-version.log` |
| `npm run typecheck --prefix mobile` | **PASS** | `tsc --noEmit -p tsconfig.json` 0 errors | `test-logs/v2/r2-mobile-typecheck.log` |
| `npm run verify:core` | **PASS** | 终版代码全量 `tests 1540 / pass 1540 / fail 0 / skipped 0`（耗时 `59.0s`）。注：本轮首次高并发跑 `verify:core` 时 `tests/closeout-c3.test.cjs` 的 `90ms` 租约心跳用例偶发失败 1 次（`1539/1540`），随后单跑 `closeout-c3` `10/10` 通过，且最终两轮完整 `verify:core` 均 `1540/1540` 干净通过 | `test-logs/v2/r2-verify-core-clean.log`（及首跑 `r2-verify-core.log` / `r2-closeout-c3.log`） |
| 定向测试集（6 个文件，含 R2 新增 7 项回归单测） | **PASS** | `tests 54 / pass 54 / fail 0`（四主题最小文本对比度：墨 `4.604` / 烛 `6.899` / 漫 `4.574` / 梭 `5.505`；主按钮：墨 `4.769` / 烛 `8.561` / 漫 `5.657` / 梭 `12.715`；禁用态全部 ≥ `6.0:1`；覆盖战盘不撞脸、禁用态 Token、书脊结构、`ThumbActionDock` `expanded` 与 `computeFitScrollY`、冲突去重、Reduce Motion `AppState` 监听、原生触感门控与 `StoryHeader` 孤点清理） | `test-logs/v2/r2-targeted.log` |
| `node tests/helpers/traceTicket.cjs` | **PASS** | `PASS: true`，终局 `457` 条（账房 `210`、渡工 `247`），无骰 `132` 条，`undecided 180` | `test-logs/v2/r2-trace-ticket.log` |
| 组件硬编码色值扫描 | **PASS** | `mobile/src/ui/**/*.tsx` 命中 0 处（`ZERO_LITERAL_COLORS_OK`） | 内联校验通过 |
| `npm run apk:debug` | **PASS** | `BUILD SUCCESSFUL in 1m 3s`，产出 `58,470,383` B（`55.76 MiB`），SHA-256 `338b24b8...` | `test-logs/v2/r2-apk.log` |

定向复跑命令：
```powershell
node --test tests/project-library-ui.test.cjs tests/mobile-ux-round2.test.cjs tests/mobile-v2.test.cjs tests/m2-loop.test.cjs tests/play-recovery.test.cjs tests/phase6-campaign-style.test.cjs
```

---

## 四、APK 体积口径对比（压缩 vs 解压）

实测脚本：`python test-logs/v2/inspect_apk.py`（日志：`test-logs/v2/r2-apk-inspect.log`）。各包均包含 `arm64-v8a` 与 `x86_64` 双 ABI。

| 指标口径 | V1.3.1 基线 (`5f12cafe`) | R1 终包 (`bebc5138`) | **R2 终包 (`338b24b8`)** | 相对 V1.3.1 基线变化 |
|---|---:|---:|---:|---:|
| SHA-256（前 16 位） | `5f12cafe6b4d85e1` | `bebc513828159b9e` | **`338b24b8c97c5204`** | R2 终版独立哈希 |
| APK 文件大小（压缩后） | `110,621,747 B` (`105.50 MiB`) | `58,435,795 B` (`55.73 MiB`) | **`58,470,383 B` (`55.76 MiB`)** | `-52,151,364 B`（`standaloneDebug` 开启 `useLegacyPackaging` 压缩 JNI） |
| ZIP 全部条目解压后总字节 | `117,187,442 B` (`111.76 MiB`) | `145,457,659 B` (`138.72 MiB`) | **`145,492,443 B` (`138.75 MiB`)** | **`+28,305,001 B`（`+26.99 MiB`）** |
| 其中 `lib/`（压缩 / 解压） | `85,195,688` / `85,195,688 B`（32 项） | `30,644,491` / `110,482,712 B`（38 项） | **`30,644,491` / `110,482,712 B`（38 项）** | 解压 `+25,287,024 B`（`+24.12 MiB`，Reanimated / Worklets / GestureHandler 双 ABI `.so`） |
| 其中 `assets/`（JS Bundle） | `6,532,916 B` | `7,539,548 B` | **`7,574,136 B`** | **`+1,041,220 B`（`+0.99 MiB`）** |
| 其中 `res/`（压缩 / 解压） | `1,649,362` / `1,991,175 B` | `3,294,146` / `3,636,844 B` | **`3,294,146` / `3,636,844 B`** | 解压 **`+1,645,669 B`（`+1.57 MiB`）**（含 27 张 `assets_stage` WebP） |

**口径结论**：
- 仅计应用侧新增资源（`assets/` JS Bundle `+0.99 MiB` + `res/` 27 张 WebP 美术 `+1.57 MiB` = **`+2.56 MiB`**），仍在 `≤ 3.5 MB` 增量预算内；
- 但计入双 ABI 原生 `.so`（`reanimated` / `worklets` / `gesture-handler`）后，同解压口径总增量达 **`+26.99 MiB`**，在双 ABI 解压口径下仍 **超标（待发版前按 AAB 分包/架构口径决策）**。

---

## 五、设备取证与截图索引（R2 终包 `338b24b8`）

- **测试设备**：`emulator-5556`（`ShineQA`），通过 `adb install -r` 同签名升级，未卸载、未清数据；测试后已确认恢复 `1080×2400`、`420 dpi`、`font_scale=1.0`、`animator_duration_scale=1.0`、`transition_animation_scale=1.0`。
- **证据隔离与同源性**：全部 **24 张 PNG + 24 份 JSON + `r2-final-report.json` + `r2-final-logcat.txt`** 均由单次脚本 `test-logs/v2/run_r2_final_all.py` 在终包 `338b24b8` 上一次性采集至 `test-logs/v2/screens-final-r2/`（零混用旧图，零致命崩溃日志）。

| 必验场景 | 终包 `338b24b8` 截图文件（`test-logs/v2/screens-final-r2/`） | 逐张目视复核结论 |
|---|---|---|
| ① 首页角色卡无角花压字 | `r2-home-roles.png` | **PASS**：「账房」「渡工」四角云纹均退居外角，与「庭。」「行。」零触碰 |
| ② 票柜风险展开态上下无腰斩 | `r2-step2-risk-expanded.png`、`r2-step2-rolled-step3.png` | **PASS**：「查票根 · −1 号 · 75%」标题行、概率标尺、代价说明、`收起` 与 `用一个号，掷骰` 100% 完整可见，零腰斩 |
| ③ 战局沙盘四合一修复 + 移动/实打扣血全闭环 | `r2-battle-board.png`、`r2-battle-zone-selected.png`、`r2-battle-after-zone-move.png`、`r2-battle-damage-float.png`、`r2-battle-inrange-attack.png` | **PASS（附 3 人同区说明）**：① `LuXing` / `巡夜打手` / `持刃暗哨` 顺位轨与棋子均为 3 张不同立绘；② 冗余「这一轮你能做的 / 选择攻击目标」白卡彻底消失；③ `-2` 飘字位于 `巡夜打手` 头像左上角（`[467, 725, 554, 801]`），与右侧 `(i)` 零重叠；④ 漫禁用钮与禁用输入框清晰可读；⑤ `StoryHeader` 干净展示 `青石巷演武（合成测试）` / `LuXing · D1 00:00`，零孤点；⑥ 漫 `TurnCard` 45° 尖角与四角速度线均零压字；⑦ 完成「点 `可移 → 空地` → 点 `LuXing 消耗移动行动 → 空地` 跨区移入 `空地`（`x: 42→462`）→ 近距 `combat-attack` 实打 `巡夜打手` `8/8→6/8`、敌反击 `LuXing` `10/10→8/10`」完整闭环（注：第 2 轮 3 人同挤 `空地` 时，第 3 名角色需在顶栏 `battle-board` 纵向滚看，属紧凑顶盘设计上限） |
| ③-b 漫主题 `OpeningScreen` 底栏与可读性 | `r2-opening-identity-manga.png`、`r2-opening-confirm-manga.png`、`r2-play-screen-manga.png` | **PASS**：`身份卷宗`、副标题与 `姓名` 在 `#16161E` 深底清晰可读；禁用态 `下一步` 清晰；底栏 `AI 定制主线（较慢）` 全宽完整显示零省略号 |
| ④ 离线第 3/4 步半屏手账 `try-*` 回跳行内预览闭环 | `r2-step3-journal-try-visible.png`、`r2-step3-evidence-linked-preview.png` | **PASS（附 1 项细微排版说明）**：选凭据 `阿苇的私印` 展示关联按钮并点击 `try-*` 后，半屏手账自动收起，故事页精准展开 `托她去印房递状` 完整行内风险预览与确认按钮（注：`r2-step3-journal-try-visible.png` 中墨风衬线长文案按钮末字「法」受 Android Fabric 衬线宽测算略裁，见第七节） |
| ⑤ 书库藏书卡清晰露出世界主题书脊 | `r2-library-book-spine.png` | **PASS**：3 张 `ProjectCard` 左侧 10 dp 双色书脊全部清晰可见（`x=45..71`），卡片间距紧凑均匀 |
| ⑥ `360×640 @ 1.0×` 与 `2.0×` 安全区与排版 | `r2-grid-ink-360x640-1.0.png`、`r2-grid-ink-360x640-2.0.png`、`r2-grid-ink-360x640-2.0-choices.png`、`r2-grid-manga-360x640-2.0.png` | **PASS（附 1.0× 滚动区底缘说明）**：墨/漫两套主题在 `360×640 @ 2.0×` 实景故事页下，顶部「手记」「更多」均与状态栏保持充足留白，底行与系统手势条间留有明显暗色安全缓冲；`1.0×` 下整张骰卡与两张主选项文字完整（滚动正文区第 2 行在视口下缘自然截断） |
| ⑦ 四主题画廊、漫空态虚线框与 Reduce Motion 前台复查 | `r2-gallery-fantasy.png`、`r2-gallery-manga.png`、`r2-gallery-scifi.png`、`r2-gallery-ink.png`、`r2-play-journal-manga-items.png`、`r2-settings-reduce-motion-active.png` | **PASS**：「烛」多面骰棱线外移不压中心数字、火漆印章呈双环压边浮雕；「漫」手账空态虚线框在 `#16161E` 上清晰可见；切系统动画缩放为 0 后退回桌面再回前台，立即显示 `系统已开启减少动画，当前使用极速直出。` |

---

## 六、总验收矩阵（R2 最新口径）

| 验收域 | 验收项 | 状态 | 一手证据与说明 |
|---|---|---|---|
| **自动化门禁** | `verify:core` / `verify:version` / `mobile typecheck` / 定向测试 / `traceTicket` / `apk:debug` | **PASS** | `1540/1540`、`1.3.1/1030100`、0 TS 错、`54/54`、`457` 终局、APK `338b24b8` 全绿 |
| **红线保护** | `save-10` / SQLite 101 / `ActionContract` / `llmLedger` / Keychain / 防重掷 / 未知授权 / 控制器隔离 / 三步删除 | **PASS** | 源码零破坏 + 对应单测全绿 + 零硬编码色值 |
| **R2 P0-1 风险展开** | `ThumbActionDock expanded` + `computeFitScrollY` 顶部优先定位 | **PASS** | `r2-step2-risk-expanded.png` + U07/V2 单测证实上下零腰斩 |
| **R2 P0-2 战局沙盘与禁用态** | 三人不撞脸、去冗余白卡、飘字左上角、四主题禁用态对比度 ≥ 6:1、`OpeningScreen` 底栏全显、点可达地块移动 + 近距实打扣血 | **PASS** | `r2-battle-*.png` + `r2-opening-*-manga.png` + `R2_FINAL_REPORT` 全闭环证实 |
| **R2 P0-3 触感门控** | `haptic()` 仅静音模式拦截，振动/零媒体音量放行；`playCue()` 仍走 `audible()` | **PASS（静态/编包；真机手感待验）** | `ShineWordResponseModule.kt` 单测与编包通过；物理真机马达振感仍标为 `NOT RUN` |
| **R2 P0-4 书脊与首页角色卡** | `ProjectCard` 真书脊、`AdventureShelf` 角花避字与粒子同高 | **PASS** | `r2-library-book-spine.png`、`r2-home-roles.png` 目视确认通过 |
| **R2 P0-5 矮屏/2.0×/漫气泡/顶栏** | `360×640 @ 1.0×/2.0×` 顶底安全区、漫 `TurnCard` 尖角与角花避让、`StoryHeader` 零孤点 | **PASS** | `r2-grid-*-360x640-*.png`、`r2-battle-*.png` 目视确认通过 |
| **R2 补齐闭环与 P1 打磨** | 手账 `try-*` 回跳行内预览、Reduce Motion `AppState` 前台复查、「烛」多面骰/火漆、「漫」空态虚线框 | **PASS** | `r2-step3-*.png`、`r2-settings-reduce-motion-active.png`、`r2-gallery-fantasy.png`、`r2-play-journal-manga-items.png` 证实 |
| **APK 体积增幅（≤ 3.5 MB）** | 压缩 `-49.74 MiB`；解压总增 `+26.99 MiB`（仅 JS+WebP 为 `+2.56 MiB`） | **FAIL（解压口径超标）** | `reanimated` / `worklets` / `gesture-handler` 双 ABI `.so` 占 `+24.12 MiB` 解压增量，待发版前按 AAB 决策 |
| **物理真机 60fps 与声振主观听感** | 真机帧率、四主题合成音色、振动模式触感实测 | **NOT RUN / BLOCKED** | 无物理真机，无法在无头模拟器上主观验收帧率与声振质感 |
| **API 24 旧机降级** | Android 7.0 (API 24) 真机降级验证 | **NOT RUN** | 无 API 24 设备 |
| **W5 真人对比观察** | 冷启 60s 内首决策 ≥ 6/8、结局 180s 内改选 ≥ 5/8 | **NOT RUN** | 本轮为工程修复与模拟器回归，未组织真人观察 |
| **真实付费模型与签名 Release** | 真实流式端点长程验证、签名 Release APK / AAB | **NOT RUN** | 红线禁止自动调用付费模型；未配置签名密钥与未执行 Release 构建 |

---

## 七、剩余风险与后续发布建议

1. **两项轻度 UI 观察（非阻断，可留后续小步打磨）**：
   - `r2-step3-journal-try-visible.png` 中，墨风（`SERIF` 衬线字体）长文案全宽按钮 `托她去印房递状 · 带回眼前看办法` 在 Android Fabric 固有宽测算下末字「法」略被裁切；后续可在 `Button.tsx` 针对 `block && wrapLabel` 给 `<Text>` 设 `flex: 1, textAlign: 'center'` 彻底消除衬线字宽误差。
   - `r2-battle-inrange-attack.png` 第 2 轮 3 名角色同挤 `空地` 时，紧凑顶栏 `battle-board` 需在内部纵滑查看第 3 人，可按需增加滚动提示条。
2. **体积与架构决策**：正式对外发布前建议改用 `.aab` 按 ABI 分发，实测单 ABI Release 包体积增量并决定是否接受 `reanimated` + `worklets` 原生库开销。
3. **真机 / W5 / 真实模型补验与升版**：在物理 Android 真机（含 API 24–28 旧机）复核 60fps、振动模式触感与四主题音色，完成 W5 真人观察及人工授权后的真实流式模型冒烟后，再按 `docs/VERSIONING.md` 同步六处版本号与 `CHANGELOG.md` 并执行提交/发版。

---

## 八、R2 变更摘要（相对基线 `0b23a39`）

当前改动保留在本地工作区未推送、未开 PR；`HEAD = 0b23a39bb6707b66d6d81f43f9ee531e4c7a2c2e`。

```text
 .../com/shineword/app/ShineWordResponseModule.kt   |   6 +-
 mobile/src/ui/components/Button.tsx                |  16 +-
 mobile/src/ui/components/EmptyState.tsx            |   2 +-
 mobile/src/ui/components/ScreenShell.tsx           |   4 +-
 mobile/src/ui/components/TextField.tsx             |  20 ++-
 mobile/src/ui/components/a11y.ts                   |  20 ++-
 mobile/src/ui/features/harbor/AdventureShelf.tsx   |  15 +-
 mobile/src/ui/features/harbor/HarborScreen.tsx     |  16 +-
 mobile/src/ui/features/library/ProjectCard.tsx     |  98 ++++++-----
 .../ui/features/opening/QuickOpeningIdentity.tsx   |   3 +-
 mobile/src/ui/features/play/NarrativeFeed.tsx      |   2 +-
 mobile/src/ui/features/play/PlayActionArea.tsx     |  71 +++++---
 mobile/src/ui/features/play/PlayHeader.tsx         |  15 +-
 mobile/src/ui/features/play/TurnCard.tsx           |   7 +-
 .../ui/features/play/encounter/CombatActions.tsx   |   2 +
 .../ui/features/play/encounter/CombatantCard.tsx   |  37 +++--
 .../ui/features/play/encounter/EncounterHud.tsx    |  14 +-
 .../ui/features/play/encounter/InitiativeStrip.tsx |   6 +-
 .../src/ui/features/play/encounter/ZoneTrack.tsx   |   5 +-
 mobile/src/ui/features/play/encounter/board.ts     |  68 +++++++-
 .../ui/features/play/hooks/usePlayController.ts    |  17 +-
 mobile/src/ui/features/story/DiceResult.tsx        |  35 +++-
 mobile/src/ui/features/story/JournalView.tsx       |   2 +
 mobile/src/ui/features/story/StoryHeader.tsx       |  24 ++-
 mobile/src/ui/features/story/StoryTheater.tsx      |   5 +-
 mobile/src/ui/features/story/ThumbActionDock.tsx   |  62 +++++--
 mobile/src/ui/screens/OpeningScreen.tsx            |  36 ++--
 mobile/src/ui/screens/PlayScreen.tsx               |   3 +-
 mobile/src/ui/theme/ornaments/specs.ts             |   3 +-
 mobile/src/ui/theme/tokens.ts                      |   6 +
 mobile/src/version.json                            |   2 +-
 tests/mobile-ux-round2.test.cjs                    |  15 +-
 tests/mobile-v2.test.cjs                           | 182 ++++++++++++++++++++-
 33 files changed, 649 insertions(+), 170 deletions(-)
```
（另含本报告 [FINAL_REPORT.md](file:///e:/AiWorkSpace/ShineWord/docs/reviews/mobile-ux-v2/FINAL_REPORT.md) 更新；未跟踪测试产物均位于 `.gitignore` 已忽略的 `test-logs/v2/` 与 `dist/`。）
