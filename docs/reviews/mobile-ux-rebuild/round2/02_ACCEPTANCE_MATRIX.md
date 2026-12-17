# 第二轮验收矩阵（A–F）

每项严格按 **PASS / FAIL / BLOCKED / NOT RUN** 填报，并分列证据来源：
**产品实测**（隔离实例 `emulator-5556` 上最终包 `ShineWord-V1.3.1-debug.apk`，SHA-256 `8CA3C8AAD8763F798A3879384D97719366B61BCB83F70A1B6FEA850D8E3E9419` 的真实 UI 操作）、
**模拟 / 自动化**（主机回归测试、探针、规则推演）、**真实联网**（付费模型端点）、**真人体验**。

首轮原始矩阵与证据保留在 [../02_ACCEPTANCE_MATRIX.md](../02_ACCEPTANCE_MATRIX.md)、`../evidence/r3`、`../evidence/r2`；
凡沿用首轮证据的行都在「证据与说明」里注明。

## A · 产品标准

| # | 标准 | 结果 | 产品实测（设备） | 模拟 / 自动化 | 证据与说明 |
|---|---|---|---|---|---|
| A1 | 普通玩家无需技术说明即可开始游戏 | **PASS** | 冷启直达「冒险」书架，无登录、无配置、无教学遮罩 | 矩阵 12 格每格由 `am force-stop` 重开直入 | `evidence/matrix/*-first.png`、首轮 `r3/06-first-open.png` |
| A2 | 首次实质剧情决定不增加额外前置操作 | **PASS** | 选身份（1 击）→ 票口首个承诺（`move-pledge` 一按即执行） | 矩阵 12 格每格走「票口 → 首次承诺 → 票柜」 | `evidence/matrix/*-cabinet.png`、`final-build-redo.log`（`decisionTaps=8` 含 5 个承诺） |
| A3 | 标准路线强制遮罩 = 0，必要风险确认完整保留 | **PASS** | 最终包标准路线 8 次决策点按 / 3 次确认 / 0 强制遮罩 / 抵达结局 | `tests/mobile-ux-round2.test.cjs` 守住普通直做行一按执行与预览独立确认 | `evidence/device/final-build-redo-final.log`（`decisionTaps=8 confirmations=3 forcedDialogs=0 ended=True`）、`device/50`–`52`（最终包）；旧构建的 `final-build-redo.log` 保留未动 |
| A4 | 主界面优先服务剧情与玩家决策 | **PASS** | 票口只有两个回答 +「自己写」；手记 / 更多在页头；其余入口在「更多」与手记 | — | `evidence/matrix/*-first.png`（360×720@1.0 两答与自写在首屏） |
| A5 | 所有合法行动、原有功能与高级管理可达 | **PASS（所测范围）** | 账房主线「更多办法」「还缺什么」入口可见；「更多办法」展开后出现第 4 条行动（`device/35` 前的 `final-build-redo.log` 文本列出 4 行） | `node tests/helpers/traceTicket.cjs` 覆盖 457 终局（密核 17 / 公开 80 / 让票 180 / 独渡 180） | 渡工线、旧档续玩沿用首轮；未覆盖项见 [04_REMAINING_RISKS](04_REMAINING_RISKS.md) |
| A6 | 玩家始终能理解代价、结果和下一步 | **PASS** | 行动行写明代价；自写预览同屏「你的原话 / 将只做这一件 / 代价 / 改字会使预览失效」；结果后回到同一决策流 | U03 断言：确认前余额、回合、骰点不变 | `device/35`、`evidence/matrix/*-preview.png`、`01_BEFORE_AFTER.md` U03 行 |
| A7 | 普通返回、取消、切页不会意外执行 | **PASS** | 12 格：展开预览后按一次系统返回只收起，仍在故事页，余号不变；点候选只进预览、取消不扣号 | U02 / U03 / U06 共 7 项断言 | `evidence/matrix/matrix-extra.json`、`device/30`–`32`、`device/36`–`39` |
| A8 | 视觉品质达到成熟互动叙事手游标准 | **FAIL** | 结局画面两人、栈桥、日出、药箱位置与概念图一致；票口私印近景对得上 | — | 仍是代码原生矢量 `SceneArt.tsx`，扁平质感明显弱于手绘概念图；本轮未改造。见 [04_REMAINING_RISKS](04_REMAINING_RISKS.md) |
| A9 | 不产生存档损坏、重复请求、重掷、状态错乱或安全退化 | **PASS** | 设备上损坏配置走恢复确认、完好配置保留、新连接用新密钥槽（`evidence/b15/03-after-save-tap.png`、`04-after-recovery.png`，构建 F05E）；最终包 B15：正常回合强停重开逐字回放且 mock 0 新请求；挂起回合强停重开出现「有一回合尚未完成 / 上次云端生成结果未知」恢复条，30 s 内 mock 0 新请求 | `profile-store.test.cjs` 21 项（瞬时读取失败零写入、损坏保留完好、跨端点密钥隔离、部分写入失败恢复）；`verify:core` 1511/1511；save-10 / DB 基线 101 / ActionContract / 请求账本未改 | `evidence/b15/b15-mock.json`（`restart`/`hold`）、`mock-requests-redacted.jsonl`；真实联网中断注入见 B15 行（仅回环假服务）；`01_BEFORE_AFTER.md` U01 行 |
| A10 | 完成方案规定的工程与设备验收 | **FAIL** | 设备项见 B、C 组（B14/B15 最终包已实走） | 工程门禁 D 组 6 项全 PASS；E2 修后 PASS、E1 FAIL（p95 895–1848 ms） | 未闭合：E1 FAIL（见 03）、F1–F4 NOT RUN、B11 准备阶段 BLOCKED、A8 未达标、联网页叙事区被固定操作区挤压（见 04 风险） |

