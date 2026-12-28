# Changelog

本项目的全部版本变更记录。版本规则见 [docs/VERSIONING.md](docs/VERSIONING.md)。

## [1.4.1] - 2026-12-28

### 移动端游玩页单流阅读与防闪跳修复

- **主章节阅读无遮蔽、去嵌套滚动**：联网非战斗游玩页（`PlayScreen`）改为固定紧凑实底顶栏（`PlayHeader` `floating={false}`）+ 单一纵向阅读流（`play-reading-scroll`），按序呈现紧凑内嵌 `DynamicStage` 氛围条、完整展开的 `NarrativeFeed` 主章节与 `当前抉择` 行动区（`ThumbActionDock` `seamless`、`PlayActionArea` 单流模式），消除上下双滚动区套叠及选项卡压窄/遮蔽主章节正文的问题。
- **消除滑动闪跳与误回跳**：新增纯滚动状态机 `playScrollState.ts`（宽迟滞区、350ms 布局冷却、最小溢出门槛与首屏落点钳制），`NarrativeFeed` 取消任意 `onLayout`/`onContentSizeChange` 触发 `scrollToIndex` 回跳并去重 `onReview` 回调；`PlayScreen` 上滑历史时改为不改变视口高度的悬浮 `回到当前抉择 ↓` 胶囊（48dp 热区）；`HarborScreen` 同步补齐短溢出防收起振荡与 `stageBoxH` 去抖。
- **编辑态与演出细节打磨**：`PlayActionArea` 支持受控 `editing` 状态（进入「自己写」吸底贴合软键盘不丢状态，取消编辑自动滚回 `当前抉择`）；单流结算态 `StoryTheater` 补充底部留白避免「轻点快进 »」压住玩家行动回响气泡；战斗态、异常恢复态、2.0× 大字单流与 `classic` 回退模式保持原约束不变。
- **测试与协议红线**：新增 `tests/play-scroll-and-layout.test.cjs` 覆盖防振荡、防回跳、单流布局与悬浮胶囊；核心与移动端门禁及 `ShineQA` 模拟器 10 秒滑屏压测（0 次剧烈跳变、0 JS 报错）通过，物理真机全键盘贴合度待实机复核。save-10、SQLite 基线 101、ActionContract 主版本与 Keychain-only 策略均未改动；升版本至 1.4.1（versionCode 1040100）。

## [1.4.0] - 2026-12-28

### 手游交互 V2 正式收口（动态舞台、四主题、战局沙盘、TXT 文档代理与三轮复测修复）

- **行动防误触（§4.3）**：联网行动区统一单一预览槽，建议卡与普通行动、冲突入口跨卡切换只移动预览对象，已展开标题只收起；预览内建 260ms 防双击穿透、单击与 450ms 长按双路径拍板、单次提交锁与局面版本复验。
- **空间预算与战局沙盘（§3.1/§6.2）**：舞台正常/收拢高度与底栏比例对齐 §3.1 表；非流式按实测安全区高度分配舞台、≥4 行战报与底栏，底栏不越入手势区；≥1.6 大字号离线/联网统一单流自然滚动；移动/疾行确认置顶，棋子标签 ≥13/20 不截腰。
- **草稿与手记（§3.2/§7）**：离线自写与在线草稿按战役、分支、局面版本隔离持久化到既有 `play_intent_drafts`，返回大厅重进恢复、提交成功清理；长文案按钮 `wrapLabel` 居中防末字裁切；联网手记新增物品多选组合带回预览（转交需显式确认）与「回看」因果分叉时间线及另开路线。
- **回合节拍与反馈（§4.1/§9/§10.2）**：剧本空白区任意节拍可跳过演出，联网跳过状态持续到本回合结束不被迟到正文重启；通用风险安心提示仅首次展示；战报展示角色/招式/目标/结果中文人话（保留内部合同原值）；原生改为预载 32 条主题 `.ogg` 的 `SoundPool`（总计 <250KB）并保留声音/振动分离门控与 API 24+ 降级。
- **四主题无障碍与回退（§5/§12）**：新增 `fieldBorder` 语义令牌，四主题普通/聚焦/错误/禁用输入框轮廓对填充与卡面均 ≥3:1、文本 ≥4.5:1，次注 ≥13/20、热区 ≥48dp；补齐构建级 `SHINE_V2_UI=classic` / `-PshineV2Ui` 灰度回退开关。
- **TXT 文档代理与模型来源**：修复同称谓（如「掌柜」）或同名异人因别名相交被错并；分窗计入标题与换行 Token 且逐码点无损保序可还原；`contextWindowSource` 正确区分 `declared`/`probed`/`fallback` 且保留 1M 默认策略；`TxtDocumentAgent` 接入多窗全书登记（`buildBookRegistry`）与每次构建收尾的本地闭环核对（`verifyBuildClosure`），支持窗口检查点恢复、请求硬上限、上下文预算门与 `outcome_unknown` 禁止重放。
- **中断恢复与细粒度 UI 修复（R3 实机复测收口）**：
  - Android `MainApplication` 注入自定义 `OkHttpClientFactory` 显式关闭 `retryOnConnectionFailure(false)`，杜绝 keep-alive 连接在 `POST` 发出后断连时底层静默补发绕过 `LlmRequestLedger` 的计费风险；
  - `usePlayController` 恢复期分段轮询仅在存在分段计划且无未知计费尝试时运行并在就绪后停止，同时 `PlayScreen` 授权勾选依赖稳定签名 `expectedStateVersion + unknownAttemptIds` 而非对象引用，修复 5 秒轮询清空用户授权勾选导致恢复键置灰的问题；
  - `ChoiceRow` 将胶囊边框与内边距移至外层 `View` 且仅对含数字徽章应用等宽字体，修复中文标签「先看办法」被截字为「先看办」；`StoryHeader` 动作标签改为 `alignSelf: 'stretch'` 居中与 `minWidth: 54`，修复 420 dpi 下「手记」折行截为单字「手」。
- **协议与红线不变**：save-10、SQLite 单基线 101、ActionContract 主版本、物理请求账本与 Keychain-only 密钥策略均未改动；升版本至 1.4.0（versionCode 1040000）。

## [1.3.1] - 2026-12-17

### 第二轮移动端修复（依据独立验收 U01–U07）

- **模型配置与凭据隔离（U01）**：存储读取失败不再按空集合写入；损坏与暂时不可用分开处理，读取仍然显式报错；替换损坏集合必须由玩家在模型连接页确认，完好配置与读不出来的原文都会保留；新连接一律分配独立凭据槽，不再借用或覆盖默认槽；写入中途失败会回滚凭据。
- **预览与执行分离（U02）**：已展开的行动再次点标题只收起；改选只切换预览；只有独立确认按钮能提交，提交前按分支、状态版本与候选引用复验。普通直做行仍一按执行。
- **自己写（U03）**：自写候选一律先展示原话、将执行的唯一行动与代价，点候选或说明只进入预览；改字使旧预览失效；确认前余额、回合与骰点不变。
- **联网输入区（U04）**：软键盘弹出不再卸载行动区，普通与冲突回合、固定区与滚动区始终只有一个有效编辑器。
- **手记回看（U05）**：进入回看即按战役、分支与已提交版本重新读取，迟到响应丢弃；「看完整记录」一次解除单条聚焦。
- **返回与焦点（U06）**：系统返回先处理最上层可见层；手记打开时底层不可触摸且不参与读屏，关闭后回到原预览；联网页头返回回到进入来源。
- **首屏与热区（U07）**：首屏压缩图景以露出两个回答与自写入口；自写一次点按即可输入；风险展开后局部滚动到可确认位置；「看骰式」热区两维均不小于 48 dp；大字手记标签改为换行显示。
- **未变**：确定性规则引擎、事务结算、数据库基线、存档协议 save-10、ActionContract 3.0、请求预算与账本、模型权限边界；`outcome_unknown` 仍禁止自动重放。

