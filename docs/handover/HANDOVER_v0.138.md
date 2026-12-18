# HANDOVER v0.138（2026-12-18）— 模块 6 画像候选 B1 落地、A-5 Windows 测试门禁清零、A-6 C1 剩余调用点收口

> **性质**：功能版本 / 发布；本轮先完成 B 侧模块 6 画像候选闭环，并按用户「我们这边能做好的就先做好」的指示，继续完成原 A 侧的 A-5（Windows 测试门禁）与 A-6（C1 剩余解析调用点）后合并发布。
> **基线**：`main` @ `1f55f84`（v0.137）；功能提交为 `8b4fd58`、`4b963c3`、`ffa4f00`、`731f178`、`c6b3aca`，随后并入本文档提交并打 annotated tag `v0.138`。

## 一、背景与决定

- A 侧已于 v0.137 完成 A-1～A-4（迁移基座、候选表、`db.ts` 保留 `fieldManualEdits`、`PATCH profile` 手填登记、共享写域确认），B 侧模块 6 画像候选具备开发条件。
- 用户明确指示：本轮能做的先做好，不再把 A-5/A-6 留在 A 侧等待；因此 B 侧在完成 B1 功能后，同步处理了 Windows 测试门禁与 C1 剩余调用点，并完成合并、发布与 3090 重启核验。
- 本版不新增数据库表/迁移；沿用 v0.137 已落地的 `0001_case_profile_candidates.sql`。

## 二、本轮完成内容

### 2.1 模块 6 画像候选 B1（按 `docs/handover/b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md`）

1. **服务层** `apps/server/src/profileCandidates.ts`：
   - 候选表读写：`upsertProfileCandidates`、`listProfileCandidates`、`getProfileCandidate`、`toProfileCandidateView`；字段/取值清洗、`dedupe_key = sha1(field|NFKC(去空白/小写)value|docId|page|sourceKind)`、重复 upsert 不重置 `accepted/rejected`。
   - 采纳/驳回/恢复：`acceptProfileCandidate`（同一事务更新候选 → 写概况 → 写 `fieldManualEdits`；当事人按归一姓名去重追加；重复采纳幂等）、`rejectProfileCandidate`、`reopenProfileCandidate`；手填字段未显式 `overwriteManual: true` 时返回 `manual_conflict` 且零写入。
   - 手填保护复用 A 侧 `profileManualEdits.ts`，不新增共享 `CaseProfile` 字段。
2. **六段抽取管线** `apps/server/src/caseProfileExtractor.ts`：
   - 材料加载（已解析文档优先 + 本地文本层兜底，≤8 份，模型用 ≤4 份）→ 关键页 → 字段切窗（总计 ≤6000 字）→ 逐份模型抽取 → 逐字引用校验 → 案号聚类/冲突检测。
   - 单份候选生成：`caseNumber` 业务类别门禁、`partyRoles` 按 `ourPosition` 归类、代称黑名单、案号聚类候选（主 0.8 / 其它 0.5，引用区跳过）、驳回值按 `(field, 归一值)` 抑制。
   - 直写严格门槛：字段未被手填且为空、无冲突、最高置信度 ≥0.55、引文校验通过、案号结构/法院校验通过且非多案；其余字段落候选并附人工确认原因。
   - 全链路只读 `document_pages` 或 `parseDocumentForUse('preview')` 本地文本层，不调用 OCR/视觉，不写 `document_pages`。
   - 保留 `extract-profile` 原六个响应字段语义，追加 `conflicts/candidates/rejected/warnings/truncated`。
3. **候选路由** `apps/server/src/routes/caseAnalysis.ts`：
   - 扩展 `POST /api/cases/:caseId/extract-profile`（防御旧抽取器内存候选补落库与冲突 id 映射）。
   - 新增 `GET /api/cases/:caseId/profile-candidates?status=`、`POST .../profile-candidates/:id/accept`、`POST .../reject`、`POST .../reopen`。
   - 采纳命中手填保护返回 409 `{ code: 'PROFILE_FIELD_MANUALLY_EDITED', error, field, candidate }`；采纳成功调用 `syncLedgerFiles()`。
4. **工作区最小接线** `apps/web/src/components/CaseInfoPanel.tsx`：
   - 进入案件拉取 pending 候选；抽取后刷新候选分组；挂载 `ProfileCandidateReview` 与 `RejectedCandidatesToggle`；处理 409 二次确认覆盖、忽略/恢复、错误透传、案件切换丢弃过期响应。
   - 未改模块 2 状态切换、移出平台与自动保存主逻辑。

