# ShineWord V2 第三轮修复与全面复测 · 修复前基线（BASELINE）

- **记录日期**：2026-12-24
- **修复前基线提交**：`main @ ef536f8`（工作区含未提交的独立验收材料：`docs/INDEX.md`、`progress.md` 修改及 `INDEPENDENT_ACCEPTANCE_20261224.md`、`INDEPENDENT_PROBES.cjs`、`evidence/independent-ef536f8/`，本轮全程完整保留，不 reset/clean/checkout 覆盖）。
- **建设依据**：[V2_GAME_FEEL_PLAN.md](../../../mobile-ux/V2_GAME_FEEL_PLAN.md)（下称「方案 §n」）
- **主要整改依据**：[INDEPENDENT_ACCEPTANCE_20261224.md](../INDEPENDENT_ACCEPTANCE_20261224.md)（下称「独立验收」）与任务书 A–F 整改要求。

> **2026-12-28 复测补记**　下表记录的是修复前的 `ef536f8`。冻结包 `87bdcd94…` 的 [设备记录](DEVICE_QA.md) 与 [收口报告](FINAL_ACCEPTANCE.md) 另列。九条路径 8 条 PASS、1 条 FAIL。共 78 个子步骤 PASS、3 个 FAIL、1 个 N/A。D2 PASS。ShineQA 读回 1080×2400、420 dpi，均无 Override。字号、Animator、过渡动画、窗口动画均为 1.0。全局“主题 中国古典 · 墨（当前）”，原 `world-import-my10zn6t` 仍为 `manga`，激活配置为 LocalMock（mock-qa），18591 的 `mode=normal`。

## 一、只读基线环境核查结果

| 核查项 | 实测值 | 结论 |
|---|---|---|
| Git 状态 | `main` 与 `origin/main` 同指 `ef536f8`；仅有上述独立验收材料未提交/未跟踪 | 已确认保留 |
| Node / npm / JDK / SDK | Node `v24.18.0`、npm `11.16.0`、OpenJDK 17 (`C:\Program Files\Eclipse Adoptium\jdk-17...`)、`ANDROID_HOME=E:\AndroidCoding\Sdk` | 满足 AGENTS.md（Node ≥ 24.3、JDK 17、SDK 36） |
| 模拟器身份 | `adb devices` 仅 `emulator-5556`；`adb -s emulator-5556 emu avd name` 返回 **`ShineQA`** | 身份核实一致 |
| 模拟器原始显示/动画设置 | 物理 `1080x2400`、density `420`、`font_scale=1.0`、`animator_duration_scale=1.0`、`transition_animation_scale=1.0`、`window_animation_scale=1.0` | 已逐项恢复并[读回](evidence/restoration.json) |
| 设备安装包 SHA-256 | `/data/app/~~5JBKZw0QMYZRYM3b0oWATg==/com.shineword.app-2iTFBZjuDEkeSLH_A6LGTQ==/base.apk` = `338b24b8c97c5204ffc4063d0f29d2b856263a33ef456db83240348a7abfdd41` | 与本地 `dist/apk/debug/ShineWord-V1.3.1-debug.apk` 完全一致（R2 终包） |
| 基线反例脚本 | `npm run build:core` 后执行 `node docs/reviews/mobile-ux-v2/INDEPENDENT_PROBES.cjs --compare-r1`，退出码 `1`，14 项断言中 **8 FAIL / 6 PASS**（输出留存 `test-logs/r3-baseline-probes.json`） | 8 项未满足断言逐字复现 |

8 项 FAIL 明细（基线实测）：
1. `preview -> observe requires separate confirmation`（实际调用 `submit("观察周围环境")`）
2. `preview -> enter-scene-conflict requires separate confirmation`（实际调用 `beginSceneEncounter("demo-zone")`）
3. `ink TextField normal outline on raised surface`（border `#3A3226` / fill `#2A241B`，对 fill 1.218、raised 1.386）
4. `fantasy TextField normal outline on raised surface`（border `#263A4D`，对 fill 1.326、raised 1.517）
5. `scifi TextField normal outline on raised surface`（border `rgba(53,224,255,0.22)`，对 fill 1.701、raised 1.859）
6. `missing context is marked fallback`（`contextWindowSource` 返回 `declared` 而非 `fallback`）
7. `window budget includes segment header`（预算 1024，实测单窗 `estimatedTokens` 1033）
8. `current registry preserves distinct people sharing a title`（陈青/周白只写入 1 人，`result.entities` 1 条）

## 二、原方案 §1～§12 × 独立验收 × 任务书 A–F 交叉核对清单