## [1.3.0] - 2026-12-16

### 手机端交互与沉浸感重构

- **游戏首页**：最近进度只出现一次；战役全表、旧路线与存档文件导入移到「所有进度」，分支以人读名称呈现，数据库编号进入诊断详情。
- **剧情主界面**：固定阅读顺序（发生了什么 → 谁在等我 → 我能做什么 → 我想自己说）。地点、人物、凭据、回看、分支统一进「手记」；导出、声音、退出进「更多」。行动行区分「直接执行」「先看风险」「暂不可做」。
- **弹窗治理**：常规行动的遮罩改为原行动下方原位展开，同一时间只展开一项，提交按钮不在首次点击坐标下。正常《雾津》五次决定路径的强制遮罩由 3 次降为 0；不可逆删除与未知计费请求的逐项授权完整保留。
- **掷骰与结算**：只呈现已持久化的真实骰点，不生成虚假骰点，不为动画延迟结算；骰式收进可展开的一行。
- **结局与重玩**：两条可追溯因果 + 一条回看主操作 + 换身份。回看锚点按提交记录定位（修正原「药物结语」误指第 5 步的问题），并以玩家自己的行动名称命名。
- **书库与模型连接**：修复「无模型点导入跳到皮肤头像页」——改为留在书库说明条件并直达独立的模型连接页；选书后先展示将发送的内容与可能费用，由「开始准备」触发导入；无配置时不再把空数组当成「一本书也没有」，也不再产生全局错误横幅。
- **联网长篇**：建议、情境动作与自写合并为单一行动区；冲突进行时切换为当轮合法操作；菜单跳第二层弹窗取消，「手记」直达游戏信息。
- **视觉**：叙事字级按方案重排（正文 17/29、人物重点句 19/30、章题 22/32、尾声标题 28/38），触控热区下限 44 → 48 dp，四套主题同步；场景美术改为矢量绘制，随主题变化、零解码开销。
- **未变**：确定性规则引擎、事务结算、数据库基线、存档协议 save-10、ActionContract 3.0、请求预算与账本、模型权限边界。`outcome_unknown` 请求仍禁止自动重放。
- 场景位图素材因图像生成服务不可用（HTTP 403）改为代码原生矢量，属实现方式变更，非能力缺失；真人试玩（W5）仍为 0/3 纸面、0/8 手机。

## [1.2.1] - 2026-12-15

- 升级版本至 V1.2.1（versionCode 1020100）。
- 本地冒险在重开或回到前台后会继续处理其他分支的待办；到期租约交由原有执行者接管，不重掷、不重复结算，也不自动重放结果未知的模型请求。
- 本地回合用同一份已校验状态显示新局面和已提交结果；索引在结果显示后处理，减少出结果时的存储竞争。
- 导出存档统一使用无损紧凑 JSON；若仍超过原导入上限，明确提示且不生成无法读回的文件，存档协议不变。

## [1.2.0] - 2026-12-15

- 可玩性重启候选：先进入「冒险」，随包原创世界、身份选择、分阶段可执行行动、离线结算与断点恢复。小说战役继续使用原有模型与预算策略。
- 修复本地开篇提前关路、否定/疑问句误提交、三项建议截断可行路线的问题。存档 save-10、迁移 101+102 与行动合同 3.0 不变。
- 版本号用于可重复测试，并不表示已经发版或通过真人试玩。

## [1.1.2] - 2026-11-03

### V1.1.1 最终收口（修复与打磨，无新子系统）

#### 修复

- **MiniMax 供应商 JSON 畸形修复**：MiniMax-M3.1-Flash 抽取响应确定性产生键名闭引号丢失与嵌套对象丢右括号两种畸形（HTTP 200 / finish=stop），导致解析失败重试循环。语法层白名单修复仅在严格解析失败后触发；修复后仍走严格逐字证据校验。含错位 evidenceQuotes 键恢复。
- **规划器批次覆盖上限**：分析批次 bounded by 已发布工件覆盖上限（12,000 码点），超大批次在付费抽取前被规划器拆分，不再出现 HTTP 200 → artifact 守卫拒绝 → 重派 → 循环。
- **弹性思考预留**：reasoning-only / length-exhausted 失败后重试预留量从实测思考用量 × REASONING_ONLY_RESERVE_MULTIPLIER 推导（内核按模型上下文钳制上限），解决 GLM 高档思考耗尽全部输出预算的重试循环。
- **getWorldSetup 5 读并行**：开局向导锚定投影的 5 个独立 canon 读合并为单次往返（C-03 挂载→建议 p95 优化）。

#### 测试

- 新增 `minimax-json-repair`（12 用例）、`final-closeout-security`（2 用例）、`convergence-l1l2-routing-matrix`（6 用例）、`analysis-planner-v2` 更新 3 处、`reasoning-feedback` 新增 1 用例。
- 全量 1435/1435。

#### 安全

- 无新增安全变更；新增 QA 代理 scoped hard-cap 拒绝泄漏审计与 pre-dispatch 拒绝持久化审计测试。

## [1.1.1] - 2026-10-29

### Narrator 期限与本地降级（W4c，D4 批准实施；修复与打磨，无新子系统）

#### 新增

- **Narrator 硬期限与本地模板降级（T-B 档合同落地）**：45 秒硬期限只在请求仍排队时取消并降级（已派出绝不自动降级）；确定性失败（供应商拒绝/派出前拒绝/不可修复响应/本地 wire 门）降级为本地模板叙事并正常提交回合——文本只含冻结合同事实（档位+公开结果+骰点），带诚实「（本地叙事）」标记。慢速中途断连仍走原 unknown 确认流，永不自动重发。
- **Narrator 专属 2 秒快速失败窗**：设备实测 RN fetch 的离线拒连无错误码（保守记 unknown），亚秒级传输失败不可能完成任何服务端往返，视为未建立连接——离线游玩不再进入 unknown 死路；账本仍如实记录 outcome_unknown（可审计）。

#### 变更

- phase8 A09 合同更新：wire 超限的修复请求现在零派发并降级，而非使整回合失败（派发数不变式保持）。

#### 工程

- 核心测试 1405→**1415**（模板快照 4、端到端降级 5，含黄金分类矩阵与"不确定派发不降级"反例）；`tools/convergence-real-journey.cjs` host 侧真实旅程驱动；C-17 真实模型证据与 C-18 试玩指引入库（[docs/reviews/convergence/](docs/reviews/convergence/)）。

- 升级版本至 **V1.1.1**（versionCode **1010100**）。经 Draft PR #19 快进合入 main；发版 tag `v1.1.1`。

## [1.1.0] - 2026-10-27

### 启动流程收束：本地优先开局（新能力，协议不变）

存档 `shineword-save-10`、SQLite 基线 101+102 与 ActionContract 协议**均不变**；本版本把 LLM 从启动关键路径与低价值回合路径移出（依据 [启动收束方案](docs/Shine-TRPG_STARTUP_CONVERGENCE_PLAN.md)，证据见 [docs/reviews/convergence/](docs/reviews/convergence/)）。

#### 新增

