# 设计决策与实施记录

## D1 · 场景美术改为代码原生矢量（BLOCKED → 替代方案）

- **阻碍**：图像生成服务返回 `HTTP 403 {"pricingUrl":"https://qoder.com.cn/pricing"}`，三次调用均失败，无法产出位图素材。
- **决策**：不降低目标，改为矢量场景（`mobile/src/ui/features/story/SceneArt.tsx`）。优势：随四套主题变色、零解码开销、不占包体、低端设备无压力、任意分辨率清晰；劣势：表现力弱于手绘位图。
- **边界**：所有图景 `accessible={false}`、`pointerEvents="none"`，不含任何文字、数字或按钮；正文、选项、状态全部由真实组件渲染。无图也能完成整局（`scene` 为空时不渲染）。
- **场景键由内容提供**：`ticketProjection` 给出 `scene`（`ticket` / `counter` / `errand` / `depart` / `ending-two` / `ending-alone` / `ending-stay`），UI 只映射已知键，未知键回落到中性渡口。新故事不需要新界面。
- **结局插画与实际登船者匹配**：`alone` → 独自一人；`give` 且未用夜班 → 空栈桥与远去的船；其余 → 两人并肩。

## D2 · 行动提示来自同一份已校验上下文

- `readAuthoredAdventure` 现在同时返回 `previews`（每个可见行一个 `MovePreview`），由同一次上下文读取与同一次投影派生。
- 好处：行尾的「掷骰 / 用最后一号 / 将结束 / 先核对」在点击前就能显示，且不需要每行再查一次数据库。
- 提交时仍按当前 `stateVersion` 重新 `previewMove` 复验，只接受 `adjudication === 'fixed'`，再把 `guidanceChoice` 交给 `playTurn`。行提示过期不会导致误执行。
- 测试同步：`tests/playable-outbox-recovery.test.cjs` 仍断言决策部分与 `listDecision()` 完全一致，并新增「previews 与可见步骤一一对应」的断言。

## D3 · 回看锚点按提交记录定位

- 原实现把「药没赶上」的结语指向第 5 步，但成因是第 4 步的分头赶路；「取首条带决定的结语」又会让回看跳到第 1 步。
- 现按结构推导：`errandVersion = 1 + 票柜已受理数 + 1`，`departVersion = errandVersion + 1`；每条结语同时带 `label`（玩家自己的行动名）与 `decision`（产生它的状态版本）。
- UI 只在 `1 ≤ decision ≤ 当前版本` 且有 `label` 时显示具体锚点，否则退回「回看这一路」。不按关键词或固定序号猜测。
- 历史记录里的每一条也带 `label`（取自已提交合同的 `intent`），不再只写「第 N 次决定」。

## D4 · 行内预览取代遮罩

- `ChoiceRow` 三态：`direct`（菱形，点按即执行）、`preview`（带尾标，点按只展开）、`blocked`（说明缺什么，不可点）。
- 展开时左侧朱砂竖条标记，提交按钮在「收起」右侧；展开后 260 ms 内提交按钮不响应，防止双击穿透。
- 预览中点另一行只切换预览，即使那一行平常点一次就能完成——先让玩家看清再操作。
- 收起、返回、改选都不掷骰、不耗号、不写回合。

## D5 · 无模型配置不是错误

- `AppSessionContext` 把读不出的配置记在 `profileError`，不再写入全局 `error`。
- 冒险页因此没有红色横幅；书库区分「还没连接模型」「保存的配置读不出来」「真的空库」三种状态；原因只在「模型连接」页显示。
- 修复了实走发现的首页错误横幅（`Stored API profile is invalid.`）。

## D6 · 选书与开始准备分离

- 选文件只记录引用，不读取、不导入、不发送。
- 原页展示文件名、目标服务、用途、可能费用，由「开始准备」触发原导入与构建链；「换一本书」无副作用。
- 保存模型配置后回到书库，门槛卡变为「已保存配置，可以选择 TXT 了」，不自动重开文件选择器。
- 导航参数只带来源标识，不带密钥与原文。

