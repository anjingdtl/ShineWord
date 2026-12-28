# ShineWord V2 第三轮修复 · Android 设备实测与视觉验收（DEVICE_QA）

> 本文件由 `test-logs/v2-r3/build_device_qa.py` 根据实测生成的 JSON/节点边界数据自动汇总。精选截图位于本目录 `evidence/`，完整原始截图与节点 JSON 在本机 `test-logs/v2-r3/final-evidence/`（`.gitignore` 忽略）。

## 一、设备与终包身份

- **AVD 名称**：`ShineQA`（每轮脚本启动均执行 `adb -s emulator-5556 emu avd name` 断言等于 `ShineQA`，不凭端口号判断）
- **设备序列号**：`emulator-5556`（Android 17 / API 37，物理 `1080×2400`、density `420`）
- **安装方式**：全程 `adb -s emulator-5556 install -r` 同签名升级，**从未卸载、从未清除数据**
- **终版 Debug APK**：`dist/apk/debug/ShineWord-V1.3.2-debug.apk`
  - 版本：`V1.3.2` / `versionCode 1030200`
  - 文件大小：`52,380,613` B（`49.95 MiB`）
  - SHA-256：`87bdcd94dff840cb527117bd32091c54c31a355017a6a7cf54c1f763b31a7988`（与设备 `/data/app/.../base.apk` 实测哈希一致）
  - 打包与签名：删除 `incremental/packageDebug` 增量缓存并强制重跑 `createBundleDebugJsAndAssets` 后干净重打包。前序记录中 `apksigner verify` v2 和 `zipalign -c 4` 均通过
- **模型配置与网络边界**：进入在线页前只读核对现有激活配置为 `LocalMock`（端点 `http://127.0.0.1:18591/v1`），并通过 `adb reverse tcp:18591 tcp:18591` 指向宿主机仅监听 `127.0.0.1` 的本地 Mock Provider（支持 SSE 与非流式、故障注入 `hold/drop`）。本轮仅使用合成材料和本机服务，未操作真实书档或调用付费模型。
- **证据隔离**：本页关键截图全部来自同一终包哈希 `87bdcd94dff840cb…`（每个脚本启动先核对设备安装包 SHA-256，不一致立即终止）。回退演练用的 `classic` 构建（SHA `18635bcb…`）单独存于 `test-logs/v2-r3/screens-classic/`，不与终包证据混用。

## 二、四主题 48 格视觉矩阵（4 主题 × 4 尺寸 × 3 字号）

测试页为离线《雾津》第 2 步「票柜」决策屏（主推荐完整代价卡 + 自写胶囊 + 风险行内预览）。每格记录常态（未展开预览）与展开 `查票根` 风险预览的首屏/滚动后确认键可见高度（单位 dp），并以 **DB 只读 `MAX(state_version)` 逐格链式比对 + 收起确认键消失**核验逐格收起和全库最大版本值不变。该统计量不能独立排除低版本分支在最大值以内的变化。路径 2、4 另查指定分支或全库计数。

综合 PASS 口径（公开写明，不把滚后可达冒充首屏免滚）：
- `1.0× / 1.3×`（非流式）：常态前 2 卡完整入视 + 自写入口完整 ≥48dp + 风险确认键 ≥48dp（首屏和滚后均达标）+ 收起干净 + DB `MAX(state_version)` 不变 + 具体代价在。
- `2.0×`（≥1.6 按方案 §3.1 进入单流自然滚动）：首屏风险确认键 ≥48dp + 常态向下自然滚动后自写入口可达 + 收起干净 + DB `MAX(state_version)` 不变 + 具体代价在；首屏不声称两卡免滚。

### 按字号倍率汇总

| 字号倍率 | 格数 | 常态前 2 卡完整入视 | 常态自写入口完整 48dp | 两卡+自写同屏免滚 | 风险首屏确认键 ≥48dp | 风险滚后确认键 ≥48dp | 最大版本不变且正常收起 | 具体代价说明在 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1.0× | 16 | 16 | 16 | 16 | 16 | 16 | 16 | 16 |
| 1.3× | 16 | 16 | 16 | 16 | 16 | 16 | 16 | 16 |
| 2.0× | 16 | 4 | 0 | 0 | 16 | 16 | 16 | 16 |

- 原始数据见 [逐格记录](evidence/matrix-48.json) 和 [分组汇总](evidence/matrix-48-summary.json)。2.0× 常态滚动后自写入口可见 **16/16**，按 `afterScrollPhraseVisible` 逐格统计。大字栏的横线代表低倍率未测该项。
- 48 格「展开风险预览态」通用安心句出现格数：**0 / 48**（从每格保存的 `risk-*.json` 实测 `texts` 统计；第 1 次显示与第 2 次起不显示的专项实证见第四节 D2）。
- 48 格风险预览态概率/成功率文本（`成功机会`/`成功率`）出现格数：**48 / 48**（证明精简通用说明后风险概率信息未丢失）。

### 48 格明细表

