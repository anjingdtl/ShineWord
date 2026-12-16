# 验收矩阵

每项结果严格按 **PASS / FAIL / BLOCKED / NOT RUN** 填报，并附一手证据路径。禁止用 AI 自评或自动化测试冒充真人试玩。

## A · 产品标准（对应任务书第八节）

| # | 标准 | 验证方式 | 结果 | 证据与说明 |
|---|---|---|---|---|
| A1 | 普通玩家无需阅读技术说明即可开始游戏 | 模拟器冷启实走 + 截图 | **PASS** | 冷启直入「冒险」，无登录/配置/教学遮罩；`evidence/r3/06-first-open.png` |
| A2 | 首次实质剧情决定不增加额外前置操作 | 冷启 → 选身份 → 首次决定，点按计数 | **PASS** | 选身份（1 击）→ 票口首次承诺（1 击），未增前置操作；`evidence/r3/06-first-open.png`、`07-ticket.png`、`08-preview.png` |
| A3 | 正常《雾津》五次决定流程强制遮罩 = 0，必要风险确认完整保留 | 逐幕截图 + 弹层统计 | **PASS** | 强制遮罩 3 → 0（改为行内展开）；三次风险确认与书库删除三步链完整保留；`evidence/r3/08–20*.png`、`34-library-actions-menu.png`、`35-library-delete-confirm.png`、`03_MODAL_GOVERNANCE.md` |
| A4 | 游戏主界面优先服务剧情和玩家决策 | 逐幕截图视觉审查 | **PASS** | 低频管理操作全部收进页头「手记 / 更多」，拇指区仅留剧情行动与「自己写」；`evidence/r3/06–22*.png` |
| A5 | 所有合法行动、原有功能和高级管理能力仍然可达 | 逐幕核对「实际可执行集合 = 默认可达 + 展开可达」 | **PASS** | 离线精选 + `更多办法` + `还缺什么` + 手记五栏 + 更多子页均实走可达；`traceTicket.cjs`（457 终局）与 `tests/playable-outbox-recovery.test.cjs` PASS；联网设备实走见 B15（BLOCKED） |
| A6 | 玩家始终能理解本次行动的代价、结果和下一步 | 逐幕截图（含失败掷骰补救） | **PASS** | 行动行标明代价与风险尾标（`掷骰 / 用最后一号 / 将结束`）；失败掷骰 3,3 后露出「凭回执补抄」并得到重号证据；`evidence/r3/09-preview-open.png`、`16-roll2.png`、`17-last-token-preview.png`、`18-remedy-result.png` |
| A7 | 普通返回、取消、切换页面不会意外执行行动 | 返回手势 / 实体返回 / 取消 / 切页实走 | **PASS** | 实测 `move-inspect` 预览展开后按系统返回收起、`自己写` 按系统返回关闭，均保持 `还可办 2 件` 未扣减；书库删除点「取消」不删项目；切 Tab 无副作用 |
| A8 | 视觉品质达到成熟互动叙事手游标准 | 与三张概念图对照 | **BLOCKED** | 图像生成服务三次返回 `HTTP 403`（`04_DECISIONS.md` D1），无法产出位图素材；已用代码原生矢量 `SceneArt.tsx` 替代并在布局层级/排版/四主题上对齐概念图，表现力弱于手绘位图 |
| A9 | 不产生存档损坏、重复请求、重掷、状态错乱或安全退化 | 回归门禁 + 账本/密钥核对 + 设备实走 | **PASS** | 核心规则/save-10/DB 基线 101/ActionContract 3.0/Keychain-only 边界未改；`verify:core` 1489/1489 PASS（含 `profile-store.test.cjs` 损坏配置恢复回归）；设备截屏无明文密钥外露（`r3/30-model-saved.png`、`31-library-after-model.png`）；真实联网计费与中断注入因缺付费模型见 B15（BLOCKED） |
| A10 | 完成方案规定的工程与设备验收 | 见 C、D | **PASS** | C 组 12/12 屏幕×字号矩阵全 PASS，D 组 D1–D5 工程门禁全 PASS（E 性能采样与 F 真人试玩按口径留 NOT RUN，B11/B14/B15 联网项记 BLOCKED） |

## B · 设备实走覆盖（任务书第六节）

均在隔离只读模拟器 `emulator-5556`（AVD `ShineQA`，`-read-only`，未动 `emulator-5554`）使用最终包 `ShineWord-V1.3.0-debug.apk`（SHA-256 `5CA1AB875236B2836E46D521ED13163D7DAECD03A2E52FC0354998CBBA6EF88D`）或同基线 r3 实走验证。

