-- 0003_case_facts.sql —— 模块 6 事实底座 M6.0 契约草案（B 侧提案，待 A 确认编号与 B1 基座）
-- 约束：只新增表/索引；幂等（IF NOT EXISTS）；不改动既有表与列；SQLite。
-- 说明：最终编号（0003?）以 A 的迁移编号登记为准；执行前由 A 停服 + VACUUM INTO 备份 + 副本预演。

CREATE TABLE IF NOT EXISTS case_facts (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  fact_type TEXT NOT NULL CHECK (fact_type IN ('timeline','party','legal_relation','claim','amount','other')),
  title TEXT NOT NULL,
  statement TEXT NOT NULL,
  event_date TEXT,
  normalized_time TEXT,
  subject_ref TEXT,
  object_ref TEXT,
  source_doc_id TEXT,
  source_page INTEGER,
  source_quote TEXT NOT NULL,
  source_doc_sha256 TEXT,
  confidence REAL,
  status TEXT NOT NULL DEFAULT 'candidate' CHECK (status IN ('candidate','confirmed','rejected','stale')),
  quote_verified_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  confirmed_by TEXT,
  confirmed_at TEXT,
  operation_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_case_facts_case_type_status ON case_facts(case_id, fact_type, status);
CREATE INDEX IF NOT EXISTS idx_case_facts_case_date ON case_facts(case_id, event_date);
CREATE INDEX IF NOT EXISTS idx_case_facts_doc ON case_facts(source_doc_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_case_facts_operation
  ON case_facts(case_id, operation_id) WHERE operation_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS case_fact_extraction_runs (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  doc_id TEXT,
  doc_sha256 TEXT,
  status TEXT NOT NULL CHECK (status IN ('queued','running','succeeded','failed','cancelled')),
  model TEXT,
  prompt_version TEXT NOT NULL DEFAULT 'fact-extract-v1',
  candidate_count INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  started_at TEXT,
  finished_at TEXT,
  operation_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_case_fact_runs_case_status ON case_fact_extraction_runs(case_id, status);
CREATE INDEX IF NOT EXISTS idx_case_fact_runs_doc ON case_fact_extraction_runs(case_id, doc_id);
-- 同一文档同一 sha + prompt 版本只允许一条活跃/成功运行；失败/取消可重新发起并保留历史。
CREATE UNIQUE INDEX IF NOT EXISTS uq_case_fact_runs_active
  ON case_fact_extraction_runs(case_id, doc_id, doc_sha256, prompt_version)
  WHERE doc_id IS NOT NULL AND doc_sha256 IS NOT NULL AND status IN ('queued','running','succeeded');
CREATE UNIQUE INDEX IF NOT EXISTS uq_case_fact_runs_operation
  ON case_fact_extraction_runs(case_id, operation_id) WHERE operation_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS case_fact_audit (
  id TEXT PRIMARY KEY,
  fact_id TEXT,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('create','confirm','reject','edit','restore','mark_stale','delete')),
  actor TEXT,
  before_json TEXT,
  after_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_case_fact_audit_fact ON case_fact_audit(fact_id, created_at);
CREATE INDEX IF NOT EXISTS idx_case_fact_audit_case ON case_fact_audit(case_id, created_at);

-- 设计说明：
-- 1. case_fact_audit.fact_id 不设外键：事实被删除/清理后审计仍需保留；
-- 2. case_facts.source_doc_id 不设外键：文档删除后事实应经 verify 标 stale，而不是静默消失；
-- 3. 首版一个事实一条出处（source_* 列）；多出处/多文件互证如需要，二期再加 case_fact_sources 关联表；
-- 4. 冲突分组不落表，按 GET 列表时确定性计算并返回 factIds，避免“系统预选”；
-- 5. 所有时间字段为 ISO 8601 字符串；deleted 不做物理删除，优先 reject 状态。
