-- B1 迁移草案：模块 6 案件概况抽取候选表（B 侧提案）
-- 状态：草案；迁移目录、编号、执行器、备份/dry-run/回滚流程待 A 的 B1 迁移基座确认。
-- 约定：仅新增表/索引、幂等；不改既有表结构；不迁移历史数据；不写真实案卷。
-- 参考：docs/handover/b-side-v0.131/NOW-1_MODULE6_MIGRATION_MAP.md（与 v0.172 快照表结构同构）。

CREATE TABLE IF NOT EXISTS case_profile_candidates (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  field TEXT NOT NULL,
  value TEXT NOT NULL DEFAULT '',
  doc_id TEXT NOT NULL DEFAULT '',
  page_number INTEGER NOT NULL DEFAULT 0,
  locator_type TEXT NOT NULL DEFAULT 'physical_page',
  quote TEXT NOT NULL DEFAULT '',
  source_kind TEXT NOT NULL DEFAULT '',
  confidence REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT,
  dedupe_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,
  -- 来源材料（案卷内相对路径或文件名）。抽取可能直接读磁盘原件、没有 documents 行，
  -- 因此单独存一份出处；doc_id 故意不设外键（文档删除后候选仍保留出处供追溯）。
  source TEXT NOT NULL DEFAULT '',
  UNIQUE (case_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_profile_candidates_case_status
  ON case_profile_candidates(case_id, status);

-- 说明：
-- 1. 本表刻意不加 CHECK 约束（与既有表补列口径一致），field/status 取值由 profileCandidates.ts 服务层校验。
-- 2. status 落库取值：pending / accepted / rejected；共享层 ProfileCandidateStatus 的 confirmed 与落库 accepted 同义。
-- 3. 表为单机 SQLite 私有数据，不入坚果云；删库重建不影响坚果云团队数据。
