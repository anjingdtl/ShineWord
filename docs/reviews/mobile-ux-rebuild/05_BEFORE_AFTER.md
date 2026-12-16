# 重构前后关键界面对照

「改前」为 `docs/mobile-ux/current/`（V1.2.1 实机截图，2026-12-16），
「改后」为本轮 V1.3.0 隔离模拟器实走截图，目录 `evidence/r1`（首轮）、`evidence/r2`（首轮修复后）与 `evidence/r3`（最终封包实走与矩阵复测）。

## 首页 · 首次打开

| 改前 `current/01-home.png` | 改后 `evidence/r3/06-first-open.png`（另见 `r1/02-home.png`） |
|---|---|
| 首屏露出「从存档继续」与文件说明；身份卡与文件导入区竞争；坏配置时顶部弹红条 | 只有故事名、一句两难、离线/时长/次数与两个身份；无红条报错；存档文件移到「所有进度」 |

## 票口 · 第一个人物的请求

| 改前 `current/02-ticket.png` | 改后 `evidence/r3/07-ticket.png`（另见 `r1/03-ticket.png`） |
|---|---|
| 整段导语与首页重复；阿苇的台词是一小段金色小字；正文后还有「看看渡口 / 人物与凭据 / 导出存档 / 轻振与铃声 / 回到冒险」五个管理按钮 | 场景图景 + 「阿苇」+ 大字台词（19/30）+ 处境 + 一句问题 + 两条同等醒目的回答；管理入口全部进页头「手记 / 更多」 |

## 票柜 · 层级与余号

| 改前 `current/03-pledge.png` | 改后 `evidence/r3/08-preview.png`（另见 `r1/04-counter.png` `05-counter-scroll.png`） |
|---|---|
| 同时出现第 2/5 步、还有 2 件、承诺、上一段结果、下一段压力；自写掉到屏外 | 按发生顺序：上一步后果 → 还可办 N 件 → 处境 → 眼前问题 → 行动；自写固定在行动区末尾 |

## 风险预览 · 遮罩 → 原位

| 改前 `current/04-preview.png` | 改后 `evidence/r3/09-preview-open.png`（另见 `r1/06-preview.png`） |
|---|---|
| 弹层从 y=736px 起压暗其他办法，重复显示原有代价 | 在原行动下方展开：成功机会 75%、骰式、用号代价、「收起不会用掉机会」；「收起」与「用一个号，掷骰」并排，提交按钮不在首次点击坐标下（260 ms 防穿透） |

## 掷骰结果与失败补救

| 改前 `current/05-dice.png` | 改后 `evidence/r3/10-dice.png`（成功）、`16-roll2.png`（失败 3,3）、`17-last-token-preview.png`、`18-remedy-result.png`（补抄） |
|---|---|
| 骰值、承诺、证据、余号同为金色小字；新线索被埋 | 两枚真实骰面 + 结论 + 可展开骰式；关键变化（如「得到重号证据」）直接单列不折叠；失败（3,3）后清晰露出「凭回执补抄」并在最后 1 号处标注「用最后一号」 |

## 自由输入 · 现场保留与防遮挡

| 改前 `current/06-phrase.png` | 改后 `evidence/r3/03-write-open.png` `04-write-match.png` `05-write-candidate.png` |
|---|---|
| 整页替换现场，写到一半得退回去看对话；r2 曾出现结果被键盘遮挡 | 输入区贴在问题下方，保留问题与最后一段原文；匹配结果与候选移到输入框上方，选中候选时自动收起键盘；系统返回安全退出不消耗机会 |

## 结局与因果回看锚点

| 改前 `current/11-ending.png` `12-history.png` | 改后 `evidence/r3/20-ending.png` `21-ending-scroll.png` `22-cause-review.png` |
|---|---|
| 七个按钮；守约与药迟到重复出现；回看按钮只标「第 1 次决定」，点开跳错步骤 | 尾声标题 + 结局插画（匹配实际登船者）+ 两条可追溯因果 + 「回看托她去印房递状的决定」+「换成渡工再来」+「完整经历」；回看锚点精确定位至真正成因（分头赶路），历史项按玩家行动命名 |

## 另开分支与重玩

| 改前 `current/13-fork.png` | 改后 `evidence/r3/14-fork.png` `23-replay.png` |
|---|---|
| 回到决定前，与首次进入几乎一样 | 新路线首次显示时轻提示「新路线已开始，原来的结局在『所有进度』里」；支持「换成渡工再来」无缝重开 |

## 有存档首页与所有进度

