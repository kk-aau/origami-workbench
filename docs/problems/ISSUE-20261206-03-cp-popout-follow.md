# 操作后 CP 小窗停在打开时的步骤

2026-12-06。用《立体校徽折序》的副本，在第 31 步打开操作后 CP 独立窗，然后在主窗进入下一步。0.13.53-tauri.117 的主窗已到第 32 步，小窗仍显示 CP31。消息通道的读取、推送与写入都绑定了窗口最初打开时的步骤 ID。

`DiagramCPPopout.tsx` 在每次推送或处理消息时读取当前活动步骤。`DiagramWorkspace.tsx` 在写入操作后 CP 前核对当前实际活动步骤、CP 身份、修订号与工程代次。`DiagramCPPreviewWindow.tsx` 在换源时清理上一张纸面的点、选区和在途反馈，保留画线工具。

桌面实测 CP31 → CP32 → CP31 均在同一独立窗完成。切步后重放第 31 步的旧请求被拒绝，返回时 CP31 的修订和名称均与切步前一致。在旧步骤只点起点后切步，新 CP 的第一次点击设定新的起点。参见 `.runtime/cp-follow-1206/after.json` 和 `continuous-after.json`。

[本步变化高亮](ISSUE-20261126-02-cp-step-changes.md)共用同一通信通道，处理的是差异显示。本次跟随问题与[绘线时的短暂只读](ISSUE-20261206-04-cp-popout-strokes.md)分别由不同状态触发。
