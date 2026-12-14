# 双人 + AI 并行开发操作指引（Team Collaboration Guide）

> **适用对象**：本项目的两位律师协作者（无需传统软件开发经验，全程用中文指令配合 AI 完成开发）。  
> **配套必读文档**：[AI 修订必读工作纪律](AI_WORK_DISCIPLINE.md) · [8+1 模块架构契约](architecture/modules.md) · [项目接手指南](../AGENTS.md)

---

## 一、同事首次搭环境（仅需做一次，约 5 分钟）

1. 在同事电脑上克隆本仓库，并用 AI 编程工具（Claude Code / Cursor / Codex / Antigravity 等）打开项目文件夹。
2. 直接复制下面这段话发给 AI，让它完成初始化：

```text
请帮我拉取 origin/main 最新代码（确认在 v0.129 或更新版本），执行 pnpm install 和 pnpm build；
确认本机工作台存储目录使用本机非同步目录（如 ~/LitigationHarnessData，严禁指向任何坚果云同步目录）；
确认无误后启动本地 3090 服务并核对 /api/health。
```

3. 打开浏览器访问 `http://127.0.0.1:3090` → 右上角 **「设置」**：
   - 填写**同事自己的个人 API Key**（不要共用或同步他人的 `.litigation-harness-settings.json`）；
   - 在 **「我的署名」** 中选择同事自己的律师姓名；
   - 如需参与团队日志/待办协同，在 **「团队待办」** 中绑定同事本机的坚果云同步目录与操作人身份。

---

## 二、双方模块地盘划分（各管各的目录，互不撞车）

本项目已按 **8 个业务模块 + 1 个共享底座** 完成后端路由与前端 API 物理拆分。同一时间，每个模块只由一人负责修改：

| 协作者 | 负责模块 | 专属后端路由 / 服务目录 | 专属前端 API |
| :--- | :--- | :--- | :--- |
| **成员 A（流转与团队协同线）** | **1** 信息和材料入口<br>**2** 案件扫描与管理<br>**3** 团队办案日志与多用户任务<br>**8** 案件归档与知识沉淀入库 | `apps/server/src/routes/intake.ts`<br>`apps/server/src/routes/casesAndDashboard.ts`<br>`apps/server/src/routes/teamCollab.ts`<br>`apps/server/src/routes/archiveAndKnowledge.ts`<br>`apps/server/src/modules/archiveAndKnowledge/` | `apps/web/src/api/intake.ts`<br>`apps/web/src/api/casesAndDashboard.ts`<br>`apps/web/src/api/teamCollab.ts` |
| **成员 B（文本与专业生产线）** | **4** 合同审查（主页面方案 B）<br>**5** 程序性材料生成<br>**6** 案卷梳理<br>**7** 部分法律文书起草 | `apps/server/src/routes/contractReview.ts`<br>`apps/server/src/routes/retainer.ts`<br>`apps/server/src/routes/caseAnalysis.ts`<br>`apps/server/src/routes/drafting.ts`<br>`apps/server/src/modules/contractReview/`<br>`apps/server/src/modules/caseAnalysis/`<br>`apps/server/src/modules/drafting/` | `apps/web/src/api/contractReview.ts`<br>`apps/web/src/api/retainer.ts`<br>`apps/web/src/api/caseAnalysis.ts` |

> **说明**：如某个阶段需要调整人力，两人可以按整个模块互换认领，只要提前在微信里说一声、避免两人同时改同一个模块即可。

---

## 三、日常开发的固定 4 步（直接复制口令给 AI）

### 第 1 步：开工前，先同步最新代码并新建开发分支
**千万不要直接在 `main` 分支上写新功能。** 每次开始一个新需求前，发给 AI（把分支名改成简洁英文）：

```text
请先帮我拉取远端最新 origin/main 代码，然后基于 main 新建并切换到功能分支 feat/mod4-contract-review。
本轮先在这个分支里开发，不要提前占版本号、不要写 HANDOVER 交接文档，也不要直接推送到 main。
```

### 第 2 步：派活给 AI 的标准开场白（最关键）
每次让 AI 写代码或改 Bug 时，把下面这段作为第一句话发给它（替换【】里的内容）：

