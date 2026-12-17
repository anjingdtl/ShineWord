# 移动端第二轮修复与验收交付（round2）

基线 `main@95162be`（V1.3.0，独立验收 FAIL）。本轮按 [09_CLOSEOUT_PROMPT](../09_CLOSEOUT_PROMPT.md) 施工、按 [08_INDEPENDENT_ACCEPTANCE_20261217](../08_INDEPENDENT_ACCEPTANCE_20261217.md) 的独立证据修复，
所有历史报告与原始证据保留未动。工作区未提交、未推送。

## 交付物

| 文件 | 内容 |
|---|---|
| [01_BEFORE_AFTER.md](01_BEFORE_AFTER.md) | U01–U07 修前修后对照 + 设备实走中发现的五处延伸缺陷 |
| [02_ACCEPTANCE_MATRIX.md](02_ACCEPTANCE_MATRIX.md) | A–F 逐项矩阵（PASS / FAIL / BLOCKED / NOT RUN），产品实测 / 模拟 / 真实联网 / 真人分列 |
| [02_SCREEN_MATRIX.md](02_SCREEN_MATRIX.md) | 12 格屏幕×字号补测：首屏、票柜、自写键盘、候选预览、确认、取消、返回、手记页签、热区 |
| [03_PERFORMANCE.md](03_PERFORMANCE.md) | E1/E2 修前修后各四条件采样（脚本、事件、样本、统计、失败记录） |
| [04_REMAINING_RISKS.md](04_REMAINING_RISKS.md) | 未闭合项、仍阻断放行的项、证据构建来源说明 |
| [playtest/](playtest/README.md) | F1–F4 真人试玩匿名记录模板（未采集，不代填） |
| [evidence/](evidence/) | 门禁原始输出、修前修后探针、设备截图与日志、矩阵截图、B11/B14/B15 证据、性能样本 |
| [tools/](tools/) | 设备驱动、矩阵、性能、B11/B14/B15 脚本 |

## 最终包

- 路径：`E:\AiWorkSpace\ShineWord\dist\apk\debug\ShineWord-V1.3.1-debug.apk`
- 大小：110,619,755 字节；SHA-256：`8CA3C8AAD8763F798A3879384D97719366B61BCB83F70A1B6FEA850D8E3E9419`
- 版本：1.3.1 / versionCode 1030100（六处一致，`verify:version` OK）
- 修前对照包：`dist\apk\debug\ShineWord-V1.3.0-debug.apk`，110,591,819 字节，SHA-256 `5CA1AB875236B2836E46D521ED13163D7DAECD03A2E52FC0354998CBBA6EF88D`（与独立验收一致）
- 安装：`adb -s emulator-5556 install -r dist\apk\debug\ShineWord-V1.3.1-debug.apk`（同签名覆盖，未卸载、未清数据）；修前包降级安装用 `-r -d`
- 无需 Metro：包内嵌 Hermes 字节码 `assets/index.android.bundle`；已核对包含 `quay-editor-block`、`offsetRef`、`play-composer-cancel`、`play-recover-turn`、`profile-recover-confirm`。安装后 `am start -n com.shineword.app/.MainActivity` 冷启直接进入「冒险」。
- 安装到 `emulator-5556` 后 `dumpsys package`：`versionName=1.3.1`、`versionCode=1030100`（lastUpdateTime 2026-12-17 04:43:56 设备时区）。

## 版本说明

本轮版本保持 1.3.1（从未发布、未升 1.3.2）。1.3.1 包在同一版本号下封存过三次，每次都是补入新的交互修复；下表以最终哈希为准，
旧封存的哈希没有留下采集记录，不引用、不混计。

| 阶段 | 包哈希（SHA-256） | 变化 |
|---|---|---|
| 初封 V1.3.1 | （未留采集记录） | U01–U07 源码修复 |
| 再封 V1.3.1 | `F05E9D06…32C86` | 自写候选确认按钮对齐（HarborScreen 偏移） |
| 最终封存 V1.3.1 | `8CA3C8AA…E9419` | 联网编辑区：编辑时只留编辑块、冲突态键盘收起操作列表、提交后回建议行（PlayActionArea / PlayScreen） |

