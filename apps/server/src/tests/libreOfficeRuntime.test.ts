import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { removeTempDir } from './helpers/winCompat.js';
import {
  LO_PROFILE_PREFIX,
  isOrphanedWorkbenchProfile,
  parseLibreOfficeProcessList,
  pickOrphanedProcesses,
  profileDirFromCommandLine
} from '../libreOfficeRuntime.js';

const tempDirs: string[] = [];
function tempDir(prefix = 'lo-runtime-test-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
after(async () => {
  for (const dir of tempDirs) await removeTempDir(dir);
});

test('从 soffice 命令行解析 profile 目录：合法 file URL、空格编码、非 file 路径', () => {
  const dir = tempDir(LO_PROFILE_PREFIX);
  const commandLine = `"C:\\Program Files\\LibreOffice\\program\\soffice.exe" -env:UserInstallation=${pathToFileURL(dir).href} --headless`;
  const parsed = profileDirFromCommandLine(commandLine);
  assert.ok(parsed);
  assert.equal(path.resolve(parsed), path.resolve(dir));

  const spaced = tempDir('lo runtime 空格-');
  const withSpace = `soffice.exe -env:UserInstallation=${pathToFileURL(spaced).href} --headless`;
  assert.equal(path.resolve(profileDirFromCommandLine(withSpace) || ''), path.resolve(spaced));

  assert.equal(profileDirFromCommandLine('soffice.exe -env:UserInstallation=C:\\lo\\profile --headless'), 'C:\\lo\\profile');
  assert.equal(profileDirFromCommandLine('soffice.exe --headless'), null);

  // 带引号的写法不能把结尾引号吞进路径，否则“目录存在”会被误判成孤儿
  const quoted = `soffice.exe "-env:UserInstallation=${pathToFileURL(dir).href}" --headless`;
  assert.equal(path.resolve(profileDirFromCommandLine(quoted) || ''), path.resolve(dir));
});

test('反斜杠 file URL 无法解析时返回 null，不误杀', () => {
  // 这正是 2026-12-10 事故里那个非法 URL：file://C:\...
  assert.equal(profileDirFromCommandLine('soffice.exe -env:UserInstallation=file://C:\\Users\\x\\lo-skill/profile'), null);
});

test('孤儿判定只认工作台 lo-profile-* 且目录已不存在', () => {
  assert.equal(isOrphanedWorkbenchProfile('C:\\Temp\\lo-profile-abc'), true);
  assert.equal(isOrphanedWorkbenchProfile('C:\\Temp\\lo-skill\\profile'), false);
  assert.equal(isOrphanedWorkbenchProfile('C:\\Users\\x\\AppData\\Roaming\\LibreOffice\\4'), false);

  const alive = tempDir(LO_PROFILE_PREFIX);
  assert.equal(isOrphanedWorkbenchProfile(alive), false, '目录仍存在的 profile 不是孤儿');
});

test('pickOrphanedProcesses 只挑出孤儿，保留正常实例', () => {
  const alive = tempDir(LO_PROFILE_PREFIX);
  const processes = [
    { pid: 101, commandLine: `soffice.exe -env:UserInstallation=${pathToFileURL(path.join(os.tmpdir(), 'lo-profile-dead-xyz')).href} --headless` },
    { pid: 202, commandLine: `soffice.exe -env:UserInstallation=${pathToFileURL(alive).href} --headless` },
    { pid: 303, commandLine: 'soffice.exe' },
    { pid: 404, commandLine: 'soffice.exe -env:UserInstallation=file://C:\\bad\\lo-skill/profile' }
  ];
  const picked = pickOrphanedProcesses(processes);
  assert.deepEqual(picked.map((item) => item.pid), [101]);
});

test('parseLibreOfficeProcessList 兼容单对象/数组/坏数据', () => {
  assert.deepEqual(parseLibreOfficeProcessList(''), []);
  assert.deepEqual(parseLibreOfficeProcessList('not-json'), []);
  assert.deepEqual(parseLibreOfficeProcessList('{"ProcessId":7,"CommandLine":"soffice.exe"}'), [
    { pid: 7, commandLine: 'soffice.exe' }
  ]);
  assert.deepEqual(
    parseLibreOfficeProcessList('[{"ProcessId":1,"CommandLine":"a"},{"ProcessId":2,"CommandLine":null}]'),
    [{ pid: 1, commandLine: 'a' }, { pid: 2, commandLine: '' }]
  );
  assert.deepEqual(parseLibreOfficeProcessList('{"CommandLine":"no-pid"}'), []);
});
