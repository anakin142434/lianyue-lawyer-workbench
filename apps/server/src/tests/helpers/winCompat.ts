import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * 测试专用平台兼容辅助（仅被 *.test.ts 引用，不进入产品构建）。
 *
 * 背景：服务端套件最初只在 macOS 开发，包含大量 POSIX 语义假设。Windows 上具体表现为：
 * - 普通账户没有 SeCreateSymbolicLinkPrivilege，`fs.symlinkSync` 抛 EPERM；
 * - chmod 不生效，`stat.mode & 0o777` 恒为 0o666/0o444，`chmod 000` 也无法制造不可读目录；
 * - node:sqlite 的连接（Windows 打开文件不共享 delete）会让 `fs.rmSync(dir, { recursive: true })`
 *   抛 EPERM，整个测试文件因此被判失败；
 * - 路径分隔符是 `\\`，不能再用 `/.agents\/skills/` 这类 POSIX 正则断言。
 *
 * 这里集中提供探测与平台分支，测试文件只引用这些工具，不再各自写平台判断。
 */

/** 当前是否 POSIX（macOS/Linux）。 */
export const isPosix: boolean = process.platform !== 'win32';

/** 可直接用作 node:test 的 skip 选项：仅在 POSIX 上运行的用例。 */
export const POSIX_ONLY: { skip: false | string } = isPosix
  ? { skip: false }
  : { skip: 'POSIX 专有语义（文件权限位 / 符号链接），Windows 不适用' };

let symlinkProbe: boolean | null = null;

/**
 * 真实探测当前账户能否创建符号链接（结果缓存）。
 * Windows 上普通用户通常不行（需开发者模式或管理员），提前探测可避免 EPERM。
 */
export function canCreateSymlink(): boolean {
  if (symlinkProbe !== null) return symlinkProbe;
  let dir = '';
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'win-compat-symlink-'));
    const target = path.join(dir, 'target.txt');
    const link = path.join(dir, 'link.txt');
    fs.writeFileSync(target, 'probe');
    fs.symlinkSync(target, link, 'file');
    fs.lstatSync(link);
    symlinkProbe = true;
  } catch {
    symlinkProbe = false;
  } finally {
    if (dir) {
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      } catch {
        /* 探测目录清理失败不影响结论 */
      }
    }
  }
  return symlinkProbe;
}

/** node:test 的 skip 选项：无法创建符号链接时跳过软链用例。 */
export function symlinkSkip(): { skip: false | string } {
  return canCreateSymlink()
    ? { skip: false }
    : { skip: '当前账户无创建符号链接权限（Windows 需开发者模式或管理员），跳过软链用例' };
}

let dirLinkProbe: boolean | null = null;

/**
 * 探测当前账户能否创建「目录联接」（Windows junction；POSIX 为目录软链），结果缓存。
 *
 * Windows 普通账户没有 SeCreateSymbolicLinkPrivilege，创建文件/目录软链会 EPERM；
 * 但 junction 只要求对链接所在目录有写权限，普通账户即可创建，且
 * lstat 同样报 isSymbolicLink()，realpath 正常解析，读写目标内容与软链一致。
 * 因此「目录级软链」的断言可以在 Windows 上真实执行，不再整体跳过。
 */
export function canCreateDirLink(): boolean {
  if (dirLinkProbe !== null) return dirLinkProbe;
  let dir = '';
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'win-compat-dirlink-'));
    const target = path.join(dir, 'target');
    const link = path.join(dir, 'link');
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'probe.txt'), 'probe');
    makeDirLink(target, link);
    const stat = fs.lstatSync(link);
    dirLinkProbe = stat.isSymbolicLink() &&
      fs.realpathSync.native(link) === fs.realpathSync.native(target) &&
      fs.readFileSync(path.join(link, 'probe.txt'), 'utf-8') === 'probe';
  } catch {
    dirLinkProbe = false;
  } finally {
    if (dir) {
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      } catch {
        /* 探测目录清理失败不影响结论 */
      }
    }
  }
  return dirLinkProbe;
}

/**
 * 创建目录链接：Windows 用 junction（普通账户可用），POSIX 用 'dir' 软链。
 * junction 的目标必须是已存在的绝对路径目录。
 */
export function makeDirLink(targetDir: string, linkPath: string): void {
  const target = path.resolve(targetDir);
  let stat: fs.Stats | null = null;
  try {
    stat = fs.statSync(target);
  } catch {
    stat = null;
  }
  if (!stat?.isDirectory()) throw new Error(`目录链接的目标必须是已存在目录：${targetDir}`);
  fs.symlinkSync(target, linkPath, isPosix ? 'dir' : 'junction');
}

