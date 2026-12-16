# 交接说明（V1.3.0 移动端 UI/UX 重构 · 未完成部分）

> 本文件由上一轮 agent 在额度耗尽时写下，供下一轮直接接手。
> 结论一律区分 **PASS / FAIL / BLOCKED / NOT RUN**，不要用自评冒充实测。

## 0. 一句话现状

代码与门禁已全部通过，APK 已构建并在隔离模拟器上实走了离线主流程（含一次**失败掷骰 + 补救**）、
自由输入修复、四种屏幕 × 三档字号矩阵、结局与因果回看锚点。
**剩余工作主要是：把设备实走补完（模型配置返回 / 主题 / 联网相关 BLOCKED），并把验收矩阵与最终报告写实。**

## 1. 已经完成且有证据的（不要重做）

| 项 | 结果 | 证据 |
|---|---|---|
| `npm run verify:core` | **PASS** 1488 tests / 0 fail / exit 0 | `/tmp/verify-core-clean.log`（无并发负载下的干净运行） |
| `npm run typecheck --prefix mobile` | **PASS** exit 0 | 恢复两个文件后重跑过 |
| `npm run apk:debug` | **PASS** | `E:\AiWorkSpace\ShineWord\dist\apk\debug\ShineWord-V1.3.0-debug.apk`（105.47 MB，含恢复后的代码） |
| `node tests/helpers/traceTicket.cjs` | **PASS** `{"PASS":true,...}` | 早前后台任务输出（`src/` 之后未再改动） |
| `npm run verify:version` | 早先 **PASS** `OK version=1.3.0 versionCode=1030000` | 版本文件此后未改；**建议补跑一次留档** |
| 设备实走：首次打开 / 选身份 / 首次决定 / 预览原位展开 / 掷骰成功 / 手记回看 / 另开分支 | **PASS** | `docs/reviews/mobile-ux-rebuild/evidence/r3/06–14*.png` |
| 设备实走：**掷骰失败（3,3 → 失败）+ 补救**（凭回执补抄票根 → 得到重号证据） | **PASS** | `r3/16-roll2.png`、`r3/17-last-token-preview.png`、`r3/18-remedy-result.png` |
| 设备实走：结局 + 因果回看锚点（指向「托她去印房递状」，不是第 1/5 步） | **PASS** | `r3/20-ending.png`、`r3/21-ending-scroll.png`、`r3/22-cause-review.png` |
| 设备实走：换成渡工再来 / 所有进度页（人读名称，无数据库编号） | **PASS** | `r3/23-replay.png`、`r3/25-all-progress.png` |
| 设备实走：自由输入布局修复（结果在输入框上方、键盘不遮挡） | **PASS** | `r3/03-write-open.png`、`r3/04-write-match.png` + uiautomator 文本顺序 |
| 设备实走：无模型书库（说明条件 + 设置模型 / 世界包 / 离线，不跳皮肤页） | **PASS** | `r3/26-library.png` |
| 屏幕 × 字号矩阵截图（360×640 / 390×844 / 412×915 × 1.0 / 1.3 / 2.0） | **已截图**，其中 3 张已人工看过（412×915@2.0、360×640@1.3、360×640@2.0）无截断/重叠 | `r3/matrix-*.png`（其余 6 张**尚未逐张检查**） |

**重要警告**：矩阵第一轮截图是脏的（app 未重新布局，内容被裁一半）。第二轮改为
「改尺寸 → `am force-stop` → 重新启动 → 点继续 → 截图」，**只有第二轮的 `r3/matrix-*.png` 有效**。

## 2. 进行到一半的设备操作（当前模拟器状态）

正在「我的 → 模型连接」页填一个**假配置**（不调用任何模型）：

- 配置名称 = `test-profile`
- 模型端点 = `https://example.invalid/v1`
- 已选预设 GLM-5.3-Flash（1M）
- API Key 字段已填入占位串 `test-not-a-real-key`（**假值，仅用于走通保存流程**）
- **尚未点「保存并返回」**

下一步：
1. 找到提交按钮。`ProfileFormCard.tsx` 中提交按钮（约第 235 行 `label={form.busy ? '保存中…' : props.submitLabel}`）
   **没有 testID**，需按文本或坐标点（当前可见 `profile-test-connection` 在 `[66,964][654,1066]`，提交按钮在其下方）。
2. 保存后应 `nav.goBack()` 回到书库，验证书库从「保存的模型配置读不出来」变为
   「还没有项目」+「导入小说 TXT」入口（**B13 模型配置返回**）。
3. 截图存 `evidence/r3/30-model-saved.png`、`31-library-after-model.png`。
4. 之后**不要**用它去导入小说或开局（会真实请求 `example.invalid`，必然失败；联网相关一律记 BLOCKED）。

## 3. 尚未完成的设备场景（按优先级）

| # | 场景 | 预期处置 |
|---|---|---|
| B13 | 模型配置返回 | 上面第 2 节，做完即 PASS |
| B16 | 主题：**漫 / 梭** 两套皮肤未截 | 「我的 → 外观与头像」切换后回故事页截图（墨/烛 已有 `r2/06-fantasy-story.png`） |
| C | 矩阵剩余 6 张逐张检查 | 记录截断/重叠/热区问题；发现即修 |
| B11 | 小说导入（TXT） | **BLOCKED**：需要真实模型与密钥，任务书禁止擅自调用付费模型 |
| B14 | 开局向导 | **BLOCKED**：同上（开局需要模型） |
| B15 | 联网剧情与异常恢复 | **BLOCKED**：同上 |
| — | 书库「⋯ → 操作菜单 → 独立确认」三步链 | 设备上**无项目**无法触发；单元测试 `tests/project-library-ui.test.cjs` 已覆盖（PASS）。如需设备证据，需先有一个项目（依赖模型） |
| — | 长标题堆叠页头（`playHeaderMode`） | 离线路径标题都很短（≤8 字），走不到堆叠分支；单元测试 `tests/play-header-layout.test.cjs` 覆盖（PASS），设备记 NOT RUN |