- **本地基线开局（默认路径）**：点"开始故事"本地编译战役计划→同一套校验器（计划/因果/结局/完成路线）→原子采用→直达游玩页，**零 LLM 请求**；实测（ShineQA 模拟器 API 37）点击到可行动 p95≈1.9s（原 LLM 路径均值 97.9s 且需二次确认）。基线方法全部带显式 L1 策略（固定档位+显式空证据集），采用后即本地可结算；provisional 后继阶段由既有后台阶段预备补全。"AI 定制主线（较慢）"保留为向导显式入口，行为不变。
- **向导去 LLM 化**：开局目标建议改为本地模板生成（实测中位 78ms、挂载/改锚点零请求）；`opening_goal` 仅在显式点击"AI 换一批"时发出（沿用原治理：账本/缓存/在位检查，失败静默保留本地建议）。
- **LLM 使用策略表（policy as code）**：全部 14 种请求种类登记档位/UI 阻塞许可/本地回退（`usagePolicy`），后台档禁止阻塞 UI；普查测试解析 `LlmRequestKind` 联合类型，新增未登记种类即门禁失败。
- **StartupTrace 仪器**：进程内环形缓冲（容量 128、字段白名单标量，无 Key/正文/玩家输入）+ 设备单行 JSON 输出；覆盖冷启动、向导、开局计划、回合 Planner/Narrator 全事件点。
- **自由输入本地路由**：高置信匹配（首步原文/唯一标题包含/唯一 ≥4 字特征片段）命中即走本地 L1；歧义与改写一律仍走 Planner（黄金样本零误绑）。

#### 变更

- **新创作门槛**：observe/talk/interact/move 无骰动作在证据白名单为空或仅一项时禁止 `planner_required`（解析层拒绝；skill_check 保留模型档位选择）；存档产物不受影响、不补默认值。
- **冷启动拆分**：FTS5 探测与风格分析恢复延后到首屏之后（`deferredRecovery`；unknown 请求恢复**保留在关键路径**）；实测 boot_end p95 2083→1118ms（模拟器）。
- 向导 `getWorldSetup` 改用只读 stub 会话，不再每次改锚点构建真实 provider；MiniMax 预设 wire id 更正为 `MiniMax-M3.1-Flash`（供应商已移除 `-Preview` 后缀，经 `/models` 验证）。

#### 工程

- 核心测试 1377→**1405**（新增收束 28 项：本地基线 7、自由输入匹配 7、普查 4、本地目标 6、trace 4）；`compileAndValidateCandidate` 从 LLM 作业闭包提取为模型来源无关的公共管线（零行为变化重构）。
- 文档收束：`docs/INDEX.md`（现行/历史分级）、README 顶部当前施工入口、progress 里程碑状态表；方案文档登记为唯一执行入口。

#### 未闭合（登记于 [验收矩阵](docs/reviews/convergence/ACCEPTANCE_MATRIX.md)）

- W4C Narrator 降级 RFC 待批准（批准后解锁离线回合）；真实模型完整旅程（C-17）与外部试玩（C-18）待安排；设备证据均为模拟器，真机未验。

- 升级版本至 **V1.1.0**（versionCode **1010000**）。本轮经 Draft PR #18 快进合入 main；发版 tag `v1.1.0`。

## [1.0.0] - 2026-10-06

### 第九阶段：战役主线规划与持续后果（不兼容变更）

**不兼容**：ActionContract 协议 3.0、存档 `shineword-save-10`、SQLite 开发基线 101（旧 100 库显式拒绝、API 配置与密钥保留）、规则核心 `shineword-core@0.4.0`、回合材料 `turn-material-2`。旧项目保留只读，需新建项目/战役。

#### 新增

- **战役意图与提案**：开局填写"这次想做什么"，真实模型生成战役提案（核心目标/故事基调/冒险引子/第一个问题）；本地硬门禁（双路线、四档结果、引用闭包、GM 秘密不泄漏）校验后才可开始；提案采用与战役创建同事务原子完成，重复点击幂等（A01/A07/A09）。
- **战役三层模型**：CampaignIntent（玩家意图）/ CampaignPlan（不可变未来规划修订链）/ CampaignRuntime（分支快照内的进度唯一权威），进度只能由 CampaignProgressReducer 从已提交事件与条件求值得出，模型不能宣判成功（A16/A17）。
- **稳定方法绑定与自由输入**：点选路径提交稳定 `candidateRef`；自由输入由 Planner 回显候选引用，同义表达绑定同一办法与四档结果模板（`outcomeSetHash` 投骰前冻结）（A11/A13/A14）。
- **四档后果与延迟后果**：重要方法按完全成功/成功/失败/严重失败编译真实后果（局面迁移/知识/关系/后果安排），延迟后果按条件在后续回合触发并落事件（A10/A19，真实内容覆盖见 REAL_JOURNEYS 注记）。
- **主线重规划**：本地触发矩阵（主目标失败/关键人物命运/提前解决/换目标）→ 单飞合并后台任务 → 稳定边界 CAS 采用（管理提交 + `campaign_plan_adopted` 事件）；`changeCampaignGoal` 提供玩家目标调整入口（A18/A20/A21，真实 GLM 候选往返见 REAL_JOURNEYS FAIL 记录）。
- **分支隔离与存档**：fork 重绑 runtime、父分支候选不泄漏；save-10 携带意图/计划修订/工件/runtime/后果，导入原样恢复不重新生成（A31/A32）。
- **UI**：开局两段式（真实生成阶段指示 + 提案卡 + 开始冒险/重新生成/修改意图）；游玩页战役主线卡（当前目标/最近进展/展开已完成阶段与待回应后果）；`getCampaignProgress`/`changeCampaignGoal` 会话入口（A35 设备走查见 FINAL_REPORT）。

#### 修复（真实测试发现的缺陷）

- 世界包发布：NPC 模板悬空战利品引用、阻断型 constraint 现按"丢弃/降级 + 审查问题"处理，不再阻断整包发布（真实小说导入复现）。
- 开局即成立的结局条件在采用期被拒绝（真实 GLM J1 复现："提案的结局在开局状态即成立"）。
- campaign_plan 模型输出漂移的本地容错（字段别名/outcomes 数组/自造状态值/散文引用等 9 类，全部先离线 100% 重解析再消耗真实请求）。

#### 工程与协议

- requestKind `campaign_plan`（生成+一次修复共享 2 次物理上限，P2 调度、独立账本、结果未知不自动重发）；冻结规划材料存入 frozen roots（损坏零发送）。
- 测试 951 项全绿（P8 基线 922 → 新增 29：phase9-domain 13 / sqlite 6 / planning 3 / turns 3 / replan 4）。

## [0.9.1] - 2026-10-05

窄屏真机修复（PATCH，无新能力）：360dp 级真机「我的 → 玩家头像」选择卡溢出导致「赛博科幻」页签与每行第 5 个头像不可选，改为横向滚动视口；模拟器双密度（480/420dpi）验证无回归。

### Fixed — 真机窄屏头像选择卡溢出（2026-10-05）

- **问题**：360dp 级真机上「我的 → 玩家头像」卡片内容溢出：四题材 SegmentedControl 总本征宽约 324dp、男女头像行 5×64dp+间隙约 336dp，均超过卡片内容区约 304dp，右侧「赛博科幻」页签与每行第 5 个头像被裁出屏幕无法点选（411dp 模拟器恰好装得下，故仅真机复现）。
- **修复**：`SegmentedControl` 新增 `scrollable` 选项——横向 ScrollView 视口替代裁剪，内容装得下时布局与非滚动版一致；头像题材页签与男女头像行启用横向滑动（56dp 瓦片直径按 UI 计划 §6.1 保持不变，不缩尺寸改滚动；行内仍用 space-between，装得下时照旧两端铺满）。ScrollView 文本测量在滚动内容容器里会按本征宽收窄约 1px 导致中文末字被省略号截断，故滚动视口内保留与静态版完全一致的普通 View 行结构（`styles.row`），标签渲染与旧版逐字一致。
- **验证**：typecheck 0 错；模拟器以 `wm density 480` 复现真机 360dp 宽度——页签与头像行均可滑至最右、「赛博科幻」完整可见可选、第 5 个头像可选中（✓ 角标不裁剪）、页签切换与选中态传导正常；420dpi 默认密度下宽屏布局与 0.9.0 验收截图对齐（页签完整、行铺满、无回归）。