| 主题 | 视口 | 字号 | 舞台 art 高(dp) | 常态前2卡完整入视 | 自写入口 48dp | 大字滚后自写可见 | 风险首屏确认可见(dp) | 风险滚后确认可见(dp) | 概率行在 | 具体代价在 | 零推进收起 | 综合 |
|---|---|---|---:|---|---|---|---:|---:|---|---|---|---|
| ink | 360x640 | 1.0 | 147.0 | 是 | 是 | — | 49.0 | 49.0 | 是 | 是 | 是 | PASS |
| ink | 360x640 | 1.3 | 147.0 | 是 | 是 | — | 51.0 | 51.0 | 是 | 是 | 是 | PASS |
| ink | 360x640 | 2.0 | 68.0 | 否 | 否 | 是 | 60.5 | 60.5 | 是 | 是 | 是 | PASS |
| ink | 360x720 | 1.0 | 194.0 | 是 | 是 | — | 49.0 | 49.0 | 是 | 是 | 是 | PASS |
| ink | 360x720 | 1.3 | 194.0 | 是 | 是 | — | 51.0 | 51.0 | 是 | 是 | 是 | PASS |
| ink | 360x720 | 2.0 | 68.0 | 否 | 否 | 是 | 97.0 | 97.0 | 是 | 是 | 是 | PASS |
| ink | 390x844 | 1.0 | 228.0 | 是 | 是 | — | 49.0 | 49.0 | 是 | 是 | 是 | PASS |
| ink | 390x844 | 1.3 | 228.0 | 是 | 是 | — | 51.0 | 51.0 | 是 | 是 | 是 | PASS |
| ink | 390x844 | 2.0 | 68.0 | 否 | 否 | 是 | 60.5 | 60.5 | 是 | 是 | 是 | PASS |
| ink | 412x915 | 1.0 | 247.0 | 是 | 是 | — | 49.0 | 49.0 | 是 | 是 | 是 | PASS |
| ink | 412x915 | 1.3 | 247.0 | 是 | 是 | — | 51.0 | 51.0 | 是 | 是 | 是 | PASS |
| ink | 412x915 | 2.0 | 68.0 | 是 | 否 | 是 | 60.5 | 60.5 | 是 | 是 | 是 | PASS |
| fantasy | 360x640 | 1.0 | 147.0 | 是 | 是 | — | 48.0 | 48.0 | 是 | 是 | 是 | PASS |
| fantasy | 360x640 | 1.3 | 147.0 | 是 | 是 | — | 50.5 | 50.5 | 是 | 是 | 是 | PASS |
| fantasy | 360x640 | 2.0 | 68.0 | 否 | 否 | 是 | 60.0 | 60.0 | 是 | 是 | 是 | PASS |
| fantasy | 360x720 | 1.0 | 194.0 | 是 | 是 | — | 48.0 | 48.0 | 是 | 是 | 是 | PASS |
| fantasy | 360x720 | 1.3 | 194.0 | 是 | 是 | — | 50.5 | 50.5 | 是 | 是 | 是 | PASS |
| fantasy | 360x720 | 2.0 | 68.0 | 否 | 否 | 是 | 96.0 | 96.0 | 是 | 是 | 是 | PASS |
| fantasy | 390x844 | 1.0 | 228.0 | 是 | 是 | — | 48.0 | 48.0 | 是 | 是 | 是 | PASS |
| fantasy | 390x844 | 1.3 | 228.0 | 是 | 是 | — | 50.5 | 50.5 | 是 | 是 | 是 | PASS |
| fantasy | 390x844 | 2.0 | 68.0 | 否 | 否 | 是 | 60.0 | 60.0 | 是 | 是 | 是 | PASS |
| fantasy | 412x915 | 1.0 | 247.0 | 是 | 是 | — | 48.0 | 48.0 | 是 | 是 | 是 | PASS |
| fantasy | 412x915 | 1.3 | 247.0 | 是 | 是 | — | 50.5 | 50.5 | 是 | 是 | 是 | PASS |
| fantasy | 412x915 | 2.0 | 68.0 | 是 | 否 | 是 | 60.0 | 60.0 | 是 | 是 | 是 | PASS |
| manga | 360x640 | 1.0 | 147.0 | 是 | 是 | — | 56.0 | 56.0 | 是 | 是 | 是 | PASS |
| manga | 360x640 | 1.3 | 147.0 | 是 | 是 | — | 58.5 | 58.5 | 是 | 是 | 是 | PASS |
| manga | 360x640 | 2.0 | 68.0 | 否 | 否 | 是 | 84.0 | 84.0 | 是 | 是 | 是 | PASS |
| manga | 360x720 | 1.0 | 194.0 | 是 | 是 | — | 56.0 | 56.0 | 是 | 是 | 是 | PASS |
| manga | 360x720 | 1.3 | 194.0 | 是 | 是 | — | 58.5 | 58.5 | 是 | 是 | 是 | PASS |
| manga | 360x720 | 2.0 | 68.0 | 否 | 否 | 是 | 104.0 | 104.0 | 是 | 是 | 是 | PASS |
| manga | 390x844 | 1.0 | 228.0 | 是 | 是 | — | 56.0 | 56.0 | 是 | 是 | 是 | PASS |
| manga | 390x844 | 1.3 | 228.0 | 是 | 是 | — | 58.5 | 58.5 | 是 | 是 | 是 | PASS |
| manga | 390x844 | 2.0 | 68.0 | 否 | 否 | 是 | 68.0 | 68.0 | 是 | 是 | 是 | PASS |
| manga | 412x915 | 1.0 | 247.0 | 是 | 是 | — | 56.0 | 56.0 | 是 | 是 | 是 | PASS |
| manga | 412x915 | 1.3 | 247.0 | 是 | 是 | — | 58.5 | 58.5 | 是 | 是 | 是 | PASS |
| manga | 412x915 | 2.0 | 68.0 | 是 | 否 | 是 | 68.0 | 68.0 | 是 | 是 | 是 | PASS |
| scifi | 360x640 | 1.0 | 147.0 | 是 | 是 | — | 48.0 | 48.0 | 是 | 是 | 是 | PASS |
| scifi | 360x640 | 1.3 | 147.0 | 是 | 是 | — | 49.0 | 49.0 | 是 | 是 | 是 | PASS |
| scifi | 360x640 | 2.0 | 68.0 | 否 | 否 | 是 | 59.0 | 59.0 | 是 | 是 | 是 | PASS |
| scifi | 360x720 | 1.0 | 194.0 | 是 | 是 | — | 48.0 | 48.0 | 是 | 是 | 是 | PASS |
| scifi | 360x720 | 1.3 | 194.0 | 是 | 是 | — | 49.0 | 49.0 | 是 | 是 | 是 | PASS |
| scifi | 360x720 | 2.0 | 68.0 | 否 | 否 | 是 | 94.0 | 94.0 | 是 | 是 | 是 | PASS |
| scifi | 390x844 | 1.0 | 228.0 | 是 | 是 | — | 48.0 | 48.0 | 是 | 是 | 是 | PASS |
| scifi | 390x844 | 1.3 | 228.0 | 是 | 是 | — | 49.0 | 49.0 | 是 | 是 | 是 | PASS |
| scifi | 390x844 | 2.0 | 68.0 | 否 | 否 | 是 | 59.0 | 59.0 | 是 | 是 | 是 | PASS |
| scifi | 412x915 | 1.0 | 247.0 | 是 | 是 | — | 48.0 | 48.0 | 是 | 是 | 是 | PASS |
| scifi | 412x915 | 1.3 | 247.0 | 是 | 是 | — | 49.0 | 49.0 | 是 | 是 | 是 | PASS |
| scifi | 412x915 | 2.0 | 68.0 | 是 | 否 | 是 | 59.0 | 59.0 | 是 | 是 | 是 | PASS |

## 三、9 条必走路径实测结果

| 路径 | 判定 | 结果说明 | 原始证据 |
|---|---|---|---|
| 路径 1：大厅 → 双身份开局 → 五步冒险 → 骰点 → 结局 → 因果回看 → 另开分支 | **PASS** | 全部适用子步骤通过 | [p1-offline-journey.json](evidence/paths/p1-offline-journey.json) |
| 路径 2：风险预览 → 切换行动 → 收起 → 再次展开 → 单击拍板（长按见路径 1） | **PASS** | 全部适用子步骤通过（另有 1 项条件未触发标 N/A，未计入 PASS） | [p2-preview-guard.json](evidence/paths/p2-preview-guard.json) |
| 路径 3：自写输入 → 收键盘 → 系统返回 → 恢复同一冒险 → 草稿恢复（含隔离/清理） | **PASS** | 全部适用子步骤通过 | [p3-draft-isolation.json](evidence/paths/p3-draft-isolation.json) |
| 路径 4：手记 → 凭据组合 → 带回预览 → 取消及明确提交 | **PASS** | 全部适用子步骤通过 | [p4-journal-bringback.json](evidence/paths/p4-journal-bringback.json) |
| 路径 5：联网合成世界 → 长篇阅读/历史回看 → 返回当前抉择/另开分支 | **PASS** | 全部适用子步骤通过 | [p5-online-journal-timeline.json](evidence/paths/p5-online-journal-timeline.json) |
| 路径 6：遭遇战 → 锁定角色 → 移动或疾行 → 攻击 → 敌方反击 → 状态变化 | **PASS** | 全部适用子步骤通过 | [p6-battle-matrix.json](evidence/paths/p6-battle-matrix.json) |
| 路径 7：TXT 导入 → 核对本地模型 → 合成资料构建 → 开局 → 连续游玩 | **PASS** | 全部适用子步骤通过 | [p7-txt-import-build.json](evidence/paths/p7-txt-import-build.json) |
| 路径 8：世界级主题覆盖 → 游玩页面 → 返回大厅 → 全局主题保持 | **PASS** | 全部适用子步骤通过 | [p8-world-theme-override.json](evidence/paths/p8-world-theme-override.json) |
| 路径 9：中断恢复 → 复用同一骰点 → 未知请求不自动重放 | **FAIL** | 3 个子步骤未通过：Narrator 发送后断连：本地已落库原骰点（RollRecord +1）且 narrator 物理请求只发出 1 次未自动重发；未知计费结果在应用内观察 10s 期间零自动重放请求（mock 物理请求数不变）；人工授权后仅补发 1 次叙事请求、恢复原回合提交完成且复用原骰点绝不重掷 | [p9-recovery-unknown.json](evidence/paths/p9-recovery-unknown.json) |

