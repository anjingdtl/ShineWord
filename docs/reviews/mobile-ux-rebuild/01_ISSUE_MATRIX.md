# 问题矩阵 · 现版 → 处置

证据来源：`docs/mobile-ux/current/01–18` 实机截图、`docs/mobile-ux/WALKTHROUGH.md`、
本轮源码通读（`mobile/src/ui/**`）与隔离模拟器 V1.3.0 实走（`evidence/r1`、`r2`、`r3`）。

| # | 位置 | 现象（玩家视角） | 根因（代码） | 处置 | 状态 |
|---|---|---|---|---|---|
| I01 | 票口 `02-ticket.png` | 第一个人物的请求只是一小段金色小字；正文后还有五个管理按钮与剧情选择同在拇指区 | `HarborScreen.tsx` 把管理操作与行动渲染在同一 `ScrollView` 尾部 | 台词还给正文（人物重点句 19/30）；管理入口全部移入页头「手记 / 更多」；正文后只留两条回答 + 自写 | **已修（设备 PASS）** `r3/07-ticket.png` |
| I02 | 票口 | 首页整段导语在票口重复出现 | `AdventureShelf` 与 `HarborScreen` 都渲染 `ticketSource` | 首页只留故事名 + 一句两难；票口不再重复导语 | **已修（设备 PASS）** `r3/06-first-open.png`、`07-ticket.png` |
| I03 | 票柜 `03-pledge.png` | 同时出现「第 2/5 步」「还有 2 件」「承诺」「上一段结果」「下一段压力」，先讲下一步再讲上一步后果 | `HarborScreen` 渲染顺序与阅读直觉相反；`turn` 与 `remaining` 同时在页首 | 按发生顺序：上一步后果 → 还可办 N 件 → 谁在等我 → 我能做什么；总步数入手记 | **已修（设备 PASS）** `r3/08-preview.png` |
| I04 | 查票根 / 联署 / 补票 `04,07,10` | 同样的遮罩卡片，按下之前不知道会发生什么；打开确认又看不清备选项；弹层压暗其他办法 | `CostSheet.tsx` 使用 `Modal`，`move.confirm` 为真即弹 | 删除 `CostSheet`，改为原行动下方行内展开（`ChoiceRow` + `InlinePreview`）；行尾标「掷骰 / 看风险 / 用最后一号 / 将结束」；260 ms 防穿透 | **已修（设备 PASS）** `r3/09-preview-open.png`、`17-last-token-preview.png` |
| I05 | 掷骰后 `05-dice.png` | 骰式、承诺、证据、余号同色同号；新线索被埋 | `DiceLine` 与 `changes` 同为 `caption` 金色小字；旧版折叠变化 | `DiceResult` 展示两枚真实骰面与可展开骰式；变化全部直显不折叠（解决实走发现的「得到重号证据」被隐藏缺陷） | **已修（设备 PASS）** `r3/10-dice.png`、`16-roll2.png`、`18-remedy-result.png` |
| I06 | 自由输入 `06-phrase.png` | 整页替换现场，写到一半得退回去看对话；自写入口掉到屏外 | `open({mode:'write'})` 用 `panel` 状态替换全部正文 | 输入区贴在问题下方，保留问题与最后一段原文；匹配结果移到输入框上方避免键盘遮挡；选中候选自动收键盘 | **已修（设备 PASS）** `r3/03-write-open.png`、`04-write-match.png`、`05-write-candidate.png` |
| I07 | 分头赶路 `08-errand.png` | 取舍有力，但选择下又排出管理按钮；轻触换决定就会新建分支 | 同 I01 | 本幕只围绕谁跑哪一趟；分支创建只从回看/手记发起 | **已修（设备 PASS）** `r3/02-errand.png`、`19-depart.png` |
| I08 | 离岸 `09-appeal.png` | 一按就走与须再确认的卡外观一致 | `Ticket.tsx` 对 `confirm` 与否无视觉区分 | `ChoiceRow` 区分 `direct` / `preview`（带尾标）/ `blocked` 三态，TalkBack 同步区分「点按即执行 / 点按展开，尚未执行」 | **已修（设备 PASS）** `r3/19-depart.png`、`r3/matrix-390x844-fs1.0.png` |
| I09 | 结局 `11-ending.png` | 七个按钮；守约与药迟到各出现两次；刚产生遗憾就要读操作说明 | `HarborScreen` 结局分支渲染 `promise` + `epilogue` 全量 + 4 个按钮 | `EndingView` 呈现两条可追溯因果 + 回看主操作 + 换身份 + 可展开「完整经历」；去重展示不删改原始结算 | **已修（设备 PASS）** `r3/20-ending.png`、`21-ending-scroll.png` |
| I10 | 回看 `12-history.png` | 只称「第 1 次决定」，操作说明先于故事 | `HistoryDesk` 用 `第 {version} 次决定` 作标题；说明文字在首行 | 历史记录带真实行动名（如「托她去印房递状」），并标明「从这次选择前另开一条路」 | **已修（设备 PASS）** `r3/12-review.png`、`13-review-list.png`、`22-cause-review.png` |
| I11 | 另开分支 `13-fork.png` | 回到第一次决定前，与首次进入几乎一样，缺少新旧区别 | `fork()` 后 `nav.replace('Play')`，无任何提示 | 分支创建成功后提示「新路线已开始，原来的结局在『所有进度』里」，下次提交后清除 | **已修（设备 PASS）** `r3/14-fork.png` |
| I12 | 有存档首页 `14-continue.png` | 顶部续玩、约 163 dp 文件导入区、底部战役继续并存；出现分支内部编号 | `CampaignsScreen` 同时渲染 `AdventureShelf` + `ImportSaveAction` + 全量战役列表 | 首页只保留一张继续卡；文件导入与分支列表迁入 `AllProgressScreen` 并按人读名称呈现，数据库编号进诊断详情 | **已修（设备 PASS）** `r3/24-home-after-run.png`、`25-all-progress.png` |
| I13 | 空书库 `16-library.png` | 两处导入按钮；副标题遭省略 | `LibraryScreen` 页头 chip + `EmptyState` action 双入口 | 收敛为唯一「导入小说 TXT」入口，旁列联网与计费说明；无模型时不误报真空库 | **已修（设备 PASS）** `r3/26-library.png`、`31-library-after-model.png` |
| I14 | **无模型点导入 `17-profile.png`** | **直接跳到「我的」皮肤与头像页；没有任何解释；没有回到导入的按钮** | `LibraryScreen.importNovel()` 直接 `navigate('Profile')` | 留在书库解释条件，提供「设置模型」（直达独立 `SettingsSection(model)` 页）与「先玩离线故事」；保存后自动 `goBack()` 回书库；另修复旧损坏配置阻塞新建保存 Bug | **已修（设备 PASS）** `r3/26-library.png`、`27-model-page.png`、`30-model-saved.png`、`31-library-after-model.png` |
| I15 | 返回书库 `18-return.png` | 回书库才看到「需要联网模型」，且用**成功**勾号显示 | `setNotice` 走 `StatusBanner tone="success"` | 点击前可见条件说明；未完成操作不再使用成功横幅 | **已修（设备 PASS）** `r3/26-library.png` |
| I16 | 回看锚点 | 「未赶上快艇的药物结语」指向第 5 步，派阿苇去印房却是第 4 步；现版跳到第 1 步 | `ticketProjection.ts` 决定序号语义重叠；`HarborScreen` 取首条带决定结语 | `ticketProjection.ts` 按结构精确推导 `errandVersion` / `departVersion` 并附 `label`；UI 校验范围后展示具体锚点，否则退回「回看这一路」 | **已修（设备 PASS + 单测 PASS）** `r3/21-ending-scroll.png`、`22-cause-review.png` |
| I17 | 全局 | 触控基准 44 dp，低于方案要求的 48 dp | `tokens.ts` `TOUCH = { min: 44 }` | 令牌升至 `48 dp`，各页按钮/输入/页头图标热区按 48 dp 落地；另修 `StoryHeader` 2.0× 状态栏碰撞 | **已修（设备 PASS）** `r3/matrix-*.png`（12/12） |
| I18 | 全局 | 正文 14/25、关键代价 12/20，手机上偏小 | `tokens.ts` `INK.type.body/small` | 新增叙事字级：正文 17/29、台词 19/30、章题 22/32、尾声 28/38、行动 16/24、代价 14/22、标注 ≥13/20，四套主题同步 | **已修（设备 PASS）** `r3/07-ticket.png`、`r2/06-fantasy-story.png`、`r3/32-theme-manga-story.png`、`33-theme-scifi-story.png` |
| I19 | 联网 `PlayScreen` | 主线卡、叙事流、建议、快捷操作、输入、恢复、消息同屏；多入口均可提交 | `PlayScreen.tsx` 多个来源并列 | 合并为统一 `PlayActionArea`，删除 `PlayGuideCard` / `GuidanceCard` / `ActionChoices`，冲突时切换数据源，整页只留一处可提交行动列表 | **代码已修（联网设备实走 BLOCKED）** `mobile` typecheck + 核心单测 PASS；需付费模型才能实机开局 |
| I20 | 联网 `GameMenu` → `GameInfoPanel` | 菜单跳第二层弹窗 | `GameMenu` 为弹层并触发二级面板 | 删除 `GameMenu`；页头「手记」直达 `GameInfoPanel`，「更多」改为原位子页；未知主线规划改原位授权 | **代码已修（联网设备实走 BLOCKED）** `mobile` typecheck + 核心单测 PASS |
| I21 | 全局 | 52 处 `StatusBanner` 引用，跨页残留（含首页红条 `Stored API profile is invalid.`） | 分散在各屏，且 `profileError` 写入全局 `error` | 坏配置独立入 `AppSessionContext.profileError`（不再污染冒险首页），保存成功后自动清除；离线主界面仅保留读档失败/无可执行办法/待核对操作三类横幅 | **已修（设备 PASS）** `r3/06-first-open.png`、`30-model-saved.png`、`31-library-after-model.png` |

