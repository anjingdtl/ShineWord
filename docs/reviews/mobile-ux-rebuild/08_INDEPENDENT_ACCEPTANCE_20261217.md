# V1.3.0 移动端首轮独立验收

2026-12-17 ｜ ShineWord ｜ `main@95162be` ｜ Android Debug 1.3.0 / 1030000

**验收结论为 FAIL，暂缓整体放行。** 账房标准路线已实现五次决定、八次决策点按、三次确认、零强制遮罩。最优先处理的四项是配置覆盖、切换预览后误提交、自写候选误提交、联网输入框随键盘消失。前者来自内存故障注入，后两类误提交在交付包上复现，联网输入来自真实 TSX 的模拟渲染。

本轮依据 [交互方案 §04、§05、§07、§09](../../mobile-ux/README.md)、[原验收矩阵](02_ACCEPTANCE_MATRIX.md)、[最终建设报告](07_FINAL_REPORT.md) 复核。保留首轮原始记录。本次独立结论只覆盖下文列明的路径。交付代码、已有存档、配置和交付 APK 均未改动。[下一轮施工提示词](09_CLOSEOUT_PROMPT.md) 可以直接交给本机 agent。

## 1　已独立验证

| 验收对象 | 结果与证据 |
|---|---|
| 版本、核心、移动端类型 | **PASS**。Node 24.18.0，`npm run verify:core` 共 1489 项通过，0 失败、0 跳过。版本与 mobile typecheck 退出码均为 0。[门禁结果](evidence/independent-20261217/gates.txt) |
| 规则路径 | **PASS**。`node tests/helpers/traceTicket.cjs` 覆盖 457 个终局，其中密核 17、公开 80、让票 180、独渡 180。该计数来自规则推演。 |
| 独立包与交付件 | **PASS**。为保留构建时间和原包，使用已有版本文件运行打包脚本同参数的 `assembleDebug --stacktrace -PshinewordStandaloneDebug=true`，增量构建成功，254 项中执行 8 项。输出 APK 和内置 JS 分别与交付件同哈希。签名、16 KB 对齐校验、安装和冷启动通过。未重新运行会写版本时间和覆盖交付件的 npm 外层脚本。 |
| 首启与标准线 | **PASS**。无配置冷启 [选账房](evidence/independent-20261217/02-start.png) 一次，首次承诺再一次。另开干净路线复核「许诺 → 查票根 → 联署 → 递状 → 密核补票」，查验最高为 6。身份、另开新局、滚动单列。实际 8 次决策点按，包含 3 次确认，并有 5 次滚动。未出现强制遮罩。[逐步记录](evidence/independent-20261217/route.txt) · [尾声](evidence/independent-20261217/R15-harbor-confirm.png) |
| 返回、重启和失败 | **PASS，限所测条件**。仅展开查验时系统返回收起。最后一个号 [显示无时间补抄](evidence/independent-20261217/16-verify-risk.png)，确认前强停后一次继续仍 [剩一号](evidence/independent-20261217/18-resumed.png)。再次主动确认后掷出 [3、3，查验失败](evidence/independent-20261217/22-rolled.png)，进入分头赶路，后续完成 [一票送人](evidence/independent-20261217/28-ending.png)。尚有余额时的补抄路径沿用首轮证据。 |
| 分支与书库 | **PASS，限所测条件**。从第 2 次决定前另开，[新路线](evidence/independent-20261217/34-fork.png) 与 [原结局同时可见](evidence/independent-20261217/67-progress.png)。另以渡工开局。无模型 [书库说明](evidence/independent-20261217/69-empty-library.png) → 模型连接 → [系统返回仍在书库](evidence/independent-20261217/71-cancel.png)。本轮未填写真实配置，B13 保存返回仅有首轮记录，损坏配置恢复另见 U01。 |

交付件为 `dist/apk/debug/ShineWord-V1.3.0-debug.apk`，110,591,819 字节，SHA-256 为 `5CA1AB875236B2836E46D521ED13163D7DAECD03A2E52FC0354998CBBA6EF88D`。本轮使用独立临时数据目录的 ShineQA，API 37、x86_64、320 dpi，实测 360×720 dp @1.0 和 360×640 dp @2.0。以同一 APK 执行 `adb install -r`，未卸载或清除任何已有应用数据。操作从 UI 树定位，中文通过仓库非密码输入测试工具写入。已关闭隔离实例。

## 2　四项优先阻断

### U01　新建模型可能覆盖整个配置集合并复用旧凭据引用 · FAIL

