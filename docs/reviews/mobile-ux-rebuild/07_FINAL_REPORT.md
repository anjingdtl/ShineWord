# ShineWord V1.3.0 移动端 UI/UX 重构最终建设报告

- **版本**：V1.3.0（`versionCode: 1030000`，基线 `main` @ `d18dfe2` / V1.2.1）
- **日期**：2026-12-16
- **主施工依据**：`docs/mobile-ux/README.md`、`docs/mobile-ux/WALKTHROUGH.md`、`docs/mobile-ux/concepts/{ticket,check,end}.png`
- **交付包绝对路径**：`E:\AiWorkSpace\ShineWord\dist\apk\debug\ShineWord-V1.3.0-debug.apk`
  - 体积：`110,591,819` 字节（105.47 MB）
  - SHA-256：`5CA1AB875236B2836E46D521ED13163D7DAECD03A2E52FC0354998CBBA6EF88D`
- **工作区状态**：全部代码与验收文档改动保留在本地工作区（未提交、未推送远端、未重置基线原有未提交材料）。

---

## 一、核心结论一览

| 维度 | 结论 | 摘要 |
|---|---|---|
| 工程门禁（D1–D5） | **5/5 PASS** | `verify:core` 1489/1489 PASS（0 fail）、`verify:version` 1.3.0/1030000 PASS、`mobile typecheck` PASS、`apk:debug` PASS、`traceTicket.cjs` 457 终局 PASS |
| 离线主流程与交互重构（B01–B10、B12–B13、B16） | **PASS** | 隔离模拟器实走完整五次决定（含 3,3 失败掷骰 + 凭回执补抄）、强制遮罩 3→0、因果锚点修正、自由输入防遮挡、四套主题、书库无模型引导、坏配置恢复保存并返回书库、书库三步删除确认链 |
| 屏幕 × 字号矩阵（C 组） | **12/12 PASS** | 360×640 / 360×720 / 390×844 / 412×915 × 1.0 / 1.3 / 2.0 全部逐张核验通过（修复 2.0× 下 `StoryHeader` 状态栏碰撞后重测全过） |
| 联网与付费模型相关（B11 / B14 / B15） | **BLOCKED** | 联网界面代码（统一行动区 `PlayActionArea`、去二级菜单弹窗、未知主线规划原位授权）已落地并通过 typecheck 与单测；设备端真实导入/开局/联网游玩因禁止擅自调用付费模型记 **BLOCKED** |
| 原创位图场景美术（A8 / D1） | **BLOCKED（已矢量替代）** | 图像生成服务 3 次返回 `HTTP 403`，改由代码原生矢量 `SceneArt.tsx` 替代（随四套主题变色、零解码开销、结局插画匹配登船者），表现力弱于手绘位图 |
| 性能分位数（E1–E2） | **NOT RUN** | 本轮未按「独占/受压 × 冷/暖 × 每条件 ≥30 次」重测 V1.3.0 耗时分位数 |
| 真人试玩（F1–F4） | **NOT RUN** | 纸面 0/3、手机 0/8，留待独立封存候选包开展真人观察，禁止 AI 自评 |

---

## 二、完整工程架构与代码改动汇总

### 1. 设计令牌与共享剧情展示层（不混用结算控制器）
- **设计系统升级**（`mobile/src/ui/theme/tokens.ts`）：触控热区下限从 `44 dp` 升至 `48 dp`；新增叙事字级（正文 `17/29`、人物重点句 `19/30`、章题 `22/32`、尾声 `28/38`、行动标题 `16/24`、代价 `14/22`、次要标注 `≥13/20`），同步覆盖 **墨 / 烛 / 漫 / 梭** 四套皮肤。
- **共享剧情组件**（`mobile/src/ui/features/story/`）：新建 `StoryHeader.tsx`、`ChoiceList.tsx`（`ChoiceRow` 三态 + `InlinePreview` 行内风险预览）、`DiceResult.tsx`、`JournalView.tsx`、`EndingView.tsx`、`SceneArt.tsx`。离线（`HarborScreen`）与联网（`PlayScreen`）共用展示层，严格保持各自独立结算链路。