| 编号 | 对应方案/独立验收/任务书 | 根因定位（代码证据） | 整改目标 | 计划验证手段 |
|---|---|---|---|---|
| R3-A1 | §4.3 一按防误触；独立验收 2.1；任务书 A | `PlayActionArea.tsx` 仅给 `steps` 维护 `open`；`operational`（observe/enter-scene-conflict/talk-companions 等）恒为 `mode="direct"` 直调 `props.onChoose`；遭遇战内 `encounterMoves` 同样直调 | 统一预览键 `openKey`（步骤与行动共用一个展开槽）；任意预览展开期间点其他卡只切换预览；已展开标题只收起；确认键独立提交 | 独立探针 `preview -> *` 2 项转 PASS；新增跨卡切换/连点/长按取消/返回/版本变化回归测试 + 设备实测 |
| R3-A2 | §4.3 260ms 防穿透、单击 + 450ms 长按；任务书 A | `ChoiceList.tsx` 的 `InlinePreview` 注释声称 260ms 保护但组件内部未实现（仅靠 Harbor 调用方检查），Play 侧 `onPress` 无内建 260ms 保护 | `InlinePreview` 内建挂载时间戳 260ms 门控 + `fired` 单次触发锁 + `Button` `delayLongPress={450}`，并在父层叠加局面版本校验 | 可控时钟组件测试覆盖双击穿透、单击、450ms 长按、长按取消、连续提交 |
| R3-B1 | §3.1 空间预算矩阵；独立验收 2.3；任务书 B | `DynamicStage.stageBudget` 常态取 `0.21×H` 且上限 188（实测 151/177/188，低于方案 188–205 / 225–255）；`ThumbActionDock.dockRatio` 常态仅 0.34（360×720 底栏上限 244.8dp，扣掉外部 `rail` 56dp 后 ScrollView 只剩约 185dp，两张约 89dp 的卡+间距被截）；`InlinePreview` 每次重复通用说明行与冗余行占高；`HarborScreen` `winH < 700` 强制常态收拢 | 按 §3.1 精确重写 `stageBudget` 常态/收拢区间与 `dockRatio` 上限（640 ≤48%、720 ≤46%、大屏 ≤44%、1.3× ≤48%）；精简预览冗余重复文案（保留全部具体代价/风险/概率/资源数）；展开风险自动收拢顶舞台并实测确认键首屏可达 | 12 格常态（两条完整代价+自写入口同屏免滚）与展开态首屏/滚到底测量；单测断言 §3.1 区间（替换 R2 锁死偏差的旧自测数字并留档说明） |
| R3-B2 | §3.1/§3.2/§6.2；独立验收 2.2；任务书 B | `PlayScreen` 无 `flow`（≥1.6 大字号不进入流式布局）；`DynamicStage` 战局分支无 `flexShrink` 约束、`EncounterHud` `maxHeight` 写死下限 196dp（360×640@2.0 顶栏+战盘约 376dp）+ `ThumbActionDock` 上限 `0.62×640≈397dp` → 总高 773dp > 内高，战报 `flex:1,minHeight:0` 被压至 0，`play-submit` 被推出安全区至 y=1274..1280（3dp 手势区）；1.0 选地块移动确认态 `CombatActions` 把移动确认放在 2×2 网格下方导致底栏超预算；`ZoneTrack` 地块内棋子纵向堆叠超出战盘高度被 `overflow:hidden` 截腰 | 建立共享空间分配纯函数：非流式态以实测舞台高度计算 `dockMaxHeight = innerH - stageH - minTheaterH`，舞台与底栏 `flexShrink:0`、底栏 `overflow` 受控内滚，保证中层 ≥4 行且底栏不越安全区；≥1.6 大字号在线/离线统一单流自然滚动（舞台/战盘全高+正文流+操作区同流）；`CombatActions` 选中地块时移动/疾行确认置顶并精简标签；`EncounterHud`/`ZoneTrack`/`CombatantCard` 紧凑化不截腰 | 360×640 @1.0/@2.0 战局、移动确认、键盘开关前后测 `battle-board`/战报/`play-composer`/`play-submit` 边界全部落在安全区且高度 ≥48dp；单测覆盖预算不变量 |
| R3-C1 | §3.2 返回不清草稿；独立验收 2.4；任务书 C | `HarborScreen` `draft` 仅存 `useState('')`，回大厅卸载即丢；联网输入草稿仅在提交时写 `play_intent_drafts`；`adventure.ts` `lastAdventure` 用 `!pending` 判断，非冻结草稿会挡住续玩卡故事预览 | 复用既有表 `play_intent_drafts`（不改 DB 基线 101）：按 `branch_id`（归属 `campaign_id` 校验）+ `expected_state_version`（局面版本）隔离存取，输入即时落盘、重进同局面恢复、改局面不串、提交成功清理；离线/在线草稿均持久化；修正 `lastAdventure` 非冻结草稿判断 | `node:sqlite` 真库隔离/清理单测 + Harbor/Play 组件级「输入→收键盘→返回大厅→重进恢复→跨分支隔离→提交清理」测试 + 设备路径 3 |
| R3-C2 | §12 零截字；独立验收 2.4/7；任务书 C | `Button.tsx` `wrapLabel` 仅给 `<Text>` 设 `flexShrink:1` 置于 `row` + `justifyContent:'center'` 内，Fabric 衬线字宽测算偏小且 `Surface` `overflow:'hidden'`，末字「法」被裁 | `wrapLabel` 文本改为 `flex:1, textAlign:'center', flexShrink:1`，让文本视图占满可用宽度居中换行；全局排查独立长文案按钮 | 单测断言 wrapLabel 布局样式；设备 D5 关联按钮截图逐字目视「托她去印房递状 · 带回眼前看办法」完整 |
| R3-C3 | §7 半屏手账与因果分叉；独立验收 2.6；任务书 C | `GameInfoPanel` 仅 5 个信息页签，`InventoryPanel` 只展示与转交，无物品多选组合、无「带回眼前看办法」、无「回看/因果轴」页签和分支另开路线；`rewind` 只支持回退一步 | `GameInfoPanel` 增加「回看」页签（纵向因果轴：抉择标题+真实骰点徽章+后果摘要+分支轨标记+「从这次选择前另开路线」，明示旧结局与原骰点保留）；`InventoryPanel` 改两列可选实体卡+本地纯函数 `onlineItemIdeas` 组合建议+「带回眼前看办法」回跳决策台展开独立行内预览（手记内绝不提交；转交加显式确认弹窗）；`usePlayController` 增加 `rewindTo(stateVersion)` | 纯函数与组件单测（浏览/勾选/回看 0 提交、带回只展开预览、取消 0 提交、明确拍板才提交、分叉保留旧分支）+ 设备路径 4/5 |
| R3-D1 | §3.2/§4.1 四拍与任意节拍跳过；独立验收 2.6；任务书 D | `StoryTheater` 只在右下角「轻点快进 »」小按钮绑 `skip`，剧本空白不可点；`PlayScreen` 在 `beat?.roll || freshTurnId` 时才给 `skip`（planning 阶段不可跳），且 `beat` 结束/`turns` 更新时 `setSkipped(false)`，新正文到达即重置跳过并重启动画；`beat` 页脚与已提交 `TurnCard` 短暂同显重复 | `StoryTheater` 用外层 Pressable 包裹剧本区（子按钮消费自身点击不冒泡，空白轻点即跳过）；`PlayScreen` 抽纯状态机：整回合（落子/骰盘/正文/换景）均可跳，跳过状态贯穿本回合后续 `narrative_delta`/`committed`/`freshTurn` 直到下一新回合开始才复位；已入列新回合隐藏重复 `beat` 页脚；`DiceResult` 卸载/停止时 `cancelAnimation` | 纯状态机单测 + 组件测试 + 设备四节拍轻点空白跳过及跳过后正文到达不重启动画验证 |
| R3-D2 | §9 首次轻提示；独立验收 2.6；任务书 D | `HarborScreen` 每次普通预览都传 `note="收起不会用掉机会"` | 通用提示持久化标记（`shineword.ui.riskGuideSeen.v1`）仅首次展开显示一次；具体代价、概率、骰式、资源消耗、誓约与计费提醒始终完整 | 单测 + 设备第 1/第 2 次预览截图对比 |
| R3-D3 | §6.2/§9 战报文案；独立验收 2.6；任务书 D | `encounterFlow.ts` 内部 intent 写 `${attacker.actorId} attacks ${target.actorId} with ${skillId}`，`storyEntry.ts` 直接输出 `action.intent`；guard/retreat 等 intent 还带 `。依据：...` 内部理由 | 保留内部 `ActionContract.intent` 原值不动；在展示投影 `storyEntry.ts` 用 `beforeState/afterState.cards` 解析角色名、`listStoryEntries` 从 `package_entries` 读取技能中文名，生成「谁 用 什么招式 攻击 谁 + 命中/失手与目标气血变化」人话，剥离 `依据` 后缀与兜底内部 ID | 单测断言含 `LuXing`/`巡夜打手`/`近身搏击` 且不含 `actor-player`/`tpl-`/`skill-melee`/`依据` + 设备战报截图 |
| R3-D4 | §10.2 原生声振；独立验收 2.6；任务书 D | `ShineWordResponseModule.kt` 每次 `playCue` 临时用 `AudioTrack` 合成 PCM 字节数组并新建/释放播放器，无预载，APK 内 0 个 `.ogg`，不符合方案 `SoundPool` 预载 4×7+ 短音约定；振感权重倍率区分粗糙 | 用脚本合成 4 主题 × 8 提示音共 32 条短 `.ogg`（`<250KB`）入 `res/raw/`，原生改为 `SoundPool` 启动预载 + 按 `(themeId, cueKind)` 即时播放；保留 `audible()`（正常响铃且媒体音量>0）与 `hapticAllowed()`（非静音）分离门控及 API 24+ `HapticFeedbackConstants` 降级 | 编包检查 32 条 raw ogg 与大小；Kotlin 单测断言 `SoundPool`/`playCue`/`haptic` 门控；模拟器开关与无声崩溃冒烟；真机听感标 `NOT RUN` |
| R3-E1 | §1/§5.1/§12 对比度与字号热区；独立验收 2.5；任务书 E | `TextField` 普通边框用装饰性 `border.color`（墨 `#3A3226`、烛 `#263A4D`、梭 rgba 0.22 实测仅 1.2–1.7:1）；`CombatantCard` 硬编码 12/16、`ZoneTrack` 裸写 `fontSize:13` 无行高、`CombatActions`/`TurnCard` 用 `type.micro`(9/13)、`TextField` 提示用 `type.caption`(11/17) 低于次注 13/20 | 新增 `fieldBorder` 专用可访问语义 Token（普通/聚焦/错误/禁用），四套主题对输入框填充、`bg.raised`、`bg.base` 边框均 ≥3:1，文字 ≥4.5:1；V2 组件次注统一 `type.note`(13/20)，独立热区 ≥48×48dp | 组件级四主题全状态对比度审计单测 + `INDEPENDENT_PROBES` 8 项中 3 项轮廓转 PASS + 设备大字号血量检查 |
| R3-E2 | §5.6/P2 门禁 2 世界级主题覆盖 | `PlayScreen` 有 `ThemeScope`，非战斗态的舞台粒子/氛围图/骰盘/声振随世界覆盖切换需实证；退出后全局不污染已有单测 | 补非战斗页世界主题覆盖测试（粒子类型、等待文案、骰型、印章、声振 packId 全部随覆盖切换，返回大厅全局主题不变） | 单测 + 设备路径 8 截图 |
| R3-E3 | §12 构建级灰度回退；独立验收 2.6；任务书 E | 全仓库无逐阶段/整体构建时切回 V1.3.1 式安全布局的开关 | `build.gradle` 增加 `-PshineV2Ui=v2|classic`（或环境变量 `SHINE_V2_UI`）编译期 `BuildConfig.SHINE_V2_UI_MODE`，`build-apk.js` 透传，`ShineWordResponseModule.getConstants()` 同步下发；UI 提供干净 classic 回退布局（复用同一安全提交控制器，关闭 V2 舞台/粒子/半屏抽屉） | 纯函数+组件单测；独立环境实际构建 classic 包安装演练截图后再构建正式 v2 终包 |
| R3-F1 | 独立验收 4.1；任务书 F | `txtDocumentAgent.ts` `findMatchingMemoryEntity` 任意别名相交即合并（同称谓「掌柜」把陈青周白并成一人，且把周白姓名塞进陈青别名） | 重写合并判定：同类型下仅 (1) `entityKey` 相同，或 (2) 键出现在对方别名（非通用称谓），或 (3) 非通用称谓的 `name` 与对方非通用别名互指 才合并；不同主键同称谓/同名异人默认分开；通用称谓识别表拦截；合并只把真别名入别名表 | 独立探针第 8 项转 PASS；同名异人/同称谓/真别名/跨窗/重复登记单测 |
| R3-F2 | 独立验收 4.2；任务书 F | `splitSegmentBodyIntoWindows` 首块判断跳过头行总量检查、切片按字符数×0.7 忽略标题与换行 Token、打包累加 `+4` 估算而实际以 `\n\n` 拼接，估算与真实不符且丢失原分隔 | 重写为原文连续码点切片（精确前后缀 Token 权重 O(1) 二分，计入标题与全部换行），每个窗口 `estimatedTokens = estimateTokens(w.body) ≤ limit`，且 `windows.map(w=>w.body).join('') === 原文` 严格无损保序不重 | 独立探针窗口断言转 PASS + 长单行/多标题/emoji 混合边界测试 |
| R3-F3 | 独立验收 4.2；任务书 F | `runConfig.ts` `freezeRunConfig` 的 `contextWindowSource` 默认硬编码 `'declared'`，未按 `contextWindowDefaulted` 判 `fallback`；`providerProfileFromFrozen` 把回退值写回 `capabilities.contextWindow` 造成二次冻结误标 `declared` | 默认 `contextWindowSource = options.contextWindowSource ?? capabilities.contextWindowSource ?? (contextWindowDefaulted ? 'fallback' : 'declared')`；`LlmProviderCapabilities` 增可选来源标记并在 frozen 往返透传；保留 1M 默认值与模型族匹配输出预算不变 | 独立探针来源断言转 PASS + declared/probed/fallback 与 1M 往返测试 |
| R3-F4 | 独立验收 4.2「接入范围」；任务书 F | `TxtDocumentAgent` 类仅在测试里 `new`，`src/` 与 `mobile/src/` 生产代码零实例化；`buildBookRegistry` 旧检查点含错并结果仍会被 `book-registry-1` 版本复用；移动端分段构建直接跳过 `buildRegistry` | 升级 `BOOK_REGISTRY_VERSION` 为 `book-registry-2`（旧错并检查点自动重算一次后按新版缓存，复用路径兼容旧 `key` 字段并去重）；为 `TxtDocumentAgent` 增加窗口级持久化检查点/恢复、`maxRequests` 请求硬上限、`signal` 暂停/取消检查、真实提示词上下文预算门（超限本地二分不发请求）；在 `coordinator.ts` 增加可选 `documentAgent` 依赖并在 `mobile/src/sourceImport.ts` 正式接线（遵守 run scope，结果存 `worldStore` 任务检查点、全局实体种子 upsert、向抽取组注入实体表与逐字核验事实摘要、收尾闭环覆盖核对），不绕过 `ActionContract`/事实校验/账本 | 合成 TXT + 本地 Mock Provider + `node:sqlite` 端到端构建测试：持久化、断点恢复零重复请求、请求次数与预算上限、`outcome_unknown` 不重放、覆盖闭环核对 |

