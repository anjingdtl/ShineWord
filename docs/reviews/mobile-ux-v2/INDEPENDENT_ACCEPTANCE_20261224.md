# ShineWord V2 近两轮独立验收

**2026-12-24 · main @ `ef536f8` · 结论为不通过，退回修复，暂缓发布。**

[建设方案](../../mobile-ux/V2_GAME_FEEL_PLAN.md)第 12 节的五项工程门禁全部通过。玩家仍能在比较风险时误触提交或开战，基准屏看不全第二张决策卡的代价，大字战局会挤掉战报和提交键。三套主题的输入框轮廓低于方案底线。现有证据不足以维持 [R2 自验报告](FINAL_REPORT.md)中“所有 P0 已收口”的判断。另有一项独立于 UI 方案的 TXT 回归会把两位不同人物登记成一人。

| 验收对象 | 已证实 | 判定及主要缺口 |
|---|---|---|
| P0 · 墨主题与离线主线 | 账房走完五步，落骰、回看、凭据带回、结局另开路线可用。工程门禁 5/5 | **不通过**。基准屏双卡、风险首屏、草稿恢复、跳过范围、普通轮廓存在反例。60 fps 与首轮 W5 未证实 |
| P1 · 联网长篇与战局 | 只读事件、同骰恢复、未知请求保护有回归测试。合成战局可打开人物卡、查看移动选择及回看历史 | **不通过**。预览切换绕过拍板，360×640 大字战报消失，联网手记与因果轴未拉齐 |
| P2 · 主题与局外 | 烛、梭、漫三次世界覆盖都改变战盘、头像、骰子和印章，离开后大厅保持墨。WebP 数量和字节达标 | **不通过**。三套主题普通输入框轮廓低于 3∶1，音效实现偏离约定，终版 W5 缺失 |
| 近两轮附带的 TXT 与模型配置 | 原有定向测试 36/36。相同合成样本对照了新旧登记函数 | **单独退回**。共享称谓误合并、窗口预算超限、默认值来源错误。均单列，不计入 V2 的五项工程门禁 |

## 1. 验收范围与证据

“近两轮”按最近两个提交取样，同时回溯两次 UI 交付，以免漏掉夹在其中的 TXT 变更。所有新实测针对最终代码与同一台设备上的同一份终包。

| 提交 | 本次处理 |
|---|---|
| `ef536f8`，V2 R2 修复 | 主验版本。复核五项 P0 收口声明及三项打磨，增加未覆盖的字号、交互与状态转换反例 |
| `0b23a39`，TXT 文档处理与试玩调整 | 验收联网游玩、舞台和操作区改动，同时单独回归登记、分窗及模型默认值 |
| `552a2b3`，V2 R1 主体 | 核对方案、早期实现和继承问题。旧版登记函数单独作对照。未重构建旧版 APK |
| `6fea869`，V1.3.1 | 代码差异与历史包体基线。版本号相同，判断包身份使用 SHA-256 |

- **终包**为 `dist/apk/debug/ShineWord-V1.3.1-debug.apk`，V1.3.1 / 1030100，双 ABI，SHA-256 为 `338b24b8c97c5204ffc4063d0f29d2b856263a33ef456db83240348a7abfdd41`。本机增量构建、原 R2 文件和设备 `base.apk` 三者一致。Gradle 复用已生成的 JS bundle，未做清缓存构建。
- **设备**为 `emulator-5556`，经 AVD 名称核实为 ShineQA，Android 17 / API 37。未重装、卸载或清数据。新建一局内置《雾津》与一条分支，保留在 QA 设备。联网页面使用既有“青石巷演武（合成测试）”。没有调用付费模型、读取私人小说或重发未知请求。世界覆盖恢复为漫，全局保持墨，分辨率、密度、字号、两项动画缩放均已恢复。
- **证据分层**。设备截图和边界记录、真实代码配合本地替身、既有单测、旧报告分别标明。R1 的 48 格截图属于 `bebc5138…`，R2 的 24 张截图中尺寸专项集中在 360×640。未把旧截图算成终包全矩阵。此次补测墨主题票柜 12 格和漫主题战斗两个倍率，没有声称四套主题所有页面均已遍历。
- [工程及帧统计摘录](evidence/independent-ef536f8/verification.json) · [设备矩阵](evidence/independent-ef536f8/matrix.json) · [独立脚本](INDEPENDENT_PROBES.cjs) · [反例输出](evidence/independent-ef536f8/probes.json) · [包体与资源](evidence/independent-ef536f8/apk-comparison.json) · [精选截图和边界](evidence/independent-ef536f8/)。其余原始日志仅在本机 `test-logs/v2-independent-ef536f8/`，不入库。

