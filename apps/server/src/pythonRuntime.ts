import {
  execFile,
  execFileSync,
  spawn,
  type ChildProcessWithoutNullStreams,
  type ExecFileOptionsWithStringEncoding,
  type SpawnOptionsWithoutStdio
} from 'node:child_process';
import type { ExecFileException } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * 跨平台 Python 解释器解析。
 *
 * 历史问题：服务端有 4 处直接 `spawn('python3', ...)`，在 macOS 上稳定可用，但 Windows
 * 既没有 `python3` 这个命令名，也不保证 `python` 在 PATH 上（还可能是 Microsoft Store
 * 的占位符）。这里统一解析一次并缓存，所有调用点都通过本模块启动 Python。
 *
 * 解析顺序：
 * 1. `PYTHON_BIN` 环境变量（可写成 `py -3` 这类带参数的形式，优先级最高）。
 *    显式设置时**只认它**：解析失败或路径无效直接抛出可操作错误，绝不静默改用其它解释器。
 * 2. 平台常规命令名（Windows: python / python3 / py -3；其他: python3 / python）；
 * 3. 常见安装目录里发现的绝对路径（含 DSH 运行时自带的 python）；
 * 4. 全部失败时抛出带安装指引的 `PythonUnavailableError`。
 *
 * 缺陷 08：`PYTHON_BIN` 写成含空格的绝对路径（如
 * `D:\ds workstation\station 2\...\python.exe`）时，旧实现先按空白切分，
 * 只取到 `D:\ds`，探测失败后静默回退系统 Python（缺 python-docx）。
 * 现在解析入口先 trim，并把「整串（去掉首尾引号后）就是一个存在的绝对文件路径」
 * 直接当作 file，prefixArgs 为空；只有不像路径时才按引号/空白拆分。
 */
export type PythonSource = 'env' | 'bundled' | 'path' | 'discovered';

export interface PythonCommand {
  /** 可执行文件，可能是命令名或绝对路径。 */
  file: string;
  /** 放在脚本参数之前的固定参数（如 `py -3` 的 `-3`）。 */
  prefixArgs: string[];
  /** 探测到的 Python 版本（如 3.12.4），仅用于日志与报错。 */
  version?: string;
  /** 该解释器的来源：env=PYTHON_BIN；bundled=绿色包/DSH 自带；path=PATH 命令名；discovered=常见安装目录。 */
  source?: PythonSource;
  /** 解析缓存键（file + prefixArgs + version），`resetPythonResolution()` 后失效。 */
  cacheKey?: string;
}

/** 候选解释器：带来源标记，最终解析结果会把它写进 `PythonCommand.source`。 */
export interface PythonCandidate {
  file: string;
  prefixArgs: string[];
  source: PythonSource;
}

export class PythonUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PythonUnavailableError';
  }
}

let cachedCommand: PythonCommand | null = null;
let cachedFailure: string | null = null;
let cachedFailureAt = 0;

/** 测试用：清空解析缓存。 */
export function resetPythonResolution(): void {
  cachedCommand = null;
  cachedFailure = null;
  cachedFailureAt = 0;
  cachedDocxStatus = null;
}

/** 去掉成对的首尾引号（只去一层，且要求首尾引号相同）。 */
function stripOuterQuotes(value: string): string {
  const text = value.trim();
  if (text.length >= 2) {
    const first = text[0];
    const last = text[text.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return text.slice(1, -1).trim();
    }
  }
  return text;
}

/**
 * 把 `PYTHON_BIN="py -3"`、`python3` 或带引号的绝对路径拆成可执行文件 + 参数。
 *
 * 关键：先判断整串是否本身就是一个存在的绝对文件路径。Windows 允许路径含空格
 * （`D:\ds workstation\...`），若先按空白切分会得到 `D:\ds`，导致探测失败后回退系统 Python。
 */
export function parsePythonBinValue(raw: string): PythonCommand | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;

  // 1) 整串（去掉首尾引号后）就是一个存在的绝对文件路径 → 直接作为 file，prefixArgs 为空。
  //    要求绝对路径，避免把当前目录里恰好叫 `python` 的普通文件误当成解释器。
  const whole = stripOuterQuotes(text);
  if (whole && path.isAbsolute(whole) && isUsableExecutable(whole)) {
    return { file: whole, prefixArgs: [] };
  }

  // 2) 否则按引号/空白拆分，兼容 `py -3`、`"C:\...\python.exe"`、`python.exe -3`。
  const parts = text.match(/"[^"]*"|'[^']*'|\S+/g) ?? [];
  const cleaned = parts.map(stripOuterQuotes).filter(Boolean);
  if (!cleaned.length) return null;
  return { file: cleaned[0], prefixArgs: cleaned.slice(1) };
}

