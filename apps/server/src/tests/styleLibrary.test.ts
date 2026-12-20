import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { styleLibrary } from '../modules/drafting/styleLibrary.js';
test('style snapshots isolate author and type, append and reject stale saves', () => {
  const root = mkdtempSync(join(tmpdir(), 'ly-style-')),
    author = randomUUID();
  const store = styleLibrary(root, author, '函件');
  store.save(0, { enabled: true, phrases: ['据此，特函告如下'], samples: [] });
  assert.throws(() => store.save(0, { enabled: false, phrases: [], samples: [] }));
  assert.equal(styleLibrary(root, randomUUID(), '函件').latest(), 0);
  assert.equal(styleLibrary(root, author, '申请书').latest(), 0);
  store.save(1, { enabled: false, phrases: [], samples: [] });
  assert.equal(store.read(1).enabled, true);
  assert.equal(store.latest(), 2);
});
