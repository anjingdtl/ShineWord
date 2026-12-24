# ShineWord 手游 UI/UX V2 停工进度

2026-12-24，世恒哥要求停止施工并交接。当前为本地开发快照，**尚未完成设备验收，不可据此发布**。本页与 [接手提示词](HANDOFF_PROMPT.md) 一起使用。尚未出具 FINAL_REPORT.md。

## 一、接手现场

- 仓库 `E:\AiWorkSpace\ShineWord`，分支 main，开工与停工 HEAD 均为 `6fea86975c72e420b10bca9610571c87b46d0c02`。版本 1.3.1，versionCode 1030100。无提交、推送、PR 或历史重置。未修改版本号或 CHANGELOG。构建生成的 `mobile/src/version.json` 有时间戳差异。
- 最初已有未跟踪的 [V2 方案](../../mobile-ux/V2_GAME_FEEL_PLAN.md) 和 [交互原型](../../ui-prototype/mobile-game-feel-prototype.html)，均保留。原始需求在本机 `C:\Users\anjin\.codex\attachments\cb2c85da-2572-44e0-a9c1-7c0a0c4793a0\已粘贴的文本.txt`。
- 停工时 `git diff --stat` 为 55 个已跟踪文件，新增 2544 行、删除 1445 行。另有未跟踪的 6 个舞台组件、战盘 board.ts、tests/mobile-v2.test.cjs、27 张 WebP 和本目录。只看 diff 会漏文件。未暂存，勿清理、覆盖或切换工作区。
- 日志、原包备份、取证工具和原始截图在本机 `test-logs/v2/`，被 Git 忽略。换机或另建 worktree 无法自动取得。严禁提交整个目录、APK、签名文件、存档或测试密钥。

## 二、已落地的代码

| 范围 | 实现及阅读入口 | 当前证据边界 |
|---|---|---|
| P0 基础 | mobile 引入 gesture-handler 2.31.1、reanimated 4.3.1、worklets 0.8.1，配置 Babel 及根视图。ShineWordResponseModule.kt 与 QuayResponse.ts 提供合成短音、振动、静音偏好和三档节奏。tokens.ts 与 ornaments/specs.ts 扩展四套主题。 | 双 ABI Debug 已构建，音色听感、真实触感及 API 24 设备降级未验。 |
| P0 离线 | mobile/src/ui/features/story 下 DynamicStage、StageParticles、StoryTheater、ThumbActionDock、JournalSheet、TimelineReview。ChoiceList 与 DiceResult 负责预览、防误触、长按、真实骰面和印章。HarborScreen 组装四拍、分区阅读、2 倍字体自然滚动、手账与回看。mobile/src/adventure.ts 查询历史分支。 | 设备实走到第二次决定完成。看到查票根风险、真实骰面、凭据与因果轴。首次选项取自较早构建。尚缺终包从开局到结局与实际分叉的连续取证。 |
| P1 回合 | src/application/campaign/session.ts 向 src/application/game/v2Turn.ts 透传 onProgress，发出 planning、roll_committed、narrating、narrative_delta、committed。骰子数组复制，观测器失败隔离。mobile/src/runtime.ts 读取恢复骰，usePlayController 与 PlayScreen 接入等待、回响、逐项未知请求授权。 | 当前底层缓冲结构化响应，分句仅来自已校验并提交的正文。事件在同一轮同步派发，可能被 React 合并。TurnCard 按段淡入，尚未证明实时逐字流式呈现。 |
| P1 游玩与冲突 | NarrativeFeed、PlayActionArea、GameInfoPanel 与 encounter 下顺位、地块、棋子、锁敌、战术和伤害差值。 | 纯函数与组件回归已过。未实走联网长篇或设备战局。要检查实际点击、合法动作、NPC 推进、回看和键盘遮挡。 |
| P2 局外与皮肤 | AdventureShelf、CampaignsScreen、LibraryScreen、ProjectCard、OpeningScreen、QuickOpeningIdentity/Confirm、ProfileScreen、SettingsSectionScreen、ThemeGalleryScreen。主题画廊读取最近已提交骰点，无骰时只展示待命状态。单世界主题继承及全局隔离有组件测试。 | 画廊及主题截图只有部分取证。书库、创角、单世界实机切换未完成。 |
| 美术 | mobile/src/assets/stage/ 下 7 张离线场景、4 张人物、16 张四主题氛围图，合计 1,644,642 字节。复用已有 40 张头像。生成说明见 [ART_PROMPTS.json](ART_PROMPTS.json)，本机预览为 test-logs/v2/tiles.jpg。 | 已检查拼图和 APK 资源条目，未完成所有场景逐屏验收。 |

