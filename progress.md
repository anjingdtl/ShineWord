# ShineWord 项目进度

## 最新进展 · 手游交互 V2 第三轮修复、P9 定点收口与 V1.4.0 发版准备（2026-12-28）

[第三轮及 V1.4.0 补验结论](docs/reviews/mobile-ux-v2/r3/FINAL_ACCEPTANCE.md) · [终包设备记录](docs/reviews/mobile-ux-v2/r3/DEVICE_QA.md)。V1.3.2 冻结包（`87bdcd94…`）在 ShineQA 完成 48 格矩阵（1.0×/1.3× 各 16/16 免滚、风险确认键首屏 ≥48dp 48/48、2.0× 滚后自写 16/16）、D2 PASS 与 9 路径（8 PASS / 1 FAIL）后，针对 P9 两项实测缺陷（Android OkHttp 断连静默重试、恢复页 5 秒轮询清空授权勾选）及「先看办」/「手」两处截字完成定点修复并升版至 **V1.4.0（`versionCode 1040000`）**。V1.4.0 主机门禁全绿（核心 1,585/1,585、当前探针 13/13 / `--compare-r1` 14/14、`verify:version` 与 mobile typecheck 退出 0），Debug 包（`3df62a21…`）在 ShineQA 定点复验 P9 断连零重发、授权跨 7 秒恢复与两处 UI 截字 7/7 PASS，签名 Release 包（`bc85806e…`，58,981,013 B）已构建并通过 v2 签名与 `zipalign` 校验。物理真机、API 24 降级、完整 TalkBack、W5 真人试玩与付费长程仍未开展。

## 当前 · 手游交互 V2 近两轮独立验收（2026-12-24）

[独立验收报告](docs/reviews/mobile-ux-v2/INDEPENDENT_ACCEPTANCE_20261224.md)按[建设方案](docs/mobile-ux/V2_GAME_FEEL_PLAN.md)复核 `0b23a39` 和 `ef536f8`，回溯 `552a2b3`。**不通过，退回修复。** 五项工程门禁通过，核心 1,540/1,540。终包 `338b24b8…` 在 ShineQA 仍有预览误提交、大字战局遮挡、双卡截字、返回丢草稿和轮廓对比度问题。附带 TXT 登记复现同称谓人物错并。真机体验和 W5 未验。本轮只更新验收材料。

## 历史 · V1.3.1 第二轮独立复验与 R2-1～R2-4 收口修复（2026-12-17）

入口：[docs/reviews/mobile-ux-rebuild/10_INDEPENDENT_ACCEPTANCE_R2_20261217.md](docs/reviews/mobile-ux-rebuild/10_INDEPENDENT_ACCEPTANCE_R2_20261217.md)（精选脱敏证据：[evidence/independent-r2-20261217/](docs/reviews/mobile-ux-rebuild/evidence/independent-r2-20261217/)）。基于 `main@57743ca` 完成独立复验并直接修复复验中暴露的 4 项问题，历史 `round2/` 报告与证据保留未动。

- **最终 Debug 包**：`dist/apk/debug/ShineWord-V1.3.1-debug.apk`，`110,621,747` 字节，SHA-256 `5F12CAFE6B4D85E109876EBB9745C19D414AB17A5C79C930B333EFD72AB1DDD4`，V1.3.1 / versionCode 1030100（六处一致）。
- **本轮新增修复与实机复测（隔离 ShineQA）**：
  - **R2-1 凭据跨端点隔离**：编辑已有配置改换 `endpoint` 时分配全新 `keyRef` 并拒绝空密钥，避免旧端点密钥跨端点复用（`profileStore.ts`，实机与 `profile-edit.cjs` 均验证通过）。
  - **R2-2 错误隔离与书库入口**：`AllProgressScreen` / `LibraryScreen` / `CampaignsScreen` 改用页面局部错误并支持「知道了」关闭；缺世界存档报错改为中文指引；空书库报错不再隐藏导入入口，有项目时同步保留「导入世界包（不需要模型）」。
  - **R2-4 联网叙事区挤压**：`PlayScreen` 全尺寸下将进度卡与操作区纳入 `NarrativeFeed` 随叙事滚动，新回合落盘后定位至最新 `TurnCard` 顶部；360×720 @1.0 初始空态与第 1/2 回合结果卡片（502 px）均完整可读。
  - **R2-3 360×640 @2.0 键盘裁切**：键盘弹起时 `PlayHeader` / `StoryHeader` 收起第二行、计费说明置于输入框上方、`play-composer` 缩为 `minLines=1` 并在 IME 动画后二次对齐；360×720 @1.0 与 360×640 @2.0 实测输入框与提交键均完整位于键盘上方。
- **门禁**：`verify:core` **1514 / 1514** 通过（新增 3 条 R2-1/R2-2 回归 + 扩展 U04/R2-3/R2-4 断言）；`verify:version` OK；mobile typecheck 退出码 0；`traceTicket` 457；`git diff --check` 0。
- **仍阻断整体放行的既有项**：E1（模拟器 Debug 包 p95 895–1848 ms > 800 ms，真机/Release 未测）、A8（原生矢量美术未改造）、B11 小说准备阶段（BLOCKED，未调用付费模型）、F1–F4 真人试玩（NOT RUN，0/3 与 0/8），以及实体机、真实 TalkBack、声音/振感、其余三主题全路径等 NOT RUN 项。

## 历史：移动端第二轮交互收尾（round2，2026-12-17，基线 V1.3.1）

入口：[docs/reviews/mobile-ux-rebuild/round2/00_README.md](docs/reviews/mobile-ux-rebuild/round2/00_README.md)。基线 `main@95162be`（V1.3.0 独立验收 FAIL），本轮未提交、未推送，历史报告与证据保留。