## B · 设备实走覆盖

| # | 场景 | 结果 | 证据与说明 |
|---|---|---|---|
| B01 | 首次打开游戏 | **PASS** | `evidence/matrix/*-first.png`（无红条，故事名 + 两难 + 两身份）；首轮 `r3/06-first-open.png` |
| B02 | 选择身份 | **PASS** | 矩阵 12 格均选「账房」入场；渡工沿用首轮 `r3/23-replay.png` |
| B03 | 完成第一项实质决定 | **PASS** | 矩阵 12 格：`move-pledge` 一按执行，进入票柜（余号 2 → 还可办 2 件） |
| B04 | 掷骰与失败补救 | **PASS（本轮沿用首轮失败路径）** | 本轮标准路线实走 `move-inspect` 预览 + 确认与骰式展开（`final-build-redo.log` `dice toggle … w=126 h=96`）；失败后补抄沿用首轮 `r3/16-roll2.png`–`18-remedy-result.png` |
| B05 | 自由输入与取消 | **PASS** | 12 格：点「自己写」弹键盘、输入 `abc`、点候选进入预览（不提交）、取消不扣号（`matrix-extra.json` 余号保持「还可办 2 件」）；`device/33`–`35` |
| B06 | 查看人物、物品、线索 | **PASS** | 手记五个页签 12/12 完整可见（`matrix/*-journal.png`，2.0 字号自动换行）；`device/53`、`54` |
| B07 | 完成全部五次决定 | **PASS** | `final-build-redo.log`：`decisionTaps=8 confirmations=3 forcedDialogs=0 ended=True`；`device/51-standard-ending.png` |
| B08 | 结局展示 | **PASS** | 结局标题、两条因果、「回看…的决定」「换成渡工再来」`device/51`、`device/52` |
| B09 | 回溯与创建分支 | **PASS（回溯本轮重走，分叉沿用首轮）** | 锚点打开「托她去印房递状」；「看完整记录」一次解除聚焦，逐屏清点得 `fork-at-1…5` 五条（`device/u05-full-list.json`、`device/u05-full-list.log`）；另开分支按钮在每条记录下（`device/54`），分叉提交沿用首轮 `r3/14-fork.png` |
| B10 | 退出后继续游戏 | **PASS** | 标准路线在强停重开后从 `harbor-continue` 续上；`device/53` 由「所有进度 → 回看结局」进入 |
| B11 | 小说导入 | **部分 PASS / 准备阶段 BLOCKED** | 设备：书库无模型门禁直接说明「把小说变成可以进入的世界 / 保存的模型配置读不出来 / 设置模型 / 导入世界包（不需要模型）/ 先玩离线故事」；「导入世界包」经 SAF 选择器导入合成世界包成功，页面提示「已导入世界包『Phase 9.5 synthetic QA world』r1。包内不含小说原文，已校验并创建独立项目。」（`evidence/b11/02-after-package.png`、`b11-device.json`）；存档导入成功打开联网战役（`b11-followup.json`）。准备阶段（抽取/映射/审查/发布）需要可用模型端点，记 **BLOCKED** |
| B12 | 无模型配置引导 | **PASS** | 本轮 `evidence/b11/01-library.png`：损坏配置时书库直接说明条件，提供「设置模型」「导入世界包」「先玩离线故事」，不误报空库 |
| B13 | 模型配置保存与返回 | **PASS** | 本轮设备：模型页填回环假服务，保存时出现损坏恢复确认（「保留完好配置并继续保存 / 先不保存」），确认后回「我的」显示「已保存 · round2-mock · local-mock-model」（`evidence/b15/03-after-save-tap.png`、`04-after-recovery.png`） |
| B14 | 开局向导 | **PASS（设备实走 · 本地快速开局；高级向导与 AI 定制未走）** | 最终包：书库 → `Phase 9.5 synthetic QA world` 项目卡「进入项目」→ 项目页「开始新的冒险」（`project-new-adventure`）→ 开局向导 1/2「身份与姓名」（从原创旅人开始，填名 `Aster`）→ 2/2「确认开局」（本地建议：地点 青石巷口；体魄 3 · 敏捷 1 · 洞察 3 · 学识 1 · 意志 1 · 交涉 1；技能 观察）→「开始故事」→ 生成本地基线战役「Phase 9.5 synthetic QA world · Aster」并进入联网式游戏页（含建议行「查看现场 / 逐项核实后处理 / 观察周围环境…」）。`evidence/b14/b14-opening.json`、`01-project.png`–`04-after-start.png`。注：进入后出现「后续主线规划结果未知，恢复前需要核对冻结材料和请求记录。」——因测试环境保存的回环假服务已关闭，后台后续主线准备把该次派发保守记为 `outcome_unknown`（未自动重放）；开局本身零请求。高级 4 步向导与 AI 定制主线（需可用规划端点）未走 |
| B15 | 联网剧情与异常恢复 | **PASS（设备实走 · 回环假服务，仅默认主题 360×720@1.0；其余分支/项目未走）** | **最终包**：模型页把已存回环配置从「端点不支持」改为「自动映射」（`b15-protocol.json`：预算预览正常、保存成功）；从「所有进度」打开导入的联网战役 `camp-mxr1nt01` / 分支 `camp-mxr1nt01-main`（标题「青石巷的威胁（导入）」）。**U04**：点「自己写」进入编辑态，键盘弹起时仅显示编辑块——输入框 456–556 px、提交键 692–790 px 完整位于键盘上方（`07-composer-keyboard.png`）；键盘收起草稿保留（`typedKept=true`，输入框 958–1058 px、提交键 1194–1292 px，`09-composer-keyboard-down.png`）。**真实回合**：提交 `surveycheckalleysurvey` → mock 收到 `planner`（turn-0001, 200）与 `narrator`（turn-0001, 200）各 1 次 → 页面显示「你的选择 / 行动结果 成功 / 耗时 10 分钟 / 3d6 取高 5 5 6 / 难度 4 · 余量 +2 / 故事 你检查了现场，找到一些可供继续调查的线索。」，编辑块收起并回到建议行（`10-after-turn.png`）。**强停重开**：首页显示「已保存至第 1 步」，重开该战役逐字回放同一回合，mock 仍为 2 条（`12-after-restart-open.png`）。**挂起恢复**：重启假服务并设 `PHASE95_HOLD_NARRATOR=1`，提交第 2 回合 → planner 200、narrator `held`（请求不返回）；15 s 时页面显示「正在结算… / 正在展开你的行动…」；force-stop 重开后显示「有一回合尚未完成 / 上次云端生成结果未知，可能已经计费。再发一次可能再次计费；原行动和已记录的骰点会保留。/ 稍后再说 / 确认再发一次」（`14-after-kill.png`）；mock 第 5 条记录是 `client_disconnected` 事件（强停断开），30 s 后仍无任何新请求（无自动重放）。证据：`evidence/b15/b15-mock.json`、`b15-mock.log`、`mock-requests-redacted.jsonl`、`07`–`14` 截图。未在设备上走：冲突/多目标、训练、物品、休息、预算授权、真实付费模型。已知版面缺口（叙事区被固定操作区挤压）见风险清单 |
| B16 | 不同主题与字体缩放 | **PASS（默认主题本轮 12 格；三主题沿用首轮）** | 默认「墨」12 格见 `02_SCREEN_MATRIX.md`；烛 / 漫 / 梭沿用首轮 `r2/06`、`r3/32`、`r3/33` |