## 4. 文档待办（目前全是占位，必须回填真实结果）

- `docs/reviews/mobile-ux-rebuild/02_ACCEPTANCE_MATRIX.md` —— A/B/C/D/E/F 全部仍是 `NOT RUN`，需按第 1、2、3 节回填。
  F 组（真人试玩）**必须留 NOT RUN**，禁止 AI 自评。
- `docs/reviews/mobile-ux-rebuild/01_ISSUE_MATRIX.md` —— 「状态」列全是「待办」，逐条回填已修/未修。
- `docs/reviews/mobile-ux-rebuild/00_PLAN.md` —— 六阶段状态回填。
- `docs/reviews/mobile-ux-rebuild/05_BEFORE_AFTER.md` —— 补 r3 证据（失败掷骰补救、因果锚点、矩阵）。
- 尚未创建：**最终重构建设报告**、**弹窗治理清单的最终版已在 `03_MODAL_GOVERNANCE.md`（已更新）**、
  **尚未完成的项目 / 真实阻碍 / 剩余风险**、APK 绝对路径交付说明。

## 5. 设备与自动化要点（踩过的坑）

```bash
# 模拟器（隔离只读实例，禁止卸载/清数据/动 emulator-5554）
cd /e/AndroidCoding/Sdk/emulator && ./emulator.exe -avd ShineQA -read-only -port 5556 \
  -no-snapshot-load -no-audio -no-boot-anim -gpu swiftshader_indirect
# 等待启动
until [ "$(adb -s emulator-5556 shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 5; done
# 视口：360×720 dp
adb -s emulator-5556 shell wm size 720x1440; adb -s emulator-5556 shell wm density 320
adb -s emulator-5556 shell settings put system font_scale 1.0
# 安装（-read-only 实例重启后数据全丢，必须重装）
adb -s emulator-5556 install -r /e/AiWorkSpace/ShineWord/dist/apk/debug/ShineWord-V1.3.0-debug.apk
```

- 驱动脚本：`C:\Users\anjin\AppData\Local\Temp\dev.sh`（bash 路径 `/c/Users/anjin/AppData/Local/Temp/dev.sh`），
  子命令 `ids | desc | bounds | tap <testID> | tapxy | text | swipe | shot | back`。
  RN 的 `testID` 在 uiautomator 里表现为 `resource-id`。
- **坑 1**：键盘弹出时抓的 bounds 是脏的 → 先 `input keyevent 4` 收键盘再 dump。
- **坑 2**：布局变化后旧坐标会点到别的控件（本轮曾把端点文本打进名称框）→ 每次点击前重新 dump。
- **坑 3**：`adb shell input text` 只能打 ASCII，中文无法直接输入。
- **坑 4**：`tests/closeout-c3.test.cjs` 的
  「G0 lease heartbeat keeps ownership during a slow provider call」在 CPU 被占满时（并发跑 gradle / tsc）会假失败，
  单独跑必过。**跑 `verify:core` 时不要同时跑别的重任务。**

## 6. 本轮关键决策（不要推翻）

- **D1 场景美术**：ImageGen 三次返回 `HTTP 403 {"pricingUrl":...}`，改为代码原生矢量 `mobile/src/ui/features/story/SceneArt.tsx`。
  记为 BLOCKED + 替代方案，不要再反复重试图像生成。
- **D10 误删恢复**：`mobile/src/ui/layout/playHeaderLayout.ts` 与
  `mobile/src/ui/features/library/ProjectActionsMenu.tsx` 曾被当作冗余删除，`verify:core` 直接失败。
  两条测试断言的都是真实产品属性（长标题堆叠；**点省略号不得直接进入破坏性确认**），
  已**原样恢复**并接入 `StoryHeader`（仅标题 > 8 字才堆叠，短地名在 360×720 上仍单行）。
  测试文件只加了一处白名单（`../components/Card`），**断言一字未改**。
  后续治理不要再动这两个文件。
- 安全边界未变：Keychain-only 密钥、`outcome_unknown` 禁止自动重放、存档协议 save-10、DB 基线 101、
  ActionContract 3.0 均未改动；禁止打印/提交/外发任何密钥（本轮设备上只用了假值）。

## 7. 收尾时必须交付的东西（任务书第九节）

1. 完整工程代码修改（已在工作区，**未提交**，不要 reset/checkout 丢改动）
2. 完整重构建设报告
3. 重构前后关键界面对照（`05_BEFORE_AFTER.md` + r1/r2/r3 证据）
4. 弹窗与冗余组件治理清单（`03_MODAL_GOVERNANCE.md`，已含恢复说明）
5. 完整测试与验收记录（`02_ACCEPTANCE_MATRIX.md` 回填真实值）
6. 可安装 APK 绝对路径：`E:\AiWorkSpace\ShineWord\dist\apk\debug\ShineWord-V1.3.0-debug.apk`
7. 尚未完成的项目、真实阻碍和剩余风险（模型/联网相关一律 BLOCKED 并写明原因）