### 2. 离线冒险主流程与规则投影精度
- **阅读与决策顺序重排**（`mobile/src/ui/features/harbor/HarborScreen.tsx`、`AdventureShelf.tsx`、`CampaignsScreen.tsx`）：
  - 首次打开只保留故事名、一句两难与两个身份；有存档首页仅保留一张继续卡，历史路线与存档文件导入迁至新建的 `AllProgressScreen.tsx`（人读分支名，数据库编号移入「诊断详情」）。
  - 票口/票柜/分头赶路/离岸固定顺序为「上一步后果 → 还可办 N 件 → 人物台词/处境 → 当前问题 → 行动区 + 自己写」；低频管理操作全部迁入页头「手记 / 更多」。
  - `CostSheet` 遮罩删除，改为原行动下方行内展开；提交按钮位于「收起」右侧并带 `260 ms` 防双击穿透；正常五次决定路径强制遮罩由 **3 降至 0**。
- **同一校验上下文与因果锚点修正**（`src/application/campaign/session.ts`、`decisionProjection.ts`、`ticketProjection.ts`）：
  - `readAuthoredAdventure` 一次返回全部可见行的 `previews`，行尾在点击前即显示「掷骰 / 用最后一号 / 将结束 / 先核对」，提交时仍按当前 `stateVersion` 重新 `previewMove` 复验。
  - `ticketProjection` 按结构推导 `errandVersion` 与 `departVersion` 并附带真实行动 `label`，解决旧版结局回看跳到第 1 步的问题，实测准确指向「托她去印房递状」。

### 3. 书库、模型连接与联网游玩收敛
- **设置拆分与书库门槛**（`ProfileScreen.tsx`、`SettingsSectionScreen.tsx`、`LibraryScreen.tsx`）：
  - 「我的」收敛为 4 个短列表项（模型连接 / 外观与头像 / 阅读与声音 / 关于），每项独立子页。
  - 无模型配置时留在书库原地解释条件，提供「设置模型（直达模型连接页）」「导入世界包（不需要模型）」「先玩离线故事」，彻底消除旧版「点导入跳皮肤页、返回弹成功勾号」问题；且无配置时不再误报真空库。
  - 选书与「开始准备」分离：选完 TXT 仅展示文件名、目标服务、用途与计费提示，确认「开始准备」才启动原导入构建链。
- **联网游玩统一行动区**（`PlayScreen.tsx`、`PlayActionArea.tsx`、`PlayHeader.tsx`）：
  - 删除 `PlayGuideCard`、`GuidanceCard`、`ActionChoices`、`GameMenu`，整页只保留一处可提交行动区；冲突态切换为仅展示本轮合法操作；未知主线规划重发改为原位确认授权。

### 4. 回归与设备实走中发现并修复的真实缺陷
1. **两处误删恢复（D10）**：回归门禁暴露 `playHeaderLayout.ts`（窄屏/矮屏/大字号长标题堆叠）与 `ProjectActionsMenu.tsx`（书库「省略号 → 操作菜单 → 独立确认」三步安全链）承载真实产品/安全断言，已原样恢复并接入共享页头与书库，测试断言一字未改。
2. **坏配置污染首页（D5）**：`AppSessionContext` 将无法读取的模型配置隔离到 `profileError`，冒险首页不再出现红色 `Stored API profile is invalid.` 横幅。
3. **关键变化被折叠 & 结局双图 & 子页越界 & 自由输入遮挡（D8 #2–#7）**：变化全部直显、结局取消重复图景、手记/更多按 `insets.top` 定位、自由输入匹配结果移到输入框上方并选中即收键盘、矮屏/大字号图景收缩。
4. **2.0× 字号下 `StoryHeader` 顶栏图标碰撞状态栏（E-01）**：矩阵全量审阅发现 360×640 / 390×844 / 412×915 @ 2.0× 下「手记 / 更多」图标顶入状态栏；给 `StoryHeader.tsx` 补足纵向留白并重编 APK 后，4 屏 × 2.0× 重测全部 PASS。
5. **损坏旧配置阻塞新建保存与 `profileError` 残留（E-02）**：B13 设备实走发现旧环境已有损坏配置时，按提示填写新配置点「保存并返回」仍被 `profileStore.ts` `prepareProfile()` 拦截抛错，且保存成功后 `AppSessionContext` 未清除 `profileError`。修复后读路径仍严格显式报错（不静默修复），仅用户显式新建保存（`id` 为空）允许替换损坏集合并清除 `profileError`；已补单测（`tests/profile-store.test.cjs` 16/16 PASS）并在模拟器实证保存后自动返回书库、恢复显示原有项目 `synthetic-novel`。

---

