import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { discardEdits, handleIncoming, hydrate, useStore } from '../src/lib/store.ts';

// 旧版本格式的存储快照 fixture，全部为测试内容。
const storage = JSON.parse(readFileSync(new URL('./legacy-storage-fixture.json', import.meta.url), 'utf8'));
const env = globalThis as any;
env.window = { setTimeout, clearTimeout };
env.chrome = { storage: { local: {
  get: async (keys: string | string[] | null) => keys === null ? { ...storage } : Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(k => k in storage).map(k => [k, storage[k]])),
  set: async (values: Record<string, unknown>) => { Object.assign(storage, values); },
  remove: async (keys: string | string[]) => { (Array.isArray(keys) ? keys : [keys]).forEach(k => delete storage[k]); }
} } };
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
await hydrate();
assert.equal(useStore.getState().panes.A.text, '旧版草稿保留验证');
assert.equal(useStore.getState().panes.B.locked, true);
assert.equal(useStore.getState().settings.columnTypes['auditSheet|s1|D'], 'text');
const cell = useStore.getState().panes.A.cell!;
discardEdits('A');
handleIncoming({ isSheet: true, cell: { ...cell, cell: 'A41' }, content: '临时切换', tabId: 1 });
await pause(50);
handleIncoming({ isSheet: true, cell, content: '苹果 香蕉 桃子', tabId: 1 });
await pause(50);
assert.deepEqual(useStore.getState().panes.A.annotations.map(a => ({ start: a.start, end: a.end, kind: a.kind, color: a.color, note: a.note })), [
  { start: 0, end: 2, kind: 'color', color: 'red', note: undefined },
  { start: 3, end: 5, kind: 'note', color: undefined, note: '审阅备注' }
]);
await pause(500);
console.info('[SheetMate 存储回归] 旧格式草稿、锁定、列格式和标注缓存 4 项兼容检查通过');
