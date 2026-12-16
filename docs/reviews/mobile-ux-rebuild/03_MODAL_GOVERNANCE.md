# 弹窗与冗余组件治理清单

盘点范围：`mobile/src/ui/**`（TSX 静态盘点 + 本轮实走）。
判定口径见 `01_ISSUE_MATRIX.md` 末尾。

## 一、原生弹层（`Modal`）

| 位置 | 处置 | 理由与新交互 |
|---|---|---|
| `features/harbor/CostSheet.tsx` | **删除** | 常规行动、掷骰预览、行动代价改为原行动下方原位展开（`story/ChoiceList.tsx` 的 `ChoiceRow` + `InlinePreview`）。同一时间只展开一项；提交按钮在「收起」右侧独立位置，且展开后 260 ms 内不响应，防止双击穿透 |
| `features/library/ProjectActionsMenu.tsx` | **保留（原样恢复）** | 本轮曾删除，回归门禁暴露出它承载的安全属性：`tests/project-library-ui.test.cjs` 断言「点省略号不得直接进入破坏性确认」。只有「删除 / 取消」两项的前置菜单看似冗余，但它是误触与不可逆操作之间的那一层。恢复后三步链（省略号 → 操作菜单 → 独立确认）完整保留；本轮的界面精简集中在冒险流程，不动书库的破坏性入口 |
| `features/library/DeleteProjectDialog.tsx` | **保留** | 不可逆删除必须明确授权。写清项目、影响、运行中的任务；停止/删除期间禁止重复提交，失败留在原页 |
| `features/play/panels/PlayPanel.tsx` | **保留** | 玩家主动打开的只读资料层（主线详情、目标选择、场景冲突选择、游戏信息）。任何时刻最多一层，由打开者关闭 |

## 二、系统对话框（`Alert.alert`）

| 位置 | 处置 | 理由 |
|---|---|---|
| `screens/PlayScreen.tsx`（未知主线规划重发） | **改为原位确认** | 授权必须保留，但不再用系统弹窗：在线索面板内展开「取消 / 确认并恢复」，文案写明可能已计费与剩余预算 |
| `features/play/panels/GameInfoPanel.tsx`（记忆请求重发） | **保留** | 未知计费请求重新发送，逐项授权 |
| `screens/OpeningScreen.tsx`（开局未知请求） | **保留** | 同上 |
| `screens/ProjectHubScreen.tsx`（项目构建未知请求） | **保留** | 同上 |

## 三、页内打断式组件

| 位置 | 处置 | 新交互 |
|---|---|---|
| `features/harbor/AdventureDesk.tsx` | **删除** | 自写、看看渡口、人物与凭据、回看合并为「手记」一页（`story/JournalView.tsx`），五个栏目：人物 / 凭据 / 目标 / 回看 / 渡口。返回恢复原滚动位置 |
| `features/harbor/Ticket.tsx` | **删除** | 由 `ChoiceRow` 取代，新增三种行态（直接执行 / 先看风险 / 暂不可做） |
| `features/harbor/QuayInk.tsx` | **删除** | 由 `story/SceneArt.tsx` 的矢量场景取代（票口 / 票柜 / 分头赶路 / 离岸 / 三种尾声 / 中性） |
| `features/play/PlayGuideCard.tsx` | **删除** | 挡在正文前的说明卡。首次提示改贴实际控件：展开风险时写「收起不会用掉机会」，手记里写「只看不会改变故事」 |
| `features/play/GuidanceCard.tsx` | **删除** | 并入统一行动区 `play/PlayActionArea.tsx` |
| `features/play/ActionChoices.tsx` | **删除** | 并入统一行动区；只读入口（知识 / 任务 / 角色）改由「手记」承载 |
| `features/play/panels/GameMenu.tsx` | **删除** | 菜单跳第二层弹窗取消。休息 / 回退 / 导出 / 战役信息 / 退出改为局内「更多」原位子页；「手记」直达游戏信息 |
| `features/library/ImportNovelCard.tsx` | **删除** | 导入入口收敛为书库内唯一一处，并在点击前说明联网条件 |
| `features/campaigns/ImportSaveAction.tsx` | **删除** | 存档文件导入移到「所有进度」页 |
| `features/campaigns/CampaignCard.tsx`、`BranchList.tsx`、`BranchBadge.tsx` | **删除** | 分支列表改由「所有进度」页按人读名称呈现；数据库编号移入诊断详情 |
| `ui/layout/playHeaderLayout.ts` | **保留（原样恢复）** | 本轮曾删除，回归门禁（`tests/play-header-layout.test.cjs`）断言窄屏/矮屏/大字号下长标题独占一行。已原样恢复并接入共享页头 `story/StoryHeader.tsx`（仅标题 > 8 字才堆叠，短地名仍单行） |

## 四、提示条（`StatusBanner`）

- 离线冒险主界面只保留三类：**读档失败**、**找不到可执行办法**、**待核对的联网操作**。其余（余号、承诺、骰式、上一段变化）改为正文流内的行或可展开项。
- 存档导出、声音偏好等低频操作移入「更多」子页，提示只贴在该子页内。
- 无模型配置不再产生全局错误：读不出的配置记在 `AppSessionContext.profileError`，只在「模型连接」页和书库门槛处显示。

## 五、离线《雾津》五次决定路径的强制遮罩

| 决定 | 改前 | 改后 |
|---|---|---|
| 1 票口 | 无 | 无（两条回答直接执行） |
| 2 票柜（查票根） | CostSheet 遮罩 | 原位展开 |
| 3 封簿前（联署） | CostSheet 遮罩 | 原位展开，标「用最后一号」 |
| 4 分头赶路 | 无 | 无 |
| 5 离岸（密核） | CostSheet 遮罩 | 原位展开，标「将结束」 |

**同路强制遮罩：3 → 0。** 三次必要确认完整保留，只是从遮罩改为原位展开。

## 六、不可越过的保留项

- 不可逆删除的独立确认，且省略号不得直接进入破坏性确认（省略号 → 操作菜单 → 独立确认，三步齐全）。
- `outcome_unknown` 请求的逐项授权（开局 / 项目构建 / 主线重规划 / 记忆整理），互不替代，不能一键替全部同意。
- 系统文件选择与导出流程；取消无副作用。
- 游玩回合恢复的占位式阻断：原行动区显示原因与唯一安全选择，另给「稍后再说」，不默认重发。