## 三、交付清单索引（对照任务书第九节）

1. **完整工程代码修改**：保留于当前工作区（未提交，详见 `git status --short`）。
2. **完整重构建设报告**：本文件（`docs/reviews/mobile-ux-rebuild/07_FINAL_REPORT.md`）与设计决策记录（`04_DECISIONS.md`）、施工清单（`00_PLAN.md`）、问题矩阵（`01_ISSUE_MATRIX.md`）。
3. **重构前后关键界面对照**：`docs/reviews/mobile-ux-rebuild/05_BEFORE_AFTER.md` + `docs/mobile-ux/current/`（改前 V1.2.1）+ `docs/reviews/mobile-ux-rebuild/evidence/{r1,r2,r3}/`（改后 V1.3.0，含 r3 全套 40+ 张实走与 12 格矩阵截图）。
4. **弹窗与冗余组件治理清单**：`docs/reviews/mobile-ux-rebuild/03_MODAL_GOVERNANCE.md`（含原生 Modal、Alert.alert、页内组件、StatusBanner 与恢复项完整台账）。
5. **完整测试与验收记录**：`docs/reviews/mobile-ux-rebuild/02_ACCEPTANCE_MATRIX.md`（严格区分 PASS / FAIL / BLOCKED / NOT RUN）。
6. **可安装 APK 绝对路径**：`E:\AiWorkSpace\ShineWord\dist\apk\debug\ShineWord-V1.3.0-debug.apk`（SHA-256 `5CA1AB875236B2836E46D521ED13163D7DAECD03A2E52FC0354998CBBA6EF88D`）。
7. **尚未完成的项目、真实阻碍和剩余风险**：见下方第四节。

---

## 四、尚未完成的项目、真实阻碍与剩余风险

### 1. 真实阻碍（BLOCKED）
- **B11 小说导入 / B14 开局向导 / B15 联网剧情与异常恢复**：均依赖真实 OpenAI 兼容付费模型端点与有效密钥。依据硬性边界「不擅自调用付费模型」，本轮未发起任何真实付费请求（仅使用 `https://example.invalid/v1` + 假占位串验证模型配置保存与返回链路，未点击测试连接或导入）。相关 UI 改造已通过静态 typecheck 与核心单元测试，但真实联网端到端交互、冲突回合与强杀重放授权需在提供测试密钥后专项实走。
- **A8 / E1 概念图同等级位图美术**：图像生成服务 3 次返回 `HTTP 403`，无法生成手绘位图资源。当前以代码原生矢量 `SceneArt.tsx` 交付，满足四主题联动、无图可玩与零解码开销，但在画面细节与质感上弱于手绘位图，待后续接入可用出图管线或美术外包资源替换。

### 2. 未执行项（NOT RUN）
- **E1 / E2 稳定性与耗时采样**：尚未按「独占 / 受压 × 冷 / 暖 × 每条件 ≥30 次」口径采集 V1.3.0 的离线提交 p95（目标 ≤800 ms）与续玩 p95（目标 ≤3 s）。
- **F1–F4 真人试玩（W5 口径）**：纸面 0/3、手机 0/8，需使用独立封存候选包招募未参与设计的玩家独立完成，严禁以模拟器或 AI 结论替代。
- **长标题堆叠页头设备实走**：离线《雾津》地名均 ≤8 字，未触达 `playHeaderMode` 堆叠分支（逻辑已由 `tests/play-header-layout.test.cjs` 覆盖）。
- **实体 Android 真机（含低端 ARM / minSdk 24）与真实 TalkBack 语音/声音振动外放**：本轮仅在 x86_64 隔离模拟器验证可视化布局、控件 `accessibilityLabel` 与硬件返回键，未测真机外放、振感与真实读屏导航手势。

### 3. 剩余风险与建议跟进
- **`closeout-c3.test.cjs` 并发负载抖动**：`G0 lease heartbeat keeps ownership during a slow provider call` 在高 CPU 并发负载下（如刚关闭模拟器或并行 Gradle 构建时）存在时序假失败，空载单跑稳定通过；建议后续在测试本身放宽时钟容差或隔离事件循环负载。
- **安全与数据边界确认**：本轮未修改 `save-10` 存档协议、SQLite 基线 `101`、ActionContract 3.0 协议与 Keychain-only 密钥策略；推送或打 Release 签名前，请先审阅工作区 diff 并由用户显式批准提交与版本发布。