未改 save-10、SQLite 101 基线、ActionContract 主版本、llmLedger、Keychain 策略、playHeaderLayout.ts 或 ProjectActionsMenu.tsx。没有使用真实付费模型或私人小说。设备只做同签名升级，没有卸载或清数据。

## 三、自动化与构建记录

所有路径相对 `test-logs/v2/`。阶段前缀 p0、p1、p2、final 分别对应四轮，结果汇总见 `*-results.log`。最终复测只有测试夹具变化，沿用 p2-apk.log 对应的应用构建。

| 命令 | P0 | P1 | P2 最新有效结果 |
|---|---|---|---|
| npm run verify:version | PASS | PASS | PASS，final-version.log |
| npm run typecheck --prefix mobile | PASS | PASS | PASS，final-types.log |
| npm run verify:core | 1514/1514 | 1522/1522 | PASS，1523/1523，0 跳过，final-core.log |
| npm run apk:debug | 48.54 MiB | 55.71 MiB | PASS，55.73 MiB，p2-apk.log，BUILD SUCCESSFUL in 2m 23s |
| node tests/helpers/traceTicket.cjs | PASS | PASS | PASS，final-trace.log，账房 210、渡工 247，共 457 条终局，132 条无骰，undecided 180 |
| 相关定向测试 | 已纳入核心 | 23/23 | PASS，45/45，final-new.log |

定向复跑命令如下。

```powershell
node --test tests/project-library-ui.test.cjs tests/mobile-ux-round2.test.cjs tests/mobile-v2.test.cjs tests/m2-loop.test.cjs tests/play-recovery.test.cjs tests/phase6-campaign-style.test.cjs
```

**失败与迁移记录**　p2-core.log 首轮 1522/1523，ProjectCard 旧夹具缺少 themeForWorld。已补夹具，断言书脊取当前世界色，暂停徽章从“状态：已暂停”迁为“已暂停”，保留三步删除测试。mobile-ux-round2 的 U07 迁移舞台高度、极速模式定位动画预期，U04 改为独立 play-dock。新增测试覆盖观察事件只读、落库骰一致、恢复复用同骰、未知请求不自动重发、主题、战盘与世界覆盖。测试中的主题组合最低文本对比度为墨 4.604、烛 6.899、漫 4.574、梭 5.505，主按钮分别为 4.769、8.561、5.657、12.715。仅代表所测色对，未对所有图片叠层和热区签字。

## 四、安装包

| 项目 | 基线备份 | 当前 P2 Debug |
|---|---|---|
| 本机路径 | test-logs/v2/baseline.apk | dist/apk/debug/ShineWord-V1.3.1-debug.apk |
| 字节数 | 110,621,747 | 58,435,127 |
| SHA-256 | `5f12cafe6b4d85e109876ebb9745c19d414ab17a5c79c930b333efd72ab1ddd4` | `93c429ddd2a29088bc092df70b7177b3e3e8dbaf687bc678dd1bffbec852d2c9` |
| ZIP 各项解压后总字节 | 117,187,442 | 145,456,991 |
| 其中 lib/ 字节 | 85,195,688 | 110,482,712 |

两包均含 arm64-v8a、x86_64。独立 Debug 启用 JNI 库压缩，APK 减少 52,186,620 字节，解压合计增加 28,269,549 字节。需另核相同打包口径的体积增量、实际安装占用及启动开销，不能直接判定原方案的 3.5 MB 增量目标全部达标。尚未核对设备端 base.apk 哈希。Release 未构建。

