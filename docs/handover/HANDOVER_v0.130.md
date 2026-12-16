# v0.130 记录日志支持撤销待归口记录并恢复原文

日期为 2026-12-16。本轮属于**模块 3：团队办案日志与多用户任务**，修复首页「记录日志」在 AI 识别后只提供“归入案件 / 记入团队待办”，没有退出路径，导致不想归口的记录长期卡在待处理区域的问题。

## 一、改动背景与思路

每日日志的待归口事项会持久化在 `daily_case_log_batches` / `daily_case_log_items`，刷新页面后仍会出现，因此仅在前端隐藏卡片不能真正解决问题。本轮提供逐条撤销闭环：

1. 每条待归口记录右上角新增「撤销此条」。
2. 点击后在卡片内展示二次确认，可「保留记录」退出，不使用浏览器原生 `confirm`。
3. 确认后只删除尚未归口的数据库事项；已经写入 `case_logs` 或正在记入团队待办的事项拒绝撤销。
4. 被撤销事项的原文追加回上方编辑框，避免内容丢失，可修改后重新识别，也可继续记录其他工作。
5. 同批仍有其他事项时保留批次；最后一条撤销且没有已归口事项时清理空批次，使同一 `operationId` 可以重新提交。

## 二、修改文件清单

- `apps/server/src/caseLogService.ts`：新增 `cancelDailyCaseLogItem()`，校验批次、事项和未归口状态，事务删除目标事项并按需清理空批次；未找到返回 404，已归口或归口中返回 409。
- `apps/server/src/routes/teamCollab.ts`：新增撤销 HTTP 接口，并接入 Agent 高危操作审批闸门。
- `apps/server/src/agentApprovalExecutors.ts`：注册 `delete_daily_case_log_item` 的真实执行器，确保 Agent 初次调用与批准后调用走同一实现。
- `apps/web/src/api/teamCollab.ts`：新增 `cancelDailyCaseLog()` 请求。
- `apps/web/src/components/DailyCaseLog.tsx`：新增逐条撤销按钮、页面内二次确认、保留记录、撤销后状态清理及原文恢复。
- `apps/web/src/dailyCaseLogPending.ts`：新增待归口列表纯函数更新逻辑。
- `apps/server/src/tests/caseLogService.test.ts`：新增 2 项服务端回归测试。
- `apps/web/src/dailyCaseLogPending.test.ts`：新增 3 项前端状态与接口契约测试。
- 版本文档：本交接文档、`docs/handover/README.md`、`CHANGELOG.md`、`README.md`、`AGENTS.md`。

## 三、新增接口与数据边界

### `DELETE /api/case-logs/daily/:batchId/items/:itemId`

成功返回：

```json
{ "ok": true, "batchId": "...", "itemId": "...", "removedBatch": false }
```

- 工作台 UI 已在页面内完成二次确认，按现有人工直连约定执行。
- Agent 通道使用 `delete_daily_case_log_item`，属于 high 风险，必须先进入审批中心。
- 仅允许删除没有关联 `case_logs` 的待归口事项；不误删已归口日志或团队待办。
- 不涉及数据库结构变更，不读取、移动或删除任何案卷物理文件。

## 四、已实测项

- **四包生产构建**：`npx pnpm build` 通过，前端主资源为 `index-Cc2taerP.js`。
- **全量测试**：`npx pnpm test:all` 退出码 0：
  - 服务端 **506/506**；
  - Web 前端 **87/87**；
  - Legal MCP **4/4**；
  - Python 委托生成器 **120/120**；
  - 执行计算 **1/1**。
- **新增专项测试**：
  - 单项撤销不影响同批已归口日志，已归口事项撤销返回 409；
  - 全部待归口撤销后清理空批次，可用原 `operationId` 重新记录；
  - 前端只移除目标待归口项，其他批次和已归口对象不变；
  - API 对批次及事项 ID 正确编码并使用 DELETE。
- **真实浏览器隔离验收**：使用 `CASE_STORAGE_ROOT=/tmp/...`、`PORT=3091` 启动隔离服务，只创建一条合成待归口记录：
  - 「撤销此条」可见且无需先设置署名；
  - 二次确认正常显示，「保留记录」可退出且不删除；
  - 确认后待归口卡片消失，原文完整回到编辑框，成功提示可见；
  - `GET /api/case-logs/daily` 最终返回 `pending: []`。
- **正式服务**：3090 已重启到新构建，`/api/health` 正常，首页加载 `index-Cc2taerP.js`；未撤销或修改正式库中的用户待归口记录。

## 五、未测项与遗留问题

- 未在正式库中撤销用户的真实待归口记录，避免测试造成实际数据变化；真实记录由用户在页面内自行二次确认。
- 本轮只提供逐条撤销，不增加批量清空入口，避免扩大破坏性操作范围。
- 模块 3 的坚果云逐条 Append-Only Markdown 团队日志、双目录模式与稳定成员身份仍是后续独立任务，不属于本轮改动。
