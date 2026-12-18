import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expandHome, runtimeConfig } from './config.js';
import { runDbMigrations } from './dbMigrations.js';

function parseArgs(argv: string[]) {
  let dryRun = false;
  let noBackup = false;
  let dbPath = '';
  let migrationsDir = '';
  let backupDir = '';

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--dry-run') dryRun = true;
    else if (arg === '--no-backup') noBackup = true;
    else if (arg === '--db' && argv[i + 1]) {
      dbPath = path.resolve(expandHome(argv[i + 1]));
      i += 1;
    } else if (arg === '--migrations-dir' && argv[i + 1]) {
      migrationsDir = path.resolve(expandHome(argv[i + 1]));
      i += 1;
    } else if (arg === '--backup-dir' && argv[i + 1]) {
      backupDir = path.resolve(expandHome(argv[i + 1]));
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log([
        '用法: db-migrate [--dry-run] [--db <path>] [--migrations-dir <dir>] [--backup-dir <dir>] [--no-backup]',
        '  --dry-run          只检查待执行迁移，不写入数据库也不创建备份',
        '  --db <path>        指定 SQLite 主库路径（默认读取 CASE_STORAGE_ROOT/.litigation-harness.db）',
        '  --migrations-dir   指定编号 SQL 目录（默认 apps/server/migrations）',
        '  --backup-dir       指定迁移前 VACUUM INTO 备份目录',
        '  --no-backup        跳过迁移前备份（仅限测试或外部已备份场景）'
      ].join('\n'));
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }

  return { dryRun, noBackup, dbPath, migrationsDir, backupDir };
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const targetDbPath = args.dbPath || path.join(runtimeConfig.caseStorageRoot, '.litigation-harness.db');

  if (args.dryRun && !fs.existsSync(targetDbPath)) {
    const mem = new DatabaseSync(':memory:');
    try {
      const result = runDbMigrations(mem, {
        migrationsDir: args.migrationsDir || undefined,
        dryRun: true
      });
      console.log(JSON.stringify({ dbPath: targetDbPath, dbExists: false, ...result }, null, 2));
      return;
    } finally {
      mem.close();
    }
  }

  fs.mkdirSync(path.dirname(targetDbPath), { recursive: true });
  const db = new DatabaseSync(targetDbPath);
  try {
    if (!args.dryRun) {
      db.exec('PRAGMA journal_mode = WAL;');
      db.exec('PRAGMA busy_timeout = 5000;');
      db.exec('PRAGMA foreign_keys = ON;');
    }
    const result = runDbMigrations(db, {
      dbPath: targetDbPath,
      migrationsDir: args.migrationsDir || undefined,
      dryRun: args.dryRun,
      backupBeforeMigrate: !args.noBackup,
      backupDir: args.backupDir || undefined
    });
    console.log(JSON.stringify({ dbPath: targetDbPath, dbExists: true, ...result }, null, 2));
  } finally {
    db.close();
  }
}

try {
  main();
} catch (error) {
  console.error(`[db:migrate] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