## 四、D2 首次风险提示与重复提示专项证据

- **终包 D2 专项判定** **PASS**（结果 JSON：[d2-first-note-device.json](evidence/paths/d2-first-note-device.json)，终包哈希一致 `True`）。
  - PASS · 仅删除单键 riskGuideSeen 标记（其余设置/存档键行数原样保留）：`beforeVal=('1',) afterOnDevice=None rows 12->11 jm=delete tarMembers=['AsyncStorage', 'AsyncStorage-wal', 'AsyncStorage-shm']`
  - PASS · 第 1 次展开风险预览显示一次通用安心提示，且具体代价/概率完整：`guideShown=True concreteCostShown=True confirmVisible=True`
  - PASS · 收起后第 2 次展开同一预览不再重复通用安心提示，具体代价仍在：`guideShown2=False concreteCostShown2=True confirmVisible2=True`
- **精选截图**：[d2-first-preview-note-shown.png](evidence/d2-first-preview-note-shown.png)（第 1 次显示提示）与 [d2-second-preview-note-shown.png](evidence/d2-second-preview-note-shown.png)（第 2 次不再显示提示）。

- **48 格矩阵交叉印证**：终包 48 格反复展开/切换/收起 `查票根` 预览，展开态通用安心句出现次数为 **0/48**。全部 48 格均保留具体代价与概率行。

## 五、9 条路径逐子步骤明细（N/A = 该条件在当前规则/场景下未触发，不标 PASS、不计入通过判定）

### 路径 1：大厅 → 双身份开局 → 五步冒险 → 骰点 → 结局 → 因果回看 → 另开分支

- 结果文件：[p1-offline-journey.json](evidence/paths/p1-offline-journey.json) · 终包哈希一致：`True`