## [0.9.0] - 2026-10-05

第九阶段：玩家头像系统（MINOR，新能力）。App 级玩家视觉身份——预设头像库 + 「我的」页选择卡 + 游玩页右上角常驻展示；不触碰核心引擎、主题令牌、存档与 LLM 链路（`npm run verify:core` 922 项全绿）。

### Added — 玩家头像系统（2026-10-05）

- **40 预设头像库**：四题材 × 男女 × 5 职业（东方武侠 侠客/弓手/谋士/刺客/雅士；欧洲奇幻 骑士/游侠/法师/盗贼/牧师；日系二次元 武士/游侠/法师/忍者/神官；赛博科幻 佣兵/技师/骇客/浪人/医师）。素材由 `tools/avatars/split_avatar_sheets.py`（Pillow 一次性脚本，1983×793 四张合图 5×2 裁切、每边内缩 8px、LANCZOS 320×320、WebP q88）产出 `mobile/src/assets/avatars/*.webp` 共 40 个 ≈1.24 MB；APK 体积增量 +1.27 MB（101,916,493 → 103,248,137 字节，SHA-256 `ef97c074…2631d29a`）。
- **注册表与状态**：`avatarRegistry.ts`（`AvatarPreset` + 40 条字面量 require + `findAvatar` 防御查找）、`AvatarContext.tsx`（逐行沿用 ThemeContext 成熟模式：AsyncStorage 键 `shineword.ui.avatar.v1`、hydration + `hydratedRef` 防回写、读失败/非法值归一化「未设置」、fire-and-forget 持久化、Provider 外回退默认不抛错）。
- **选择卡**（「我的」页，`AvatarCard`）：四题材 SegmentedControl 页签（序 = THEME_ORDER，初始 = 当前皮肤题材，不随换肤联动）+ 男女各 5 个 56dp 圆形瓦片（radio 语义、`avatar-option-{id}` testID、label 缀「（当前）」）+ 选中态主题描边加粗 + 右下角 ✓ 角标（双通道非颜色单一指示）+「不使用头像（默认字牌）」回退行；页首副标题加「头像」。
- **游玩页常驻头像**（`PlayHeader`）：世界时钟与「☰ 信息」之间 32dp 圆形头像（容器描边随当前皮肤 `accent.primary`、`testID="play-avatar"`、a11y「玩家头像：{label}」）；未设置时不渲染，布局与改造前一致；头像为 App 级身份，进入世界 ThemeScope 换肤时本体不变、容器描边随世界皮肤。
- 4 套皮肤全覆盖走查 + 8 项模拟器手检（默认未设置/持久化/四皮切换/世界覆盖/清除回退/非法值归一化/逐屏回归/radio 语义 dump）全部通过；证据见 [验收报告](docs/reviews/AVATAR_SYSTEM_BUILD_REVIEW.md)。
- **发版（独立复验收后）**：门禁重跑全绿（typecheck 0 错、verify:core 922/922、verify:version OK）+ 模拟器端到端活体抽检（选择器改选 scifi-f-3 即时传导至游玩页 `play-avatar`）+ 代码复核零缺陷后，构建签名 release：`dist/apk/release/ShineWord-V0.9.0-release.apk`（49,723,358 字节，较 0.8.1 release +1.27 MB；SHA-256 `d28775ad…86235f`；证书指纹与 0.8.x 一致 `017b3fbe…dc2a0a`，v2 签名单签名者）。证据见验收报告 §8。

## [0.8.1] - 2026-10-05

第八阶段（0.8.0）之后的加固与复验收尾：无新能力，仅身份/存档/规则/数据库基线的可靠性硬化与验收补齐（PATCH）。

### Hardened — 第八阶段重验收与引擎加固（2026-10-05）

- **跨端身份指纹**：请求预算/缓存身份指纹由 FNV-1a 32 位改为可移植 SHA-256（`src/domain/identity/sha256.ts`），Node 与 React Native 同源计算、消除 32 位碰撞；规则配置哈希同样跨端可复现（世界 ID 重绑定不变、参数变化即变）。
- **稳定存档门禁**：导出稳定存档前强制校验分支归属、无未完成冻结回合、无 `prepared`/`sent`/未批准的 `outcome_unknown` 物理请求、无 `running`/`outcome_unknown` 的记忆后处理；移除静默 try/catch 兜底，宁可诚实拒绝也不导出不稳定存档。导入时按 `storyMemoryChain` 校验记忆检查点与补丁链（证据版本、连续区间、指纹一致）。
- **世界规则配置硬化**：`runtimeRules` 统一预设工厂（fantasy/suspense/daily）接入全部生产链路；伪造配置哈希显式拒绝（`configuration_hash_mismatch`）、模块参数须为安全整数、`untrainedPolicy` 收敛为 `forbid`、约束条件引用类型化校验；能力表驱动的行动/效果门——禁用模块即拒绝对应行动、模型自造的效果与越界约束。
- **数据库基线**：迁移链合并为单一当前基线（version 100），新空库一次装全；旧库或不完整库显式拒绝且**绝不静默修复或替换**，同时容忍 Android 系统表 `android_metadata`；移动端新增“创建新的开发数据库”入口（改用新数据库文件，旧数据、API 配置与系统 Keychain 均保留）。
- **移动端记忆状态诚实呈现**：游戏信息面板新增故事记忆状态横幅（已覆盖 X/Y、正在整理、待整理、结果未知已停止自动重发且可能已计费），未知结果提供带计费告知的显式“恢复”入口。
- 核心回归 **916 项全绿**（新增 `tests/phase8-reacceptance.test.cjs`；`894 → 916`）；真实 GLM 三组合旅程复测（fantasy/suspense/daily 各 24 回合）恢复完成。

### Verified — 第八阶段收尾轮补齐 5 项 NOT RUN（2026-10-05 Round 2）

- **A05 对抗泄漏样本**：新增 `tests/phase8-closeout-round2.test.cjs`——权限投影拒绝 GM 秘密/隐藏别名/原著未来并剥离公开场景内嵌私有引用；生产 Planner/Narrator wire 与冻结玩家投影逐字段复核无泄漏。
- **A09 组合超窗**：Narrator + Prepared packet 超窗时可选载荷从同一冻结池裁撤、实际派发 wire 不超声明窗口；叠加 repair 仍不可行则 `final_wire_exceeded` 零发送。
- **A11 冻结后不漂移**：冻结后记忆/设置变化不改冻结根 hash，不同材料覆盖被拒、同材料幂等。
- **A30 确定性重放**：相同绑定/状态/行动/roll 的合同、Prepared 归约与事件流逐字节相同，结果仅提交一次。
- **A36 设备端故障后横幅**：emulator-5554（API 37）实机走查，游戏信息面板显示“1 项请求结果未知，已停止自动重发；可能已计费”横幅与计费告知的“恢复”入口；UI↔设备库对照。
- 核心回归 **922 项全绿**（`916 → 922`，新增 6）；验收矩阵 **PASS 36 / NOT RUN 0 / FAIL 0**（真机与 2 项产品决策项仍为开放项）。