```text
请先完整阅读 AGENTS.md、docs/AI_WORK_DISCIPLINE.md 和 docs/architecture/modules.md，并严格遵守其中全部纪律。
本次任务仅属于【模块 X：例如 模块 4 合同审查】：
1. 请只修改该模块对应的 routes/、modules/、api/ 和新前端组件，严禁越界修改其他业务模块或搬动老 Service 文件路径；
2. 如需改 db.ts，只能在末尾增量追加新表（CREATE TABLE IF NOT EXISTS）或可空字段；
3. 凡涉及坚果云同步目录的读写，必须通过 nutstoreGuard.ts 遵守 8 条坚果云防冲突红线；
4. 本次具体需求：【在这里详细写清楚你要做什么功能、页面长什么样、点击后发生什么】；
5. 改完后运行 pnpm build 和 pnpm test:all 确认全绿，并在当前功能分支做本地提交。
```

### 第 3 步：本机浏览器亲自验收
AI 跑通 `pnpm build` 和 `pnpm test:all` 后，让 AI 重启你本机的 3090 服务，你打开浏览器 `http://127.0.0.1:3090` 亲自点一遍。
- 发现不满意的地方，直接继续在当前功能分支里让 AI 调整；
- 只有你自己用着顺手了，再进入第 4 步合并发布。

### 第 4 步：功能验收通过，合并回 `main` 并发布上线
确认无误后，把下面这段话发给 AI（**只有合并回 `main` 时才生成版本号与交接文档**）：

```text
这个功能我已验收通过，准备合回 main 上线。请严格按 docs/AI_WORK_DISCIPLINE.md 执行：
1. 先拉取远端最新 origin/main 并合并进我当前分支（如有极少公共文件冲突，严格按模块边界安全解决）；
2. 重跑 pnpm build 和 pnpm test:all，确认全量通过；
3. 切回 main 合并当前分支，查看最新版本号并顺延下一个版本号，新增 docs/handover/HANDOVER_vX.Y.md 并同步更新 docs/handover/README.md、CHANGELOG.md、README.md 和 AGENTS.md；
4. 打上带中文说明的 annotated tag（vX.Y）并推送到 origin main --tags，核对远端同步成功；
5. 重启我本机 3090 服务并核对 /api/health 和首页资源。
```

推送成功后，在微信群里发一句通知同伴：
> **“我合并发布了 `v0.130`，你开工前让 AI 同步一下 `main`。”**

---

## 四、两人必须死守的 5 条防炸红线

1. **绝不同时在 `main` 分支直接写代码**：所有开发都在 `feat/xxx` 分支做完、全测通过后再合回 `main`。
2. **版本号与交接文档只在合并进 `main` 时生成**：开发分支里不写 `HANDOVER_v*.md` 与 `CHANGELOG.md`，避免两人同时抢同一个版本号。
3. **单人主库、进程锁、个人 API Key 永不进坚果云**：每人电脑只用自己的本机非同步 SQLite 目录；只有团队协同数据（成员目录独立 `.md` 日志、团队待办不可变事件）走坚果云，且**每人只写自己的目录/新文件，绝不覆盖他人文件**。
4. **合同审查与未委托「临时项目」绝不写入正式 `cases` 表**：保持诉讼案件台账与分类数字干净准确。
5. **测试不绿绝不合并**：`pnpm build` 和 `pnpm test:all` 只要有失败项，必须先修绿再合回 `main`。

---

## 五、遇到常见小状况怎么让 AI 救场

| 遇到什么情况 | 直接发给 AI 的救场指令 |
| :--- | :--- |
| 同事刚合并了新版本，我这边正在开发怎么同步？ | “请先把我当前分支的改动提交保存，然后拉取 `origin/main` 合并进当前分支，跑一次 `pnpm build` 和 `pnpm test:all` 确认兼容。” |
| AI 改坏了页面，想退回刚才正常的状态 | “请帮我看一下最近 5 条 git 提交记录，把当前分支安全回退到改坏之前的那个提交（不要强制推送远端）。” |
| 合并时提示 `db.ts` 或 `App.tsx` 有冲突 | “请按 `docs/architecture/modules.md` 的模块边界解决冲突：保留双方的增量新增代码，不要删掉同事刚合进来的逻辑，解决后重跑 `pnpm build` 和 `pnpm test:all`。” |
| 怀疑坚果云里出现了冲突副本 | “请只读检查我的坚果云同步目录里有没有 `*冲突副本*` 文件，列出清单告诉我，**不要自动删除任何文件**。” |