/**
 * 在「文件路径」上放置链接，用于文件级软链断言。
 *
 * - POSIX（或已获得符号链接权限的 Windows）：创建真实文件软链，语义与原来完全一致；
 * - Windows 普通账户：无法创建文件软链，改用 junction 占住同一个文件路径，
 *   指向原目标文件所在目录。lstat 仍报 isSymbolicLink()=true，被测代码
 *   「拒绝链接」的分支（先 lstat 再判定，不跟随链接）与真实文件软链一致。
 *   注意：若被测代码先跟随链接再按类型报错，错误文案会不同，这种断言不能这样替代。
 */
export function makeFileLink(targetFile: string, linkPath: string): void {
  if (canCreateSymlink()) {
    fs.symlinkSync(path.resolve(targetFile), linkPath, 'file');
    return;
  }
  const parent = path.dirname(path.resolve(targetFile));
  let stat: fs.Stats | null = null;
  try {
    stat = fs.statSync(parent);
  } catch {
    stat = null;
  }
  if (!stat?.isDirectory()) throw new Error(`文件链接的目标所在目录不存在：${parent}`);
  fs.symlinkSync(parent, linkPath, 'junction');
}

/** 删除目录链接：POSIX 用 unlink；Windows 先 unlink，失败再 rmdir（只删链接本身，不删目标）。 */
export function removeDirLink(linkPath: string): void {
  const stat = fs.lstatSync(linkPath, { throwIfNoEntry: false });
  if (!stat) return;
  if (isPosix) {
    fs.unlinkSync(linkPath);
    return;
  }
  try {
    fs.unlinkSync(linkPath);
  } catch {
    fs.rmdirSync(linkPath);
  }
}

/** node:test 的 skip 选项：无法创建目录链接时才跳过目录级软链用例。 */
export function dirLinkSkip(): { skip: false | string } {
  return canCreateDirLink()
    ? { skip: false }
    : { skip: '当前账户无法创建目录联接（Windows junction / POSIX 目录软链），目录级软链用例无法真实执行' };
}

/** 当前账户的受托人标识：优先用 SID（避免微软账户/ZHOU\\name 与本地短名的歧义）。 */
function currentUserTrustee(): string | null {
  try {
    const result = spawnSync('whoami', ['/user', '/fo', 'csv', '/nh'], { encoding: 'utf-8', windowsHide: true });
    const match = /S-1-[0-9-]+/.exec(String(result.stdout || ''));
    if (match) return `*${match[0]}`;
  } catch {
    /* 退回环境变量 */
  }
  const user = process.env.USERNAME;
  if (!user) return null;
  return process.env.USERDOMAIN ? `${process.env.USERDOMAIN}\\${user}` : user;
}

function icacls(args: string[]): number | null {
  const result = spawnSync('icacls', args, { stdio: 'ignore', windowsHide: true });
  return result.status;
}

/**
 * 制造「目录不可读」：POSIX 用 chmod 000，Windows 用 icacls 拒绝 (RD)（列目录/读数据）。
 * 返回 restore()，必须在 finally 里调用，否则该目录连删除都会失败。
 *
 * 注意：Windows 的 junction 无法制造读取失败——被测代码按 Dirent.isSymbolicLink()
 * 会把链接整条跳过，不会去 readdir，因此这里用 ACL 而不是悬空 junction。
 */
export function denyDirRead(dir: string): () => void {
  if (isPosix) {
    fs.chmodSync(dir, 0);
    let restored = false;
    return () => {
      if (restored) return;
      restored = true;
      fs.chmodSync(dir, 0o700);
    };
  }
  const trustee = currentUserTrustee();
  if (!trustee) throw new Error('无法确定当前账户 SID/用户名，不能设置拒绝读取 ACL');
  if (icacls([dir, '/deny', `${trustee}:(RD)`]) !== 0) {
    throw new Error(`icacls 无法对目录设置拒绝读取：${dir}`);
  }
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    icacls([dir, '/remove:d', trustee]);
  };
}

let dirReadDenyProbe: boolean | null = null;

/** 探测当前账户能否制造「目录不可读」（POSIX: chmod 000；Windows: icacls 拒绝 RD）。 */
export function canDenyDirRead(): boolean {
  if (dirReadDenyProbe !== null) return dirReadDenyProbe;
  let dir = '';
  let restore: (() => void) | null = null;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'win-compat-denydir-'));
    const target = path.join(dir, 'restricted');
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'probe.txt'), 'probe');
    restore = denyDirRead(target);
    let denied = false;
    try {
      fs.readdirSync(target);
    } catch {
      denied = true;
    }
    let readableAfter = false;
    restore();
    restore = null;
    try {
      readableAfter = fs.readdirSync(target).length === 1;
    } catch {
      readableAfter = false;
    }
    dirReadDenyProbe = denied && readableAfter;
  } catch {
    dirReadDenyProbe = false;
  } finally {
    try {
      restore?.();
    } catch {
      /* 探测目录恢复失败不影响结论 */
    }
    if (dir) {
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      } catch {
        /* 探测目录清理失败不影响结论 */
      }
    }
  }
  return dirReadDenyProbe;
}

