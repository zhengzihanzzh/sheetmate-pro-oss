import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeDiff, type Granularity } from '../src/lib/diff.ts';
import { cellKey, discardEdits, handleIncoming, setSettings, updatePane, useStore } from '../src/lib/store.ts';
import { emptyPane, PANE_IDS } from '../src/lib/types.ts';

// 期望值为差异算法回归用例的固定对照结果。
const cases = JSON.parse(readFileSync(new URL('./diff-v12-golden.json', import.meta.url), 'utf8'));
for (const item of cases) assert.deepEqual(computeDiff(item.a, item.b, item.mode as Granularity), item.expected);
const state = useStore.getState();
useStore.setState({ panes: Object.fromEntries(PANE_IDS.map(id => [id, emptyPane(id)])) as typeof state.panes, activePane: 'A' });
setSettings({ paneCount: 4, assign: 'rotate' });
const cell = { token: 'legacySheet', tokenType: 'sheets', sheetId: 'tab1', sheetName: '测试', cell: 'A1', url: 'https://example.com', title: '测试' };
assert.equal(cellKey(cell), 'legacySheet|tab1|A1');
for (let i = 0; i < 4; i++) handleIncoming({ isSheet: true, cell: { ...cell, cell: 'A' + (i + 1) }, content: '轮流-' + i, tabId: 1 });
assert.deepEqual(PANE_IDS.slice(0, 4).map(id => useStore.getState().panes[id].text), ['轮流-0', '轮流-1', '轮流-2', '轮流-3']);
updatePane('A', { locked: true });
updatePane('B', { text: '草稿' });
handleIncoming({ isSheet: true, cell: { ...cell, cell: 'A5' }, content: '跳过锁定与草稿', tabId: 1 });
assert.equal(useStore.getState().panes.C.text, '跳过锁定与草稿');
assert.equal(useStore.getState().panes.A.text, '轮流-0');
assert.equal(useStore.getState().panes.B.text, '草稿');
discardEdits('B');
assert.equal(useStore.getState().panes.B.text, '轮流-1');
setSettings({ assign: 'active', columnTypes: { 'legacySheet|tab1|D': 'text' } });
handleIncoming({ isSheet: true, cell: { ...cell, cell: 'D6' }, content: '{"x":1}', tabId: 1 });
assert.equal(useStore.getState().panes.C.forcedType, 'text');
console.info(`[SheetMate 回归] ${cases.length} 项差异对照及 7 项窗口/存储兼容检查通过`);