设备证据的构建来源：`evidence/matrix/`、`evidence/device/` 多数截图与日志、`evidence/b11/`、`evidence/b15/b15-profile.json` 采自再封包 `F05E9D06…`；
之后唯一的源码差量只有 `PlayActionArea.tsx` / `PlayScreen.tsx`（只被联网 PlayScreen 使用）。最终包 `8CA3C8AA…` 上重新采证了：
标准账房路线（`evidence/device/final-build-redo-final.log`）、回归测试（含扩充后的 U04 断言）、B14 开局（`evidence/b14/`）、B15 联网回合与强停恢复（`evidence/b15/b15-mock.json`、`b15-protocol.json`、截图 07–14）。逐项见 [04_REMAINING_RISKS](04_REMAINING_RISKS.md)。

## 门禁（最终源码）

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `npm run verify:core` | 1511 / 1511 通过，0 失败 0 跳过 | `evidence/verify-core.txt` |
| `npm run verify:version` | OK `1.3.1 / 1030100` | `evidence/verify-version.txt` |
| `npm run typecheck --prefix mobile` | 退出码 0 | `evidence/mobile-typecheck.txt` |
| `node tests/helpers/traceTicket.cjs` | PASS（终局 457：密核 17 / 公开 80 / 让票 180 / 独渡 180） | `evidence/trace-ticket.txt` |
| `npm run apk:debug` | BUILD SUCCESSFUL，产物与上表哈希一致 | `evidence/apk-build.txt` |
| `node --test tests/profile-store.test.cjs` | 21 / 21 | 回归测试 |
| `node --test tests/mobile-ux-round2.test.cjs` | 17 / 17（U04 断言已扩展到编辑态只留编辑块、冲突态键盘收起列表、提交后回建议） | 回归测试 |

## 一眼结论

- U01–U07 全部修复：主机断言 + 设备实走均有证据，详见 [01_BEFORE_AFTER](01_BEFORE_AFTER.md) 与 [02_ACCEPTANCE_MATRIX](02_ACCEPTANCE_MATRIX.md)。
- 保留首轮交互成果：标准账房路线在最终包上仍为五次决定、八次决策点按、三次必要确认、零强制遮罩（`evidence/device/final-build-redo-final.log`：`decisionTaps=8 confirmations=3 forcedDialogs=0 ended=True`）。
- 12 格矩阵补测完成（默认主题）：键盘 / 自写只进预览 / 返回一次收起 / 手记五页签均 12/12；发现并修复「自写候选确认按钮被挤出屏幕」（`device/35`）。
- 联网链路在最终包上实走：B14 种子世界本地开局向导（2 步快捷开局 → 本地基线战役）；B15 通过回环假服务完成 1 个真实回合（planner + narrator 各 1 次 200，骰式 3d6 取高 5/5/6、成功、10 分钟、故事文本入档），强停重开逐字回放且 mock 零新增请求；挂起 narrator 时强停重开出现「有一回合尚未完成 / 上次云端生成结果未知」恢复条，30 秒内 mock 零新请求（无自动重放）。全程未调用付费模型。
- E1/E2 正式采样（最终包与修前包各四条件，`evidence/perf/`、`summary.md`）：**E2 修后 PASS**（四条件 p95 463–1053 ms，合并 768 ms）；**E1 修后 FAIL**（p95 895–1848 ms，合并 1399 ms；修前 935–3362 / 合并 2324 ms），两包同量级超 ≤800 ms 阈值，环境为模拟器 swiftshader + Debug 包。全部 8 条件完成、无失败、`notPlayable=0`。
- 仍阻断放行的项：E1 性能阈值（已测 FAIL，见 [03_PERFORMANCE](03_PERFORMANCE.md)）、F1–F4 真人试玩 NOT RUN、B11 小说导入准备阶段 BLOCKED、A8 美术品质未达标，以及联网 PlayScreen 在「异常/提示横幅 + 3–4 行建议」时的叙事区高度缺口（见 [04_REMAINING_RISKS](04_REMAINING_RISKS.md)）。