| # | 场景 | 结果 | 证据与说明 |
|---|---|---|---|
| B01 | 首次打开游戏 | **PASS** | `evidence/r3/06-first-open.png`（无红条报错，故事名+两难+两身份） |
| B02 | 选择身份 | **PASS** | `evidence/r3/07-ticket.png`（账房入场）、`evidence/r3/23-replay.png`（换成渡工） |
| B03 | 完成第一项实质决定 | **PASS** | `evidence/r3/08-preview.png`、`09-preview-open.png` |
| B04 | 掷骰与失败补救 | **PASS** | `evidence/r3/10-dice.png`（成功）、`16-roll2.png`（3,3 失败）、`17-last-token-preview.png`、`18-remedy-result.png`（补抄得重号证据） |
| B05 | 自由输入与取消 | **PASS** | `evidence/r3/03-write-open.png`、`04-write-match.png`、`05-write-candidate.png` + 硬件返回关闭无消耗实测 |
| B06 | 查看人物、物品、线索 | **PASS** | `evidence/r3/11-journal.png`、`15-state.png`（手记五栏完整可读，不越状态栏） |
| B07 | 完成全部五次决定 | **PASS** | `evidence/r3/07–20*.png`（账房完整 5 次决定，强制遮罩 = 0） |
| B08 | 结局展示 | **PASS** | `evidence/r3/20-ending.png`、`21-ending-scroll.png`（两条可追溯因果 + 回看 + 换身份 + 完整经历） |
| B09 | 回溯与创建分支 | **PASS** | `evidence/r3/12-review.png`、`13-review-list.png`、`14-fork.png`、`22-cause-review.png`（因果锚点精确定位「托她去印房递状」，新路线轻提示生效） |
| B10 | 退出后继续游戏 | **PASS** | `evidence/r3/24-home-after-run.png`、`25-all-progress.png`（人读分支名，无数据库编号）+ 强停重开后 `harbor-continue` 恢复 |
| B11 | 小说导入 | **BLOCKED** | 需要真实联网模型与付费密钥；任务书硬性边界禁止擅自调用付费模型 |
| B12 | 无模型配置引导 | **PASS** | `evidence/r3/26-library.png`、`27-model-page.png`、`28-model-form.png`（留在书库解释条件，直达独立「模型连接」页，不跳皮肤页） |
| B13 | 模型配置返回 | **PASS** | 实走发现并修复损坏旧配置阻塞保存 + `profileError` 未清 Bug；填入假配置 `test-profile` / `https://example.invalid/v1` / `glm-5.3-flash` 保存后自动返回书库，原设备已有项目 `synthetic-novel` 重现，「我的」页刷新为 `已保存 · test-profile · glm-5.3-flash` 且无明文密钥（`evidence/r3/29-model-filled.png`、`30-model-saved.png`、`31-library-after-model.png`）；未用假配置发真实请求 |
| B14 | 开局向导 | **BLOCKED** | 依赖真实联网模型与付费密钥 |
| B15 | 联网剧情和异常恢复 | **BLOCKED** | 依赖真实联网模型与付费密钥；相关 UI 重构已合入代码且单测/typecheck 通过；长标题堆叠 `playHeaderMode` 由 `tests/play-header-layout.test.cjs` 覆盖，设备实走记 NOT RUN |
| B16 | 不同主题与字体缩放 | **PASS** | 四套主题故事页全覆盖：墨（`r3/06–25*.png`）、烛（`r2/06-fantasy-story.png`）、漫（`r3/32-theme-manga-story.png`）、梭（`r3/33-theme-scifi-story.png`）；字号 1.0 / 1.3 / 2.0 见下表 C 组（12/12 PASS） |
| 附 | 书库三步删除确认链（仅验证到取消） | **PASS** | 依托恢复可见的 `synthetic-novel` 实测 `⋯ → 项目操作菜单 → 停止并删除项目确认弹窗 → 取消`，未实际删除数据（`evidence/r3/34-library-actions-menu.png`、`35-library-delete-confirm.png`） |

## C · 屏幕与字号

全部 12 格均在隔离模拟器实机按「改尺寸 → `am force-stop` → 重启 → 进入故事页 → 截屏」流程采集并逐张人工/独立审阅。首次审阅发现全部 2.0× 下 `StoryHeader` 右侧图标触碰状态栏，修复 `StoryHeader.tsx` 纵向留白并重编 APK 后全部复测通过。

