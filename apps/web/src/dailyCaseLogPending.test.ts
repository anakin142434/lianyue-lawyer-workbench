import test from 'node:test';
import assert from 'node:assert/strict';
import type { DailyCaseLogBatch, DailyCaseLogItem } from '@litigation/shared';
import { api } from './api';
import { removePendingDailyCaseLogItem } from './dailyCaseLogPending';

function item(id: string, status: DailyCaseLogItem['status']): DailyCaseLogItem {
  return { id, content: id, status, candidates: [] };
}

function batch(id: string, items: DailyCaseLogItem[]): DailyCaseLogBatch {
  return { id, date: '2026-12-16', text: '', mode: 'manual', authorId: null, authorName: null, items, createdAt: '2026-12-16T00:00:00.000Z' };
}

test('撤销只移除目标待归口项，同批其他事项和其他批次保持原样', () => {
  const first = batch('batch-a', [item('cancel-me', 'pending'), item('logged-stays', 'logged'), item('pending-stays', 'pending')]);
  const second = batch('batch-b', [item('other-batch', 'pending')]);
  const result = removePendingDailyCaseLogItem([first, second], 'batch-a', 'cancel-me');
  assert.deepEqual(result[0].items.map((entry) => entry.id), ['logged-stays', 'pending-stays']);
  assert.equal(result[1], second);
  assert.deepEqual(first.items.map((entry) => entry.id), ['cancel-me', 'logged-stays', 'pending-stays']);
});

test('批次没有待归口项后从待处理列表移除，已归口记录不被删除', () => {
  const source = batch('batch-a', [item('cancel-me', 'pending'), item('logged-stays', 'logged')]);
  const result = removePendingDailyCaseLogItem([source], 'batch-a', 'cancel-me');
  assert.deepEqual(result, []);
  assert.equal(source.items[1].status, 'logged');
});

test('撤销接口按批次和事项发送 DELETE，不使用查询参数拼接原始内容', async () => {
  const originalFetch = globalThis.fetch;
  let seenUrl = '';
  let seenMethod = '';
  globalThis.fetch = async (input, init) => {
    seenUrl = String(input);
    seenMethod = init?.method || '';
    return new Response(JSON.stringify({ ok: true, removedBatch: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  try {
    assert.deepEqual(await api.cancelDailyCaseLog({ batchId: 'batch/一', itemId: 'item 一' }), { ok: true, removedBatch: false });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(seenUrl, '/api/case-logs/daily/batch%2F%E4%B8%80/items/item%20%E4%B8%80');
  assert.equal(seenMethod, 'DELETE');
});