/** node:test 的 skip 选项：无法制造「目录不可读」时才跳过读取失败用例。 */
export function dirReadDenySkip(): { skip: false | string } {
  return canDenyDirRead()
    ? { skip: false }
    : { skip: '当前账户无法制造目录读取失败（POSIX 需 chmod 000 生效；Windows 需 icacls 已安装且可写 DACL）' };
}

/**
 * 断言文件权限为 0600；Windows 没有 POSIX 权限位，改为断言「普通文件、非符号链接、位于隔离目录内」。
 * 返回实际校验的分支，便于报告。
 */
export function assertPrivateFile(file: string, isolatedDir?: string): void {
  const stat = fs.lstatSync(file);
  assert.equal(stat.isFile(), true, `${file} 应为普通文件`);
  if (isPosix) {
    assert.equal(stat.mode & 0o777, 0o600, `${file} 权限应为 0600`);
    return;
  }
  // Windows 没有 0600 语义：至少要保证不是符号链接/目录，且仍落在隔离目录内。
  assert.equal(stat.isSymbolicLink(), false, `${file} 不得为符号链接`);
  if (isolatedDir) {
    const rel = path.relative(path.resolve(isolatedDir), path.resolve(file));
    assert.equal(rel.startsWith('..') || path.isAbsolute(rel), false, `${file} 必须位于隔离目录 ${isolatedDir} 内`);
  }
}

/** 把路径统一成 POSIX 形式（把 \\ 与 YAML 里的双反斜杠都归一为 /），用于跨平台路径断言。 */
export function toPosixPath(value: string): string {
  return String(value).replace(/\\\\/g, '/').replace(/\\/g, '/');
}

const pendingCleanup = new Set<string>();
let exitHookInstalled = false;

function installExitHook(): void {
  if (exitHookInstalled) return;
  exitHookInstalled = true;
  process.on('exit', () => {
    for (const dir of pendingCleanup) {
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 2, retryDelay: 20 });
      } catch {
        /* 进程退出阶段尽力而为 */
      }
    }
  });
}

/** 目标目录是否覆盖当前 CASE_STORAGE_ROOT（只有此时关闭 sqlite 才安全）。 */
function coversStorageRoot(dir: string): boolean {
  const storageRoot = process.env.CASE_STORAGE_ROOT;
  if (!storageRoot) return true;
  const rel = path.relative(path.resolve(dir), path.resolve(storageRoot));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * 释放本进程持有的、会阻止 Windows 删除目录的内核句柄。
 * node:sqlite 的连接以不共享 delete 的方式打开数据库文件，必须先 close。
 */
async function releaseOpenHandles(dir: string): Promise<void> {
  if (!isPosix && coversStorageRoot(dir)) {
    try {
      const db = await import('../../db.js');
      db.closeDb();
    } catch {
      /* 该测试没有加载 db 模块，或模块初始化失败：无需释放 */
    }
  }
}

/** 清掉只读属性后重试（Windows 上 rmSync 遇到只读文件会 EPERM）。 */
function clearReadOnly(dir: string): void {
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const abs = path.join(dir, entry.name);
    try {
      if (entry.isDirectory() && !entry.isSymbolicLink()) clearReadOnly(abs);
      else fs.chmodSync(abs, 0o666);
    } catch {
      /* 忽略单个文件 */
    }
  }
}

/**
 * 删除临时目录：带重试，并在 Windows 上先释放 sqlite 句柄。
 * 清理失败只告警并登记到退出钩子，不把整个测试文件判为失败（这是平台清理问题，不是断言问题）。
 */
export async function removeTempDir(dir: string, attempts = 20): Promise<void> {
  if (!dir) return;
  const rm = () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: attempts, retryDelay: 100 });
  try {
    rm();
    return;
  } catch (first) {
    if (isPosix) throw first;
  }
  await releaseOpenHandles(dir);
  try {
    rm();
    return;
  } catch {
    /* 继续尝试 */
  }
  clearReadOnly(dir);
  try {
    rm();
    return;
  } catch (last) {
    console.warn(`[winCompat] 临时目录清理失败（不判为测试失败）：${dir} -> ${(last as Error).message}`);
    pendingCleanup.add(dir);
    installExitHook();
  }
}