### Fixed — 发版打包脚本健壮性（2026-10-05）

- `mobile/scripts/build-apk.js` 的 `runAndroidTool` 由“管道捕获子进程输出（`spawnSync(..., { encoding })`）”改为“临时文件描述符捕获”：部分加固的 Windows 主机拒绝带管道的子进程（`spawnSync ... EBUSY`），导致 Gradle 成功后脚本在 aapt 后置校验处 `exit 1`、APK 未落到 `dist/`。改用 fd 后 Debug/Release 打包在同机稳定通过；校验工具与判定标准不变（aapt 包名/版本、JS bundle 存在、apksigner 单签名者 + v2 + 期望证书指纹、zipalign 对齐）。

## [0.8.0] - 2026-10-05

第八阶段（Shine-TRPG P8）：通用规则核心 + 可组合机制模块 + 世界规则配置，回合上下文与长期记忆完整闭环。单一当前协议（开发期舍弃旧版兼容）。

- 协议基线（`shineword-core@0.3.0`、ActionContract 2.0 + RuleBinding、`turn-material-1`、`world-rule-config-1`、`mechanism-manifest-1`、save-9、story-memory 观察协议、迁移 33）：旧输入逐版本明确拒绝，无转换器、无双轨运行时。
- 类型化回合材料与判别式记忆资格：未知材料一律诊断、未来/异支/脏检查点拒绝、Pending Bridge 逐提交覆盖连续性；删除 `【标签】` 静默丢弃与 `clean+≤8` 旧门禁。
- 弹性预算收紧：删除 legacy 全量上下文回退；能力未知/mandatory 超窗/信封不可行/最终 wire 超限全部零发送；whole-item 跳过回收不饿死；记忆逐实体 compact 投影。
- 持久化冻结（frozen-turn-materials-1）：冻结根先于任何发送落库、规范化内容 SHA-256、损坏显式失败保留信封、恢复按 turnId 复用冻结材料。
- 唯一提交边界：叙述采纳与 `turn-postprocess-handoff-1` outbox 同事务，outbox 失败整笔回滚；分支串行协调器（租约+fencing token 条件写入）；本地 episodic 索引与 LLM 记忆维护解耦。
- 长期记忆观察协议：批次证据表、确定性 known-change 门（关键变化缺失不得 clean）、accepted-only 派生、实体时间从证据推导、CAS 原子批次应用、fork 仅重放 applied 补丁。
- 机制注册表与能力闭包：8 个首期模块、有界参数 schema、类型化约束目标（纯文本阻止拒绝发布）、不可执行 effect 发布期拒绝；新增可选 `pressure_track` 模块。
- save-9：唯一存档协议，携带 Story Memory 与覆盖区间，导入零 LLM；新空库基线安装，旧开发库检测后拒绝并提示开发重置（API 配置与安全密钥链不受影响）。
- 真实 GLM 三组合旅程（悬疑/奇幻/日常各 ≥22 提交、≥3 个有效记忆批次）与 100/300/1000 累积旅程验证。
- 205 轮设备长程实测（完整 TXT 导入 + 完整构建）修复：同源 TXT 再导入的诚实提示与项目归属（原先谎报新建项目）；后台协调器过期租约的 running handoff 可被安全重领（原先 worker 中断后记忆整理永久卡死）；UWP 外请求账本与 FK 完整性全程零违规。

## [0.7.0] - 2026-10-04

第七阶段（Shine-TRPG P7）：三宝书可玩局面、原著命运改写与回合结算后的路径引导。

- 新增 `situation` 内容类型（world-package-4）：局面定义、办法模板、条件白名单与受限结果，Mapper 协议 v2 提案 + 本地强校验；快速/渐进开局自带本地开局局面。
- 战役因果状态（SQLite 迁移 32：`branch_situations`/`branch_decision_guidance`）：局面状态机、承诺、参考事件抑制与因果进度；原著 canon 与分支事实分离，救下的人物不会被原著未来覆盖。
- Prepared 回合管线：骰点后一次性本地归约（含局面运行时），同一 Narrator 请求输出正文与路径；正文与引导独立校验降级，普通回合仍为 Planner+Narrator 两次业务调用。
- 决策点引导（turn-guidance-1）：安全局势包、本地资格候选（available/needs_preparation）、秘密过滤、附属引导请求 narrator_guidance（P1）。
- 移动端：引导路径卡（这次变化/眼下局势/下一步）、过期校验提交、需准备路径填入输入框、NPC 边界本地引导；候选数量政策收口核心投影。
- 存档协议 shineword-save-8：局面状态与决策点引导随完整快照往返；save-7 旧档照常导入。

## [0.6.0] - 2026-10-03

### Added — 渐进小段建设与独立叙述风格

- 单次精准抽取与本地证据规则编译的开局策略；保留人物、地点、事件、行动与引用闭包，不降低事实/冲突门禁。按依赖规划小段、合并多分支需求、有界近期缓冲及显式全书整理窗口。
- 原文来源身份/规范化 hash/源内码点合同，schema 29～31 的兼容迁移；持久中文索引、动态别名与玩家权限分离。兼容抽取与检查点复用，变化集映射只取必要的已认证旧证据。
- 不可变世界级成果与分支采用清单，stateVersion/manifest/interaction/fencing 事务门禁；已采用新段的知识确认、下一玩家动作 NPC 载入及存档往返。
- 同一请求队列、预算与物理账本的 P0～P3 优先级，交互并发/RPM/TPM 保留、429 Retry-After 与 outcome_unknown 防重发；沿用 Android 前台服务、通知、暂停、锁屏和单执行者租约。
- 跟随原著/预设/自定义项目风格，异步一次分析、用户覆盖与本地降档编译、每回合可恢复快照；项目/等待/回合/存档生产接线。

### Fixed

- 冻结普通回合期间采用内容的竞态、旧交互 journal 迁移恢复、删除后的迟到结果、切 API 的 frozen intent 指纹及回退后的过期需求。
- 原文地点的闭合字段适配、内嵌条目引用更名、已完成旧身份引用闭包、历史 lore 不必要的重映射，以及长篇导入 hash 阶段的原生往返开销与进度显示。

### Validation

- 最终可执行核心回归 762 项通过；根/移动类型、版本一致性、Debug APK 与实际 CI 记录见第六阶段 TEST_RESULTS。所有协议/故障测试保留严格门禁。
- 用户授权 GLM 与小说的一次新本地项目 TTFP 52.046 秒，29 facts / 6 events；服务端缓存热、n=1，不能称稳定 90 秒或真机性能。第一后段真实发布/采用成功，第二后段因自设请求上限未完成；两次真实回合、原著风格独立分析成功，人工内容/风格评分与真机性能未验。详细边界见 FINAL_REPORT。
- 升级版本至 **V0.6.0**（versionCode **60000**）。本次通过 PR 交付，不自动合并、打 tag 或发布 Release。

## [0.5.0] - 2026-10-02

### Added — 多部书籍导入、开局目标推荐与游玩引导

