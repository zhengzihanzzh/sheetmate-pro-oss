import { computeDiff } from '../src/lib/diff.ts';
import { formatJson } from '../src/lib/detect.ts';
import { addAnnotations, discardEdits, handleIncoming, removeAnnotations, updatePane, useStore } from '../src/lib/store.ts';
import { findAll } from '../src/lib/textindex.ts';
import { isDirty } from '../src/lib/types.ts';

function equal(actual: unknown, expected: unknown, name: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${name}: expected ${e}, got ${a}`);
}

export function runLocalSelfTests() {
  let count = 0;
  const assert = (actual: unknown, expected: unknown, name: string) => {
    equal(actual, expected, name);
    count++;
  };

  assert(useStore.getState().settings.paneCount, 1, 'default pane count');

  const cell = { token: 'shtDOM', tokenType: 'sheets', sheetId: 's1', sheetName: 'DOM Sheet', cell: 'B2', url: 'https://example.com/sheets/shtDOM', title: 'DOM test' };
  handleIncoming({ isSheet: true, cell, content: 'content read from current DOM cell', tabId: 1 });
  let pane = useStore.getState().panes.A;
  assert(pane.text, 'content read from current DOM cell', 'DOM incoming content');
  assert(pane.cell?.cell, 'B2', 'DOM incoming coordinate');

  updatePane('A', { text: 'local draft' });
  pane = useStore.getState().panes.A;
  assert(isDirty(pane), true, 'edited content is a local draft');
  handleIncoming({ isSheet: true, cell: { ...cell, cell: 'B3' }, content: 'must not replace draft', tabId: 1 });
  assert(useStore.getState().panes.A.text, 'local draft', 'incoming DOM does not overwrite draft');
  discardEdits('A');
  assert(useStore.getState().panes.A.text, 'content read from current DOM cell', 'discard restores DOM original');

  addAnnotations('A', [{ start: 0, end: 7, kind: 'color', color: 'yellow', source: 'manual' }]);
  addAnnotations('A', [{ start: 8, end: 12, kind: 'note', note: 'local note', source: 'manual' }], false);
  assert(useStore.getState().panes.A.annotations.length, 2, 'local annotations added');
  assert(useStore.getState().panes.A.annotations.map((item) => item.source), ['manual', 'manual'], 'annotations have local sources');
  removeAnnotations('A', (item) => item.kind === 'color');
  assert(useStore.getState().panes.A.annotations.map((item) => item.note), ['local note'], 'annotations clear by kind');

  assert(findAll('Alpha alpha ALPHA', 'alpha', { caseSensitive: false, regex: false }).length, 3, 'case-insensitive search');
  assert(findAll('A1 B2 C3', '[A-Z]\\d', { caseSensitive: true, regex: true }).length, 3, 'regex search');

  const diff = computeDiff('one\ntwo', 'one\nthree', 'line');
  assert(diff.hunks.length, 1, 'line comparison hunk');
  assert(diff.aRanges.length, 1, 'left comparison annotation');
  assert(diff.bRanges.length, 1, 'right comparison annotation');

  assert(formatJson('{"a":1,"b":{"c":2}}', 2, false).includes('\n  "a"'), true, 'JSON pretty print adds indentation');

  return count;
}

const count = runLocalSelfTests();
console.info(`[SheetMate self-test] ${count} local-only assertions passed`);
