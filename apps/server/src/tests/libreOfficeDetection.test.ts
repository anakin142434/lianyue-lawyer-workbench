import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { removeTempDir } from './helpers/winCompat.js';

// 独立设置根，避免 import config 时碰到真实台账。
process.env.CASE_STORAGE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-lo-launch-'));
const { detectLibreOffice } = await import('../config.js');
const { resolveDshLaunch } = await import('../dshBridge.js');

const cleanup: string[] = [];
function tempDir(prefix = 'harness-lo-launch-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  cleanup.push(dir);
  return dir;
}
function touch(file: string): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '');
  return file;
}
after(async () => {
  for (const dir of cleanup) await removeTempDir(dir);
});

test('LibreOffice 探测：显式 LIBREOFFICE_BIN 优先', () => {
  const dir = tempDir();
  const fake = touch(path.join(dir, 'soffice.com'));
  assert.equal(detectLibreOffice('darwin', { LIBREOFFICE_BIN: fake }, dir), fake);
});

test('LibreOffice 探测：绿色包内置 runtime/libreoffice 优先于系统安装路径', () => {
  const appRoot = tempDir();
  const bundled = touch(path.join(appRoot, 'runtime', 'libreoffice', 'program', 'soffice.com'));
  const programFiles = tempDir();
  touch(path.join(programFiles, 'LibreOffice', 'program', 'soffice.com'));
  assert.equal(
    detectLibreOffice('win32', { ProgramFiles: programFiles, 'ProgramFiles(x86)': programFiles, LOCALAPPDATA: programFiles }, appRoot),
    bundled
  );
});

test('LibreOffice 探测：Windows 包内用 soffice.com，非 Windows 用 soffice', () => {
  const winRoot = tempDir();
  const winBundled = touch(path.join(winRoot, 'runtime', 'libreoffice', 'program', 'soffice.com'));
  assert.equal(detectLibreOffice('win32', {}, winRoot), winBundled);
  const linuxRoot = tempDir();
  const linuxBundled = touch(path.join(linuxRoot, 'runtime', 'libreoffice', 'program', 'soffice'));
  assert.equal(detectLibreOffice('linux', {}, linuxRoot), linuxBundled);
});

test('LibreOffice 探测：包内不存在时回退 Windows 安装目录', () => {
  const appRoot = tempDir();
  const localAppData = tempDir();
  const installed = touch(path.join(localAppData, 'Programs', 'LibreOffice', 'program', 'soffice.com'));
  const env = { LOCALAPPDATA: localAppData, ProgramFiles: tempDir(), 'ProgramFiles(x86)': tempDir() };
  assert.equal(detectLibreOffice('win32', env, appRoot), installed);
});

test('DSH 启动解析：Windows 绿色包改用当前 node 执行 dsh CLI 入口', () => {
  const workspace = tempDir();
  const cli = touch(path.join(workspace, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'));
  const launch = resolveDshLaunch(workspace);
  assert.equal(launch.command, process.execPath);
  assert.deepEqual(launch.prefixArgs, [cli]);
});

test('DSH 启动解析：无 CLI 入口时回退 .bin/dsh', () => {
  const workspace = tempDir();
  const bin = touch(path.join(workspace, 'node_modules', '.bin', 'dsh'));
  const launch = resolveDshLaunch(workspace);
  assert.equal(launch.command, bin);
  assert.deepEqual(launch.prefixArgs, []);
});