## D7 · 联网与离线共用展示组件，不共用结算

- 页头、行动行、内联预览、场景美术、掷骰结果为共享组件。
- 离线仍走 `HarborScreen` 的本地会话，联网仍走 `usePlayController`；没有为了共用一屏而在离线路径挂载联网控制器。
- 联网行动区把「会推进回合的行动」「开始冲突」「只读资料」做成三种不同形态；只读资料移到手记。

## D8 · 实走发现并修复的缺陷

| # | 现象 | 修复 |
|---|---|---|
| 1 | 首页顶部出现 `操作未完成 / Stored API profile is invalid.` | 见 D5 |
| 2 | 最重要的变化「得到重号证据」被折叠在「这一步的详情」里 | 引擎已把变化上限设为 2，改为全部显示，移除该折叠 |
| 3 | 结局页场景美术渲染两次 | 结局由 `EndingView` 自带图景，主界面在已落幕时不再重复渲染 |
| 4 | 手记 / 更多子页越过顶部安全区，标题压住状态栏 | 子页按 `insets.top` 定位 |
| 5 | 手记页头仍显示「手记 / 更多」入口 | 子页只保留返回 |
| 6 | 另开分支后与首次进入无法区分 | 分支创建后提示「新路线已开始，原来的结局在所有进度里」，下一次提交后消失 |
| 7 | 首个场景「自己写」掉到屏外 | 图景高度按窗口高度的 22% 计算（120–168 dp），大字或矮屏降为 96 dp |
| 8 | 2.0× 字号下 `StoryHeader` 右侧「手记 / 更多」图标顶入状态栏 | `StoryHeader` 补顶部/底部与按钮纵向留白（`paddingTop: space.sm`、`paddingBottom: space.xs`、按钮 `paddingVertical: 4`），360×640 / 360×720 / 390×844 / 412×915 @ 2.0× 均复测通过 |
| 9 | 已有损坏旧配置（`Stored API profile is invalid.`）时，按提示填写新配置点「保存并返回」仍被 `loadCollection()` 拦截，且 `setProfile` 未清 `profileError` | 读路径继续显式报错（不静默修复）；仅在用户显式新建保存（`id` 为空）时允许替换损坏集合，且保存成功后清除 `profileError`；新增回归测试 `tests/profile-store.test.cjs` |

## D9 · 保留的原有能力

- 确定性规则引擎、事务结算、数据库基线、存档协议 save-10、ActionContract 3.0、请求预算与账本、模型权限边界均未改动。
- `outcome_unknown` 请求仍禁止自动重放；开局 / 项目构建 / 主线重规划 / 记忆整理的授权互不替代。
- API Key 仍只进系统 Keychain，导航参数、草稿、日志、导出均不含密钥。
- 所有合法行动仍然可达：默认可达（精选 2–3 项）+「更多办法 · N」展开可达；暂不可做单独归入「还缺什么 · N」。

## D10 · 回归门禁暴露的两处误删（已恢复）

本轮曾把两个文件当作冗余删除，`npm run verify:core` 直接失败。两条断言都是真实的产品属性，因此恢复实现而不是删测试：

| 文件 | 被谁断言 | 恢复方式 |
|---|---|---|
| `mobile/src/ui/layout/playHeaderLayout.ts` | `tests/play-header-layout.test.cjs`：窄屏 / 矮屏 / 大字号时标题要独占一行 | 原样恢复，并接入共享页头 `story/StoryHeader.tsx`：只有标题超过 8 个字才占用第二行，短地名（票口、账房）在主验收尺寸 360×720 dp 上仍保持单行，不浪费首屏高度 |
| `mobile/src/ui/features/library/ProjectActionsMenu.tsx` | `tests/project-library-ui.test.cjs`：点省略号不得直接进入破坏性确认 | 原样恢复，书库恢复「省略号 → 操作菜单 → 独立确认」三步链；删除入口同时保留在项目页末尾的「项目管理」 |

测试文件只做了一处改动：把 `LibraryScreen` 新依赖的 `../components/Card` 加进模拟白名单，断言本身一字未改。