## C · 屏幕与字号

12 格（360×640、360×720、390×844、412×915 dp × 1.0、1.3、2.0）在再封包 `F05E9D06…` 上逐格实走并测量（离线 HarborScreen 路径；之后唯一源码差量为联网 PlayActionArea/PlayScreen），结论 **PASS（限默认主题与所测路径）**：
键盘 12/12；自写候选只进预览 12/12；确认按钮 49–60.5 dp 完整可见 12/12；返回一次收起 12/12；手记页签 5/5 可见 12/12；最小完整热区 48 dp。
逐格数据与人工看图抽检见 [02_SCREEN_MATRIX](02_SCREEN_MATRIX.md)，原始数据 `evidence/matrix/matrix-extra.json` / `matrix-extra.md`。

首轮遗留缺口（真实 TalkBack、实体机、其余主题全路径、长标题、断网、后台、减少动画、低内存）未在本轮补齐，见 [04_REMAINING_RISKS](04_REMAINING_RISKS.md)。

补充（最终包 B15 实测）：联网页 360×720@1.0 编辑态下输入框与提交键在键盘弹起/收起时均完整在屏内（见 B15）；大字/短屏下编辑区随叙事滚动（组件级覆盖，未逐格设备实测）。

## D · 工程门禁（最终源码）