/** 候选是否「看起来是路径」：绝对路径或含路径分隔符；纯命令名（python/py）不算。 */
function looksLikePath(file: string): boolean {
  return path.isAbsolute(file) || file.includes('/') || file.includes('\\');
}

function describeCandidate(command: { file: string; prefixArgs: string[] }): string {
  return command.prefixArgs.length ? `${command.file} ${command.prefixArgs.join(' ')}` : command.file;
}

function isUsableExecutable(target: string): boolean {
  try {
    return fs.statSync(target).isFile();
  } catch {
    return false;
  }
}

/** 列出某目录下每个子目录里的 `exe` 绝对路径（用于 Python3xx / 运行时目录这类布局）。 */
function childExecutables(parent: string | undefined, exe: string): string[] {
  if (!parent) return [];
  const results: string[] = [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(parent, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(parent, entry.name, exe);
    if (isUsableExecutable(candidate)) results.push(candidate);
  }
  return results;
}

/** 部署环境（DSH）自带的 Python：<runtime>/dependencies/python/python.exe（Windows）或 bin/python3。 */
function dshBundledPythons(relative: string): string[] {
  const runtimes = path.join(os.homedir(), '.dsh', 'dsh-runtimes');
  const results: string[] = [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(runtimes, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(runtimes, entry.name, 'dependencies', 'python', relative);
    if (isUsableExecutable(candidate)) results.push(candidate);
  }
  return results;
}

/**
 * 绿色包自带的 Python：<包根>/runtime/python/python.exe。
 * node.exe 位于 <包根>/runtime/node/bin/node.exe，向上两级即 <包根>/runtime；
 * DSH 部署环境下同理命中 <dependencies>/python。
 */
export function portablePythonCandidates(nodeExecPath: string, platform: string = process.platform): string[] {
  const relative = platform === 'win32' ? 'python.exe' : path.join('bin', 'python3');
  const nodeDir = path.dirname(nodeExecPath);
  return [
    // <包根>/runtime/node/bin/node.exe → <包根>/runtime/python；DSH：dependencies/node/bin → dependencies/python
    path.resolve(nodeDir, '..', '..', 'python', relative),
    // 兼容 node 直接放在 <包根>/node/bin 的布局
    path.resolve(nodeDir, '..', '..', '..', 'runtime', 'python', relative)
  ];
}

/** 候选发现的可注入参数（测试用；生产调用不带参数）。 */
export interface PythonDiscoveryOptions {
  platform?: NodeJS.Platform;
  execPath?: string;
  env?: NodeJS.ProcessEnv;
}

/**
 * 3、4 级候选（绿色包/DSH 自带 + 常见安装目录），带上来源标记。
 *
 * 抽成可注入参数只为让测试能在临时目录里构造布局，不依赖本机是否装了 Python；
 * 生产调用不带参数，行为与旧实现一致。
 */
export function discoveredPythonCandidates(options: PythonDiscoveryOptions = {}): PythonCandidate[] {
  const platform = options.platform ?? process.platform;
  const execPath = options.execPath ?? process.execPath;
  const env = options.env ?? process.env;
  const found: PythonCandidate[] = [];
  const push = (file: string, source: PythonSource, mustExist = true) => {
    if (mustExist && !isUsableExecutable(file)) return;
    found.push({ file, prefixArgs: [], source });
  };

  for (const file of portablePythonCandidates(execPath, platform)) push(file, 'bundled');

  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA;
    const programFiles = env.ProgramFiles;
    const programFilesX86 = env['ProgramFiles(x86)'];
    const systemDrive = env.SystemDrive || 'C:';
    for (const file of [
      ...childExecutables(localAppData ? path.join(localAppData, 'Programs', 'Python') : undefined, 'python.exe'),
      ...childExecutables(programFiles ? path.join(programFiles, 'Python') : undefined, 'python.exe'),
      ...childExecutables(programFilesX86 ? path.join(programFilesX86, 'Python') : undefined, 'python.exe'),
      ...childExecutables(path.join(systemDrive + '\\'), 'python.exe')
    ]) {
      push(file, 'discovered', false);
    }
    // DSH 运行时自带 python（部署机常常没有独立安装 Python）。
    for (const file of dshBundledPythons('python.exe')) push(file, 'bundled', false);
  } else {
    for (const file of dshBundledPythons(path.join('bin', 'python3'))) push(file, 'bundled', false);
    for (const candidate of [
      '/opt/homebrew/bin/python3',
      '/usr/local/bin/python3',
      '/usr/bin/python3',
      '/opt/local/bin/python3'
    ]) {
      push(candidate, 'discovered');
    }
  }
  return found;
}

function probePython(command: PythonCommand): string | null {
  try {
    const stdout = execFileSync(
      command.file,
      [...command.prefixArgs, '-c', 'import sys; print(sys.version.split()[0])'],
      {
        timeout: 8000,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
        // 探测不需要继承业务环境，避免 PYTHONPATH / PYTHONHOME 干扰
        env: { PATH: process.env.PATH || '', SystemRoot: process.env.SystemRoot || '' }
      }
    );
    const version = String(stdout || '').trim().split(/\r?\n/)[0]?.trim();
    return version && /^3\./.test(version) ? version : null;
  } catch {
    return null;
  }
}

/** 探测函数签名：返回 Python 版本号；不可用返回 null。 */
export type PythonProbe = (command: PythonCommand) => string | null;

let activeProbe: PythonProbe = probePython;

/**
 * 测试专用：替换真实探测（避免测试依赖本机安装的 Python，也避免真的执行伪造的
 * `python.exe` 文本文件）。传 `null` 恢复真实探测。
 */
export function setPythonProbeForTests(probe: PythonProbe | null): void {
  activeProbe = probe ?? probePython;
}

/** 缓存键：必须覆盖最终解析结果（file + prefixArgs + 版本），任一变化即视为不同结果。 */
export function pythonCacheKey(command: Pick<PythonCommand, 'file' | 'prefixArgs' | 'version'>): string {
  return `${command.file}|${command.prefixArgs.join(' ')}|${command.version ?? ''}`;
}

function logPythonSelection(command: PythonCommand): void {
  if (process.env.LITIGATION_HTTP_LOG === 'off') return;
  try {
    console.log(
      `[python-runtime] 已选择 Python ${command.version}（来源 ${command.source}）：${describeCandidate(command)}`
    );
  } catch {
    // 日志失败不能影响解析
  }
}

function rememberResolved(candidate: PythonCandidate, version: string): PythonCommand {
  const resolved: PythonCommand = {
    file: candidate.file,
    prefixArgs: [...candidate.prefixArgs],
    version,
    source: candidate.source,
    cacheKey: pythonCacheKey({ file: candidate.file, prefixArgs: candidate.prefixArgs, version })
  };
  cachedCommand = resolved;
  cachedFailure = null;
  cachedFailureAt = 0;
  logPythonSelection(resolved);
  return resolved;
}

function rememberFailure(message: string): PythonUnavailableError {
  cachedFailure = message;
  cachedFailureAt = Date.now();
  return new PythonUnavailableError(message);
}

/** 显式 PYTHON_BIN 不可用时的可操作文案：说清当前值、失败原因、修正方式，明确不会回退。 */
function explicitPythonBinMessage(rawValue: string, reason: string): string {
  const docHint = '委托文书还需要 pip install python-docx。';
  return (
    `PYTHON_BIN 已显式设置为「${rawValue}」，但${reason}。` +
    '为避免中文/委托文书解析用错解释器，工作台不会自动改用其它 Python（不会静默回退）。' +
    '请把 PYTHON_BIN 改成 python.exe 的完整路径（路径含空格时用英文双引号包住，例如 ' +
    'PYTHON_BIN="D:\\ds workstation\\station 2\\...\\python.exe"），或写成 "py -3"；' +
    '若想改用自动探测，请删除该环境变量。' +
    docHint
  );
}

function candidateCommands(): PythonCandidate[] {
  const candidates: PythonCandidate[] = [];
  if (process.platform === 'win32') {
    // 注意：Windows 的 Microsoft Store python 占位符会执行失败，probe 会自然跳过。
    candidates.push({ file: 'python', prefixArgs: [], source: 'path' });
    candidates.push({ file: 'python3', prefixArgs: [], source: 'path' });
    candidates.push({ file: 'py', prefixArgs: ['-3'], source: 'path' });
  } else {
    candidates.push({ file: 'python3', prefixArgs: [], source: 'path' });
    candidates.push({ file: 'python', prefixArgs: [], source: 'path' });
  }
  candidates.push(...discoveredPythonCandidates());
  return candidates;
}

function unavailableMessage(tried: string[]): string {
  const hint = process.platform === 'win32'
    ? '请安装 Python 3（winget install Python.Python.3.12），或设置环境变量 PYTHON_BIN 指向 python.exe；委托文书还需要 pip install python-docx。'
    : '请安装 Python 3 与 python-docx，或设置环境变量 PYTHON_BIN 指向 python3。';
  const attempted = tried.length ? ` 已尝试：${tried.join(', ')}` : '';
  return `未找到可用的 Python 3 解释器。${hint}${attempted}`;
}

/** 解析并缓存可用的 Python 3 解释器；失败时抛出可操作的错误。 */
export function resolvePythonCommand(): PythonCommand {
  if (cachedCommand) return cachedCommand;

  // 1) 显式 PYTHON_BIN：只认用户指定的解释器，失败即报错，绝不静默回退。
  const rawEnvValue = typeof process.env.PYTHON_BIN === 'string' ? process.env.PYTHON_BIN.trim() : '';
  if (rawEnvValue) {
    const parsed = parsePythonBinValue(rawEnvValue);
    if (!parsed) {
      throw rememberFailure(explicitPythonBinMessage(rawEnvValue, '无法解析出可执行文件'));
    }
    // 看起来是路径时先校验存在性：不存在就立刻报错，既避免无意义的 execFileSync，也避免回退。
    if (looksLikePath(parsed.file) && !isUsableExecutable(parsed.file)) {
      throw rememberFailure(explicitPythonBinMessage(rawEnvValue, `路径不存在或不是文件（${parsed.file}）`));
    }
    const version = activeProbe({ file: parsed.file, prefixArgs: parsed.prefixArgs });
    if (!version) {
      throw rememberFailure(
        explicitPythonBinMessage(rawEnvValue, `无法正常运行或不是 Python 3（${describeCandidate(parsed)}）`)
      );
    }
    return rememberResolved({ file: parsed.file, prefixArgs: parsed.prefixArgs, source: 'env' }, version);
  }

  // 2) 未设置 PYTHON_BIN（自动探测）：逐个候选回退，直到某个候选能跑出 Python 3 版本号。
  const tried: string[] = [];
  const seen = new Set<string>();
  for (const candidate of candidateCommands()) {
    const key = `${candidate.file}|${candidate.prefixArgs.join(' ')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tried.push(key);
    const version = activeProbe(candidate);
    if (version) return rememberResolved(candidate, version);
  }
  throw rememberFailure(unavailableMessage(tried));
}

/** 健康检查用状态：成功给出版本、路径与来源；失败给出可操作文案；失败结果缓存 5 分钟避免反复探测。 */
export interface PythonStatus {
  ok: boolean;
  file?: string;
  version?: string;
  error?: string;
  /** 实际选中的解释器来源；仅 ok=true 时给出（env / bundled / path / discovered）。 */
  source?: PythonSource;
}

function statusFromCommand(command: PythonCommand): PythonStatus {
  return { ok: true, file: command.file, version: command.version, source: command.source };
}

export function getPythonStatus(force = false): PythonStatus {
  if (cachedCommand) return statusFromCommand(cachedCommand);
  if (!force && cachedFailure && Date.now() - cachedFailureAt < 5 * 60_000) {
    return { ok: false, error: cachedFailure };
  }
  try {
    const command = resolvePythonCommand();
    return statusFromCommand(command);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** 已配置的 Python 是否可用（不抛错，供健康检查/设置页展示）。 */
export function isPythonAvailable(): boolean {
  try {
    resolvePythonCommand();
    return true;
  } catch {
    return false;
  }
}

/** 返回 `{ file, args }`，把固定前缀参数拼在业务参数之前。 */
export function pythonInvocation(args: string[]): { file: string; args: string[] } {
  const command = resolvePythonCommand();
  return { file: command.file, args: [...command.prefixArgs, ...args] };
}

export function spawnPython(
  args: string[],
  options: SpawnOptionsWithoutStdio = {}
): ChildProcessWithoutNullStreams {
  const invocation = pythonInvocation(args);
  return spawn(invocation.file, invocation.args, options);
}

export function execFilePython(
  args: string[],
  options: ExecFileOptionsWithStringEncoding,
  callback: (error: ExecFileException | null, stdout: string, stderr: string) => void
) {
  const invocation = pythonInvocation(args);
  return execFile(invocation.file, invocation.args, { encoding: 'utf8', ...options }, callback);
}

/** Promise 版 execFile：stdout/stderr 都是字符串。 */
export function execPythonAsync(
  args: string[],
  options: ExecFileOptionsWithStringEncoding = {}
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFilePython(args, options, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }
      resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

let cachedDocxStatus: { value: { ok: boolean; error?: string }; at: number } | null = null;

/**
 * 委托文书能力自检：所选 Python 是否装了 python-docx。
 * `getPythonStatus()` 只能证明解释器能跑，不能证明文书能生成——两者分开报告（缺陷 17）。
 */
export async function getPythonDocxStatus(force = false): Promise<{ ok: boolean; error?: string }> {
  if (!force && cachedDocxStatus && Date.now() - cachedDocxStatus.at < 10 * 60_000) {
    return cachedDocxStatus.value;
  }
  let value: { ok: boolean; error?: string };
  try {
    await execPythonAsync(['-c', 'import docx'], { timeout: 8000 });
    value = { ok: true };
  } catch {
    value = {
      ok: false,
      error: '所选 Python 缺少 python-docx，委托文书/时间轴生成会失败。请执行 pip install python-docx。'
    };
  }
  cachedDocxStatus = { value, at: Date.now() };
  return value;
}