- **项目多部书籍导入（schema 28）**：超长篇可拆成多部 TXT 分次导入同一项目——项目页新增「追加下一部书籍」，追加部登记为 `world_sources` 第 N 部（旧库升级自动回填第一部），世界侧章节/块以 `s{N}-` 前缀镜像、章节序号全局连续，抽取任务（job/fact 幂等键、证据引用、包溯源）跨部永不撞 ID；追加部按整源单 run 构建并入同一世界 canon，下一版世界包自然包含两部的实体/事实/事件。第一部保持原 ID 零迁移，旧项目数据不动。已知第一版限制：游玩侧查书范围仍限于开局部所属源；同一份 TXT 不能同时挂在两个项目。
- **开局目标 AI 推荐**：开局确认页基于世界包（开局锚点时刻、地点、原著人物）异步生成 2 个具体目标 chip，点按即填入，自定义输入框保留为第三选项；新增 `opening_goal` 请求类型（含输出需求与推理预留档位）走统一治理管线。失败静默降级为无推荐，绝不阻塞开局。
- **游玩新手引导卡**：游玩页首屏一次性展示「怎么玩这一局」（行动 → 结算 → 掌控三步），点「开始游玩」关闭（设备级一次性标记），首回合提交后也不再显示。

### Fixed — 键盘遮挡输入区（Android 15+ 强制 edge-to-edge）

- Android 15+（targetSdk 35+）系统强制 edge-to-edge，实测新 API 已无视 `windowOptOutEdgeToEdgeEnforcement` 主题属性，`adjustResize` 从未生效——键盘弹起时游玩输入区、开局向导与 API 配置表单全部被遮挡。修复：游玩输入区（ActionComposer）按 `keyboardDidShow` 实测键盘高度抬升，开局向导与配置页滚动容器包 `KeyboardAvoidingView`；主题保留 opt-out（在支持它的 API 35/36 设备上仍恢复原生 resize）。

### Validation

- 新增 `tests/multi-part-import.test.cjs`（schema 28 回填、`s2-` 前缀与全局章节序号、双源构建幂等、同源重注册不重镜像）与 `tests/opening-goal-suggestions.test.cjs`（JSON 解析、数量截断、三类失败静默降级）。全量 620 项测试通过，根/移动 typecheck 通过。
- 真机链路验证（本机模拟器 + GLM-TEST `glm-5.3-flash` + 《放开那个女巫》前 80 章切成两部各 40 章）：第一部导入构建至可玩 → 项目页追加第二部（两部 run 独立完成，DB 验证 ordinal 1+2、`s2-ch-0001` 前缀、章节序号 41+ 连续、零重复 ID）→ 开局向导出现两条 AI 推荐目标（调查向/结盟向，正确引用锚点地点与原著人物）→ 游玩页引导卡显示并可关闭 → 键盘弹起后输入区位于键盘上方且输入可见（dumpsys 实证 IME 顶边 2223 vs 输入框底 2052）。
- 本次升级至 `0.5.0` / `versionCode=50000`。

## [0.4.5] - 2026-10-01

### Fixed — 账户限流 429 风暴治理与内容审查批次自愈

- **全局自适应限流调度**：`GlobalRateScheduler` 新增 429 自适应治理——连续限流时施加指数惩罚地板（15s→30s→60s…封顶 180s），同时把请求放行间距翻倍拉大（2s 起、封顶 30s），避免「退避结束多个 worker 同时冲出又集体 429」；任何成功响应重置连击并按 60% 逐步放宽间距。此前 429 只靠单元级线性 5~30s 退避，测试账户下表现为 18 连败、进度 0/N 卡死。
- **Retry-After 接线**：provider 解析响应头 `Retry-After`（秒数或 HTTP 日期）写入请求指标，`RateScheduledProvider` 检测到 429 指标时连同该提示喂给调度器——原 `noteRetryAfter` 为零调用死代码，现已全链路生效；非 429 失败不影响调度节奏。
- **限流单元指数退避**：构建单元对 `rate_limit` 分类的重试从线性 5~30s 改为 15s→30s→60s→120s→240s（封顶）加抖动，兄弟 worker 不再同拍重试；其余可重试分类保持原线性阶梯。
- **构建默认并发 3→2**：`DEFAULT_WORKER_CONCURRENCY`、runConfig 冻结默认与两个模型预设（DeepSeek/GLM）统一下调，降低受限账户的瞬时请求压力；调度器间距在压力下会进一步串行化。
- **游玩回合纳入统一调度**：游戏回合此前走裸 provider（与构建互不感知、撞限流直接失败）；现与后台构建共用 per-endpoint 全局调度器实例（`mobile/src/llmScheduler.ts` 注册表），构建学到的退避节奏对游玩生效，反之亦然。
- **内容审查 4xx 批次自愈拆分**：识别服务商内容安全拦截（HTTP 400/4xx + 中英文「敏感/不安全/content filter」文案）为独立 `content_filter` 分类：多章批次立即对半拆分重试（干净的部分照常完成，被拦的子批继续拆小），拆至单章仍被拦才转人工审查；不再把确定性拒绝当可重试错误无限重试，也不触发排队尾部缩批。此前表现为「继续构建」点一次重试一次、每次都 400、整个 run 反复挂起。
- **审查后恢复被替换残留阻塞**：canon_conflict 审查处理完毕后的恢复 SQL 把拆批/重排产生的 `canceled` 历史单元当「未完成」，run 永远无法从 `needs_review` 回到执行；现仅以非 `completed/canceled` 单元为未完成判据。

### Validation

- 新增 `tests/rate-limit-governance.test.cjs` 七用例：惩罚地板指数增长与封顶、Retry-After 提示优先、acquire 阻塞与间距放行、间距连击翻倍/成功衰减、scheduled provider 的 429 接线与成功通知、非 429 失败不干扰调度、`parseRetryAfterMs` 秒数/HTTP 日期/垃圾输入。
- `build-downsize-recovery.test.cjs` 新增内容审查拆批用例（对半拆分、父批取消、无尾部缩批、覆盖完整）；`build-stop-resume`/`resident-build-p2` 三处对 replan 时序敏感的 mock 补全 chunk 形状并改锚定最终单元总数。全量 614 项测试通过，根/移动 typecheck 通过。
- 真机链路验证（本机模拟器 + GLM-TEST `glm-5.3-flash` + 完整《放开那个女巫》1504 章 / 7.18MB）：S1 抽取 13/13 批完成（单批约 80K 输入 token、1~4.5 分钟），其中一批触发智谱内容审查 400，自动对半拆分后干净通过；15 条事实冲突走审查链路逐条裁定；世界包 r1 发布（765 实体/623 事实/181 事件/5 规则映射）。开局（原创角色 Roland·绝境山脉锚点）后连续推进 11 个回合全部提交、11 条叙事生成，全程 HTTP 429 计数为零；账本 39 次成功请求、19 次失败全部为修复前断网窗口与内容审查确定性拒绝，无浪费重试。
- 本次升级至 `0.4.5` / `versionCode=40500`。

## [0.4.4] - 2026-10-01

### Fixed — 世界映射自动恢复、审查策略与真实构建进度

- 世界映射遇到 JSON 截断、仅思考无正文时，后台自动提高正文与同档思考预算，再拆小超限批次；持续故障按持久化退避策略续试，保留已完成成果。技术故障不进入人工内容审查，旧 `mapping_failed` 审查项自动退役。
- 映射检查点保存完整提案与实际输入哈希；续建会恢复并合并已完成提案，事实内容变化后不会复用旧结果。
- 构建卡统计“抽取批次 + 映射 + 审查校验 + 发布”，发布成功才到 100%；展示后台映射与恢复活动，保留最近完成的任务。存在内容审查项时可从构建卡直接进入审查页。
- 内容审查默认记住本世界中相同内容与严重度的处理策略；内容变化时重新审查，可关闭策略记忆。新增兼容迁移 schema 27。
- 保存多条具名 API 配置，切换时复用各自的模型、参数与 Keychain 密钥；旧单配置自动迁移。失败/暂停任务可明确选择“用当前 API 继续”，正在运行的配置保持冻结。
- 升级版本至 **V0.4.4**（versionCode **40400**）。