- **最终包**：`dist/apk/debug/ShineWord-V1.3.1-debug.apk`，110,619,755 字节，SHA-256 `8CA3C8AAD8763F798A3879384D97719366B61BCB83F70A1B6FEA850D8E3E9419`，V1.3.1 / versionCode 1030100（六处一致）。
- **修复**：U01–U07 全部落地并补回归断言（`tests/profile-store.test.cjs` 21 项、`tests/mobile-ux-round2.test.cjs` 17 项，含自写候选偏移与联网编辑区两条设备延伸修复）。`verify:core` 1511/1511；`verify:version` OK；mobile typecheck 通过；`traceTicket` 终局 457；标准账房路线最终包复跑 `decisionTaps=8 confirmations=3 forcedDialogs=0 ended=True`（零新增强制遮罩）。
- **设备实走（隔离 emulator-5556，未卸载/未清数据）**：12 格矩阵（默认主题，键盘/自写预览/返回/五页签均 12/12）；U05 逐屏清点 `fork-at-1…5`；B14 种子世界本地快速开局（向导 2 步 → 本地基线战役）；B15 回环假服务联网回合（planner + narrator 各 1 次 200、骰式 3d6 取高 5/5/6 成功、10 分钟、故事入档；强停重开逐字回放且零新请求；挂起 narrator 强停后出现「有一回合尚未完成 / 上次云端生成结果未知」恢复条，30 s 内零新请求，无自动重放）；B13 损坏配置恢复确认。全程未调用付费模型。
- **性能**：E1/E2 修前修后各四条件采样完成（8/8 条件无失败，`notPlayable=0`，原始样本与 `summary.md` 在 `round2/evidence/perf/`）。**E2 修后 PASS**（p95 463–1053 ms，合并 768 ms）；**E1 修后 FAIL**（p95 895–1848 ms，合并 1399 ms；修前 935–3362 / 合并 2324 ms，环境为模拟器 swiftshader + Debug 包）。详 [round2/03_PERFORMANCE.md](docs/reviews/mobile-ux-rebuild/round2/03_PERFORMANCE.md)。
- **未闭合 / 阻断放行**：E1（见性能报告）、F1–F4 真人试玩 NOT RUN（模板未采集）、B11 小说导入准备阶段 BLOCKED、A8 美术品质 FAIL、联网 PlayScreen 在「异常/提示横幅 + 3–4 行建议」时叙事区被固定操作区挤压（版面缺口，见 `round2/04_REMAINING_RISKS.md`）。实体机、真实 TalkBack、声音/振感、其余三主题 12 格、其余故障注入仍 NOT RUN。

## 历史：V1.2.1 可玩性重启与长程修复（2026-12-15）

- 长档继续用 save-10；完整导出使用等价的紧凑 JSON，不生成超过原读入上限的文件。
- 离线冒险强停恢复共用原出件队列和到期租约；回合回读不二次加载同一计划。全量工程回归 1488 通过。SQLite 定点用例在结果不变时从 33 次读取降至 26 次；没有重测 Android 提交时延，不能据此认定已达到 800 ms。

[本地工程与安卓模拟器记录](docs/reviews/playable-reboot/W4_PHONE.md)和[真人试玩记录](docs/reviews/playable-reboot/W5_PLAYTEST.md)分开。W0 纸面试玩与 W5 两轮真人试玩待回收，暂不开放 W6 小说桥接与正式发布；本轮不替代旧轮次尚待完成的验收。

## 历史：V1.1.1 最终收口（Final Closeout，2026-10-29 开始）

分支 `fix/v111-final-closeout`（从 main `afcf8dc` 建立）。验收报告：[docs/reviews/final-closeout-v111/FINAL_REPORT.md](docs/reviews/final-closeout-v111/FINAL_REPORT.md)。

**门禁全量 1435/1435 全绿**（基线 1415 + 20 新测试）。版本 V1.1.1 不变（versionCode 1010100）。

本轮核心修复：
1. **MiniMax JSON 畸形修复**（`a9d5ac1`）：键名闭引号丢失 + 嵌套对象丢括号的语法层修复，解决 C-17 18 笔重试不发布
2. **规划器 12k 覆盖上限**（`c4ee674`）：大批次不再超出 artifact 守卫限制，解决设备 GLM 世界构建反复 `invalid_artifact_structure`
3. **弹性思考预留**（`a4fcc3f`）：重试预留量从实测思考量 × 1.5 推导（内核按模型上下文钳制），解决 GLM 高档思考耗尽输出预算
4. **安全测试 + 路由矩阵**（`b28ce77`）：QA 代理拒绝泄漏审计 + L1/L2 行为矩阵 12 类覆盖
5. **getWorldSetup 并行读**（`df0e1d4`）：C-03 挂载→建议 5 读合并为单次往返

R4 真实小说证据：设备端 nvwang（放开那个女巫）rev1+rev2 通过真实 GLM 抽取→审查→发布管线成立。

R2/R5/R8 设备测试：受模拟器环境不稳定（Keychain 锁定+GLM 流中断）阻断，登记 PARTIAL。

| 账本 | 花费/上限 | 供应商 |
|---|---|---|
| scope1 | 28/30 | MiniMax |
| ext1+ext2 | 60/60 | MiniMax→GLM |
| ext3 | 14+/30 | GLM |
| dev2+dev3 | 36+/60 | GLM |
| 合计 | ~168 | |

## 历史：启动收束（Startup Convergence，2026-10-26 开始）

依据：[启动流程收束方案](docs/Shine-TRPG_STARTUP_CONVERGENCE_PLAN.md)。施工分支 `codex/startup-convergence-w0`（从 main `e7f5e9d` 建立）。检查点与证据：[docs/reviews/convergence/](docs/reviews/convergence/)（[CHECKPOINT](docs/reviews/convergence/CHECKPOINT.md)）。

| 里程碑 | 工作包 | 状态 | 证据/备注 |
|---|---|---|---|
| C0 | W0 基线仪器+普查、W1 策略表 | PASS-ENGINEERING | 冷启动 5 次采样（模拟器）；C-01 普查测试绿 |
| C1 | W2 向导去 LLM 化（∥ W5 测量） | PASS | 挂载→目标中位 78ms、0 请求；"AI 换一批"仅显式点击发 1 次 |
| C2 | W3 本地优先开局计划（3 提交） | PASS（模拟器） | C-05/06/07/09/10 自动化绿；C-08 设备 p95≈1.9s、0 LLM 请求；详见 convergence/W3_BRIEFING.md |
| C3 | W4a/4b 回合收束 + W4c RFC | PASS（W4c 为 RFC 待 D4） | 黄金样本零误绑；无骰动作禁 planner_required；RFC 见 convergence/W4C_NARRATION_DEGRADE_RFC.md |
| C4 | W5 改动（依数据）+ W7 文档收束 | PASS（模拟器） | boot_end p95 2083→1118ms；INDEX/README/progress 对齐；矩阵见 convergence/ACCEPTANCE_MATRIX.md |