## 2. 优先修复的玩家问题

下列顺序按可能造成误操作、阻断阅读或丢失输入排列，阶段编号沿用方案。每项最后给出复验标准。

### 2.1 展开建议后，切换普通行动会直接提交或开战

**阻断 · §4.3 · 在 R1 已有，R2 仍可复现。** 在有一条可用建议和一个可进入冲突的场景中，先点“查票根”。此时没有调用控制器。分别从这一状态做以下操作。

| 第二次点击 | 方案要求 | 实际调用 |
|---|---|---|
| 观察周围环境 | 仅切换预览 | `submit("观察周围环境")` 一次，旧建议仍展开 |
| 进入冲突 | 仅切换预览 | `beginSceneEncounter("demo-zone")` 一次，旧建议仍展开 |

[实际组件回调探针](evidence/independent-ef536f8/probes.json)执行 `PlayScreen`、`PlayActionArea` 和 `useContextualActions` 的源码，控制器由记录器代替。该样本的自由输入二次澄清判定也为 `false`。证据确认 UI 已越过预览边界，不能据此断言发生了扣费、战斗写入或未知请求重放。

[PlayActionArea 第 148–175 与 314–325 行](../../../mobile/src/ui/features/play/PlayActionArea.tsx#L148)只给建议卡维护展开态。[普通行动](../../../mobile/src/ui/features/play/hooks/useContextualActions.ts#L33)一直走 `direct`，由 [PlayScreen](../../../mobile/src/ui/screens/PlayScreen.tsx#L203)分派。[提交控制器](../../../mobile/src/ui/features/play/hooks/usePlayController.ts#L461)的澄清保护只覆盖命中条件的输入。

**复验**时，从任一预览切换到观察、同伴交谈或开战，控制器调用数都须为零。收起、返回也为零。明确拍板后只能触发一次，保留 260 ms 防穿透、长按与单击两种方式。

### 2.2 大字战局挤掉中层战报，关着键盘看不到提交键

**阻断 · §3.1、§3.2、§6.2 · 终包实测。** 进入合成战斗第 2 轮，漫主题，360×640、320 dpi。1.0× 时中层可用高度约 32 dp，上翻能折底并使用 48 dp 的“回到当前抉择”。2.0× 时战盘结束于 y=740 px，操作区从 y=742 px 开始，战报没有可读空间。

连续上滑操作区三次后，[收键盘截图](evidence/independent-ef536f8/B13-third-scroll.png)与[节点边界](evidence/independent-ef536f8/B13-third-scroll.json)显示 `play-submit` 只剩 `[20,1274,700,1280]`，即 3 dp，位于系统手势区。点创意战术输入框后，[键盘弹起](evidence/independent-ef536f8/B14-editor.png)使[按钮恢复至 68 dp](evidence/independent-ef536f8/B14-editor.json)。这解释了为何仅检查编辑态会漏掉该问题。

同样的矮屏切回 1.0×，再点[前往巷口](evidence/independent-ef536f8/B17-move.png)，中层战报也被挤掉。[滚到底时的截图](evidence/independent-ef536f8/B18-move-options.png)显示系统手势条压在提交按钮上，[边界](evidence/independent-ef536f8/B18-move-options.json)为 `[20,1178,700,1280]`。该状态应纳入常规字号复验。

[PlayScreen](../../../mobile/src/ui/screens/PlayScreen.tsx#L378)在大字下仍将战盘、正文和操作区分开排布。[战盘](../../../mobile/src/ui/features/play/encounter/EncounterHud.tsx#L21)的最大高度取 196 dp 与计算值中的较大者，[底栏](../../../mobile/src/ui/features/story/ThumbActionDock.tsx#L34)的预算上限为屏高的 54% 或 62%。**复验**应覆盖键盘开关前后、多人同区和移动确认态。允许自然滚动，战报、角色信息、输入和提交都应能完整滚到安全区内，提交不能依赖先唤起键盘。

### 2.3 票柜第二张卡截掉风险，展开后 6 格需要再滚动

**阻断 · §3.1、§12 · 终包实测。** 账房开局，答应保密，进入票柜。按 320 dpi 逐格设置屏幕与字号，回到列表顶部拍常态图，点“查票根”，等布局稳定后测按钮，有需要再滚动。表中是确认键在屏幕内的可见高度，单位 dp。箭头右侧为滚动后，单值表示无需再滚动。

| 视口 | 1.0× | 1.3× | 2.0× |
|---|---:|---:|---:|
| 360×640 | 29 → 49 | 0 → 51 | 25 → 60.5 |
| 360×720 | 49 | 39.5 → 51 | 97 |
| 390×844 | 49 | 2.5 → 51 | 60.5 |
| 412×915 | 49 | 43.5 → 51 | 60.5 |

- **明确违反免滚要求**。在 [360×720、1.0× 常态](evidence/independent-ef536f8/grid-360x720-1.0.png)，第二张“查票根”的末行“被拒查就只能申诉，不能再查”被下方自写栏截住。[边界](evidence/independent-ef536f8/grid-360x720-1.0.json)显示第二张仅露 72 dp，同卡完整高度为 89 dp。方案明确要求两卡和自写胶囊同时全显。
- **展开态有改善，覆盖不足**。390×844、1.0× 可直接看到完整确认键。360×640、1.0× 的[展开首屏](evidence/independent-ef536f8/risk-360x640-1.0.png)只露约半个按钮，[再滚动](evidence/independent-ef536f8/reach-360x640-1.0.png)可见完整按钮。全部 12 格最终均能露出至少 48 dp。6 格首屏不足 48 dp 属于可见性问题，不能由此推定控件固有热区过小。方案允许 2.0× 自然滚动。
- **布局预算有偏差**。1.0× 时，后三种屏幕的常态画面实测高 151、177、188 dp，目标分别为 188–205、225–255、225–255 dp。[舞台预算](../../../mobile/src/ui/features/story/DynamicStage.tsx#L12)常态按 21% 且上限 188 dp，[离线页面](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L936)在矮屏持续收拢。[现有测试](../../../tests/mobile-v2.test.cjs#L182)验证了实现上限。预算可弹性调整，判退依据是实际缺字和不可达。矩阵 `art` 字段为图片可见高度，收拢态不能等同于整个顶栏高度。

**复验**以两条完整代价和自写入口同屏为基准。重测 12 格的普通、展开、二次切换、撤销和键盘态，分别记录首屏与滚到尽头的可见范围。可对照确认键[展开](evidence/independent-ef536f8/risk-360x640-1.0.json)与[滚动后](evidence/independent-ef536f8/reach-360x640-1.0.json)的边界。

### 2.4 系统返回后丢草稿，凭据回跳正确但按钮缺字

**§3.2、§7 · 终包实测。** 在分头赶路一幕进入“自己写”，输入 `backtest`，按返回收键盘，再退编辑。[退出编辑后](evidence/independent-ef536f8/E0-hardware-before.png)仍显示“改改我的想法”。再按系统返回，点大厅“继续这一刻”，[回到同一局面](evidence/independent-ef536f8/E1-hardware-after.png)变成“自己写”。另一次输入 `v2draft` 在页内重开仍有文本，回大厅再入编辑框为空。[HarborScreen](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L122)仅用组件状态保存草稿，[返回处理](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L199)退出页面后没有恢复来源。复验按战役、分支和局面区分草稿，同局面返回保留，改选、提交及跨分支不串词。

点行囊、选阿苇的私印，[关联按钮](evidence/independent-ef536f8/D5-link.png)末尾“带回眼前看办法”缺“法”。点后确实关闭手记并[展开对应预览](evidence/independent-ef536f8/D6-return.png)，取消后两项原选择都在，没有推进。按钮允许完整折行后再测。“法”字裁切曾在 R2 报告中备注，与零截字要求冲突。

### 2.5 三套普通输入框轮廓低于 3∶1

**红线 · §1、§5.1、§12 · 组件实算。** [现有对比度测试](../../../tests/mobile-v2.test.cjs#L45)覆盖选定文字、主按钮和舞台轮廓。此次额外调用实际 [TextField](../../../mobile/src/ui/components/TextField.tsx#L74)，读取默认态与触发 `onFocus` 后选用的边框、填充及卡片色。按 sRGB 相对亮度公式计算，半透明梭色先按输入框底色混合。表内为比值，按 3∶1 评估轮廓，按 4.5∶1 评估文字。

| 主题 | 既有测试最低文字 | 主按钮文字 | 普通框对填充 | 普通框对卡面 | 聚焦框对填充 |
|---|---:|---:|---:|---:|---:|
| 墨 | 4.604 | 4.769 | **1.218** | **1.386** | 3.164 |
| 烛 | 6.899 | 8.561 | **1.326** | **1.517** | 6.899 |
| 漫 | 4.574 | 5.657 | 20.621 | 21.000 | 3.278 |
| 梭 | 5.505 | 12.715 | **1.701** | **1.859** | 10.989 |

漫的黑字红底达标。墨、烛、梭的普通框对内外两侧均不足，换成全局底色也都低于 2∶1。[计算输出](evidence/independent-ef536f8/probes.json)记录三种背景。另见[棋子姓名与气血](../../../mobile/src/ui/features/play/encounter/CombatantCard.tsx#L71)使用 12/16，低于次注 13/20。复验须覆盖实际控件的普通、聚焦、禁用和错误态，并确保放大文字后可完整读出血量。

### 2.6 演出跳过、手记与战报仍有缺口

| 条款 | 证据与判定 | 复验要求 |
|---|---|---|
| §3.2、§4.1 任意节拍跳过 | [StoryTheater](../../../mobile/src/ui/features/story/StoryTheater.tsx#L111)只在专用“轻点快进”按钮上绑定跳过，正文空白没有对应处理。[联网入口](../../../mobile/src/ui/screens/PlayScreen.tsx#L378)依赖已有骰点或新回合，且[新正文到达](../../../mobile/src/ui/screens/PlayScreen.tsx#L91)会重置跳过标志。代码未覆盖整回合跳过 | 分别在落子、骰盘、正文、换景轻点空白。跳过应持续到该回合结束，不能跳过实际写入、重复提交或重掷 |
| §7 联网手记 | [GameInfoPanel](../../../mobile/src/ui/features/play/panels/GameInfoPanel.tsx#L33)只有角色、队伍、任务、物品、知识。[物品页](../../../mobile/src/ui/features/play/panels/InventoryPanel.tsx#L53)展示持有人和转交。[更多菜单](../../../mobile/src/ui/screens/PlayScreen.tsx#L552)能退上一步。没有与离线同等的因果轴、物品组合带回预览 | 对照共用手记规格，验证点物品、浏览节点不提交，带回后独立确认，分支保留历史 |
| §6.2、§9 战报文案 | 三套[合成战局截图](evidence/independent-ef536f8/F-battle-manga.png)的“你的选择”都显示 `actor-player attacks tpl-guard-h1 with skill-melee`。[引擎构造意图](../../../src/application/campaign/encounterFlow.ts#L221)后由 [TurnCard](../../../mobile/src/ui/features/play/TurnCard.tsx#L35)直接展示 | 展示能识别的人名、动作、目标和结果，保留内部记录原值 |
| §9 首次风险引导 | [HarborScreen](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L553)每次普通预览都传“收起不会用掉机会”。在前序已查过票根的[递状预览](evidence/independent-ef536f8/D6-return.png)仍出现 | 仅第一次展开时显示通用提示，保留具体代价与计费提醒 |
| §10.2 声振 | [原生模块](../../../mobile/android/app/src/main/java/com/shineword/app/ShineWordResponseModule.kt#L17)已区分发声和振动开关。实际用 `AudioTrack` 合成，APK 中 `.ogg` 为 0，与方案 `SoundPool` 预载四套短音不同 | 补齐约定方案或记录替代实现的等效验收，验证静音、振动、低版本降级和主题音色 |
| §12 分期回退 | 核查 Android 构建配置、移动端入口和游玩页，未找到逐阶段构建时切回 V1.3.1 的开关。[现有冒险开关](../../../mobile/src/adventure.ts#L11)控制新局、表达与试点 | 给出可验证的切换与同档回退路径，并在独立测试环境演练 |

## 3. 已通过的路径与证据边界

### 离线完整一局与再次选择

390×844、1.0×、墨。账房答应保密 → 票柜对比“查票根”和“具结调底账”再收起 → 长按约 550 ms 确认查票根 → 取得联署 → 托阿苇去印房递状 → 密核补票。实测长按仅前进一幕，受理号从 2 变 1。[两枚骰子为 6 和 3](evidence/independent-ef536f8/C2-rolled.png)，目标 4，回看与重进仍为最高 6。这次操作验证了长按路径，没有精测触发阈值。

点“回看关键决定”后[定位第 4 步](evidence/independent-ef536f8/E5-focus.png)，点 `fork-at-4` 后[重新出现送药和递状两个选择](evidence/independent-ef536f8/E6-fork.png)，旧结局保留提示可见。该路径验证玩家能真的走回选择点。真人是否愿意重玩仍需 W5。

### 联网事件、恢复与战局

- [回合执行](../../../src/application/game/v2Turn.ts#L645)在获得已持久化骰点后发送副本，随后进入叙事调用。[失败与重试用例](../../../tests/m2-loop.test.cjs#L246)刻意修改回调收到的骰子并重试，[阶段顺序用例](../../../tests/phase6-campaign-style.test.cjs#L260)及 [恢复测试](../../../tests/play-recovery.test.cjs)通过。账本崩溃转未知、禁止自动派发有回归测试，[逐项授权及快照复核](../../../mobile/src/ui/features/play/hooks/usePlayController.ts#L495)仍在。本轮未在真实付费请求中强杀进程。
- [事件发送](../../../src/application/game/v2Turn.ts#L921)在 `markCommitted` 后同步拆分已批准文本，[移动端](../../../mobile/src/ui/features/play/TurnCard.tsx#L72)再分句柔显。符合 §6.1 允许的缓冲降级路径，不能证明传输时已经逐字显示，也未测真实首字延迟。
- 同包独立点选敌人、打开人物卡、上翻回看再返回，点“可移 → 巷口”仅出现标准移动确认，未出招。该样本未见疾行，需另选[符合疾行条件](../../../mobile/src/ui/features/play/hooks/usePlayController.ts#L802)的局面复验。R2 原记录有移动后攻击与反击，敌方 8→6、玩家 10→8。本次重新打开看到相同气血值，未重复打出该回合。飘字时序、NPC 连续推进和物理设备流畅度不据此判满分。
- `6fea869..ef536f8` 差异核对与全量测试未发现 `save-10`、数据库单基线 101、ActionContract 主版本、Keychain 存放策略或物理账本协议变更。[离线入口](../../../mobile/src/ui/features/harbor/AdventureRoute.tsx#L34)仍先分流，[TXT 用途和计费确认](../../../mobile/src/ui/screens/LibraryScreen.tsx#L266)及书库三步删除保护有代码和回归测试支持。未执行真实删除。

### R2 逐项复判

| 原收口项 | 本轮判定 |
|---|---|
| P0-1 风险展开 | 390×844 常规字号有效。扩大到 12 格，6 格首屏不足，见 2.3 |
| P0-2 战盘、禁用态、开局底栏 | 三个角色立绘可区分，重复战术区已消失。禁用配色和移动方向有测试。开局页以原报告截图与代码为证。大字战盘仍不通过 |
| P0-3 触感门控 | 声音、震动条件已分离，编包与静态回归通过。物理体验未测 |
| P0-4 书脊与首页 | 书脊布局回归通过，双身份卡可见，独立实走账房，渡工由路径脚本覆盖。书架全尺寸、主题组合未重跑 |
| P0-5 矮屏、安全区、气泡与标题 | 常规战盘标题和漫主题骰卡可读。大字战斗提交区落入手势区，不能认定全局收口 |
| P1 打磨 | [减少动画开关](evidence/independent-ef536f8/reduce-motion.json)在后台切换后，恢复前台显示极速直出，再恢复系统设置后回到普通提示。已核对[烛主题骰盘](evidence/independent-ef536f8/F-battle-fantasy.png)数字可见。漫空态按原报告及代码核验。没有逐帧证明所有动画清零 |


### 世界主题覆盖与资源

从书库进入同一合成世界的资料页，依次设为[烛](evidence/independent-ef536f8/F-battle-fantasy.png)、[梭](evidence/independent-ef536f8/F-battle-scifi.png)、[漫](evidence/independent-ef536f8/F-battle-manga.png)，每次返回项目后继续冒险。三次都显示第 2 轮、同一组 2/4/6 骰点和同一血量，战盘、角色头像、骰型、印章跟随世界变化。最后一轮恢复了该世界原来的漫覆盖，[退出后的冒险大厅](evidence/independent-ef536f8/F-home.png)仍是墨。战斗顶栏替代了普通舞台，未由此确认非战斗粒子和音色切换。

- 从仓库解码 7 张 780×520 场景、4 张 256×256 肖像和 16 张主题氛围图，各组最大 71,412、17,288、83,944 B，合计 1,644,642 B。APK 内对应 WebP 计 27 个，符合 §10.1 数量及大小预算。未逐图验收暗区构图或故障回退。
- 扫描 `mobile/src/ui/**/*.tsx` 的十六进制色值和 `rgb()/rgba()` 字面量，命中 0 处。具体组件的配色仍须按实际搭配检验。
- 按 §12 写明的 **APK 文件大小**，旧版 110,621,747 B，新版 58,470,383 B，减少 52,151,364 B，符合增幅上限。两包均含 arm64-v8a 和 x86_64，[Debug 的 JNI 压缩方式改变](../../../mobile/android/app/build.gradle#L103)。解压条目总量增加 28,305,001 B，其中原生库增加 25,287,024 B。将两包 `lib/` 统一使用同一等级的原始 DEFLATE 6 估算，其他条目沿用包内压缩长度，合计差 8,017,104 B，未计 ZIP 头和签名。该估算用于提示发布风险，不能代替真实 Release 大小，也不作为额外判退规则。

## 4. 附带提交 0b23a39 的独立回归

### 4.1 同称谓的两位人物被错误合并

**高优先级，已复现。** 构造“北渡陈青、南渡周白，两人都被称为掌柜”，模拟模型明确返回两位不同 `key`、姓名的角色，均只有别名“掌柜”。用相同输入、依赖和存储记录器运行两版 `buildBookRegistry`。

| 被测函数 | 调用 `upsertEntity` 的对象 | 任务结果 |
|---|---|---|
| R1 `552a2b3` | 陈青、周白各一条 | `done` |
| R2 `ef536f8` | 只写陈青，别名变成“掌柜、周白” | `done` |

[匹配条件](../../../src/application/worldBuild/txtDocumentAgent.ts#L354)把同类型任意别名相交视为同一实体，[登记流程](../../../src/application/world/bookRegistry.ts#L220)将合并结果写入存储。此处验证到了写入参数，没有操作玩家数据库。范围限定于[常驻构建登记](../../../src/application/worldBuild/coordinator.ts#L739)，[分段导入](../../../mobile/src/sourceImport.ts#L1382)存在跳过登记的路径。建议不同主键的同称谓人物默认分开，并回归真别名、跨窗同名与旧检查点复用。

### 4.2 预算与来源

- **分窗超限**。[分窗函数](../../../src/application/worldBuild/txtDocumentAgent.ts#L562)输入 `[S1 第十章 渡口夜雨]`、换行和 1,023 个“甲”，限额 1,024，得到单窗估算 1,033。只有标题时，首行合并跳过了总量判断。复验要求连标题、换行都计入预算，且拼回原文不丢段。未据此认定远端已拒收请求。
- **模型来源失真**。无窗口声明的合成模型经[默认能力解析](../../../src/application/llm/modelCapabilityDefaults.ts#L146)返回 `contextWindowDefaulted=true`，而[冻结配置](../../../src/application/worldBuild/runConfig.ts#L149)将 1,048,576 标为 `declared`。[移动端调用](../../../mobile/src/sourceImport.ts#L407)未指定来源。应区分用户声明、探测和回退值。问题在来源标注，1M 默认值本身不据此判错。
- **接入范围**。生产代码可见[工作记忆摘要参与分组提取](../../../src/application/worldBuild/coordinator.ts#L1264)及[登记分窗](../../../src/application/world/bookRegistry.ts#L157)。在 `src/` 和 `mobile/src/` 未找到完整 `TxtDocumentAgent` 的实例化入口。独立类的工具回合及最终核对测试不能证明手机导入完整执行了这些步骤。

## 5. 复跑记录与复验条件

在仓库根目录使用 Node 24.18、npm 11.16、JDK 17。五项工程门禁已重跑，日志摘要见 [verification.json](evidence/independent-ef536f8/verification.json)。

| 命令 | 独立实测结果 |
|---|---|
| `npm run verify:core` | 1,540/1,540，失败 0，跳过 0，约 69.3 s |
| `npm run verify:version` | 1.3.1 / 1030100 一致 |
| `npm run typecheck --prefix mobile` | 退出 0 |
| `npm run apk:debug` | 21 s 构建成功。另验 APK v2 签名和 4 字节对齐通过 |
| `node tests/helpers/traceTicket.cjs` | `PASS=true`，457 条终局，账房 210、渡工 247，无骰 132，原输出 `undecided=180`。不计入真人样本 |

另复跑 UI 与恢复 54 项、TXT 与配置 36 项，均通过。这两组是全量测试的子集。以下独立脚本放在验收目录，未并入仓库常规测试。请先构建核心再运行。

```powershell
npm run build:core
node --test tests/project-library-ui.test.cjs tests/mobile-ux-round2.test.cjs tests/mobile-v2.test.cjs tests/m2-loop.test.cjs tests/play-recovery.test.cjs tests/phase6-campaign-style.test.cjs
node --test tests/txt-document-agent.test.cjs tests/local-opening-goals.test.cjs tests/profile-store.test.cjs
node docs/reviews/mobile-ux-v2/INDEPENDENT_PROBES.cjs --compare-r1
```

[探针输出](evidence/independent-ef536f8/probes.json)共 14 个断言，6 通过、8 未满足。未满足项包括 2 个预览路由、3 套输入框普通轮廓、3 个 TXT 或配置断言，不能当作 8 个独立产品缺陷。脚本退出码 1 表示复现未达标项，2 表示脚本执行异常。`--compare-r1` 从本地 Git 读取旧登记函数并沿用当前依赖，浅克隆缺旧提交时省略此参数即可运行当前版 13 项。脚本仅模拟渲染所需的钩子和叶子视图，检查真实组件回调与取色，未模拟完整 React Native 生命周期或真实服务商。

| 尚缺证据 | 处理 |
|---|---|
| 稳定 60 fps | 长按掷骰前重置 `gfxinfo`，松开后约 2.6 s 取样。Debug 模拟器 126 帧，卡顿 14 帧（11.11%），P50/P90/P95/P99 为 32/46/48/200 ms。此样本未达到稳定 60 fps，不能外推到真机。需在目标设备重复测量 |
| 首轮与终版 W5 | **未开展**。需 8 名真人，冷启 60 秒内首次决策至少 6/8，结局后 180 秒内主动改选至少 5/8。不能以脚本完成路径代填 |
| 其他未实测范围 | 物理设备声振与 API 24 降级、TalkBack 焦点、平板横屏、真实付费模型流式时延及强杀恢复、签名 Release。分别保留为未验证，不另设方案外硬门禁 |

**建议复验顺序**为先修比较时误提交和 TXT 错并，再补战局、双卡、草稿与对比度，随后验证跳过、联网手记、战报和回退。对同一新包重新运行工程门禁、反例和设备路径，最后据目标设备和 W5 结果决定能否放行。本轮仅补充验收材料，保留原报告与产品代码。