## 五、设备和证据现场

- ShineQA 原先未运行。5554 授权异常的临时实例已停止。实际取证使用 `emulator-5556`，同一 ShineQA 的 `-read-only -no-snapshot -no-window` 实例。P2 通过 `adb -s emulator-5556 install -r` 成功升级。停工时保留该临时实例，关闭后临时进度可能丢失。先用 adb devices 和 emu avd name 核对，切勿默认连接其他设备。
- 已停止矩阵脚本，恢复并核对物理 1080×2400、密度 420、font_scale 1.0。上次处于“漫”主题。采集时密度为 320，像素尺寸为目标 dp 的两倍。脚本中没有自动恢复设置的 finally，接手时须注意。
- 原始证据在 `test-logs/v2/screens/`，每组为 PNG 和同名 JSON 控件边界。矩阵取证 **34/48** 组，另有 10 张大字滚动补图。该计数只表示文件对存在，未逐图核验。未复制进正式 evidence 目录。看图时核对实际主题、字号、滚动位置和前台页面，不能以文件名判通过。

| 主题 | 1.0× | 1.3× | 2.0× | 待补 |
|---|---|---|---|---|
| 墨 ink | 4/4 | 4/4 | 4/4 | 逐图检查 |
| 烛 fantasy | 4/4 | 4/4 | 4/4 | 逐图检查 |
| 漫 manga | 4/4 | 4/4 | 2/4 | 390×844、412×915 的 2.0× |
| 梭 scifi | 0/4 | 0/4 | 0/4 | 4 个尺寸 × 3 个倍率 |

矩阵命名为 `grid-主题-宽x高-倍率.png`，大字补图加 `-choices`。四个尺寸为 360×640、360×720、390×844、412×915。其他候选证据有 home、resume、risk、roll-result、journal、item、timeline、stage、gallery-fantasy、gallery-manga 和 gallery-roll-*。p0-*、p1_home、probe 是早期构建。跳过脚本输出 beat not captured，不能认定跳过已验证。360×640 的骰盘在初始视口下缘有截断，需核查滚动可达性及优化首屏。2.0× 已改成同一滚动流，仍应验证预览、确认和键盘。

## 六、接续顺序

1. 保留现有文件，核实模拟器、前台场景和 APK 哈希。优先补缺失的 14 组，复核其余截图。若再次改动 App 或重新构建，按新哈希另存证据，避免混用。
2. 用最终 APK 重新实走《雾津》五次决定、长按与单击、骰盘快进、凭据联动、时间线跳转和另开路线、原进度保留、自写与返回、极速及系统 Reduce Motion。核查滚动时不抢读者位置、48 dp 热区和四主题实际对比度。当前仅检查了部分截图。
3. 补书库、创角、主题覆盖和本地模拟联网战局。已用 tests/helpers/phase95SyntheticArchiveGenerator.cjs 生成 QA-V2-1224.json 和 QA-V2-1224.zip，仅在 test-logs/v2，未导入。可用 tests/helpers/phase95LocalMockServer.cjs 进行本机 mock，未启动。不要触及用户原有配置、书籍、存档或真实服务。缺少可用测试战局时明确记录阻塞。
4. 本机临时工具 qa.py 用无障碍树节点定位，build.ps1 构建测试辅助包。TextInput.java 在最后一次安装辅助包后改过，未重新构建。matrix.py 依赖当前场景，默认会重复覆盖同名图，先修改为仅补缺项或另存。finish.py、picker.py 未运行，使用前检查现场和脚本。不得把临时工具、密钥、测试存档整目录入库。
5. 未完成项还包括声振、帧率、低端机与真机、W5 真人观察、完整收尾验收。正式报告应按 PASS、FAIL、BLOCKED、NOT RUN 逐项写出证据，列 APK、门禁、差异清单、风险和发布建议。真实付费服务未调用。保持本地待审。