**工程收束达成：C-01~C-12、C-16 PASS**（C-03 中位达标、p95 边缘如实标注；C-12 真实配额基线转入 C-17）。待决：D4（W4c 批准→解锁 C-15 离线回合）；C-17（真实模型完整旅程，预算 4/60 已用）与 C-18（外部试玩）BLOCKED 单独登记。设备证据均为 ShineQA 模拟器（API 37）；真机 NOT RUN。

C-17（真实模型旅程）/C-18（外部试玩）单独登记，当前 BLOCKED。阶段 9.5 及此前记录下沉如下，不因收束工作改动其结论。

## 历史：阶段 9.5 收口施工（2026-10-16）

依据：[施工方案](docs/Shine-TRPG_PHASE9_5_CLOSEOUT_CONSTRUCTION_PLAN.md)。施工分支 codex/phase95-closeout-short 从现场 fetch 的 origin/main 599d038efa6a65d7107f276961bc7b66caab37f6 建立；当前生产输入提交 b4641bd8c27aafaed64eb001865b39088dcd6115。证据目录：[本轮 closeout](docs/reviews/phase9-5/closeout-2026-10-15-run-1558utc-codex/)。

本轮按 R0→R9 推进。自动化证据不替代真实设备玩法、真实模型、80 个有效决定或外部试玩。阶段 9.5 和阶段 9 遗留整体均保持 PARTIAL。

| 节点 | 当前状态 | 本轮证据/下一步 |
|---|---|---|
| R0 | PASS-ENGINEERING | D01 基线 9/10，修复定向 13/13；最终 Core 1334/1334，version/APK 已核验。 |
| R1 | PASS-ENGINEERING | 稳定引用、候选修复和冻结历史完成条件合同；最终 Core 1334/1334。 |
| R2 | PASS-ENGINEERING | D14 元数据修复；生产 Session 生命周期/结算定向 34/34。 |
| R3 | PARTIAL / NOT VERIFIED | 本地预算/unknown/恢复定向 53/53；历史私有账本缺失，未改账、未重派。物理请求 0。 |
| R4 | PASS-ENGINEERING | 36fe25d 补强；审计测试 11/11，生产 Session/SQLite discharged 计数正确且源 DB hash 未变。 |
| R5 | PARTIAL | 故障恢复合同 49/49；隔离 API 37 AVD APK 安装身份一致，空配置页/键盘/字体冒烟；无玩法旅程。 |
| R6 | PARTIAL | SQLite/save/fork/migration/privacy 定向 58/58；三意图隐私与私有库设备复核未完成。 |
| R7 | BLOCKED / PARTIAL | 未提供本轮预算 scope/请求上限/费用边界，真实模型请求 0；80 有效决定、L1 与后果因果消费未验。 |
| R8 | PARTIAL | A40 本地确定性 100/300/1000 已留证；matched performance、完整可访问性与4名外部试玩未验。 |
| R9 | PASS-HANDOFF | Draft PR #13 已推送；head 620b268 的 Core Verify run 131、Android Verify run 96 均通过；检查点与矩阵已更新。 |

最终 Core 1334/1334；移动端 typecheck、version 检查、Debug APK build 和 git diff --check PASS。APK SHA-256 3d74e582f40a6203cb997e682e1d767eccdd9eaf70758b129c4e49c9c429095b，110156351 bytes，安装后设备 base.apk hash 一致。完整报告见本轮证据目录。

阶段 9.5 关闭：PARTIAL。阶段 9 遗留整体关闭：PARTIAL。旧停止点和旧运行报告保留如下，结论只作为历史现场，不冒充本轮结果。

## 历史停止点（2026-10-15）

收尾证据：[最终报告](docs/reviews/phase9-5/closeout-2026-10-15/FINAL_REPORT.md)、[验收矩阵](docs/reviews/phase9-5/closeout-2026-10-15/ACCEPTANCE_MATRIX.md)、[测试与设备报告](docs/reviews/phase9-5/closeout-2026-10-15/TEST_REPORT.md)、[接续检查点](docs/reviews/phase9-5/closeout-2026-10-15/CHECKPOINT.md)。结论为 **PARTIAL**：已停止真实模型与设备操作；工程门禁通过，但完整原提示词清单和真实全旅程验收尚未闭合。

| 项 | 停止点证据 |
|---|---|
| ZCode 截图 | main，+828/-6，4/10；该截图是接手起点，不代表当前已完成比例。 |
| 原提示词 | 用户给出的 D:\办公文档\2020年销拓部工作\03_竞赛活动\创智杯\2026年创智杯\省内竞赛\提示词.txt 在执行环境不可访问，未能逐条核对附件截图未显示的要求。 |
| 源码快照 | 起始 HEAD 5f04b8d94bc9d6dee7d9586d98735dc8bfe95226；停止点 scope-v3 productionSourcesHash `5f17b1ceed260d740bb81ae70f17356f82c1638275d3be913af697afa45c81dc`。该哈希反映当时完整工作树，包含未纳入本次提交的既有工作。 |
| 最终 Debug APK | SHA-256 `d2bd7882c1a851ac0aa702a01f641f8390c220eb12018e2b3b92be7a976041e8`，109,977,423 bytes；停止前已安装到 emulator-5554，安装包 hash 与构建产物一致。 |
| 工程门禁 | `verify:core` 1325/1325；移动端 typecheck、版本检查、git diff --check 均 PASS。 |
| 已完成短旅程 | branch `camp-mv92k6h0-main` v10：4/4 玩家提交有意义、2 条延迟后果 discharged，自然结束于“边陲立足”；对应较早 APK，不能与后续 fork 证据合并。 |
| 最新续接 fork | branch `camp-mv8y62m2-bmv9axe9u` v18：12 次玩家提交、6 个候选有意义、6 个排除、0 条延迟后果；仍 active。v17 后继计划已采用；v18 后继生成失败，`skillId` 不符合稳定 ID 合同。 |
| MiniMax 预算 | `phase95-minimax-20261015`：65/104 已计，剩余 39；物理账本 64 completed、1 outcome_unknown。该 v18 #a1 在应用账本有明确 HTTP 429，物理账本状态不一致，未手工改账。 |
| Unknown 与恢复 | 旧 planner 与 world_mapping 各保留一条应用层 outcome_unknown；未自动或手工重放。v18 #a2 HTTP 200 返回的计划因验证错误而 invalid。 |
| 代理 | 已停止本轮 Phase 9 代理进程；本地 18591 端口停止监听，未显示在途请求。 |
| 总体验收 | 阶段 9.5 PARTIAL；A01–A40、Stage-8 端上回放、A15/A28 完整故障矩阵、V95-08 和 V95-12 真人试玩仍未关闭。 |