### 2.2 A-5：Windows 测试门禁清零（原 A/共享层 45 项失败）

- **生产端**：
  - `apps/server/src/teamTodoStore.ts`：`fsyncDirectory` 在 Windows 对目录句柄 `fsync` 的 `EPERM/EISDIR/EINVAL/EBADF/ENOTSUP` 降级（文件内容已在 rename/link 前 fsync，POSIX 仍严格抛错）；`writeTeamTodoConfig` 的 0600 权限位校验仅 POSIX 强制，Windows 改为普通文件/非符号链接校验。
  - `apps/server/src/caseManager.ts`：`reconcileCaseFolders` 除 macOS `/Volumes/*` 外，补充 Windows 盘符根（`X:\`）不可用时的 `unmountedSkipped` 保护，已绑定案件与未挂载外置盘仍保留。
- **测试端**：22 个原有 Windows 失败测试文件改用 `apps/server/src/tests/helpers/winCompat.ts`：`removeTempDir`（释放 sqlite 句柄/重试/退出兜底）、`makeDirLink`/`makeFileLink`（junction 替代无权限软链）、`assertPrivateFile`（0600 的平台口径）、`denyDirRead`/`dirReadDenySkip`（Windows ACL 制造不可读目录）、`toPosixPath`（路径正则）；`caseFilesAndStatus` 的未挂载外置盘用例在 Windows 动态选择不存在的盘符。
- **结果**：Windows 服务端全量由 45 fail 降为 **0 fail**；未删除测试、未放宽业务断言；POSIX/macOS 分支保留。

### 2.3 A-6：C1 剩余 5 个解析调用点切换显式策略

- `apps/server/src/caseNumberIndex.ts`：卷内文本核验改用 `parseDocumentForUse('preview', ...)`。
- `apps/server/src/intakeEngine.ts`：`forceMineru=true` 走 `'ocr'` 策略，否则 `'register'` 本地策略；不再接受隐式默认 OCR。
- `apps/server/src/routes/intake.ts`：同上，保留 `onProgress` 进度事件。
- `apps/server/src/wechatChannel/documentIntake.ts`：本地提取改 `'preview'` 策略；保留的远程 OCR 兜底仍是显式 `parsePdfWithMineru()` 且受模型开关/网关 Key 约束。
- `apps/server/src/wechatChannel/fileSummary.ts`：本地摘要解析改 `'preview'` 策略。
- 新增 `apps/server/src/tests/c1RemainingCallSites.test.ts`：覆盖本地路径零 OCR/视觉外呼与 5 个调用点的策略守卫。

### 2.4 集成与发布

- 功能分支 `feat/mod6-profile-candidates-b1` 从最新 `main` 开出并推送，已 fast-forward 合并到 `main`；
- 本次 `main` 新增 5 个功能/修复提交；本文档提交更新版本索引与发布记录后打 `v0.138`；
- 本机 Windows 3090 服务已启动并核验 `/api/health` 与首页资源。

## 三、修改文件清单

**生产代码**：
- `apps/server/src/profileCandidates.ts`（新增）
- `apps/server/src/caseProfileExtractor.ts`
- `apps/server/src/routes/caseAnalysis.ts`
- `apps/web/src/components/CaseInfoPanel.tsx`
- `apps/server/src/teamTodoStore.ts`（Windows fsync / 权限口径）
- `apps/server/src/caseManager.ts`（Windows 未挂载盘符保护）
- `apps/server/src/caseNumberIndex.ts`、`apps/server/src/intakeEngine.ts`、`apps/server/src/routes/intake.ts`、`apps/server/src/wechatChannel/documentIntake.ts`、`apps/server/src/wechatChannel/fileSummary.ts`（C1 显式策略）

**测试**：
- 新增：`apps/server/src/tests/profileCandidates.test.ts`、`profileCandidatePipeline.test.ts`、`profileCandidateRoutes.test.ts`、`c1RemainingCallSites.test.ts`、`apps/web/src/caseInfoPanelCandidateWiring.test.ts`；
- 兼容修复：`apps/server/src/tests/` 下 22 个原 Windows 失败测试文件（`bulkCaseStatus`、`businessControlImport`、`caseAttorney`、`caseDismissal`、`caseFileTreeIntegrity`、`caseFilesAndStatus`、`caseLogService`、`caseNumberIndex`、`caseSafetyRegression`、`commandRouter`、`fullDiskScan`、`incrementalCaseScanner`、`intakeGuidance`、`intakeHearingFailure`、`localCaseScanner`、`runtimeSecurity`、`smsIntake`、`teamTodo`、`wechatAgentRuntime`、`wechatChannel`、`wechatDocumentIntake`、`workflow`）。

**文档**：
- 新增本文件；同步更新 `docs/handover/README.md`、根 `README.md`、`CHANGELOG.md`、`AGENTS.md` 最新交接入口。

## 四、新增/变更接口与数据边界

- 新增服务导出：`profileCandidates.ts` 的 `upsert/list/get/toProfileCandidateView/accept/reject/reopen/listRejectedCandidateValues/recordManualProfileEdits` 等（详细签名见 B1 契约）。
- 新增路由：`GET /api/cases/:caseId/profile-candidates`、`POST .../profile-candidates/:id/accept|reject|reopen`；`POST /api/cases/:caseId/extract-profile` 响应追加五个字段。
- 无新表/新迁移；无共享 `CaseProfile` 类型变更；无 API Key/真实案卷数据入库；候选与手填账本仍为单机 SQLite 私有数据，不写坚果云。
- 生产行为说明：Windows 目录 fsync 为平台降级（POSIX 不变）；Windows 团队待办配置 0600 权限由私有目录隔离 + 非链接校验替代；C1 所有本地解析路径零 OCR/视觉外呼。

## 五、验证汇总

| 项目 | 结果 |
| :--- | :--- |
| 四包构建 `pnpm build` | **exit 0**（shared / legal-mcp / server / web） |
| 服务端全量（Windows） | **584 tests / 582 pass / 0 fail / 2 skipped**（2 项为缺 PDF 渲染器的 evidence 测试，显式 skip） |
| Web 全量 | **117/117 pass** |
| Legal MCP | **4/4 pass** |
| Python 委托生成器 | **140/140 OK**（Windows 需 `PYTHONUTF8` 或 UTF-8 stdout） |
| 新增 B1 测试 | 服务端 19/19、Web 2/2 全过 |
| 新增 C1 守卫 | 4/4 全过，本地路径 OCR/视觉外呼计数 0 |
| 3090 服务 | 本机 Windows 已启动；`/api/health` 返回 ok（storage=`C:\Users\52913\LitigationHarnessData`，engine=dsh，model=qwen3.8-flash）；首页 200，资源 `assets/index-B4-a47MR.js` 与本机构建一致 |

**未测项**：
- 未用真实大模型跑端到端画像抽取与人工冒烟（全部使用临时 `CASE_STORAGE_ROOT` 与合成夹具，未触碰真实案卷/真实数据库）；
- 本轮未在 macOS 实跑（Windows 分支均按平台保留 POSIX 原逻辑）；
- 2 项 evidence PDF 渲染测试因当前机器无渲染器继续 skip；
- 未重建绿色包，未删除 `dist-portable\0.133`；未创建 GitHub Release。

## 六、遗留与下一步

1. 用真实模型与合成/脱敏案卷做一次画像候选手工冒烟：抽取 → 采纳/驳回/恢复 → 手填冲突 409 → 重启/再次保存后手填账本仍在；
2. 模块 6 后续：事实底座 `CaseFactSheet`（M6.0 契约 → M6.1–M6.4），迁移编号按预约使用 `0003`（合回 main 前核对最大编号）；
3. 产品/律师决策仍待拍板：D-D3、D-D4、D-D6、P0-5 及 `@oai/artifact-tool` 是否内置；`v0.131`–`v0.137` 历史 tag/Release 是否补打；
4. Windows 部署如要继续减少 skip，可配置 PDF 渲染器（Poppler/PyMuPDF）；绿色包后续按需重建；
5. `dist-portable\0.133` 与 `%LOCALAPPDATA%\lianyue-portable-cache` 仍待用户二次确认后清理。

## 七、提交与入口

- 功能分支：`feat/mod6-profile-candidates-b1`（已推送，已合并）；
- 本版提交：`8b4fd58`、`4b963c3`、`ffa4f00`、`731f178`、`c6b3aca`，以及本文档提交；`v0.138` annotated tag；
- 入口：[docs/handover/README.md](README.md) · [B1 契约](b-side-v0.135/B1_MOD6_PROFILE_CANDIDATES_CONTRACT.md) · [v0.137 交接](HANDOVER_v0.137.md) · [A 侧待实现清单（历史）](b-side-v0.135/A_SIDE_TODO_v0.135.md)。
