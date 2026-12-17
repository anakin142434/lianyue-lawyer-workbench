import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { removeTempDir } from './helpers/winCompat.js';

// 独立设置根，避免 import config 时碰到真实台账。
process.env.CASE_STORAGE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-skill-dirs-'));
const { parseLocalSkillDirList } = await import('../config.js');

after(async () => {
  await removeTempDir(process.env.CASE_STORAGE_ROOT as string);
});

test('LOCAL_SKILL_DIRS：POSIX 仍按冒号分隔', () => {
  assert.deepEqual(
    parseLocalSkillDirList('~/.claude/skills:~/.agents/skills', 'linux'),
    ['~/.claude/skills', '~/.agents/skills']
  );
});

test('LOCAL_SKILL_DIRS：Windows 分号分隔并保留盘符冒号', () => {
  assert.deepEqual(
    parseLocalSkillDirList('C:\\Users\\me\\.claude\\skills;D:\\skills\\law', 'win32'),
    ['C:\\Users\\me\\.claude\\skills', 'D:\\skills\\law']
  );
});

test('LOCAL_SKILL_DIRS：Windows 单一路径不被盘符冒号拆开', () => {
  assert.deepEqual(parseLocalSkillDirList('C:\\Users\\me\\skills', 'win32'), ['C:\\Users\\me\\skills']);
});

test('LOCAL_SKILL_DIRS：Windows 仍兼容默认的冒号分隔 ~ 路径', () => {
  assert.deepEqual(
    parseLocalSkillDirList('~/.claude/skills:~/.agents/skills', 'win32'),
    ['~/.claude/skills', '~/.agents/skills']
  );
  assert.deepEqual(parseLocalSkillDirList('  ; C:\\a ;D:\\b ; ', 'win32'), ['C:\\a', 'D:\\b']);
});