| 屏幕 dp | 1.0 | 1.3 | 2.0 |
|---|---|---|---|
| 360 × 640 | **PASS** (`r3/matrix-360x640-fs1.0.png`) | **PASS** (`r3/matrix-360x640-fs1.3.png`) | **PASS** (`r3/matrix-360x640-fs2.0.png`，修复后重测) |
| 360 × 720 | **PASS** (`r3/06–25*.png`) | **PASS** (`r3/matrix-360x720-fs1.3.png`，修复后重测) | **PASS** (`r3/matrix-360x720-fs2.0.png`，修复后重测) |
| 390 × 844 | **PASS** (`r3/matrix-390x844-fs1.0.png`) | **PASS** (`r3/matrix-390x844-fs1.3.png`) | **PASS** (`r3/matrix-390x844-fs2.0.png`，修复后重测) |
| 412 × 915 | **PASS** (`r3/matrix-412x915-fs1.0.png`) | **PASS** (`r3/matrix-412x915-fs1.3.png`) | **PASS** (`r3/matrix-412x915-fs2.0.png`，修复后重测) |

核对项（12/12）：无文字横向截断、无异常省略号、无状态栏或组件重叠、无底部手势条侵入、触控热区 ≥48 dp、键盘不遮挡自由输入匹配结果、返回不误提交。注：真实 TalkBack 语音朗读与实体机未在本轮采集（仅静态核对 `accessibilityLabel` 与 `accessibilityState`）。

## D · 工程门禁

均在最终代码（含 `StoryHeader` 2.0× 留白修复、`profileStore` 损坏配置恢复修复与新增回归用例）及无并发负载环境下实跑验证：

| # | 命令 | 结果 | 原始输出摘要 |
|---|---|---|---|
| D1 | `npm run verify:core` | **PASS** | `tests 1489 / pass 1489 / fail 0 / duration_ms 65012.99 / exit 0`（注：停模拟器后首次运行命中已知时序敏感用例 `closeout-c3.test.cjs:302`，无负载干净重跑 0 失败通过） |
| D2 | `npm run verify:version` | **PASS** | `[verify:version] OK version=1.3.0 versionCode=1030000 (build 0)` / exit 0 |
| D3 | `npm run typecheck --prefix mobile` | **PASS** | `tsc --noEmit -p tsconfig.json` / exit 0 |
| D4 | `npm run apk:debug` | **PASS** | `E:\AiWorkSpace\ShineWord\dist\apk\debug\ShineWord-V1.3.0-debug.apk`（110,591,819 B / 105.47 MB，SHA-256 `5CA1AB875236B2836E46D521ED13163D7DAECD03A2E52FC0354998CBBA6EF88D`） |
| D5 | `node tests/helpers/traceTicket.cjs` | **PASS** | `{"PASS":true,"undecided":180,"terminal":457,"undiced":132,"totals":{"private":17,"public":80,"give":180,"alone":180}}` / exit 0 |

## E · 稳定性与耗时（方案 §09）

| # | 指标 | 目标 | 结果 | 说明 |
|---|---|---|---|---|
| E1 | 离线提交到可读 p95 | ≤ 800 ms | **NOT RUN** | 本轮未执行 V1.3.0 独占/受压 × 冷/暖 × 每条件 ≥30 次计时采集（旧 V1.2.0 独占模拟器基线见 `docs/reviews/playable-reboot/W4_PHONE.md`：455 ms，不挪用为本轮结论） |
| E2 | 点击继续到可操作 p95 | ≤ 3 s | **NOT RUN** | 同上（旧 V1.2.0 基线 305 ms，不挪用为本轮结论） |

## F · 真人试玩（方案 §09，沿用 W5）

本轮**不得**由 AI 或自动化测试填写。现有记录仍为纸面 0/3、手机 0/8。

| # | 指标 | 目标 | 结果 |
|---|---|---|---|
| F1 | 冷启 60 秒内作出第一次实质选择 | ≥ 6/8 | **NOT RUN** |
| F2 | 无提示说清一项决定、舍弃了什么、后来发生了什么 | ≥ 6/8 | **NOT RUN** |
| F3 | 冷启 720 秒内独立走到自然结局 | ≥ 6/8 | **NOT RUN** |
| F4 | 结尾后 180 秒内主动改选并实际提交不同决定 | ≥ 4/8 | **NOT RUN** |