| 判定 | 子步骤 | 实测数据 |
|---|---|---|
| PASS | 大厅→双身份开局卡同时可见（账房/渡工） | ['离线可玩 · 约 8 分钟 · 5 次决定', '雾津，最后一张渡票', '让药赶上天亮前的渡船，决定谁能过江、谁承担代价。', '选一个身份，即刻入场', '账房, ◆ 签名调账, 查底账，明早由我出庭。', '账房', '◆ 签名调账', '查底账，明早由我出庭。'] |
| PASS | 渡工身份可入场开局 | [[['quay-my6pdts6-main', '渡工']], 'move-pledge', 'move-reserve'] |
| PASS | 第1步落子节拍轻点剧本空白可跳过且只前进1步 | skippedTap=True committedDelta=1 (DB 128->129) |
| PASS | 第2步风险预览展开仅展开不提交（受理号仍2号） | before=剩 2 号，查看目标与状态 afterCancel=剩 2 号，查看目标与状态 totalsBefore={'sumSv': 91, 'totalTurns': 129, 'committedTurns': 129, 'branchCount': 38} during={'sumSv': 91, 'totalTurns': 129, 'committedTurns': 129, 'branchCount': 38} reopened={'sumSv': 91, … |
| PASS | 第2步长按确认只前进一幕且骰盘落定可见 | committedDelta=1 (DB 129->130) diceTokens=['2', '6'] db=[('[2,6]',)] result=两张存根都印着十七号。看，连缺角都一样。 |
| PASS | 第3步冒险推进（DB 核验恰好 1 次提交、无连点穿透） | committedDelta=1 reachedEnd=False remLabel=[] |
| PASS | 第4步冒险推进（DB 核验恰好 1 次提交、无连点穿透） | committedDelta=1 reachedEnd=False remLabel=[] |
| PASS | 第5步冒险推进（DB 核验恰好 1 次提交、无连点穿透） | committedDelta=1 reachedEnd=True remLabel=[] |
| PASS | 五步冒险自然到达结局 | ['返回。当堂正名', '当堂正名', '手记', '更多', '账房', '尾声，查看目标与状态', '尾声', '查看行囊 3', '3', '我 · 当堂正名', '你把底联摊在柜台上。两张票都盖了章，阿苇的工牌却被收走了。', '◇ 违背承诺：不公开阿苇的名字 · 当堂正名', '你和小满都过了江。快艇送的药准时到了。', '你交出了底联。阿苇停工等候听审，你也得出席。她不再信你，也不再替你私下作证。'] |
| PASS | 结局「回看关键决定」打开因果时间线并可另开分支 | forkVersions=[1, 2, 3] |
| PASS | 从历史节点另开分支成功且明确提示原结局保留 | targetV=0 ['返回。票口', '票口', '手记', '更多', '阿苇', '目标，查看目标与状态', '目标', '查看行囊 0'] |
| PASS | 另开分支未改写原分支已提交历史（DB只读核验） | origBranches=38 newBranches=1 |

### 路径 2：风险预览 → 切换行动 → 收起 → 再次展开 → 单击拍板（长按见路径 1）

- 结果文件：[p2-preview-guard.json](evidence/paths/p2-preview-guard.json) · 终包哈希一致：`True`

| 判定 | 子步骤 | 实测数据 |
|---|---|---|
| PASS | 联网非战斗冒险页打开且存在建议预览卡 | branch=camp-my18ovpf-main guidanceIds=['guidance-step-method:camp-sit-open:baseline-survey', 'guidance-step-method:camp-sit-open:baseline-verify'] |
| PASS | 展开建议预览不触发提交/模型请求 | conf=True narratorDelta=0 plannerDelta=0 |
| PASS | 预览展开时点「观察周围环境」只切换预览对象，不提交 | obsConfirm=True oldClosed=True branchTupleUnchanged=True |
| N/A | 预览展开时点「进入冲突」也只切换预览不开战（设备实测） | 当前场景未提供单一冲突入口（story-choice-enter-scene-conflict 不在屏），该子项 N/A 不计 PASS |
| PASS | 从其他预览切回建议卡同样只切换预览 | mockDelta=0 branchUnchanged=True |
| PASS | 点收起按钮只收起预览，零提交 | submitNodes=0 branchUnchanged=True |
| PASS | 硬件返回收起预览且不产生提交 | confirmGone=True stillOnPlay=True |
| PASS | 同一建议标题连续两次点击，未提交也未新增请求 | tap=(390,962) twice, state=('camp-my18ovpf-main', 4, 5, 5), plannerDelta=0 narratorDelta=0 |
| PASS | 快速连点与跨卡切换全程分支 stateVersion、回合行数与提交数不变（DB） | before=('camp-my18ovpf-main', 4, 5, 5) after=('camp-my18ovpf-main', 4, 5, 5) |
| PASS | 明确单击拍板后只提交一次（stateVersion +1、提交回合 +1、3s 静默期无二次写入、预览关闭） | stateTuple ('camp-my18ovpf-main', 4, 5, 5)->('camp-my18ovpf-main', 5, 6, 6) narratorDelta=1 |

### 路径 3：自写输入 → 收键盘 → 系统返回 → 恢复同一冒险 → 草稿恢复（含隔离/清理）

- 结果文件：[p3-draft-isolation.json](evidence/paths/p3-draft-isolation.json) · 终包哈希一致：`True`

| 判定 | 子步骤 | 实测数据 |
|---|---|---|
| PASS | 建立干净第2步局面并读取分支坐标 | branch=quay-my6opvx3-main v=1 |
| PASS | 自写输入后草稿已按分支+局面落库（既有表持久化） | ui=r3draft88 db=[('quay-my6opvx3-main', 1, 'r3draft88')] |
| PASS | 第一次系统返回收起软键盘 | imeShown=False |
| PASS | 第二次系统返回退出编辑但保留草稿提示 | 改改我的想法\| |
| PASS | 第三次系统返回回到大厅 | ['上次停在这里', '雾津，最后一张渡票', '继续这一刻。账房 · 票柜 · 你答应了替阿苇保密 · 封簿之前，你先办什么？。点按即执行', '继续这一刻', '第 1 步', '账房 · 票柜 · 你答应了替阿苇保密 · 封簿之前，你先办什么？', '另开一场冒险', '查看所有旅程与存档', '冒险', '书库'] |
| PASS | 大厅重进恢复同一冒险且自写入口显示「改改我的想法」（草稿恢复） | 改改我的想法\| |
| PASS | 重新打开自写输入框草稿文本完整恢复 | value=r3draft88 |
| PASS | 另开分支后新分支不串用原分支草稿（UI 与 DB 双重核验） | newBranch=quay-alt-my6othga old=quay-my6opvx3-main label=自己写\| newDrafts=[] |
| PASS | 提交成功后对应分支草稿正确清理（且分支状态确实推进，非空转） | draftsBefore=[('clear',)] draftsAfterCommit=[] sv 0->1 |

### 路径 4：手记 → 凭据组合 → 带回预览 → 取消及明确提交

- 结果文件：[p4-journal-bringback.json](evidence/paths/p4-journal-bringback.json) · 终包哈希一致：`True`

| 判定 | 子步骤 | 实测数据 |
|---|---|---|
| PASS | 手记凭据页打开且显示两列实体凭据卡 | ['item-seal', 'item-receipt', 'item-proof'] |
| PASS | 选择/组合凭据与查找关联办法期间零回合提交（DB 全库 sum_sv/回合行数/提交数不变） | totalsBefore={'sumSv': 79, 'totalTurns': 109, 'committedTurns': 109, 'branchCount': 30} totalsAfter={'sumSv': 79, 'totalTurns': 109, 'committedTurns': 109, 'branchCount': 30} |
| PASS | 凭据关联按钮完整文案以「办法」结尾且文本边界完整在按钮内零裁切 | labels=['托她去印房递状 · 带回眼前看办法'] fit=[{'id': 'try-appeal', 'btnRight': 748, 'innerRights': [714], 'innerLefts': [66]}] |
| PASS | 「带回眼前看办法」收起手账并展开行内风险预览（未偷跑提交） | sheetClosed=True preview=True dbUnchanged=True |
| PASS | 取消带回预览后原选择保留、局面不变（DB 零变化） | confirmGone=True phraseBack=True dbUnchanged=True |
| PASS | 非首次预览不再反复出现通用安心提示且原选项文案保留 | guideNote=False costPresent=True |
| PASS | 再次带回后明确确认一次，恰好提交一个回合 | before={'sumSv': 79, 'totalTurns': 109, 'committedTurns': 109, 'branchCount': 30} after={'sumSv': 80, 'totalTurns': 110, 'committedTurns': 110, 'branchCount': 30} |

### 路径 5：联网合成世界 → 长篇阅读/历史回看 → 返回当前抉择/另开分支

- 结果文件：[p5-online-journal-timeline.json](evidence/paths/p5-online-journal-timeline.json) · 终包哈希一致：`True`

| 判定 | 子步骤 | 实测数据 |
|---|---|---|
| PASS | 联网合成世界冒险页打开 | branch=camp-my18ovpf-main sv=1 texts=['返回。Phase 9.5 synthetic QA world', 'Phase 9.5 synthetic QA world', 'LuXing · 子时五刻', '手记', '更多', '状态，查看目标与状态', '状态', '查看行囊 '] |
| PASS | 连续完成至少2个联网回合（本地 Mock planner+narrator 正常服务且 state_version 推进） | turnsVerified=3/3 v0=1 vNow=4 plannerCalls=3 narratorCalls=3 |
| PASS | 向上翻阅长篇历史时底部操作台折叠为「回到当前抉择」浮条且不抢滚动位置 | fold=True |
| PASS | 点「回到当前抉择」恢复底部操作台 | dock=True |
| PASS | 联网手记「回看」页签显示因果节点与真实骰点徽章，浏览不提交 | forkVersions=[2, 3] diceBadges=1 sampleBadge=['◆ 3 点'] verUnchanged=True |
| PASS | 从历史节点另开分支：创建新分支并完整保留原分支回合与已落库骰点 | targetStateVersion=1 oldBranch=camp-my18ovpf-main turns=5->5 rolls=3->3 new=('camp-my18ovpf-bmy6po4hp', 1, 'camp-my18ovpf-main') |
| PASS | 切换进入新分支界面且分支界面可用 | ['返回。故事', '故事', '手记', '更多', '状态，查看目标与状态', '状态', '查看行囊 ', '行囊', '战役主线', '展开'] |

### 路径 6：遭遇战 → 锁定角色 → 移动或疾行 → 攻击 → 敌方反击 → 状态变化

- 结果文件：[p6-battle-matrix.json](evidence/paths/p6-battle-matrix.json) · 终包哈希一致：`True`

| 判定 | 子步骤 | 实测数据 |
|---|---|---|
| PASS | 遭遇战开启且顶舞台切换为战局沙盘 | branch=camp-my6u03se-main sv=0 dbEncounterActive=True ids=['action_bar_root', 'content', 'story-back', 'play-journal', 'play-menu', 'battle-board', 'pawn-actor-player', 'pawn-tpl-scout-h2', 'pawn-tpl-guard-h1', 'story-theater', 'play-dock',… |
| PASS | 点敌方棋子直接锁定攻击目标并联动战术卡标签 | scoutTexts=['攻击 持刃暗哨'] guardTexts=['攻击 巡夜打手'] |
| PASS | 2×2 战术指令卡并列排布（非通栏单列） | attackB=[20, 1136, 382, 1248] passB=[20, 1264, 382, 1376] |
| PASS | 360×640@1.0 战局下中层战报区保留 ≥4 行空间（≥110dp） | theaterHDp=116.0 |
| PASS | 360×640@1.0 不唤起键盘滚动底栏即可完整露出提交键且高于手势区 | submitB=[20, 1096, 700, 1208] hDp=56.0 |
| PASS | 战局创意战术输入弹起键盘时提交键在键盘上方且完整 ≥48dp、收键盘后键盘关闭 | subKbB=[20, 498, 700, 610] hDp=56.0 imeTopPx=682 imeAfterBack=False |
| PASS | 360×640@2.0 战局单流滚动可达完整提交键 | flow=[0, 48, 720, 1120] submitB=[20, 868, 700, 1004] |
| PASS | 点可达地块弹出置顶移动/疾行确认面板（含消耗说明与取消） | panel=[20, 798, 760, 1066] buttons=[([38, 936, 742, 1048], 'LuXing 移动 →空地（耗移动行动）')] |
| PASS | 执行移动/疾行后地块或战斗状态在 DB 中实际变化（非空点） | zoneBefore={'zone': '巷口', 'band': 'mid'} zoneAfter={'zone': '空地', 'band': 'mid'} hpChanged=False |
| PASS | 执行攻击、捕捉受击/反击表现与气血状态变化（DB encounter_actors.hp 对照） | branch sv 4->8 enemyUIHP 8/8->6/8 dbHPChanged=True before={'actor-player': 10, 'tpl-guard-h1': 8, 'tpl-scout-h2': 6} after={'actor-player': 8, 'tpl-guard-h1': 6, 'tpl-scout-h2': 6} float=('damage-float-tpl-guard-h1', [390, 514, 455, 566]) |
| PASS | 战报文案为人名/招式/目标中文人话，无 actor-player/tpl/skill 内部 ID | leaks=[] sampleLuXing=['LuXing · D1 00:00', 'LuXing', 'LuXing 用近身搏击攻击 巡夜打手'] |
| PASS | 撤离冲突路径可执行并退出战局沙盘（DB active encounter 同时结束） | battleBoardGone=True dbActiveCleared=True |

### 路径 7：TXT 导入 → 核对本地模型 → 合成资料构建 → 开局 → 连续游玩

- 结果文件：[p7-txt-import-build.json](evidence/paths/p7-txt-import-build.json) · 终包哈希一致：`True`

| 判定 | 子步骤 | 实测数据 |
|---|---|---|
| PASS | SAF 文件选择器选中合成 TXT（HTTP /sys 读取系统窗口，不抢占 UiAutomation） | probeTreeNodes=106 |
| PASS | 选 TXT 后先展示用途与费用预览且未立即发送模型构建请求（开始前 mock 请求零增量） | mockDuringPickDelta=0 previewTexts=['待重试', '6 章 · 更新于 2026-12-28', 'LLM：1 / 1 批 · 后台继续构建世界资料', '进入项目', 'r3-shop-synthetic-v2', '旅途中', 'LLM：1 / 1 批', '继续冒险', '冒险', '我的'] |
| PASS | 合成 TXT 经本地 Mock Provider 完成资料构建并发布可玩资料 | newWorld=world-src-681e65292a138c11-my6uu6t7 pkgRev=1 mockBuildCalls=2 hubTexts=['返回', '‹ 返回', 'r3-shop-synthetic-v3', '项目 · 构建中', '这个世界已经可以开始冒险', '开始冒险', '追加下一部书籍', '已就绪资料：1 段 · 正在准备：0 段'] |
| PASS | 从构建完成世界进入开局流程 | ['返回', '‹ 返回', '开局 · r3-shop-synthetic-v3', '1 / 2 身份与姓名', '第 1 步 身份与姓名（当前）', '1', '身份与姓名', '第 2 步 确认开局', '2', '确认开局', '身份卷宗', '序1 · 青石巷夜巡 · 青石巷', '原创旅人', '原著人物', '东方武侠 · 男 · 侠客', '东方武侠 · 男 · 弓手'] |
| PASS | 完成开局进入联网游玩页 | ['返回。r3-shop-synthetic-v3', 'r3-shop-synthetic-v3', 'ShineQA · 子时五刻', '手记', '更多', 'ShineQA', '状态，查看目标与状态', '状态', '查看行囊 ', '行囊', '战役主线', '展开', '在青石巷弄清局面并站稳脚跟', '最近进展：当前目标：在青石巷弄清局面并站稳脚跟'] |
| PASS | 合成世界开局后连续游玩 2 回合（DB state_version 逐回合推进 + Mock planner/narrator 均服务） | verifiedTurns=2/2 detail=[{'turn': 1, 'sv': [0, 1], 'plannerDelta': 1, 'narratorDelta': 1}, {'turn': 2, 'sv': [1, 2], 'plannerDelta': 1, 'narratorDelta': 1}] |

### 路径 8：世界级主题覆盖 → 游玩页面 → 返回大厅 → 全局主题保持

- 结果文件：[p8-world-theme-override.json](evidence/paths/p8-world-theme-override.json) · 终包哈希一致：`True`

| 判定 | 子步骤 | 实测数据 |
|---|---|---|
| PASS | 资料页成功选中世界主题覆盖 fantasy | buttonLabel=烛 effective=当前生效：欧洲奇幻 · 烛（世界覆盖） |
| PASS | 世界覆盖为 fantasy 后非战斗游玩页舞台与世界时钟同步切换 | clockHit=LuXing · 第 1 日 · 00:40 clockRegex=第\s*\d+\s*日 stagePresent=True |
| PASS | 世界覆盖为 fantasy 后骰盘印章语汇切换为 fantasy 专属语汇（与其他主题不混用） | sv=5->6 committed=6->7 stamps=[('成功', [595, 1029, 683, 1096])] targetCount=1 otherCount=0 narratorDelta=1 |
| PASS | 资料页成功选中世界主题覆盖 scifi | buttonLabel=梭 effective=当前生效：未来科技 · 梭（世界覆盖） |
| PASS | 世界覆盖为 scifi 后非战斗游玩页舞台与世界时钟同步切换 | clockHit=LuXing · T+000:00:50 clockRegex=T\+\d{3}: stagePresent=True |
| PASS | 世界覆盖为 scifi 后骰盘印章语汇切换为 scifi 专属语汇（与其他主题不混用） | sv=6->7 committed=7->8 stamps=[('[PASS · 成功]', [573, 1029, 818, 1092])] targetCount=1 otherCount=0 narratorDelta=1 |
| PASS | 资料页成功选中世界主题覆盖 manga | buttonLabel=漫 effective=当前生效：日本漫画 · 漫（世界覆盖） |
| PASS | 世界覆盖为 manga 后非战斗游玩页舞台与世界时钟同步切换 | clockHit=LuXing · D1 01:00 clockRegex=D\d+\s*\d{2}:\d{2} stagePresent=True |
| PASS | 世界覆盖为 manga 后骰盘印章语汇切换为 manga 专属语汇（与其他主题不混用） | sv=7->8 committed=8->9 stamps=[('成功!', [622, 1059, 729, 1130])] targetCount=1 otherCount=0 narratorDelta=1 |
| PASS | 合成项目恢复为跟随全局 | effective=当前生效：中国古典 · 墨（跟随全局） |
| PASS | 退出世界游玩页且恢复跟随后，全局主题仍为「墨」未受世界覆盖污染 | theme-skin-ink desc=主题 中国古典 · 墨（当前） |

### 路径 9：中断恢复 → 复用同一骰点 → 未知请求不自动重放

- 结果文件：[p9-recovery-unknown.json](evidence/paths/p9-recovery-unknown.json) · 终包哈希一致：`True`

| 判定 | 子步骤 | 实测数据 |
|---|---|---|
| PASS | 进入用于恢复测试的联网非战斗游玩页 | branch=camp-my18ovpf-main texts=['返回。Phase 9.5 synthetic QA world', 'Phase 9.5 synthetic QA world', 'LuXing · 丑时一刻', '手记', '更多', 'LuXing', '状态，查看目标与状态', '状态'] |
| PASS | 第一回合落骰并完整提交（RollRecord 先持久化，行数随新回合增加） | committedTurns=9->10 rollRecords=7->8 rollTurnIds=[('turn-0007', 0, '[6,4,5]', 6, 'success'), ('turn-0008', 0, '[2,1,4]', 4, 'success'), ('turn-0009', 0, '[6,4,3]', 6, 'success')] |
| PASS | 强杀重启后回到同一分支且已落库骰点/回合保持不变、不重掷、不触发新叙事请求 | turns 10->10 rollIdsEqual=True coldNarratorDelta=0 |
| FAIL | Narrator 发送后断连：本地已落库原骰点（RollRecord +1）且 narrator 物理请求只发出 1 次未自动重发 | mockNarratorDelta=2 rollRecords 8->9 ledgerStatuses=[('outcome_unknown', 'network_unknown', 1), ('succeeded', None, 21)] |
| FAIL | 未知计费结果在应用内观察 10s 期间零自动重放请求（mock 物理请求数不变） | naTotalDelta=2 |
| PASS | 强杀重启后展示直白计费未知恢复提示与逐项授权勾选，且冷启动/续玩后 8s 内零自动重发 | banner=True approveBtns=1 autoNarratorDelta=0 |
| PASS | 未勾选授权时恢复按钮保持禁用且点按不派发任何重发请求 | disabledBefore=True disabledAfterTap=False narratorDelta=0 |
| FAIL | 人工授权后仅补发 1 次叙事请求、恢复原回合提交完成且复用原骰点绝不重掷 | recBtn enabled state=False |

## 六、Classic 构建级回退演练（独立回退包，复核既有截图）

- 前序使用 `SHINE_V2_UI=classic npm run apk:debug` 独立构建 Classic 回退包（`V1.3.2` / `1030200`），SHA-256 `18635bcb1deec110d0eeee131a9a68552dd06d81155268cc8876def5f07a1c16`。
- 前序记录了同签名覆盖安装及设备哈希一致。本次复核[回退包截图和节点](evidence/classic-rollback/README.md)与[两包身份](evidence/apk-sha256.json)。
- 离线票柜页与联网游玩页均**不含** `story-art`（V2 动态舞台画幅与粒子不挂载），经典正文+行内预览决策卡正常展示；离线点预览行后正常出现 `harbor-confirm` 确认按钮（`classic-harbor-preview`），静态图覆盖展开态，未独立记录取消后的数据库差值。
- 前序演练结束后已重新以默认 `v2` 模式构建正式终包并核对设备 `story-art` 恢复显示。

## 七、修复前后对照索引（原验收图只读引用，终包图在本目录）

| 场景 | 修复前（独立验收原图，未改动） | 修复后（终包实测精选证据） |
|---|---|---|
| 360×720 常态第 2 卡截字 | [grid-360x720-1.0.png](../evidence/independent-ef536f8/grid-360x720-1.0.png) | [normal-ink-360x720-1.0.png](evidence/normal-ink-360x720-1.0.png) |
| 360×640 风险首屏确认只露半键 | [risk-360x640-1.0.png](../evidence/independent-ef536f8/risk-360x640-1.0.png) | [risk-ink-360x640-1.0.png](evidence/risk-ink-360x640-1.0.png) |
| 360×640 战局提交键，旧图为 2.0× | [B13-third-scroll.png](../evidence/independent-ef536f8/B13-third-scroll.png) | 大字 [p6-battle-2.0-bottom.png](evidence/p6-battle-2.0-bottom.png)，1.0× [p6-battle-keyboard-open.png](evidence/p6-battle-keyboard-open.png) / [p6-battle-360x640-dock-scrolled.png](evidence/p6-battle-360x640-dock-scrolled.png) |
| 1.0 移动确认压手势条 | [B18-move-options.png](../evidence/independent-ef536f8/B18-move-options.png) | [p6-move-confirm-panel.png](evidence/p6-move-confirm-panel.png) |
| 凭据关联按钮末字「法」裁切 | [D5-link.png](../evidence/independent-ef536f8/D5-link.png) | [p4-evidence-link-buttons.png](evidence/p4-evidence-link-buttons.png) |
| 战报内部 ID `actor-player attacks…` | [F-battle-manga.png](../evidence/independent-ef536f8/F-battle-manga.png) | [p6-battle-initial.png](evidence/p6-battle-initial.png) / [p6-after-attack-npc-turn.png](evidence/p6-after-attack-npc-turn.png) |

## 八、未验证边界（如实声明，不冒充 PASS）

- 本矩阵与 9 条路径均在 **ShineQA 模拟器（API 37，Debug 包）** 上实测，不外推为物理真机性能或真机马达/扬声器听感结论。
- 物理真机 60fps、真机声振主观听感、Android 7（API 24）物理降级、真实 TalkBack 完整读屏审计、W5 真人试玩（8 人样本）、真实付费模型与签名 Release 均未开展，在 `FINAL_ACCEPTANCE.md` 中逐项标为 `NOT RUN` 或 `BLOCKED`。

## 九、逐图目视复核记录（基于精选原图逐张读取）

- **墨·双卡 [normal-ink-360x720-1.0.png](evidence/normal-ink-360x720-1.0.png)**：墨韵主题 360×720 常态，顶栏「票柜」、雨夜账房场景图、「剩 2 号」与行囊「1」、三段叙事、两张完整行动卡（具结调底账、查票根）及「更多办法 · 2」「自己写」均高于手势条且无截字重叠；仅叙事滚动区底边线极贴边处微露下一行文字顶像素。
- **墨·小屏风险 [risk-ink-360x640-1.0.png](evidence/risk-ink-360x640-1.0.png)**：墨韵主题 360×640 风险展开态，场景图收起，查票根的红色概率条、「成功机会 75%」、骰式与消耗说明及「收起」「用一个号，掷骰」首屏完整可见高于手势条；上方叙事滚动区末行「成，也不退号。」在视口底边被横向裁切约半行。
- **漫·推荐区 [normal-manga-390x844-1.0.png](evidence/normal-manga-390x844-1.0.png)**：漫画主题 390×844 常态，前两张卡与「更多办法 · 1」「自己写」完整清晰；第 3 张「取阿苇的具名证词」正文完整，卡片下边框贴近操作区分隔线属滚动区露边，无文字截断或内部 ID。
- **梭·放大风险 [risk-scifi-360x640-1.3.png](evidence/risk-scifi-360x640-1.3.png)**：科幻主题 360×640 1.3× 字号风险展开态，青色分格概率条、「成功机会 75%」、三行风险与消耗说明及「收起」「用一个号，掷骰」均清晰完整；列表聚焦展开项时前一张卡片底行在视口顶沿自然裁切。
- **D2·首次 [d2-first-preview-note-shown.png](evidence/d2-first-preview-note-shown.png)**：第 1 次展开查票根预览清晰显示「收起不会用掉机会。」、75% 进度条与「成功机会 75%」、2 枚 6 面骰取最高骰式、耗 1 号剩 1 号说明及完整的「收起」「用一个号，掷骰」按钮，均高于手势条；上方剧情末行「成，也不退号。」贴滚动区底边半截露边。
- **D2·再次 [d2-second-preview-note-shown.png](evidence/d2-second-preview-note-shown.png)**：收起后第 2 次展开同一预览，「收起不会用掉机会。」已消失，75% 概率、骰式、号数消耗与「收起」「用一个号，掷骰」均完整保留且高于手势条，无截字重叠或内部 ID。
- **P1·双身份 [p1-dual-role-cards.png](evidence/p1-dual-role-cards.png)**：《雾津，最后一张渡票》选角页完整展示雨夜渡口插画、简介、并排「账房」「渡工」双身份卡（含签名调账、顶夜班及各自后果）、「回到上次冒险」与底部三标签，无截字重叠或压手势条。
- **P1·渡工开局 [p1-pilot-opening.png](evidence/p1-pilot-opening.png)**：「票口」开场页完整展示渡口场景图、阿苇对话卡、开篇正文、两张抉择卡与「自己写」，全屏无截字重叠或内部 ID（渡工身份由分支记录核验）。
- **P1·票柜 [p1-step2-counter.png](evidence/p1-step2-counter.png)**：「票柜」场景（账房、剩 2 号、行囊 1）完整展示三张行动卡（含查票根 75%）及「更多办法 · 1」「自己写」，均高于手势条；正文滚动区底沿贴分隔线处有一行文字下半截被自然裁切。
- **P1·长按 [p1-after-step2-longpress.png](evidence/p1-after-step2-longpress.png)**：长按确认查票根后，骰盘落定 2 与 6 及「成」印章、「最高 6 · 成功 > 看骰式」、重号证据与剩 1 号及底部两卡与「自己写」均完整可读，无截字或重叠。
- **P1·结局 [p1-ending.png](evidence/p1-ending.png)**：「当堂正名」尾声页清晰交代违约后果、过江与停工及「回看托她先送药的决定」「换成渡工再来」按钮；页面最底沿左下角贴近手势条处露出一行极窄被裁文字顶边（属「完整经历」滚动区露边）。
- **P1·回看 [p1-ending-review.png](evidence/p1-ending-review.png)**：结局手记半屏抽屉停在「回看」页签，重号存根与「取阿苇的具名证词」时间线节点及「从这次选择前另开一条路」按钮清晰完整；列表底沿下一节点标题「托她先送药」下半部被滚动边界自然裁切。
- **P1·另开 [p1-after-fork.png](evidence/p1-after-fork.png)**：分叉回到「票口」后顶部显示「新路线已开始，原来的结局在『所有进度』里。」提示，下方两卡与「自己写」完整高于手势条；受顶部提示条下推影响，正文最末行大字紧贴分隔线仅露上半截。
- **P2·切观察预览 [p2-switched-to-observe-preview.png](evidence/p2-switched-to-observe-preview.png)**：展开态已切换至「观察周围环境」（显示联网计费提醒与完整「收起」「确认执行」按钮），上方「逐项核实后处理」已收起，底栏高于手势条；实录瑕疵：「观察周围环境」右侧胶囊标签截字仅显示「先看办」（缺「法」且右侧留白），列表顶沿见上一卡底框露边。
- **P2·单击拍板 [p2-after-single-confirm.png](evidence/p2-after-single-confirm.png)**：单击确认后预览关闭并展示新回合骰盘（4/5/6、「成」、「最高 6 · 成功 > 看骰式」）与新建议卡，无内部 ID；实录瑕疵：第 3 张「观察周围环境」右侧胶囊标签仍截字为「先看办」。
- **P3·初写 [p3-draft-typed.png](evidence/p3-draft-typed.png)**：「票柜」页键盘弹起，上方可见三张行动卡及「你想怎么做?」输入框中的草稿 r3draft88；输入框底边框略被键盘顶边裁切且未见提交按钮，其余文字完整无重叠或内部 ID。
- **P3·恢复 [p3-draft-restored.png](evidence/p3-draft-restored.png)**：返回大厅重进同一冒险后，自写输入框完整恢复草稿 r3draft88 且光标在末尾，输入框四边完整未被键盘遮挡；首张选项卡上边框贴分隔线轻微裁切。
- **P3·新路线 [p3-fork-branch-no-leak.png](evidence/p3-fork-branch-no-leak.png)**：另开分支回到「票口」，显示新路线提醒与「自己写」按钮，无原分支草稿 r3draft88 泄漏；正文最下方提问大字贴分隔线横向截断上半截，底栏高于手势条。
- **P4·凭据 [p4-evidence-link-buttons.png](evidence/p4-evidence-link-buttons.png)**：手记凭据页并排勾选「阿苇的私印」「待查回执」，底部按钮「托她去印房递状 · 带回眼前看办法」完整居中、末字「法」零裁切（文字右边界 714 px < 按钮右边界 748 px）且高于手势条；两张勾选红框卡片顶部边框贴容器上沿被平切。
- **P4·带回 [p4-brought-back-preview.png](evidence/p4-brought-back-preview.png)**：点击带回后手记完全收起，底部「托她去印房递状」预览卡片（药会晚到代价）与「收起」「就这么做」按钮完整清晰高于手势条，无截字重叠或内部 ID。
- **P5·三回合 [p5-three-turns.png](evidence/p5-three-turns.png)**：联网合成局「Phase 9.5 synthetic QA world / LuXing · 子时七刻」可见第 2 回合骰点 4/5/5 与「成」章及完整操作台（3 次推进由 DB 与请求日志核验）；实录瑕疵：第 3 张「观察周围环境」右侧胶囊标签截字为「先看办」。
- **P5·翻阅 [p5-reading-history-folded.png](evidence/p5-reading-history-folded.png)**：向上翻阅历史时顶舞台与操作台折叠，完整展示第 2 回合骰盘明细与「第4次合成叙事」全文，底部清晰呈现「回到当前抉择 ↓」浮条，无遮挡重叠或内部 ID。
- **P5·因果回看 [p5-online-journal-timeline.png](evidence/p5-online-journal-timeline.png)**：联网手记半屏抽屉选中「回看」页签（六项页签完整），时间线展示「第4次合成叙事」「从这次选择前另开一条路」及第 3 回合真实骰点徽章「◆ 3 点」，上下边缘为列表自然裁切。
- **P5·分支 [p5-after-branch-fork.png](evidence/p5-after-branch-fork.png)**：分支另开后时钟回到「LuXing · 子时五刻」，显示「战役主线」与「故事还没开始」空态及底部建议卡；空态副文案贴分隔线半行裁切，第 3 张「观察周围环境」胶囊标签再次截字为「先看办」。
- **P6·战局初态 [p6-battle-initial.png](evidence/p6-battle-initial.png)**：战局沙盘并列「巷口」（LuXing 10/10、持刃暗哨 6/6·已动）与红框「可移 → 空地」（巡夜打手 8/8），底部 2×2 战术卡、输入框与「提交行动」完整高于手势条且全中文无内部 ID；战报上方白色提示条上缘微被视口裁切。
- **P6·锁定敌方 [p6-lock-enemy.png](evidence/p6-lock-enemy.png)**：点选「巡夜打手」后头像带红准星且首张战术卡高亮「攻击 巡夜打手」，2×2 指令卡与提交区完整高于手势条，全中文人话无 actor-player/tpl-/skill- 内部 ID。
- **P6·小屏底栏 [p6-battle-360x640-dock-scrolled.png](evidence/p6-battle-360x640-dock-scrolled.png)**：360×640@1.0 滚出底栏第二排战术卡（戒备、撤离冲突）、输入框及完整红色「提交行动」键（56 dp 高于手势条），无重叠或内部 ID；沙盘左侧「持刃暗哨」下半部与战报卡底沿在各自容器边界自然裁切。
- **P6·战局键盘 [p6-battle-keyboard-open.png](evidence/p6-battle-keyboard-open.png)**：360×640@1.0 弹起软键盘时，蓝框聚焦输入框与红色「提交行动」键（56 dp，底边 610 px < 键盘顶边 682 px）完整位于键盘正上方，上方仍见战报底段「行动结果 成功」，无截字重叠或内部 ID。
- **P6·大字滚底 [p6-battle-2.0-bottom.png](evidence/p6-battle-2.0-bottom.png)**：360×640@2.0 单流滚至底部，战报底段、2×2 战术卡（「攻击 巡夜 / 打手」两行换行完整）、输入框与完整「提交行动」键均清晰高于手势条，无截字重叠或内部 ID。
- **P6·移动面板 [p6-move-confirm-panel.png](evidence/p6-move-confirm-panel.png)**：点可达地块弹出置顶红框移动确认面板，清晰显示「前往 空地」「取消」与「LuXing 移动 → 空地（耗移动行动）」，无截字或内部 ID；面板下方露出的首排战术卡下半部在操作区底沿裁切，底部不压手势条。
- **P6·移后沙盘 [p6-after-zone-move.png](evidence/p6-after-zone-move.png)**：移动后沙盘更新为 LuXing（10/10）入「空地」与巡夜打手同区、「巷口」余持刃暗哨，战报显示「移动至 空地」，2×2 战术卡完整无内部 ID；下方输入框仅露顶边，不压手势条。
- **P6·受击飘字 [p6-damage-float.png](evidence/p6-damage-float.png)**：攻击命中后「空地」内巡夜打手气血降至 6/8 且头像上方清晰浮现红框「−2」伤害飘字，中段显示「巡夜打手 · 气血 −2」全中文人话无内部 ID；沙盘中 LuXing 旁「10/10 · 已 / 动」出现折行。
- **P6·攻击战报 [p6-after-attack-npc-turn.png](evidence/p6-after-attack-npc-turn.png)**：进入第 2 轮，沙盘显示 LuXing 8/10、巡夜打手 6/8，战报清晰输出「LuXing 用近身搏击攻击 巡夜打手」与「目标 ≥ 4 · 取最高」，全程无 actor-player/tpl-/skill- 内部 ID，2×2 战术卡完整不压手势条。
- **P7·费用预览 [p7-txt-cost-preview.png](evidence/p7-txt-cost-preview.png)**：选定合成文件 r3-shop-synthetic-v3.txt 后顶部预览卡完整显示文件名、目标服务「LocalMock（mock-qa）」、整理世界用途与「可能计费」提示及「开始准备」「换一本书」按钮，无截字重叠或内部 ID。
- **P7·构建完成 [p7-project-hub-after-build.png](evidence/p7-project-hub-after-build.png)**：项目页清晰显示「r3-shop-synthetic-v3 / 项目 · 可游玩」「这个世界已经可以开始冒险」「开始冒险」「已就绪资料：1 段」与「整体构建 4/4 步 · 100% / 已完成」，无截字重叠或内部 ID。
- **P7·开局页 [p7-opening-screen.png](evidence/p7-opening-screen.png)**：开局页（1 / 2 身份与姓名）完整呈现步骤条、「序1 · 青石巷夜巡 · 青石巷」身份卷宗、原创/原著切换、肖像横滑列表、姓名输入框与底部高于手势条的「下一步」按钮，无截字重叠或内部 ID。
- **P7·进入游玩 [p7-play-ready.png](evidence/p7-play-ready.png)**：开局进入游玩页（ShineQA · 子时五刻），舞台、「战役主线」与底栏高于手势条、无内部 ID；实录瑕疵：中部空态虚线框内一行文字被行动区横向裁去下半截，且第 4 张「观察周围环境」底边裁切、右侧胶囊截字为「先看办」。
- **P7·次回合 [p7-play-turn-2.png](evidence/p7-play-turn-2.png)**：第 2 回合顶部时钟推进至「子时六刻」，中部展示「你的选择：Survey dock 2」与检定卡，底栏「更多办法 · 6」「自己写」避让手势条且无内部 ID；实录瑕疵：检定框底边被行动区截断、且「观察周围环境」胶囊仍截字为「先看办」。
- **P8·烛覆盖 [p8-detail-fantasy.png](evidence/p8-detail-fantasy.png)**：资料页切换为欧洲奇幻·烛配色（午夜蓝底、烛金选中框），清晰标示「世界覆盖」生效且全局仍墨，无截字压手势条；实录瑕疵：「世界资料概览」正文露出内部 ID（camp-my18ovpf、camp-my18ovpf-main）。
- **P8·烛游玩 [p8-play-fantasy.png](evidence/p8-play-fantasy.png)**：非战斗游玩页同步切换为欧洲奇幻·烛配色与城堡横幅，世界时钟显示「第 1 日 · 00:40」，多边形骰与绿边胶囊印章「成功」清晰；实录瑕疵：420dpi 下顶栏右上角书本图标下方截字仅见单字「手」。
- **P8·烛骰印 [p8-roll-fantasy.png](evidence/p8-roll-fantasy.png)**：烛主题掷骰后世界时钟推进至「第 1 日 · 00:50」，骰盘显示多边形骰 3/6/4 与专属印章「成功」；顶栏右上角书本标签仍仅见单字「手」。
- **P8·梭游玩 [p8-play-scifi.png](evidence/p8-play-scifi.png)**：非战斗游玩页切换为未来科技·梭配色（深黑蓝底、青色切角 HUD 与赛博横幅），世界时钟显示「T+000:00:50」，青色方块骰配专属印章「[PASS · 成功]」；顶栏书本标签同样截字为「手」。
- **P8·梭骰印 [p8-roll-scifi.png](evidence/p8-roll-scifi.png)**：梭主题掷骰后世界时钟推进至「T+000:01:00」，青色方块骰 6/4/5 与专属印章「[PASS · 成功]」清晰完整；顶栏书本标签仍截字为「手」。
- **P8·漫游玩 [p8-play-manga.png](evidence/p8-play-manga.png)**：非战斗游玩页切换为日本漫画·漫配色（白底粗黑框漫画格与红月鸟居横幅），世界时钟显示「D1 01:00」，黑底圆角骰配亮黄爆炸框印章「成功!」；顶栏书本标签仍截字为「手」。
- **P8·漫骰印 [p8-roll-manga.png](evidence/p8-roll-manga.png)**：漫主题掷骰后世界时钟推进至「D1 01:10」，黑底圆角骰 2/1/4 配专属印章「成功!」清晰完整（骰式汇总位于滚动视口下沿外）；顶栏书本标签仍截字为「手」。
- **P8·全局仍墨 [p8-global-still-ink.png](evidence/p8-global-still-ink.png)**：退出游玩并恢复跟随后，「外观与头像」页仍保持「中国古典·墨」配色并勾选「✓ 中国古典·墨」未受污染；实录瑕疵：说明文案暴露字段名「worldId」，底部「女」头像行下沿轻微贴近白色系统手势条。
- **P9·冷启复现 [p9-after-cold-restart-replay.png](evidence/p9-after-cold-restart-replay.png)**：首回合提交后强杀冷启动回到同一分支，一致复现「Persist roll test alpha」与原骰点 6/4/3（印章「成」与「最高 6 · 成功 > 看骰式」），未重掷也未新增叙事请求，全屏无截字重叠。
- **P9·断连应用内 [p9-after-narrator-drop-inapp.png](evidence/p9-after-narrator-drop-inapp.png)**：Narrator 断连后应用内已保留原骰点 6/5/6 并展示「有一回合尚未完成」未知计费提示、勾选条、「稍后再说」与置灰态「确认再发一次」，且已出现 5 秒轮询触发的「资料已就绪，可以继续已保留的原行动。」提示条；物理 HTTP 日志证实断连瞬间 Android OkHttp 静默补发了第 2 次 POST（FAIL 证据）。
- **P9·重启未知横幅 [p9-recovery-unknown-banner.png](evidence/p9-recovery-unknown-banner.png)**：强杀重启后仍保留原骰点 6/5/6 与完整未知计费恢复横幅、勾选条及置灰态「确认再发一次」，冷启 8s 零自动重发；但画面同时呈现 5 秒轮询触发的「资料已就绪，可以继续已保留的原行动。」提示条，该轮询每 5 秒调用 refresh() 重置 recovery 对象引用导致勾选态被清空、恢复按钮重回禁用态（FAIL 证据）。
