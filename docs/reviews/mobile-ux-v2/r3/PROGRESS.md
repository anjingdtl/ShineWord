# ShineWord V2 第三轮修复与复测进度 · 2026-12-28

> **工程与 ShineQA 模拟器复测部分通过，整体未通过。** [复测结论](FINAL_ACCEPTANCE.md) · [逐条证据](DEVICE_QA.md)。DONE 表示该栏所述范围已复验，DONE-LOCAL 表示目前仅工程或部分子项有证据。FAIL 列出未通过项，N/A 从通过数中剔除。

| 工作包 | 内容 | 状态 | 测试/证据 |
|---|---|---|---|
| 基线调查 | 阅读全部必读材料、核实 `emulator-5556` 为 ShineQA（1080×2400/420dpi/1.0×/动画 1.0×）、基线包哈希 `338b24b8…`、复现 8 项独立探针 FAIL | DONE | `BASELINE.md`、`test-logs/r3-baseline-probes.json` |
| 施工矩阵与根因记录 | `BASELINE.md`（交叉清单）/ `FIX_MATRIX.md`（根因-文件-措施-测试-证据，含被替换 R2 自测原文附录） | DONE | [基线](BASELINE.md)与[矩阵](FIX_MATRIX.md)保留历史根因及附录，终包设备结论另列 |
| F1 TXT 合并/分窗/来源 | 称谓/同名异人不误并、真别名跨窗合并、`book-registry-2` 旧检查点重算、连续码点无损分窗计入标题换行、`contextWindowSource` declared/probed/fallback 与 1M 往返 | DONE | [登记与配置探针](evidence/r3-probes-current.json) · r3-txt-document-pipeline 共 5 项 · [P7 PASS](evidence/paths/p7-txt-import-build.json)。分窗、身份合并和配置来源边界由主机专项验证 |
| F2 TxtDocumentAgent 接入 | 完整 `analyzeDocument` 接入 `buildBookRegistry` 多窗 Pass-0 登记；`verifyBuildClosure` 每次构建收尾在 `executeRun` 执行并持久化 `job-txt-agent-verify-*`（含 `fact_sources` 本地逐字核验）；支持窗口检查点恢复、`maxRequests` 硬顶、`signal` 暂停、上下文预算门、`outcome_unknown` 不重放；移动 `sourceImport` 只注入本地事实区间读取（不额外发 LLM 请求，不破坏既有预算/账本） | DONE | [两段构建](evidence/host-http-e2e-result.json)发布版本 2，4 个事实区间通过核验，拒绝 0 个。终包短样本见 [P7 PASS](evidence/paths/p7-txt-import-build.json) |
| A 行动确认防误触 | 统一 `openKey` 单一预览槽、跨卡只切换、已展开标题只收起、`InlinePreview` 内建 260ms + 450ms 长按 + `submittedOnce`、版本与稳定签名保护 | DONE | [P1 PASS](evidence/paths/p1-offline-journey.json) · [P2 PASS](evidence/paths/p2-preview-guard.json)。精确 260/450 ms 阈值及未触发条件由组件测试和探针覆盖 |
| B 全尺寸布局与战盘 | §3.1 `stageBudget`/`dockRatio`、非流式 `computeSpaceBudget` 安全高度不变量（4,608 组合不变量测试全绿）、`PlayScreen` ≥1.6 单流自然滚动、移动/疾行确认置顶、2×2 行对布局、棋子 13/20 不截腰、矮屏 2 张 featured + 预览时收起 rail 让位确认键 | DONE | [48 格矩阵](evidence/matrix-48-summary.json) · [P6 PASS](evidence/paths/p6-battle-matrix.json) |
| C1 草稿隔离持久化 | `play_intent_drafts` 按战役+分支+局面隔离，离线/在线输入落盘与重进恢复、提交清理、`lastAdventure` 非冻结草稿不挡续玩卡预览 | DONE | [P3 PASS](evidence/paths/p3-draft-isolation.json) · [恢复原文](evidence/p3-draft-restored.png) · [隔离新分支](evidence/p3-fork-branch-no-leak.png) |
| C2 按钮与文本零截字 | `Button` `wrapLabel` 容器与文本 `stretch` + `flexGrow:1, flexBasis:'auto'` 居中，同时修复非 block 内联按钮 `flex:1` 塌缩成单字竖条的设备新发现回归 | DONE | [P4 PASS](evidence/paths/p4-journal-bringback.json) · [凭据末字“法”](evidence/p4-evidence-link-buttons.png)右侧留 34 px |
| C3 联网手记与因果分支 | 物品两列多选、组合建议带回预览（手账内绝不提交）、转交显式确认、新增「回看」因果时间线、`rewindTo` 与分支另开、结局后回看入口 | DONE-LOCAL | [P4 PASS](evidence/paths/p4-journal-bringback.json)（离线凭据） · [P5 PASS](evidence/paths/p5-online-journal-timeline.json)（联网时间线）。联网物品多选与转交未逐项上机，见 [最终报告](FINAL_ACCEPTANCE.md) |
| D1 四拍与任意节拍跳过 | `StoryTheater` 空白可跳（`testID="story-theater"`）、在线从 planning 起可跳且跳过持续到本回合末不被迟到正文重启、去重 `beat` 页脚、`DiceResult` 卸载取消动画 | DONE-LOCAL | [P1 PASS](evidence/paths/p1-offline-journey.json) · [P5 PASS](evidence/paths/p5-online-journal-timeline.json)。组件实测规划期跳过、迟到正文及下一回合。终包未逐拍穷尽，保留范围限制 |
| D2 首次风险轻提示 | 通用提示持久化首看标记仅首次展示，具体代价/概率/风险完整保留 | DONE | [D2 PASS](evidence/paths/d2-first-note-device.json) · 首次有提示，再开无提示，两次保留概率和代价 |
| D3 战报人话化 | `storyEntry` 角色/技能/目标/命中与目标气血变化中文投影，剥离 `依据` 与内部 ID；`listStoryEntries` 联查 `package_entries` 技能中文名；内部 `intent` 原值不动 | DONE | [P6 PASS](evidence/paths/p6-battle-matrix.json) · [攻击后原图](evidence/p6-after-attack-npc-turn.png)，投影和持久化字段另由 SQLite 专项覆盖 |
| D4 SoundPool 声振 | 32 条 `.ogg`（总计 132,869 B <250KB）`SoundPool` 启动预载，分离声音/振动门控与 API 24+ 降级 | DONE-LOCAL | [32 个 OGG 逐字节核验](evidence/d4-audio-manifest.json)，声音/振动门控单测通过。物理听感与 API 24 降级 NOT RUN |
| E1 对比度/字号/热区 | `fieldBorder` 全状态轮廓 ≥3（对填充/卡面实测 ≥3.4），文字 ≥4.5，次注 ≥13/20，热区 ≥48dp | DONE | 普通态三项轮廓回归已通过。当前代码默认 13/13 PASS，退出 0。`--compare-r1` 增加 `552a2b3` 的 R1 登记函数对照，单项 PASS，合计 14 项，退出 0。设备样本见 [P3 PASS](evidence/paths/p3-draft-isolation.json)、[P6 PASS](evidence/paths/p6-battle-matrix.json)，完整 TalkBack NOT RUN |
| E2 世界主题覆盖 | 非战斗舞台/粒子/骰盘印章/声振/时钟随世界覆盖切换，退出不污染全局墨 | DONE | [P8 PASS](evidence/paths/p8-world-theme-override.json) · [恢复全局墨](evidence/restoration.json) |
| E3 构建级回退开关 | `SHINE_V2_UI=classic` / `-PshineV2Ui` → `BuildConfig.SHINE_V2_UI_MODE` → `NativeModules` 常量 → classic 安全布局 | DONE | [Classic 演练](evidence/classic-rollback/README.md) · [终包与回退包分开记录](evidence/apk-sha256.json) |
| 版本规范 | 升 PATCH `1.3.2` / `versionCode 1030200` 六处一致 + CHANGELOG + README | DONE | `npm run verify:version` 输出 `OK version=1.3.2 versionCode=1030200 (build 0)` |
| 自动化门禁 | 核心 1580/1580、定向 90/90、traceTicket 457 终局、版本与 mobile 类型检查退出 0。当前代码默认 13/13 PASS，退出 0。`--compare-r1` 增加 `552a2b3` 的 R1 登记函数对照，单项 PASS，合计 14 项，退出 0 | DONE | [主机门禁摘录](evidence/host-gates.json) · [当前探针](evidence/r3-probes-current.json) · [附加对照](evidence/r3-probes-compare.json) |
| Android 48 格矩阵 | 1.0×、1.3× 各 16/16 两卡加自写同屏免滚。2.0× 单流，首屏两卡 4/16、两卡加自写 0/16，滚后自写 16/16。风险确认键首屏可见高度 ≥48dp、具体代价、收起及数据库最大版本不变各 48/48 | DONE | [分字号汇总](evidence/matrix-48-summary.json) · [48 格实测](DEVICE_QA.md) |
| 设备 9 路径 | 九条路径 8 条 PASS、1 条 FAIL。共 78 个子步骤 PASS、3 个 FAIL、1 个 N/A | 复测完成，有 FAIL | [P1 PASS](evidence/paths/p1-offline-journey.json) · [P2 PASS](evidence/paths/p2-preview-guard.json) · [P3 PASS](evidence/paths/p3-draft-isolation.json) · [P4 PASS](evidence/paths/p4-journal-bringback.json) · [P5 PASS](evidence/paths/p5-online-journal-timeline.json) · [P6 PASS](evidence/paths/p6-battle-matrix.json) · [P7 PASS](evidence/paths/p7-txt-import-build.json) · [P8 PASS](evidence/paths/p8-world-theme-override.json) · [P9 FAIL](evidence/paths/p9-recovery-unknown.json) |
| 恢复模拟器原始设置 | ShineQA 读回 1080×2400、420 dpi，均无 Override。字号、Animator、过渡动画、窗口动画均为 1.0。全局“主题 中国古典 · 墨（当前）”，原 `world-import-my10zn6t` 仍为 `manga`，激活配置为 LocalMock（mock-qa），18591 的 `mode=normal` | DONE | [恢复原始设置与包身份读回](evidence/restoration.json) |
| 外部条件项如实登记 | 物理真机 60fps 与声振主观听感、API 24 真机降级、TalkBack 真屏阅读完整审计、W5 真人试玩（8 名）、真实付费模型与签名 Release | NOT RUN / BLOCKED | 无物理真机/真人样本/付费授权，绝不标记 PASS |

## 结果说明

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

终包 SHA-256 为 `87bdcd94dff840cb527117bd32091c54c31a355017a6a7cf54c1f763b31a7988`。主机与 ShineQA 安装包一致。未重新打包，未做 Release，未暂存或提交。