## [0.4.3] - 2026-10-01

### Fixed — 构建阶段 0/N 永不推进（超时/4xx 原样重试死循环）

- **超时即降规模**：300 秒级模型请求超时不再按原批次大小无限重试——多块批次立即事务性对半拆分，并把仍未领取的排队批次按比例阶梯降档（12%→6%→…），直到收敛到服务商能在传输上限内答完的规模；此前只要某批稳定超过 300 秒，就会 0/N 原地打转（用户实测《放开那个女巫》0/9 批卡死即此根因）。
- **上下文超限 4xx 同样拆分**：HTTP 400/413 携带「上下文/输入超长」语义（中英文错误文案识别）时走同一条拆分-降档路径，不再把确定性失败当可重试错误。
- **持续 4xx 转入审查**：同一单元连续三次遭 4xx 拒绝（非鉴权/限流）时转入 `needs_review` 停止烧钱，等待人工处理，而不是无限退避重试。
- **服务商错误原文可见**：HTTP 错误响应体中的错误文本经脱敏（密钥/Bearer/sk- 前缀）与 300 字截断后随请求指标持久化，失败明细从「HTTP 400，unknown」升级为带服务商真实原因的说明。
- **审查后恢复通道补全**：点「继续构建」时，因 network/unknown/input_too_large/config 停入 `needs_review` 的单元重新入队执行（`outcome_unknown` 仍由请求账本门控，canon_conflict 仍走审查门）。
- **修复渐进构建触发器从未接线**：游玩回合间的阶段触发此前只传 `worldId`（无锚点、无依赖），S2/S3 在正式游玩中永远不会入队。现在从「开局锁定事件的来源章节 ∪ 玩家当前场景地点的证据跨度」推导叙事锚点（furthest-wins，`deriveNarrativeAnchorCp`）：后期开局或深入后段地理会按设计触发下一阶段预构建，停留在书首不会误扫全书；长期停留仍不自动推进（时间/回合数不是触发器）。

### Validation

- 新增 `tests/build-downsize-recovery.test.cjs`：超时拆分、超限 400 拆分、providerErrorText 脱敏截断三用例；适配 `closeout-c3` G0 指标存活用例至新拆分语义；新增叙事锚点推导用例（开局章节+当前地点、furthest-wins、降级路径）。全量 592 项测试通过，typecheck 通过。
- 真机链路验证（本机模拟器 + GLM-5.3-Flash 真实端点 + 完整《白篱梦》300 章/1.07M 字）：S1 抽取 3/3 批完成（单批约 91 秒，33.6k 输入/5.0k 输出 token）、映射 3/3、审查 6 条证据冲突逐条裁定后「继续构建」成功发布，项目达到「可游玩」，开局流程引用真实原著正典（序1·蒋后被杀 / 定安伯府）并创建战役。
- 真实游玩续测（同一环境，7 个已提交回合）：中文建议 chip 与自由文本行动均走通「意图 → 本地 3d6 检定（难度 4，掷骰卡片可见）→ GLM 叙事」闭环，世界时间由子时五刻推进至丑时一刻（含短休 +30 分钟）；叙事连续引用已发现线索（碎玉佩/三日之约）并随行动推进剧情；短休、SAF 导出存档（文件落 Downloads）、游戏信息面板与角色卡（气血/体力/防御/状态）均验证可用；全过程中无 JS 异常，阶段触发接线按新锚点逻辑运行且书首开局正确地不预构建 S2。战斗遭遇路径因当前开局锚点场景无驻场演员而未覆盖（内容属性，非缺陷）。
- 本次升级至 `0.4.3` / `versionCode=40300`。

## [0.4.2] - 2026-10-01

### Fixed — Android 真实游玩与恢复

- 独立 Debug APK 内置 JavaScript，安装后可在没有 Metro 的环境冷启动。
- 配置保存先确认系统 Keychain 密钥，再发布普通配置；缺少密钥或安全存储失败不会留下假成功配置。
- 世界构建冲突按原著证据展示并裁定，保留审查记录；冲突全部处理后可继续发布已完成阶段，阶段完成提示不再表示整本精编完成。
- 当前世界时间进入必需上下文与叙事约束，修正中国时辰刻数；新故事跟随阅读末尾，读旧故事时保持位置。
- 强停后恢复原始行动、冻结合同和既有骰点；云端结果未知时提供明确说明与当前回合的确认重试入口，不自动重发、不重掷。
- 存档导入保留战役名称，旧存档可从世界名与人物卡恢复名称；导出及分支回执移到菜单可见处。
- 返回战役、退出游戏菜单及开局补齐资料返回书库时退回已有页面，避免导航栈重复保留旧游玩页。

### Validation

- 指定 GLM 与完整《白篱梦》在本机模拟器完成 16 个真实回合、2 次休息，覆盖原著/原创开局、三档推理、存档与世界包往返、断网、后台、两处强停恢复和重复点击；588 项核心回归通过。细节和范围见 [Android 验收报告](docs/reviews/android-qa-20261001/TEST_RESULTS.md)。
- 本次升级至 `0.4.2` / `versionCode=40200`；签名、安装与发版产物记录见 [V0.4.2 发版记录](docs/releases/V0.4.2.md)。
- 精编仅验第一阶段；实际战斗、招募、训练、真机性能及其他 Android 版本仍未覆盖，不把本次主路径验收扩大为全功能稳定保证。

### Fixed — 真机 P0 稳定性修复（fix/mobile-runtime-stability）

- **导入进度闭环（99% 卡死）**：流式 TXT 导入在 `activateSource` 之后新增显式的「原文解析完成：N 章 · M 块」事件，unified/full 两条路径在创建构建任务后发出「已创建 N 个构建组，等待模型处理」（phase 进入 extracting）。UI 不再停留在最后一次 reading 的「解析中 99%」；复用已导入源（同哈希重复导入）同样完整收尾。
- **后台 Runner 异常不再静默**：Headless `WorldBuildRunner` 外层 catch 改为分类持久化（`runner_execution_failed` / `keychain_unavailable` / `provider_config_error` / `network_error`，消息经 `sk-`/`Bearer` 脱敏）；仅当 run 仍假装 queued/running 时写入 `failed_retryable`，coordinator 已分类的状态（paused_user/needs_review/waiting_* 等）不被覆盖。旧版 run 无冻结配置且无可用凭据时落 `waiting_unlock(keychain_unavailable)`，可见、可恢复。
- **前台服务启动看门狗（execution-start confirmation）**：`startBuildWithWatchdog` 在 `startForegroundService` 成功后轮询本地 SQLite 执行证据（run 进入 running / 活跃 lease / heartbeat / unit running / attempt>0），窗口内无证据则前台 inline fallback；lease + fencing token 保证后台与 inline 恰好一个执行者（慢启动的后台执行者在窗口内出现则不重复执行）。
- **0/N 阶段可观察性**：任务卡派生计数实时来自 `world_build_units` 行状态——「抽取事实 2/69 组 · 正在处理 3 · 排队 61 · 待重试 3」，running 时显示「正在等待模型响应（第 N 次尝试）」与最近活动时钟；不虚构 ETA。
- **可恢复停止（stopped_user）**：用户可见「取消」重定义为「停止构建」——停止后续 claim、保留已完成组、保留待重试组、保留 run 与 SQLite 数据，可随时「继续构建」。迁移 24 表重建 `world_build_runs` 的 status CHECK（FK 安全的双表重建过程），同步 `BuildRunStatus` / store / `listResumableRuns` / `RUN_STATUS_LABEL` / coordinator / UI / 通知按钮（「取消」→「停止」）。
- **暂停状态机**：`pause_requested` / `cancel_requested` 进入任务卡视图，「暂停请求中 / 停止请求中」立即可见且可撤销；`requestRunControl('resume')` 现在同时清除 pause 与 cancel 标志（修复旧实现 resume 不清 cancel 导致恢复即被再次停止的缺陷）；coordinator 在所有 worker 退出后统一再清一次控制标志（并发 worker 的竞态残留）；`acquireLease` 将任意非终态 run 置回 `running`（修复 paused_user/failed_retryable 恢复执行时 UI 仍显示旧状态的僵尸执行者问题）。
- **待重试计数口径**：`units_failed` 保持为累计失败尝试次数（现暴露为 `failureAttempts`），UI 不再把它当作待重试组数；当前待重试改为对 unit 行的实时 COUNT（failed_retryable + waiting_network），恒满足 retryable ≤ total。69 组 / 176 次历史失败不再显示「176 待重试」，累计次数移入展开明细。
- **任务列表自动刷新**：存在动态任务（running/控制请求中/等待/可重试）时书库每 ~1.5s 轻量刷新任务视图（仅本地 SQLite，无任何 provider 请求），失焦或全部静态即停止。
- **模型配置「测试连接」**：Profile 表单新增按钮，用生产 OpenAI 兼容管线（同一 provider、同一 reasoning 档位与方言参数塑形、`/chat/completions`）发送极小完成请求；表单中未保存的 API Key 仅存内存，Key 为空时回落 Keychain；结果区分 成功/401/403/404/400（含 reasoning 参数不兼容）/429/5xx/超时/网络/非 JSON 响应/仅思考无正文，密钥绝不进入结果、存储或日志。
- **失败明细改进**：展开明细包含 runId、状态、完成/总组数、处理中/待重试/排队、累计失败尝试、最近错误码与消息、最近活动时间、最近 3 个失败 unit（unitId/attempt/errorCode）。
- 新增回归测试 37 项（import 进度闭环 / 连接探测分类与密钥不泄漏 / runner 失败持久化 / watchdog 决策 / pause-resume-stop 全链路含已完成 unit 不重做与 lease 防双执行 / 计数语义 / 轮询决策），全量 506 项通过。