代码修复限于本轮归属文件；其他 ZCode/工作区修改保持原样且不纳入本次提交。旧阶段记录保留在下方，不能替代当前停止点报告。

---


# ShineWord 第六阶段进度与本地接续（历史）

记录日期：2026-10-03。范围依据：`docs/Shine-TRPG_PHASE6_CONSTRUCTION_PLAN.md`，方案入库提交 `51033973445825f01b730b7e62eec0a3352414e1`。本文件记录实际完成范围，不把工程通过等同于全部内容、设备和性能验收通过。

## 当前交付

M0～M9 已接入 Android 生产路径，P6-0～P6-6 已分阶段实现、审查、修复、验证并提交。最终生产源码提交：`37149b45d948422ac99ce3e6c097f933fb929fb9`。用户最新明确授权提交并推送主分支，已将远端 `main` 从方案基线安全快进到该源码提交；本次进度和验收证据另作文档提交继续推送 `main`。完整历史保留，无 reset、clean、force push、tag 或 Release。

原任务分支：`feat/phase6-progressive-build-and-writer-style`。审查历史：[PR #10](https://github.com/anjingdtl/ShineWord/pull/10)，主分支快进后自动显示 merged/closed。版本仍为 V0.6.0 / versionCode 60000，SQLite schema31、save7。

## 已完成实现

| 模块 | 已接入的实际行为 |
|---|---|
| M0 | 共享运行时合同、单写入所有者、迁移、database/runtime 装配和旧协议适配；区分 SourceChunk、AnalysisBatch、Segment、PublishArtifact |
| M1 | 本地流式 UTF-8/GBK 导入、来源成员与镜像 ID、规范化 hash、源内码点坐标和精确证据；追加兼容旧范围 |
| M2 | 持久中文索引，稳定文本与动态别名/权限分离，覆盖不足与损坏不误报“原著没有” |
| M3 | 小段与需求合并、readiness、当前域/依赖/耗时驱动的近期缓冲，上限2及停止/预算约束 |
| M4 | 范围抽取复用、变化集及认证依赖闭包映射、fencing 检查点；新草稿按权威事实投影 provenance，不篡改旧发布内容 |
| M5 | 严格引用/冲突/来源验证、正式逐事实审查、不可变世界成果与安全边界分支采用；历史正文/状态/风格冻结 |
| M6 | P0～P3 优先队列、交互资源保留、并发/RPM/TPM/预算、唯一请求账本；unknown 禁止自动重发；开局建议也经统一治理 |
| M7 | Android 前台服务与通知、waiting_unlock/用户暂停/系统时限、原租约与单执行者/fencing、生命周期缓存恢复 |
| M8 | 跟随原著/预设/自定义风格，独立分析、用户覆盖、本地预算降档编译、回合冻结与存档基线 |
| M9 | 项目、等待恢复、审查、风格编辑、回合与存档实际生产 UI 接线 |

没有另建事实库、请求账本或租约，也没有加入产品中心服务器、桌面预处理依赖、端上大模型或强制向量数据库。

阶段提交：P6-0 `fdf4612`、P6-1 `a60093a`、P6-2 `6614585`、P6-3 `a71beb4`、P6-4 `16231fe`、P6-5 `f053c1b`、P6-6 `717fd68`。后续修复：`fc6c475` 键盘焦点；`4cdaace` 范围身份；`bb7065a` 精确请求恢复/租约CAS/缓存/root bundle；`ee09cb4` 逐事实审查；`98fe882` 开局建议治理/跨API unknown；`c867284` 新草稿 provenance/缓存复用；`37149b4` 有效拆批集合/规范化定义比较。独立只读复审未发现最后修复的剩余工程阻断。

## 已验证结果

最终本地命令全部退出0：

- `npm run verify:core`：790/790，0 failed/skipped/todo，146327.166ms；包含 root 严格类型检查。
- `npm run typecheck`、`npm run typecheck --prefix mobile`：独立执行均0。
- `npm run verify:version`、`git diff --check`：均0。
- `npm run apk:debug --prefix mobile`：完整 standalone Debug 构建成功，3m51s；JDK17/SDK36/NDK27/Gradle9.3.1。

源码 `37149b4` 的实际主分支 [Core CI 37129047811](https://github.com/anjingdtl/ShineWord/actions/runs/37129047811) success，790/790；[Android CI 37129047814](https://github.com/anjingdtl/ShineWord/actions/runs/37129047814) success，移动严格类型0，Gradle5m20s。最终证据提交仅改文档，Core 会触发，Android 按既有路径过滤不会重跑；交付时核对文档提交实际 Core 结果，不冒称该 head 重跑了 Android。

最终 APK 107011415bytes，SHA256 `15469a83d8e210b4333cbf9abf0fd9e92306f76903d0a8daf0762b82ae5cd272`，真实重新打包 root 引擎代码。API30 TCG 模拟器保留 userdata 升级安装成功；无 KVM、无真机，此设备耗时不能当真机性能。

真实资源仅使用用户授权小说和 GLM：

1. 授权长篇原始字节 strict GBK 可解码，7,178,905bytes、3,460,333规范化码点、1504章/3260chunks；Android 正常 SAF 导入 active。同书前80k rawCP转 UTF-8 样本也正常导入 active，76178规范化CP、35章/74chunks。
2. `opening-90s-3` 输入受模型上下文10%上限、6400码点和总预算约束，定向提取人物/地点/事件/时间关系/行动依赖，证据充分时本地编译规则。保留20事实及有效人物、地点、事件、行动/引用闭包、冲突门禁。
3. host 新本地项目导入至合格成果52.046秒：导入9.142、构建42.859；29事实/6事件/1成果，1次真实HTTP200。provider缓存5056/5064、最终策略n=1。**不能宣称稳定90秒、全冷样本或 Android 用户开局耗时。** host 两个后段已分别发布/采用。
4. API30 新 TXT 项目首次真实抽取39.881秒。引用不足先严格阻断，正常逐事实转待核实并明确继续，0重复抽取/映射发布。两个真实 Planner/Narrator 回合完成；后台两个P2抽取与前台操作时间线重叠，但P0 HTTP在P2响应之后发送，不证明远端HTTP并发或排队P95≤2秒。
5. 原生第一后段6400..9600CP映射25.915秒，正常暂停、空闲冷停、重启保持暂停、明确继续缓存发布；采用binding1→2。第二后段9600..12800CP映射63.233秒，provenance错误被M5阻断；修复升级后M7正常冷启动复用done缓存发布，0新增付费抽取/映射；再次采用binding2→3。历史正文、冻结风格和已提交状态保持。
6. 正常短休到v4/clock70，3成果save7经SAF导出/导入创建独立campaign；最终空闲冷DB integrity=ok/FK=0，3不可变成果、5历史快照、4turns、2正文/2冻结行动风格精确保留，仅合法重绑定branch身份。旧两个artifact及两raw mapping整行保持，0新增模型请求。
7. 三风格/用户覆盖、旧0binding存档和正常回退分叉已执行；开局建议真实唯一M6账本与成功缓存复测通过。设备QA19attempt：18已知HTTP200、1已审查unknown，上限20；未知/null用量与精确审批保留，没有自动重发。

## 未完成验收与本地下一步

工程与协议门禁通过；内容/风格、设备和统计性能完整验收仍未完成。后续两个未来P2候选12800..16000/16000..19200CP虽抽取成功，但新canon冲突阻断，已通过正常UI停止并保留缓存/诊断。既有3成果可继续游玩；未来内容需对原文逐事实审查并明确继续，不能放宽验证器或改库制造通过。

本地依次推进：

1. 安全同步最新main，先读本文件、STATE、完整建设方案、兼容说明、各 REVIEW、TEST_RESULTS、MEASUREMENTS 和 A01～A18矩阵，核验 AGENTS、真实工作区与本地工具/设备。保留本地修改，建立接续工作分支。
2. 用本地授权 GLM 与 TXT 做有上限的真实链路复测；已完成抽取/映射兼容时复用。云端私有SQLite/截图/APK/请求证据不在仓库，也不能假设本地已有云端任务或同一campaign。首次记录本地 novel hash、编码、模型、推理、额度及缓存；密钥和原文不提交。
3. 原生完整主线/停留/支线、至少两次后续补建/采用、连续游玩与后台、同书分段或授权多部追加（同书转码分段不等于独立第二部小说）；单独覆盖并发1/2/4与低配额、通知暂停/锁屏/系统限制、sent强杀/unknown、双runner、构建中删除和切API、存档/分叉恢复。
4. 真实故障结论与合成故障严格分开；稳定90秒需固定质量/小说/起点/模型/推理/设备/配额的独立冷/热样本，保留全部失败与provider缓存。不得只靠mock速度宣称提速。真机/API24/Android15/16、人工内容/风格标注和统计性能未验项继续开放。
5. 每次实际发现问题都实现→review→fix→验证→commit，更新本文件和STATE/TEST_RESULTS/验收矩阵；源码变化后运行相应全量门禁/Debug并检查实际CI。用户当前main授权覆盖本轮云端交付；本地后续代码默认通过PR交付，未经另行授权不合并/tag/Release。

## 本地接续轮（2026-10-03，本地开发机）

环境：Windows 主机 + `emulator-5554`（`Medium_Phone` AVD，API 37.1，x86_64 + WHPX 硬件加速；非真机、非云端 TCG）。本地 `npm run verify:core` 基线 790/790（约 9 秒）。Debug APK 独立构建两次（修复前后），`install -r` 保留数据升级；本地模拟器原有 V0.5.0 旧签名安装（2026-10-01）因签名不匹配卸载后全新安装，云端证据不复存在本地、未做任何假设。

真实资源与云端同源：授权小说 SHA256 `7f45fe0b…` 与 MEASUREMENTS 记录一致；本地复刻 UTF-8 前 80k rawCP 样本 hash `947164f4…` 与云端夹具逐字节一致。私有 QA 转发器（本地 scratch，不入仓库）经 `adb reverse 18765` 注入授权 Key，硬上限 60 请求 / 1,000,000 Token；本轮实际 35 次 attempt：33 次 HTTP200（input 276,411 / output 43,372，其中 cached 37,376）、1 次合成 429、1 次发送后断连。密钥与原文未入库。

### 发现并修复的问题（实现→审查→修复→验证→commit）

| 编号 | 问题 | 修复提交 |
|---|---|---|
| L1 | 首启表单选预设后编辑模型名会静默脱离预设并清空能力字段，保存"无上下文窗口"配置，导入小说时才以英文治理错误阻断 | `529497e`：模型名精确回输预设自动重新附带（不覆盖用户已填值）；导入侧治理/预算报错映射为可操作中文 |
| L2 | 依赖恢复路径提交的回合完成后故事面板不刷新（乐观合并行 `{...item}` 保留旧条目、并发 refresh 无序、回前台不重读） | `f9d6a72`：合并改写新视图、refresh 按启动序号串行化、回前台刷新一次 |
| L3 | 映射请求在途时用户暂停，已到手且账本已结算的响应在 done 检查点写入前被丢弃，恢复时整批重发重复计费（与抽取路径自身合同相反） | `ccfe68e`：在手响应先落内容寻址检查点，暂停/租约检查移至批次边界；两条回归测试分别钉住 signal 暂停与 stale fence（旧代码失败、新代码通过） |
| L4 | 追加第三部后段发布被 M5 以 `invalid_artifact_structure` 确定性阻断。根因：CJK 实体键经 `slug()` 原样进入 entity/fact/mapping id（如 `ent-…-边陲镇`），这些 id 进入段工件后违反协议 TOKEN 字符集 `[a-zA-Z0-9._:-]`，结构守卫必然拒绝 | 本轮（见下）：`slug` 改为 `sanitizeTokenFragment(历史算法输出)`（非 CJK 键 id 逐字节不变，保护重放身份；CJK 键转义结果与存量修复逐字符同构）；新增 `normalizeNonconformingCanonIds()` 存量修复通道（FK 校验事务内重写全部 canon 侧引用，幂等）；watchdog 与 headless runner 双入口在构建前调用 |
| L5 | part3 恢复时映射整批重发（#26 与 #25 输入仅差 1 字符→batchHash 漂移→done 检查点未命中）。密码学级定谳：run A 首次 finalize 中投影事实（温蒂-named-mention 等 3 条）在**内存追加到 facts 数组末尾**后进 mapper prompt，重试 run B 从 DB 重读时位于 `ORDER BY fact_id` **排序位置**——序列化顺序不同导致内容寻址 hash 必然不同（用生产管线+设备 DB 快照逐字节复现了两个 hash：b6794184/167cfa06）；wire 的 +1 字符是请求信封层噪音，与 hash 无关 | 本轮（见下）：mapper prompt 的 facts 按 factId 规范排序（entities/events/entries 保持调用方序——重载本稳定，排序反而作废既有检查点）；批次切分前同样排序（多批路径成员漂移一并消除）；`canonSnapshotHash`（决定 artifactId）同修 |

三笔修复均通过独立复审（approve / approve-with-nits，意见已吸收），最终门禁 `verify:core` 792/792、root/mobile 严格类型、`verify:version`、`git diff --check`、独立 Debug 构建全部通过；L1/L2 在设备上按原始复现路径验证，L3 由真实 SQLite 协议级测试钉住（设备端 part2 映射暂停→冷重启→继续时 0 重复调用发布）。

### 未关闭缺陷（准确记录）

- **L4（已关闭，2026-10-04 设备回归通过）**：根因确认为 CJK 实体键进入 canon id 违反段工件 TOKEN 字符集（见上表）。代码修复过全量门禁与独立复审（approve-with-nits，应修项已吸收）；设备端按 part3 原始路径回归通过（证据见”L4 修复轮”），缺陷关闭。
- **L5（已关闭，2026-10-04 密码学级定谳并修复）**：batchHash 1 字符漂移的完整根因链与修复见上表；独立复审（approve-with-nits）另发现并同步修复同类缺陷两处（批次切分成员漂移、canonSnapshotHash 漂移），修复后生产管线在设备 DB 快照上对”首跑追加序/重试重载序”均收敛同一 hash（167cfa06），且重载路径 hash 不变（既有检查点零失效）。

### 本轮新增设备证据（API37.1 WHPX 模拟器，正常 UI 驱动）

1. 全量 GBK 7.18MB 原生导入→1 段开局→两轮 canon 冲突正式逐事实审查（5+1 张对比卡，引文逐字核验原文全部命中）→两次后续补建/发布/安全边界采用（回合依赖含 3 artifacts）。
2. 连续 8 个真实回合（含 3d6 检定失败回合）、支线移动、集市停留（停留期间 0 新增段构建，"停留不扫书"成立）。
3. 90 秒开局两个独立冷缓存样本：样本 A 冷抽取 60.6s（含 1 次必要人工冲突审查）；样本 B（UTF-8 前 80k 新项目）导入点击→可玩 **74.5s**（导入 2.3s + 冷抽取 56.2s + 本地发布），零人工干预。n=2、单设备、非统计结论、非真机。
4. 暂停/冷恢复：映射在途暂停（"等待当前模型请求结束后暂停，可撤销"）→映射完成→暂停生效→force-stop 冷重启→保持暂停、0 新模型调用→明确继续→done 缓存复用发布。
5. 故障：合成 429（单请求、无重试风暴、草稿保留、恢复后续试成功）；发送后断连→`outcome_unknown` 精确审批流（转发器证据确认未到上游后显式批准→同逻辑 ID #a2 重试成功、#a1 unknown 行保留、回合正常提交）。
6. 风格三模式往返（跟随原著→悬疑预设→自定义→回原著），回原著后已学基调恢复，0 新分析调用；存档导出（525KB save7）→回退分叉（v5 新分支、主线 v6 保留）→存档导入为独立新战役 camp-musqch8m，全程 0 新模型调用。

未验（本轮明确保留）：真机/API24/Android15-16、锁屏 Keychain waiting_unlock、双 runner、构建中删除/切 API 设备路径、三题材人工内容评分、L4 设备端复现回归、90 秒统计样本量。

## L4 修复轮（2026-10-04，本地开发机）

根因链：模型返回的中文实体键经 `slug()`（旧规则保留 `\u4e00-\u9fa5` 原样）进入 entity/fact/mapping id → 这些 id 以 entryId/zoneId/sourceFactIds/targetEntityId 等形式进入段工件 → 工件协议守卫 `TOKEN = ^[a-zA-Z0-9._:-]{1,256}$`（`segmentPublication/protocol.ts`）结构性拒绝 → `invalid_artifact_structure`。第二部能闭环是因为该段恰好无 CJK 键实体进入工件；第三部命中即确定性阻断。

修复（实现→独立复审→吸收→全量门禁）：

1. `src/application/world/extraction.ts`：新增 `sanitizeTokenFragment()`（逐码点 ASCII 转义，`uXXXX` 形式）；`slug()` 重写为 `sanitizeTokenFragment(历史算法输出)`。合同要点：非 CJK 键的 id 与历史规则逐字节一致（存量世界重放不产生重复实体）；CJK 键的转义结果与存量修复通道对旧 id 的转义逐字符同构（修复后的世界重放派生同一 id）。自审发现并纠正了初版逐字符重写在两类场景（非 CJK 标点键、CJK+标点混合键）破坏重放一致性的缺陷，新增回归测试钉住"修复产物 == 新派生 id"不变量。
2. `src/infra/sqlite/sqliteWorldStore.ts`：新增 `normalizeNonconformingCanonIds()`——GLOB 选出三张表中的不合规 id，转义重命名并在单事务内重写全部 canon 侧引用（entity_aliases、canon_facts.subject_entity_id、world_rule_mappings.target_entity_id、source_index_aliases、fact_sources、knowledge_records），事务前 `PRAGMA foreign_keys=OFF`、事务内 `foreign_key_check` 验证后提交；幂等；超长转义 id 以确定性截断+FNV-1a 尾缀兜底保持合规与幂等。事件 id 有意不在范围（不进工件 TOKEN，无法阻断发布）。
3. `mobile/src/buildWatchdog.ts` 与 `mobile/src/buildRunner.ts`：构建启动前调用修复通道（watchdog 主路径 + headless 重投递路径双入口，后者为复审发现的绕行缺口）；修复失败仅告警不阻断，守卫仍然兜底。
4. 测试：`tests/canon-id-normalization.test.cjs` 4 条（TOKEN 合同与确定性、存量修复含引用重写与幂等、CJK 派生工件通过守卫而原始 CJK id 仍被拒、修复/派生一致性与非 CJK 历史身份）；`resident-build-p4.test.cjs` 期望值改为按生产函数推导并钉住 ASCII 合同。

独立复审结论 approve-with-nits：GLOB 语义、PRAGMA/事务顺序、FK 引用覆盖（对照全部迁移）、重放一致性同态均被逐项验证；4 项应修（headless 绕行、超长 id 幂等、静默吞错、fact_sources 作用域）已全部吸收，事件 id 不对称以注释定谳。

门禁：`verify:core` **796/796**（原 792 + 4 新增）、root/mobile 严格类型 0、`verify:version` 0、`git diff --check` 0。

### L4 设备端回归（2026-10-04，emulator-5554 / Medium_Phone AVD / API37.1 WHPX）

含修复的独立 Debug 构建（SHA256 `a553efb7dabf55874fc9d0469c36fe39226e0ddc32bd777d09d892f250b7c1d0`）`install -r` 保留数据升级，冷启动后**仅经正常 UI**（项目卡→继续构建）恢复 part3 任务，无任何数据库手工干预：

- Pre-state（安装前取证）：L4 世界 `…-musjtyqo` 存量 13 实体 / 2 事实 / 8 映射 id 不合规（如 `ent-…-夜莺`）；目标 run `phase6-seg-36c8dda…-g1-r0` 为 `stopped_user`/`package_finalize_failed`，诊断表有其 `invalid_artifact_structure` 两行；已发布 4 段；账本 35 attempt。
- 恢复过程：构建启动即执行存量修复（`夜莺→u591cu83ba`、`安娜→u5b89u5a1c`、`凡纳→u51e1u7eb3`、`北坡矿山→u5317u5761u77ffu5c71` 等）；引用被重命名实体的映射批次缓存按预期失效，产生 **1 次真实重映射调用**（HTTP 200，35.7s，38,531 tokens，cached 0）；随后第 5 段（3 成员 part3 段）发布成功。
- Post-state（发布后取证）：残留不合规 id **0/0/0**；引用零孤儿（facts→entities、mappings→entities、aliases、fact_sources 四路 LEFT JOIN 均 0）；`PRAGMA foreign_key_check` 0 违规、`integrity_check` ok；目标 run `completed`/publishing/`last_error_code=null`；工件 5 段；诊断表 **0 新增行**（原 L4 阻断行保留为历史）；账本 **36 = 35+1**，与私有转发器逐条一致（本轮 cap 8 请求/200k token，实用 1）。
- 日志无 FATAL/无 crash、无修复告警输出（修复成功路径静默）。转发器已停、adb reverse 已移除、0 在途请求。
- 边界：单设备单次回归（n=1、模拟器非真机），不外推统计性能；"继续构建"前的审查项在本路径为空（上次运行已完成审查）。

## L5 修复轮（2026-10-04，本地开发机，纯 host 取证）

**取证方法**：不依赖猜测——用 dist 生产代码 + 设备 pre-fix DB 快照（`pre-install.sqlite`）复刻 mobile `sourceImport.ts` 的 finalize 输入（intent/binding/fingerprint/previousEntries/publishedEvidence/mappingVersion 逐项对齐），包装 `sha256Hex` 截获 hash 原文：

1. **复现 #26（重试路径）**：重建 hash 与设备 job 行 `167cfa06…f3b29ef` 完全一致——重建输入获密码学级验证。
2. **复现 #25（首跑路径）**：把 run A 在 17:55:05.166 创建的 3 条投影事实（`温蒂-named-mention`、`border-town-location-mention`、`边陲镇-location-mention`）从 `ORDER BY fact_id` 排序位置挪到数组末尾（模拟管线 `facts.push` 的内存追加序），重建 hash 精确命中 `b6794184…84603`。
3. **结论**：canon 表在两次计算之间零写入（逐表时间窗核查），两次输入是**同一 DB 状态的不同内存序**；batchHash 对 facts 数组顺序不稳定是根因，wire +1 字符为信封噪音。23,172 次单字段变异枚举零命中也排除了"单字段内容变化"假说。
4. 旁证：账本两行 input_tokens 相同（35336）、治理参数（tier/reserve/wire 上限）逐字段一致。

**修复**（实现→独立复审 approve-with-nits→吸收→门禁）：

1. `buildMapperUserPrompt`（现导出）：facts 按 factId 规范排序——hash 成为存储 canon 的纯函数；entities/events/existingEntries 保持调用方序（重载路径本就稳定，排序反而会改变现有世界的 hash、作废已付费检查点）。
2. 批次切分前排序（`requestMappingProposals` 入口）：消除 >800 事实多批路径的批次成员漂移（复审发现的同类缺陷 5B）。
3. `canonSnapshotHash`（决定 artifactId）：facts 同样排序（同类缺陷 5A）——首跑生成的工件身份从此可由存储 canon 复现。
4. 回归测试 `tests/mapper-prompt-canonical-order.test.cjs`：追加序与排序序的 prompt 逐字节一致；facts 序规范化、其余成员保序分别断言。

**验证**：797/797（+1 新测试）、root/mobile 严格类型、version、diff 全 0；修复后生产管线在设备快照上 reload/append 两路径均收敛 `167cfa06`（重载路径 hash 不变=既有检查点零失效，旧漂移值不再出现）。审查意见（测试恒真断言、existingEntries 未覆盖、5A/5B）全部吸收。



## A17 收尾轮（2026-10-04，本地开发机）

接续 L4/L5 修复轮之后，补齐 A17 的设备路径证据（第二项目 novel-utf8-part1，正常 UI）：

1. **切换 API**：新增并激活配置 B（独立端点+独立转发器日志）；停止中的构建任务保持冻结配置（后续请求仍走 A 端口）；点「用当前 API 继续」后新冻结 intent 的请求实测落 B 端口（B 日志 0→1、A 不变），后续抽取/映射全部走 B。语义与兼容合同一致。
2. **构建中删除**：映射请求在途（89,152 字符）时经正常菜单删除项目：确认弹窗列明范围、删除即时生效、书库/战役立即清理、应用稳定；删除后 60 秒双端口零新增请求，无重试循环或僵尸任务。
3. 环境清理：双转发器停止、adb reverse×2 移除、IME 恢复、激活配置切回 A；主项目（5 段）与全部战役数据保留。

本轮请求消耗：A 口 5 次 + B 口 2 次（含一次在途被删的映射），未触上限。未验项不变：锁屏 waiting_unlock 设备路径、Android15/16 时限、双 runner、真机矩阵、三题材人工评分。

## 用户指定的本地资源

- 项目：`F:\ClaudeWorkSpace\projects\ShineWord`
- 测试LLM配置：`C:\Users\Administrator\Desktop\AIstudio\Test-key\GLM-TEST.txt`
- 测试小说：`C:\Users\Administrator\Desktop\AIstudio\放开那个女巫.txt`

这些路径用于本地接续与测试配置，不硬编码进 Android 产品代码。LLM 文件只在本地读取，输出/日志/提交中隐藏密钥。

交接提示词见 [LOCAL_AGENT_HANDOFF.md](docs/reviews/phase6/LOCAL_AGENT_HANDOFF.md)。详细证据：[STATE.md](docs/reviews/phase6/STATE.md)、[TEST_RESULTS.md](docs/reviews/phase6/TEST_RESULTS.md)、[FINAL_REPORT.md](docs/reviews/phase6/FINAL_REPORT.md)、[ACCEPTANCE_MATRIX.md](docs/reviews/phase6/ACCEPTANCE_MATRIX.md)、[COMPATIBILITY.md](docs/reviews/phase6/COMPATIBILITY.md)、[DEVICE_RESULTS.md](docs/reviews/phase6/DEVICE_RESULTS.md)、[MEASUREMENTS.json](docs/reviews/phase6/MEASUREMENTS.json)。

## Shine-TRPG 阶段 9.5 续跑（2026-10-16，本地合成 UI）

- 现场以 origin/main 599d038efa6a65d7107f276961bc7b66caab37f6 和施工分支 codex/phase95-closeout-short 为准；本轮复核时分支 HEAD 28b86157b1a691b9dc38a11b4cb9b3e763404ef2，0 behind / 11 ahead，其他 worktree 保持原样。
- R0 当前聚焦复验 node --test tests/game-opening-chain.test.cjs：13/13 PASS；既有去重修复继续有效。
- R5 在隔离 API37 AVD 上用合成 save/world 与仅监听 loopback 的 mock 执行一轮 skill-check：3d6 为 1/2/4、成功、10分钟，Narrator 文本、commit 与 branch v2 均可见。force-stop/relaunch 后同turn的行动、骰点、耗时、结果和故事逐项回放通过；无重掷。
- R6 合成存档在缺world时被明确拒绝；先导入world后可导入并继续。未使用历史 save-10、用户数据库或小说正文。
- 代码复审发现 synthetic archive helper 对输出文件采用覆盖写；已修为独占创建并增加双目标存在性预检，正常导出成功，冲突目标拒绝且sentinel SHA不变。
- 本轮 mock 台账11条：campaign_plan 7、Planner 2、Narrator 2；真实 provider/GLM 物理请求0，新建 unknown 0，历史私有账本仍 NOT VERIFIED。HTTP 200 的campaign_plan响应没有被应用业务合同接受，保留为mock限制。
- 未修改生产源码或 APK；既有APK/installed base SHA均为3d74e582f40a6203cb997e682e1d767eccdd9eaf70758b129c4e49c9c429095b。提交27a515b的PR #13 Core Verify #133、Android Verify #98已通过（含mobile typecheck与Debug APK构建）。
- R8 补做单视口小屏与 TalkBack 语义/焦点冒烟；360×800dp 下合成结果卡完整可见，TalkBack 焦点截图和节点语义已记录。没有将它扩写成完整可访问性验收；测试后恢复 1080×2400/420dpi 和原无障碍开关。
- 证据与完整G/V95/A追踪矩阵：docs/reviews/phase9-5/closeout-2026-10-16-run-continued-local-ui/。阶段9.5与阶段9遗留整体保持PARTIAL。

### 9.5 收口交付核验（2026-10-16）

- 本轮施工分支当前已核对为 `codex/phase95-closeout-short`，源码与证据提交 `3e48e437f9a98dcba65358e1d783400e81d084eb`；`origin/main` 基线为 `599d038efa6a65d7107f276961bc7b66caab37f6`。本次文档补记前工作树干净，施工分支相对 main 为 13 ahead / 0 behind。其他 worktree 保持未改动。
- 与该提交匹配的 Core Verify #134（run `38826701775`）和 Android Verify #99（run `38826701657`）均成功；Android 工作流包含 mobile typecheck 和 Debug APK 构建。该证据不代表模拟器完整旅程、真实模型调用、实体机或外部试玩验收。
- 本轮证据报告与施工分支仅需追加文档核验记录；没有生产源码改动。用户随后明确要求将施工成果直接推送 main。主分支推送及本地/远端同 SHA 核验结果以本次提交后的 Git refs 和最终交接为准。
- 阶段 9.5 与阶段 9 遗留整体仍为 `PARTIAL`：真实模型预算 scope、历史私有账本/unknown、真实完整旅程、80 个有效玩家决定、外部试玩及未完成的设备/性能验收均未被本轮合成测试替代。

### 主分支交付与最终 CI（2026-10-16）

- 文档提交 `c94e62e1dd7f6ceea4ca92253d68d6a500b1780d` 将本轮施工分支快进推送至 `main`。推送后 `main` 与 `origin/main` 均为该 SHA，工作树干净；GitHub 将 PR #13 自动标记为 merged（head 成为 base 的祖先），没有调用 GitHub 的合并操作，也未发布 Release。
- 该提交的 Core Verify #135（run `38837360165`）与 Android Verify #100（run `38837360167`）均成功；Android 包含 mobile typecheck 与 Debug APK 构建。另有此前代码/证据 tip 的 #134/#99 通过记录。
- 当前阶段 9.5 与阶段 9 遗留仍为 `PARTIAL`。历史账本、outcome_unknown、真实模型调用、完整真实旅程、有效决定配额和外部试玩不因 PR 合入或 CI 通过而变成已验收。