## 三、举一反三补充排查发现（纳入本轮修复）

| 编号 | 发现 | 证据/根因 | 处理 |
|---|---|---|---|
| X-1 | `PlayScreen` 非风险普通卡直接提交缺少局面版本二次校验提示一致性；`PlayActionArea` `useEffect(..., [props.steps])` 在 `latestGuidance` 为空时父层每次渲染传新 `[]` 字面量，会误把刚展开的预览立即关掉 | `PlayScreen.tsx` `steps={latestGuidance?.steps ?? []}` 每次渲染新引用 | 改用稳定签名 `stepsSignature` 作为重置依赖，并叠加 `stateVersion` 变化收起保护 |
| X-2 | `PlayScreen` `feedFooter` 在回合提交后 `refresh()` 与 `finally setBeat(null)` 之间同时渲染新 `TurnCard` 与 `beat` 页脚（同一回合骰盘/文本重复出现） | `usePlayController.submit` 先 `await refresh()` 再在 `finally` 清 `beat` | 以回合开始时的基线 `turnId` 判断已入列即隐藏 `beat` 页脚 |
| X-3 | `lastAdventure()` 遇非冻结草稿 `pending != null` 导致 `view=null` 续玩卡丢失幕次/困境摘要 | `mobile/src/adventure.ts:38` `local && !pending` | 改为仅在 `pending?.frozen || pending?.unknownAttemptIds.length` 时视为恢复锁定 |
| X-4 | `EncounterHud` 固定 `maxHeight` 且棋子姓名与 `(i)` 在窄地块内挤压，3 人同区第 3 人被截半（R2 报告亦备注未解） | `CombatantCard` 行布局 + `ZoneTrack` 固定 `width:154` 纵向堆叠 | 紧凑行高、次注 13/20 完整换行、战盘预算随可用空间自适应且支持内部滚动完整查看，不腰斩 |
| X-5 | 独立 `INDEPENDENT_PROBES.cjs` 测试替身 `react-native` 只含 `Platform/StyleSheet/Keyboard`，`useEffect` 为空操作 | 探针源码第 43–46 行 | 新增代码保证顶层与渲染期不直接调用 `BackHandler`/`AsyncStorage`/`NativeModules` 不存在的方法（原生常量读取做安全可选链与默认值回退） |