## 本轮实走额外发现并已修复的问题

| # | 位置 | 现象 | 根因 | 处置 | 状态 |
|---|---|---|---|---|---|
| E-01 | 2.0× 字号故事页 `StoryHeader` | 360×640 / 390×844 / 412×915 @ 2.0× 下右侧「手记 / 更多」图标顶入系统状态栏 | `StoryHeader` 外容器与 `IconAction` 缺少顶部与纵向 padding | 补充 `paddingTop: space.sm`、`paddingBottom: space.xs` 及 `IconAction` `paddingVertical: 4` | **已修（设备 4 屏 @ 2.0× 重测 PASS）** `r3/matrix-*-fs2.0.png` |
| E-02 | 模型连接恢复保存 | 已有损坏旧配置（`Stored API profile is invalid.`）时按提示填新配置点「保存并返回」仍报同错无法保存，且 `setProfile` 未清 `profileError` | `profileStore.ts` `prepareProfile()` 无条件调用 `loadCollection()` 抛错；`AppSessionContext` 原生 `setProfile` 未重置 `profileError` | 读路径保持显式报错不静默修复；仅显式新建保存（`id` 为空）允许替换损坏集合并清 `profileError`；新增回归测试 | **已修（单测 + 设备 B13 PASS）** `tests/profile-store.test.cjs`、`r3/30-model-saved.png`、`31-library-after-model.png` |

## 治理判定原则

- **删除**：不承担规则、不承载玩家决策的纯展示性打断。
- **合并**：同一时刻只有一个可提交行动列表；风险、澄清、耗尽余号重叠时合成一个确认点。
- **降级**：普通行动、掷骰预览、行动代价、普通状态反馈 → 原位交互。
- **迁移**：低频管理操作从剧情主界面移到手记或更多。
- **保留**：不可逆删除（含省略号 → 操作菜单 → 独立确认三步链）、未知计费请求重新发送、系统文件选择、导出、游玩回合恢复的占位式阻断。
