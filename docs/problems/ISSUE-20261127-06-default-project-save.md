# ISSUE-20261127-06 · 新建工程落盘与普通保存目标

| 项目 | 记录 |
|---|---|
| 反馈 | 2026-11-27。已设置默认位置，在「我的折痕」新建工程后点击普通保存，仍弹出位置对话框。用户明确要求建立即有文件，普通保存写回，另存为才选择位置，库内删除对应文件。 |
| 原因 | 折痕新建原先只替换内存文档。顶部及快捷键使用独立外部文件的保存通道，在缺少宿主文件绑定时调用系统另存，而库内保存又使用带修订号的 ProjectStore。前一次改名区分了按钮，却未打通新建工程与默认目录的关系。 |
| 历史关联 | [保存入口与窗口间距](ISSUE-20261127-01-library-save-actions.md) 的后续行为修正；复核已有文件的绑定、取消、失败以及快捷键。[卡片管理菜单](ISSUE-20261127-03-crease-card-actions.md) 共享库内删除入口，保留二次确认。历史检索覆盖文件打开路由、保存目标、桌面导出、版本冲突和删除墓碑。 |
| 范围 | 配置的工程目录、桌面文件绑定及各工作区的保存入口。用户原工程不作测试样本。 |

## 存储与操作

- 折痕空白工程及示例在进入编辑器前向配置的工程目录提交正式记录。项目编号同时用于库卡片、文件名、修订比较和删除。原有只有草稿的工程仍可从文档库打开并保存正式版本。
- 顶部保存和 Ctrl+S 更新当前目标。库内工程使用原编号和修订，外部绑定文件使用打开或成功另存时获得的宿主凭据。另存失败或取消时保留原目标。
- 删除事务移除所选正式文件、相关备份及发起窗口的私有草稿，保留其他工程、另存文件和其他窗口的独立未提交内容。删除墓碑阻止陈旧窗口写回已删除的工程。
- 折序工程在折序目录维护独立正文。基础形沿用数据目录中的共享设计库，按原 ID 提交或删除其中一条，保留库中其他设计。

## 对应文件与验证

| 层级 | 文件与证据 |
|---|---|
| 折痕与窗口命令 | `src/App.tsx`、`src/components/DocumentWindowShell.tsx`。本次初始 SHA256 分别为 8638EB1F211B05336757EC8ABB6CEE343370C78648CD4A95381A4922F2A2084E、56B88CBD908D944AF33474E436C27A74E5E33F27D2BE52C0A37A35EC84345525。 |
| 文件删除与并发 | `src-tauri/src/backend/projects.rs`、`server.rs`、`project_workspace_tests.rs`、`tests/document-workspace-api.test.mjs`。原始哈希及测试脚本位于 `.runtime/crease-save-location-1127/backend/`。真实 Rust HTTP 在自定义目录验证创建、原位更新和物理删除，另外一份工程与外部文件逐字节一致，过期更新和删除后写回均返回 409。3 项 HTTP 和 7 项 workspace 测试通过。 |
| 基础形与折序 | `src/components/DesignWorkspace.tsx` 原 SHA256 8C6FDDF52D09AD2646F7322CC5CE4B0174B3E99750DE93F7F9AC80277FDB76F8，`DiagramWorkspace.tsx` 原 SHA256 22809A22F4643010247CF4AE4C05AC6BDDB38E27E3339C4154B249F6F6278759。Edge 组件核对普通保存和另存分流、原 ID、正式正文修改与删除，61 项关联回归通过。证据在 `.runtime/crease-library-1127/other-workspace-saves.log`。 |
| 立体模拟和镶嵌设计 | 使用同一库编号保存完整工程和工作区类型。普通保存保留构造参数、模型、折序及实际三维姿态，旧版折痕记录仍可读取。真实 Rust HTTP、自定义磁盘目录、浏览器 IndexedDB 和工作线程都已覆盖。19 项工程存储、11 项相关 Rust 检查以及 32 项前端关联测试通过。见 `.runtime/crease-save-location-1127/artwork/real-http.log` 与 `backend/artwork-ui-qa.txt`。 |
| 教学练习 | 教学进度仍由课程记录。主动点击“保存工程”时，创建或更新练习者在折序库的同一份工程。Edge 组件验证首次和第二次保存均未请求位置，另存才调用选择器。见 `.runtime/default-project-save-1127/other-workspace-saves.log`。 |
| 桌面窗口与真实文件 | 使用隔离的 Tauri/WebView2 实例与自定义折痕目录。折痕新建、改名后普通保存、另存后继续写副本、从卡片物理删除原文件全部通过。镶嵌工程普通保存、从库恢复工作区与构造参数、删除对应文件也通过。另存选择目标用调试宿主指向隔离目录。脚本与结果在 `.runtime/default-project-save-1127/native-check.mjs` 和同目录各次执行的 `desktop-*/result.json`。 |
