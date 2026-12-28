# 20261214-04 · 作者录制到上限后无法审阅完整的前段

| 项目 | 记录 |
|---|---|
| 首次反馈、建档、更新 | 2026-12-14，迁移版 tauri.125 后续开发树，教学录制。原因确认，未打包 |
| 触发与预期 | 录制达到 30 分钟、2000 条事实或 8 MiB 总量。应提前提示，允许作者审阅之前的完整操作，明确确认后才生成草稿 |
| 实际与范围 | AuthorRecording 报「已达到录制时长限制」或「已达到证据容量限制，请缩短录制后重试」，进入 interrupted。stop 拒绝中断状态，page 仅在 review 可用，界面只能放弃。原工程与已有草稿不变 |
| 输入与证据 | tests/app/tutorialAuthorRecording.test.ts 的 2001 条合法切换工具事件，未使用私人工程。基线见本机 .runtime/workflow-reliability-20261214/before.json |
| 历史对照 | 按索引检索作者录制、中断和引导。[09-06](ISSUE-20261209-06-author-recording.md) 约束隔离练习、撤销与提交来源，[13-32](ISSUE-20261213-32-author-directory-focus.md) 为目录遮挡，均与上限返工不同因。原分页与上限限制资源和消息大小，继续保留 |
| 方案与边界 | 只允许确认由正常限额触发的收尾，冻结完整事实。保留权限、票据、来源校验及真实故障隔离，不自动写入草稿 |
| 修改与交付 | 2026-12-14 源码修复，开发版 Web 已验证。未打包，未做桌面双窗与实包验收 |

## 修复与验证

2026-12-14 另用同目录 budget.cjs 对真实「记为工具栏观察」按钮连续点击 2000 次。第 1600 条出现提示，到上限后可以审阅 2000 项。超出生成上限时确认按钮禁用，手动只选前 500 项后恢复可用，点击放弃退出。见 budget.log、count-warning.png、count-review.png 和 count-cancel.png。

| 项目 | 结果 |
|---|---|
| 停止与恢复 | src/tutorial/author/recording.ts 在 80% 预警。超限时只冻结完整记录，保留中断态；只有产生过记录的正常限额中断可主动送审，不能直接翻页、继续录制或自动写入。校验回执、票据、工程哈希、视口及操作数 |
| 练习与审阅 | src/components/tutorialAuthor 下的 RecordingUsage、RecordingPractice、RecordingPanel、RecordingReview 与 author.css 展示用量及汇总。recordingCandidates.ts 保留单次 500 项限制，超额可手动选择前 500 项。未选项保留在当前审阅列表，确认后才生成所选草稿 |
| 修改前后对照 | 本机 .runtime/workflow-reliability-20261214/guide/prior.cjs 加载 before/src 录制一条观察，快进至 31 分钟后只能放弃。check.cjs 在独立端口运行开发版 Edge，实际点击观察，24 分钟显示预警，到上限主动审阅后明确确认生成 1 步。使用 Playwright 时钟，未实际等待半小时 |
| 单元与状态 | tests/app/tutorialAuthorRecording.test.ts 新增的单条超限、8 MiB 整页和暂停超时三项先失败再通过。另验证 2000 条、断连、取消、来源异常和合并计数。含作者编排、教学导航等 8 文件合计 55 项通过。证据同目录 pre.tap、verified.tap、prior.log、ui.log、warning.png、interrupted.png、review.png、generated.png |
| 边界及复查 | 前段只在本次录制会话保留，放弃、断开和关闭不会生成草稿。旧版和新版开发服务器均出现一次 ResizeObserver loop completed with undelivered notifications，未阻断控件，来源待确认。如复发，先核对回执 phase、limit、epoch、来源和候选集。未修改存档协议与几何 |

## 追加 · 作者停止录制后先检查成稿

2026-12-14，按本机 `output/综合评估-20261214/折纸工坊全方位评估.html` 图 3 复核。切换到线段工具，真实提交新折痕，再撤销并停止。已有审阅正确略过绘线和撤销，首屏仍先显示事实、筛选和工程摘要，须展开参数才能看到学员提示。期望直接看到会生成几步、第一步名称和提示，知道为什么跳过操作，再决定是否生成。作者还需要分清试播草稿、调试和正式学习的影响。

核对 [撤销与真实提交](ISSUE-20261209-06-author-recording.md) 和 [共用编辑命令与隔离](ISSUE-20261213-22-editor-commands.md)。仅使用已校验的候选和现有试播入口，保留上限、暂停、证据、来源和确认边界。修改前摘要见本机 `.runtime/workflow-reliability-20261214/review/before.json`。

| 环节 | 已有证据及边界 |
|---|---|
| 审阅 | RecordingReview、RecordingPanel、recordingReviewSummary、author.css 先显示预计步数、首步名称、学员提示和未选原因。仅在记录中绘线提交后状态与撤销前状态匹配，且两项均未选时，说明二者为何一起略过。摘要跟随编辑和勾选，筛选不改变选择。来源和哈希可展开，逐项证据、参数与手动配置保留。 |
| 试播 | Composer 在确认生成后打开列表视图，保留节点视图、调试及正式学习。试播草稿放在播放栏首位，说明练习使用副本、正式学习记录进度。未修改播放协议、候选生成、上限或确认流程。 |
| 独立实测 | 同目录 `before.log` 与 `final.log`、`review-before.png` 与 `review-final.png`。在独立开发端口用 Edge 真实绘线并撤销，3 项仅默认选择切换工具，预计 1 步。取消勾选后禁止确认。筛选、展开证据和查看完整摘要，修改步骤名和提示后示例同步。780 × 650 窗口无横向溢出，见 `review-small.png`。点击确认才生成草稿。 |
| 试播实测 | 初次试播工具分组折叠时提示“控件隐藏，请展开对应菜单或面板”。展开绘制分组、进入独立试播，真实选择线段工具后显示“教学已完成”。见 `generated.png`、`trial-start.png`、`trial-active.png`、`trial-finish.png`。未代替学员展开或提交。 |
| 已取得的检查结果 | 新增 `tests/app/tutorialRecordingReview.test.ts`，和 tutorialAuthorRecording、tutorialAuthor、tutorialGraphRouting、tutorialGraphGesture 共 40 项通过，专项 TypeScript 通过。见 `selected.tap` 和 `types.log`。开发服务器仍出现之前记录的 ResizeObserver 提示。收到“不检测”要求后停止追加检查，未将未完成的限额复跑计为通过，未做实包验收。 |

## 2026-12-24 关联复核

[工作状态加入事实页](ISSUE-20261224-03-recording-work-state.md)后继续使用原容量和分段检查，工作状态只传摘要。