在 [profileStore.ts](../../../mobile/src/profileStore.ts#L195) 中，`prepareProfile` 对无 id 的保存捕获所有读取异常，再按空集合分配首条配置。首条使用固定的默认凭据引用。写入用户新的端点时，密钥为空会查询旧引用，有新值会先写回旧引用。之后 `publishProfile` 用新集合覆盖原集合。

用两条正常合成配置作为基线，分别注入一次读取失败、追加一条格式损坏记录，再保存不同端点。两种故障各测有输入和无输入。**4/4 均接受保存，两条原配置均不再出现，只剩一条新配置**。空输入时沿用旧引用，有输入时旧凭据槽改变。[复现脚本](evidence/independent-20261217/profile-probe.cjs) · [四组输出](evidence/independent-20261217/profile-probe.jsonl)

这是内存中的合成故障，未调用网络，未访问系统密钥，未发现真实外发证据。暂不建议在此版本重新保存真实连接。收尾标准为临时错误零写入，损坏恢复保留完好配置，新增端点禁止隐式借用或覆盖旧凭据。部分写入失败可安全恢复。原 B13 成功返回书库无法证明 A9 安全。

### U02　已展开行动的标题可绕过确认 · FAIL

账房许诺后，点「查票根」，改点「具结调底账」。此时页面出现「收起 / 就这么做」，余 2 号。**再次只点「具结调底账」标题**，直接获得具结和证据，余 1 号。全程没有按「就这么做」。普通风险行「查票根」二次点标题则仍展开。[初始预览](evidence/independent-20261217/36-risk.png) · [改选后](evidence/independent-20261217/37-switch-direct.png) · [点标题后](evidence/independent-20261217/38-title-only.png) · [风险行复点](evidence/independent-20261217/07-reselect.png)

[HarborScreen.choose](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L216) 在切换到平时可直做的行后，再点同一行会执行 `commit`。先处理已展开行的收起语义。展开期间仅独立确认可提交，读屏标签和视觉状态必须一致。

### U03　「选一项看代价」实际会提交 · FAIL

- 渡工票口，点「自己写」，再点输入框，输入「答应为阿苇保密」。提示「选一项看代价」，点候选就进入票柜。[点前](evidence/independent-20261217/64-exact.png) · [点后](evidence/independent-20261217/65-commit.png)
- 账房票柜输入无法匹配的 `abc`，点「请排队的人联署」直接花掉 1 号。[候选](evidence/independent-20261217/12-no-match.png) · [结果](evidence/independent-20261217/13-candidate.png)
- 360×640 @2.0，渡工票柜输入「能不能不公开她的名字也补票？」。收起键盘再聚焦，候选标题在屏外，点屏幕上仅剩的代价说明就执行了联署。[只露代价](evidence/independent-20261217/84-big-reopen.png) · [余号变 1](evidence/independent-20261217/85-cost-only.png)。此处实际提交的是联署，未观察到公开交证。

[自写候选](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L432) 复用了正文行，[点击](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L313) 没有传入草稿。打字本身没有消耗。自写候选应一律先明确原话、拟执行事项、代价和下一步，再由独立按钮提交。正常正文的一按行动要保留。

### U04　联网普通与冲突回合的输入区随键盘卸载 · FAIL（组件条件复现）

[PlayScreen](../../../mobile/src/ui/screens/PlayScreen.tsx#L287) 的滚动页脚和 [固定区域](../../../mobile/src/ui/screens/PlayScreen.tsx#L326) 都以 `!keyboardVisible` 为挂载条件。两个输入框均已迁入 [PlayActionArea](../../../mobile/src/ui/features/play/PlayActionArea.tsx#L112)。模拟 `keyboardDidShow` 后，普通 / 冲突 × 常规 / 大字四种组合中，`play-composer`、`play-submit` 均从 1 个变为 0 个。

[渲染探针](evidence/independent-20261217/keyboard-probe.cjs) 读取当前 TSX，用替身提供 hooks、平台组件和控制器，只验证条件渲染。[四组结果](evidence/independent-20261217/keyboard-probe.jsonl) 不包含 Android 输入法、真实焦点或模型请求。下一轮须用模拟联网场景在设备上实际打字、换行、返回、改写和提交。

## 3　回看、返回和布局仍有失败项

| 编号 | 复现与判定 | 修复后应看到 |
|---|---|---|
| U05 · 回看 · **FAIL** | 从结局回看递状，正确打开第 4 条，点「看完整记录」[仍仅第 4 条](evidence/independent-20261217/32-still-focused.png)，重选[回看标签才显示多条](evidence/independent-20261217/33-reselect-tab.png)。另一条路线第 2 步打开过记录，第 3 步联署后[仍只列两条](evidence/independent-20261217/48-stale.png)，走到密核补票后点因果回看，[提示没有找到](evidence/independent-20261217/57-missing-cause.png)。点完整记录[只恢复了第 4 条](evidence/independent-20261217/58-refreshed.png)。 | [JournalView](../../../mobile/src/ui/features/story/JournalView.tsx#L175) 解除单条过滤，再按战役、分支、已提交版本刷新 [历史缓存](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L243)。完整经历五条可达，原线无改写。 |
| U06 · 返回与焦点 · **FAIL** | 展开 [查票根](evidence/independent-20261217/S05-preview.png) → [打开手记](evidence/independent-20261217/S06-overlay.png) → [系统返回一次仍在手记](evidence/independent-20261217/S07-one-back.png) → [二次返回才离开](evidence/independent-20261217/S08-two-back.png)。第一次消掉下层预览。手记可见时，UI 树仍暴露背后的可点击确认。 | [返回处理](../../../mobile/src/ui/features/harbor/HarborScreen.tsx#L108) 优先处理实际最上层。只让顶层参与读屏，关掉手记恢复刚才的行、焦点和预览。另核验联网 [页头返回](../../../mobile/src/ui/screens/PlayScreen.tsx#L213) 当前固定去冒险，需区分来源和主动回首页。 |
| U07 · 首屏、自写与热区 · **FAIL** | 默认字号[票口](evidence/independent-20261217/03-ticket.png) 自写仅露 12 px，即 6 dp。票柜只露一个完整行动，点[查票根](evidence/independent-20261217/05-tap-inspect.png) 还需滚动才看到[风险和确认](evidence/independent-20261217/06-preview.png)。首次点自写[不唤起键盘](evidence/independent-20261217/10-write.png)。[看骰式](evidence/independent-20261217/22-rolled.png) 的完整可点范围为 78×96 px，即 39×48 dp。[骰式组件](../../../mobile/src/ui/features/story/DiceResult.tsx#L74) 仅设最小高度。 | 常规屏减小图景、按当前行局部滚动，保留完整文案。自写一次进入编辑。触控两维均至少 48 dp。大字[手记末项只露边缘](evidence/independent-20261217/87-journal.png)，[横滑可到](evidence/independent-20261217/88-tabs-after.png)，需补可发现提示或换行。 |

[UI 树节选](evidence/independent-20261217/ui-extract.jsonl) 按截图文件名关联。坐标为像素，除以 2 得 dp。部分滚动容器会返回屏外或被裁切节点，不能把这类边界当完整热区。U07 的「看骰式」取完全可见控件。U06 的后台节点是否能被 TalkBack 实际激活留待真机验证。

## 4　对首轮矩阵的复核意见

- **可保留的 PASS** 包括上述工程门禁、B01–B03、标准线 B07、所测结局展示、预览前中断后一次续玩、B12 无模型安全返回。原 B04 有号失败后补抄、主题、删除取消等未在本次全部重做，继续标注首轮证据来源。
- **需要重开的 PASS** 包括 A6/A7/A9、B05、B09、C 的全场景结论和 A10。A5 全部操作可达及 B13 恢复安全的证据不足。A3 标准线零遮罩成立，切换预览后的确认保护失败。12 张截图不能据以证明每个字号下的键盘、手记、返回和全部热区通过。没有证据表明全部 12 格都坏了。
- **B11/B14/B15 拆开验收**。真实服务按首轮记录为 BLOCKED，本次未调用。合成 TXT 选书与取消、同源复用、种子世界本地开局、假服务异常和强停恢复均可先做，设备链路记 NOT RUN。B15 已有 U04 的组件级 FAIL。补查未推荐行动、建议改写解绑、过期候选、冲突选目标、训练、物品和预算授权。
- **A8 美术待评**。现包有随场景变化的矢量图，[票口](evidence/independent-20261217/03-ticket.png) 和 [尾声](evidence/independent-20261217/R15-harbor-confirm.png) 可玩。原报告的图像服务 403 为旧记录，本轮未调用。按方案评估构图、人物、道具、层次与实际结局，优先打磨现有原创矢量，保留无图可玩。不能把某种出图工具可用性当作唯一验收条件。
- **E1/E2、F1–F4 仍为 NOT RUN**。没有本版分条件样本，未计算 p95。[真人观察](../playable-reboot/W5_PLAYTEST.md) 纸面 0/3、手机 0/8，均表示未采集。低端实体机、真实 TalkBack、声音和振感、长标题、主题全路径、旧版续档及其余故障注入也不能从本轮抽查推断已通过。
- **记录范围**。旧 [06_HANDOFF](06_HANDOFF.md) 属施工中间态，[07_FINAL_REPORT](07_FINAL_REPORT.md) 的「未提交」随后已变化，验收时 HEAD 为 `95162be`。[progress.md](../../../progress.md) 当前标题仍为 V1.2.1。首轮图稿与设备证据在本机工作区可见，部分目录未被 Git 跟踪，交接时核对可用性。

## 5　复验方式

在仓库根目录执行以下命令。两个诊断脚本只负责复现当前缺陷，输出需按上文解释，退出码 0 仅说明脚本执行成功。修复时另建带断言的正式回归测试。

```powershell
npm run verify:core
npm run verify:version
npm run typecheck --prefix mobile
node tests/helpers/traceTicket.cjs
node docs/reviews/mobile-ux-rebuild/evidence/independent-20261217/profile-probe.cjs
node docs/reviews/mobile-ux-rebuild/evidence/independent-20261217/keyboard-probe.cjs
```

[证据目录](evidence/independent-20261217/) 留有 53 张所选隔离环境截图、探针和输出。完整本地过程日志仅在本机 `test-logs/ux-acceptance-20261217/`。本轮未使用付费模型、真实密钥或私人小说，未修改生产代码、原测试或旧验收文件。
