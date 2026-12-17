import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * LibreOffice 残留进程清理（v0.137）。
 *
 * 背景：Windows 上 soffice.exe 是单实例启动器。若一次无头转换传入了非法
 * `-env:UserInstallation=file://C:\...`（反斜杠 URL）或进程被超时强杀而
 * soffice.bin 残留，后续任何启动都会撞上这个僵死实例，并误报
 * 「配置文件 bootstrap.ini 已经损坏」。
 *
 * 本模块只清理**工作台自己创建**的 `lo-profile-*` 临时 profile 且目录已不存在
 * 的 soffice 进程；用户手动打开的 LibreOffice（默认 profile）永远不会命中。
 */

export const LO_PROFILE_PREFIX = 'lo-profile-';

export interface LibreOfficeProcessInfo {
  pid: number;
  commandLine: string;
}

/** 从 soffice 命令行解析 `-env:UserInstallation` 指向的本地 profile 目录。 */
export function profileDirFromCommandLine(commandLine: string): string | null {
  // 兼容带引号的写法：-env:UserInstallation="file:///C:/..."，避免把结尾引号当成路径字符
  const match = commandLine.match(/-env:UserInstallation=(?:"([^"]+)"|(\S+))/i);
  if (!match) return null;
  let raw = (match[1] ?? match[2] ?? '').trim().replace(/^["']+|["']+$/g, '');
  if (/^file:/i.test(raw)) {
    // 只接受标准绝对 URL（file:///C:/...）；file://C:\... 反斜杠写法在部分 Node 版本会被
    // “宽容解析”成奇怪路径，无法可靠还原——统一按无法判定跳过，避免误杀。
    if (!/^file:\/\/\//i.test(raw)) return null;
    try {
      raw = fileURLToPath(raw);
    } catch {
      return null;
    }
  }
  return raw;
}

/** 仅把「带工作台 profile 前缀且目录已不存在」判为孤儿。 */
export function isOrphanedWorkbenchProfile(
  profileDir: string,
  exists: (path: string) => boolean = (p) => {
    try {
      return fs.statSync(p).isDirectory();
    } catch {
      return false;
    }
  }
): boolean {
  if (!profileDir.includes(LO_PROFILE_PREFIX)) return false;
  return !exists(profileDir);
}

export function pickOrphanedProcesses(
  processes: LibreOfficeProcessInfo[],
  isOrphan: (profileDir: string) => boolean = isOrphanedWorkbenchProfile
): LibreOfficeProcessInfo[] {
  const picked: LibreOfficeProcessInfo[] = [];
  for (const processInfo of processes) {
    const profileDir = profileDirFromCommandLine(processInfo.commandLine || '');
    if (profileDir && isOrphan(profileDir)) picked.push(processInfo);
  }
  return picked;
}

function runPowerShell(script: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(String(stdout || ''));
      }
    );
  });
}

/** 解析 PowerShell ConvertTo-Json 的输出（单个对象或数组），坏数据返回空数组。 */
export function parseLibreOfficeProcessList(stdout: string): LibreOfficeProcessInfo[] {
  const text = stdout.trim();
  if (!text) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  const result: LibreOfficeProcessInfo[] = [];
  for (const row of rows as Array<{ ProcessId?: number; CommandLine?: string }>) {
    if (typeof row?.ProcessId === 'number') {
      result.push({ pid: row.ProcessId, commandLine: String(row.CommandLine || '') });
    }
  }
  return result;
}

/** 列出当前 soffice.exe / soffice.bin 进程（仅 Windows；其他平台返回空）。 */
export async function listLibreOfficeProcesses(timeoutMs = 8000): Promise<LibreOfficeProcessInfo[]> {
  if (process.platform !== 'win32') return [];
  const script = "$ErrorActionPreference='SilentlyContinue'; " +
    "Get-CimInstance Win32_Process -Filter \"Name='soffice.exe' OR Name='soffice.bin'\" | " +
    'Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress';
  const stdout = await runPowerShell(script, timeoutMs);
  return parseLibreOfficeProcessList(stdout);
}

let cleanupInFlight: Promise<{ scanned: number; killed: number }> | null = null;

/**
 * 清理工作台自己的孤儿 soffice 进程。best-effort：任何异常都吞掉，绝不影响转换主流程。
 * 并发调用会复用同一个 Promise，避免同时杀同一个进程。
 */
export function cleanupOrphanedLibreOfficeProcesses(timeoutMs = 8000): Promise<{ scanned: number; killed: number }> {
  if (cleanupInFlight) return cleanupInFlight;
  cleanupInFlight = (async () => {
    if (process.platform !== 'win32') return { scanned: 0, killed: 0 };
    const processes = await listLibreOfficeProcesses(timeoutMs);
    const orphaned = pickOrphanedProcesses(processes);
    if (orphaned.length === 0) return { scanned: processes.length, killed: 0 };
    const ids = orphaned.map((item) => item.pid).join(',');
    await runPowerShell(
      `$ErrorActionPreference='SilentlyContinue'; Stop-Process -Id ${ids} -Force`,
      timeoutMs
    );
    return { scanned: processes.length, killed: orphaned.length };
  })()
    .catch(() => ({ scanned: 0, killed: 0 }))
    .finally(() => {
      cleanupInFlight = null;
    });
  return cleanupInFlight;
}