| 改前 `current/14-continue.png` | 改后 `evidence/r3/24-home-after-run.png` `25-all-progress.png` |
|---|---|
| 顶部续玩、约 163 dp 文件导入区、底部战役继续并存，出现分支内部编号 | 首页仅留一张继续卡；其余路线与存档文件导入归入「所有进度」，以人读名称呈现，数据库编号移入「诊断详情」 |

## 书库 · 无模型配置 → 保存返回 → 三步安全链

| 改前 `current/16-library.png` `17-profile.png` `18-return.png` | 改后 `evidence/r3/26-library.png` `27-model-page.png` `30-model-saved.png` `31-library-after-model.png` `34-library-actions-menu.png` `35-library-delete-confirm.png` |
|---|---|
| 两处导入按钮；点导入直接跳到「我的」皮肤与头像页，无解释、无返回入口；回书库才看到原因且用成功勾号显示 | 留在书库说明条件与原因，直达独立「模型连接」页；保存新配置后自动返回书库并恢复显示已有项目（`synthetic-novel`），「我的」页同步清除旧错且无明文密钥；项目卡片保留「⋯ → 操作菜单 → 独立确认」三步安全链 |

## 四套主题全覆盖（墨 / 烛 / 漫 / 梭）

| 主题 | 证据 | 表现要点 |
|---|---|---|
| 墨（默认） | `evidence/r3/07-ticket.png` `08-preview.png` | 玄色卷轴 · 米白叙事 · 朱砂泥金 |
| 烛 | `evidence/r2/06-fantasy-story.png` | 午夜蓝 · 烛金钢蓝；图景、行动标记、强调色随主题变化 |
| 漫 | `evidence/r3/32-theme-manga-story.png` | 漫画深灰底 · 珊瑚红点缀 · 蓝色行动菱标；图景烛火/印章同步变色 |
| 梭 | `evidence/r3/33-theme-scifi-story.png` | 科幻深黑蓝底 · 亮青色点缀 · 洋红行动菱标；图景与状态提示同步变色 |

## 屏幕 × 字号矩阵（4 屏 × 3 字号 = 12 格全 PASS）

| 屏幕 dp | 1.0× | 1.3× | 2.0×（`StoryHeader` 修复后重测） |
|---|---|---|---|
| 360 × 640 | `evidence/r3/matrix-360x640-fs1.0.png` | `evidence/r3/matrix-360x640-fs1.3.png` | `evidence/r3/matrix-360x640-fs2.0.png` |
| 360 × 720 | `evidence/r3/06–25*.png` | `evidence/r3/matrix-360x720-fs1.3.png` | `evidence/r3/matrix-360x720-fs2.0.png` |
| 390 × 844 | `evidence/r3/matrix-390x844-fs1.0.png` | `evidence/r3/matrix-390x844-fs1.3.png` | `evidence/r3/matrix-390x844-fs2.0.png` |
| 412 × 915 | `evidence/r3/matrix-412x915-fs1.0.png` | `evidence/r3/matrix-412x915-fs1.3.png` | `evidence/r3/matrix-412x915-fs2.0.png` |

## 实走中发现并修复的界面与逻辑缺陷汇总

| 缺陷 | 证据 | 修复后 |
|---|---|---|
| 首页顶部出现 `操作未完成 / Stored API profile is invalid.` | r1 实走 | 坏配置独立入 `profileError`，不再污染冒险首页 |
| 最重要的变化「得到重号证据」被折叠 | `evidence/r1/08-details.png` | 引擎已将变化上限设为 2，改为全部直显 |
| 结局页场景美术渲染两次 | `evidence/r1/15-ending.png` | 结局由 `EndingView` 自带图景，主界面在已落幕时不再重复渲染 |
| 手记 / 更多子页越过顶部安全区 | `evidence/r1/17-review.png` | 子页按 `insets.top` 定位且只保留返回 |
| 自由输入时匹配结果被键盘遮挡 | `evidence/r2/11-write-nomatch.png` | 结果移到输入框上方，选中候选时收起键盘 |
| 2.0× 字号下 `StoryHeader` 右侧图标触碰系统状态栏 | 首轮 `r3/matrix-*-fs2.0.png` 核查 | `StoryHeader` 补充顶部/底部与按钮纵向留白，4 屏 @ 2.0× 重测 100% PASS |
| 存在损坏旧配置时填新配置点「保存并返回」仍被拦截且 `profileError` 未清 | B13 实走 | 读路径继续严格报错；仅显式新建保存允许替换损坏集合，保存成功后清 `profileError`；新增回归单测并通过 B13 实走 |