## [0.4.1] - 2026-09-30

### Added — Reasoning & LLM Governance Closeout

- 设置页支持 Low / High / Max 三档思考强度，并显示 Planner 预算预览；自定义模型上下文窗口与最大输出能力可保持 Unknown 或由用户填写。
- 统一 Reasoning Policy 将冻结档位同时映射到 Provider 参数、Reasoning Reserve 与 wire 输出预算；Planner、Narrator、Story Memory、Summarizer、World Build 及渐进式开篇请求均复用预算与账本治理。
- Legacy `off` 在 Profile / Frozen Run 兼容边界迁移为 Low；新 Profile 和新 Run 只保存 Low / High / Max。Reasoning-only 有界恢复保持用户所选档位，不关闭 Thinking。
- World Extract 与 Group Extract 复用结构化输出管线，继续执行本地证据引文校验；渐进式开篇按 Max 预留收缩来源上下文，保留首幕证据范围并将请求写入 Ledger。
- 新增 reasoning usage 按 profile、档位、请求种类的可校准统计基础；usage 未知保持 Unknown，不按 0 处理。

- 升级版本至 `0.4.1` / `versionCode=40100`。

## [0.4.0] - 2026-09-30

### Added — LLM 上下文与长期记忆基础设施（M0–M6）与版本管理规范

- **统一请求预算内核**（M1）：模型能力来源五级治理（user_declared > provider_documented > provider_probe > derived > unknown），探测不再伪造 128K 上下文窗口；请求包络 `Hard = C − O − R − S`、Soft 80% / Burst 95%，推理预留按 Provider 方言（inside_completion / separate）只扣减一次；四阶段确定性弹性分配器（mandatory 保护、目标填充、burst 借用、mandatory 补齐），`planLlmRequest()` 统一冻结输出预算与分配轨迹；B01–B12 与 32K/64K/128K/200K/1M 五窗口测试矩阵全绿。
- **JSON 韧性层**（M2）：字符串/转义感知的平衡 JSON 提取、Markdown 围栏剥离、字符串外尾逗号修复、≤2 层双重编码解包、白名单字段/枚举别名（canonical 永不被覆盖）、截断与缺失分类（json_truncated / no_json_found）；权威校验器（assertValidActionContract 等）位置与强度不变，内部持久化 JSON 仍走严格解析。
- **物理请求账本**（M2）：迁移 19 `llm_request_attempts`，六态生命周期（prepared→sent→succeeded/failed/outcome_unknown/cancelled），App 强杀后冷启动自动标记 outcome_unknown 并**禁止自动重发**（防重复计费）；Planner / Narrator / Summarizer / Memory 全部入账，input/output/reasoning/cached 四列用量落库。
- **Story Memory V2**（M3，双轨）：人物叙事状态、关系、冲突、线索、伏笔、节拍；LLM 只产出 Patch（稳定 ID 与指纹链本地生成），确定性合并器 + 证据回指（每项必引本批 turnId）；Smart Cadence 触发（间隔 ≥8 或关系/任务/队伍/高重要信号），后台 return-first 维护**永不阻塞游玩**；历史缺版本时 fail-closed。迁移 20。
- **Episodic Recall V2**（M4）：完全本地召回（零 Embedding API、零每回合 LLM）——CJK 一/二/三元组 + 英文词元 + IDF 加权 + 实体加权（歧义别名不 boost 任何人）、混合 Top-K（60% 相关 / 20% 人物史 / 20% 近期）、whole-item 预算打包、按时间线渲染；30/100/300/1000 回合长程召回全过（1000 回合 4.7ms）。迁移 21。
- **弹性回合上下文**（M5）：六大 Board（authority/currentState/worldKnowledge/storyMemory/recentHistory/sourceEvidence）候选 → 内核预算 → 冻结 → 分节渲染；**Narrator 独立上下文与预算**（永不见三宝书/证据/行动协议）；Story Memory V2 读门（clean 且覆盖足够才替代旧摘要）；能力未知时显式 legacy 回退，坏配置不破玩。
- **真实 GLM 验证**（M6，GLM-5.3-Flash）：五门全过（Planner / Narrator / Memory Patch / JSON 围栏变体 / 账本用量），reasoning 与前缀缓存实测观察；《白篱梦》真实 10 回合闭环通过（开局 dossier 单请求零修复；v0-8 记忆检查点 clean；第 2 回合的玉簪之约在第 9 回合被正确召回）；《凡人修仙传》2469 章 1.5s 导入、54K-token 真实请求 3.8s、重复前缀 99.8% 缓存命中；Android（ShineQA AVD）安装/冷启/迁移 1–21/force-stop 恢复通过。详见 [docs/reviews/llm-memory/FINAL_REPORT.md](docs/reviews/llm-memory/FINAL_REPORT.md)。
- **版本管理规范**：参考 tavo-mini 建立[统一版本号与迭代规则](docs/VERSIONING.md)（语义化 + versionCode 编码公式 + 六处一致性 `npm run verify:version` 门禁）；构建前自动生成 `mobile/src/version.json`；App 内「关于」与书库/模型页展示**作者 ShineHe** 与当前版本。
- 顺带修复四个存量缺陷：fork 不复制回合历史行、开局 8K 上限与思维预留冲突、Memory Patch 协议「省略节」与验证器矛盾、Planner 上下文缺合法技能 ID 列表。
- 升级版本至 `0.4.0` / `versionCode=40000`（首个执行统一版本号规则与正式签名发版的版本）。