| # | 命令 | 结果 | 原始输出 |
|---|---|---|---|
| D1 | `npm run verify:core` | **PASS** 1511/1511，0 失败 0 跳过 | `evidence/verify-core.txt` |
| D2 | `npm run verify:version` | **PASS** `1.3.1 / 1030100` | `evidence/verify-version.txt` |
| D3 | `npm run typecheck --prefix mobile` | **PASS** 退出码 0 | `evidence/mobile-typecheck.txt` |
| D4 | `npm run apk:debug` | **PASS** `dist\apk\debug\ShineWord-V1.3.1-debug.apk`，110,619,755 字节，SHA-256 `8CA3C8AAD8763F798A3879384D97719366B61BCB83F70A1B6FEA850D8E3E9419` | `evidence/apk-build.txt` |
| D5 | `node tests/helpers/traceTicket.cjs` | **PASS** `terminal 457`（private 17 / public 80 / give 180 / alone 180） | `evidence/trace-ticket.txt` |
| D6 | 回归：`tests/profile-store.test.cjs`、`tests/mobile-ux-round2.test.cjs` | **PASS** 21/21、17/17（U04 断言已扩：写时只留编辑块、冲突态键盘收起操作列表、提交后回建议行） | 变异校验：去掉自写候选偏移修复 → 16 通过 1 失败；还原 → 17/17 |

## E · 稳定性与耗时

| # | 指标 | 目标 | 结果 | 说明 |
|---|---|---|---|---|
| E1 | 离线提交到结果可读 p95 | ≤ 800 ms | **FAIL** | 最终包四条件 p95：独占·冷 942 / 独占·暖 895 / 受压·冷 1848 / 受压·暖 1499 ms（合并 1399，n=142）；修前包 935 / 1091 / 3003 / 3362 ms（合并 2324）。两包同量级未达阈；受压下修后更快。环境为模拟器 swiftshader + Debug 包，实体机/Release 未测。详 [03_PERFORMANCE](03_PERFORMANCE.md) |
| E2 | 点击继续到可操作 p95 | ≤ 3 s | **PASS（修后四条件）** | 最终包四条件 p95：515 / 463 / 1053 / 628 ms（合并 768，n=136）；修前包 460 / 388 / 1510 / 3735 ms（受压·暖单条件超阈，合并 1219）。详 [03_PERFORMANCE](03_PERFORMANCE.md) |

## F · 真人试玩（W5）

| # | 指标 | 目标 | 结果 | 说明 |
|---|---|---|---|---|
| F1 | 冷启 60 秒内作第一次实质选择 | ≥ 6/8 | **NOT RUN** | 纸面 0/3、手机 0/8；模板 `round2/playtest/` 已写最终包 SHA-256，未采集、不代填 |
| F2 | 说清一项决定、舍弃与后来 | ≥ 6/8 | **NOT RUN** | 同上 |
| F3 | 冷启 720 秒内走到结局 | ≥ 6/8 | **NOT RUN** | 同上 |
| F4 | 结尾后 180 秒内改选并提交 | ≥ 4/8 | **NOT RUN** | 同上 |

## 真实联网

付费模型端点本轮**未调用**（任务书：未经授权不调用）。B15 的联网回合只打到本机回环假服务（`tests/helpers/phase95LocalMockServer.cjs`），它不访问外网、不打印 Authorization、只记请求种类与角色。
