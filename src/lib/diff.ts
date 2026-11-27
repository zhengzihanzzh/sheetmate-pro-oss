import DiffMatchPatch from 'diff-match-patch';

export type Granularity = 'char' | 'word' | 'line';
export interface Hunk { a: [number, number] | null; b: [number, number] | null }
export interface DiffResult { aRanges: [number, number][]; bRanges: [number, number][]; hunks: Hunk[] }
const TOKEN_RE = /[A-Za-z0-9_]+|\s+|[\s\S]/gu;

/** 分词与清理顺序保持字符偏移对应 UTF-16 原文。 */
export function computeDiff(aText: string, bText: string, granularity: Granularity): DiffResult {
  const dmp = new DiffMatchPatch();
  dmp.Diff_Timeout = 3;
  let diffs: Array<[number, string]>;
  if (granularity === 'char') {
    diffs = dmp.diff_main(aText, bText);
    dmp.diff_cleanupSemantic(diffs);
  } else {
    const table = [''];
    const ids = new Map<string, number>();
    const split = (text: string) => granularity === 'line' ? text.match(/[^\n]*\n|[^\n]+$/g) || [] : text.match(TOKEN_RE) || [];
    const encode = (text: string) => split(text).map(token => {
      let id = ids.get(token);
      if (id === undefined) { table.push(token); id = table.length - 1; ids.set(token, id); }
      return String.fromCharCode(id);
    }).join('');
    const a = encode(aText), b = encode(bText);
    if (table.length > 65000) {
      diffs = dmp.diff_main(aText, bText);
      dmp.diff_cleanupSemantic(diffs);
    } else {
      diffs = dmp.diff_main(a, b, false).map(([op, chunk]) => [op, chunk.split('').map(char => table[char.charCodeAt(0)]).join('')]);
      if (granularity === 'word') dmp.diff_cleanupSemantic(diffs);
    }
  }
  const result: DiffResult = { aRanges: [], bRanges: [], hunks: [] };
  let ai = 0, bi = 0;
  let pending: Hunk | null = null;
  for (const [op, text] of diffs) {
    if (op === 0) {
      if (pending) result.hunks.push(pending);
      pending = null; ai += text.length; bi += text.length;
    } else {
      pending ||= { a: null, b: null };
      if (op === -1) {
        const range: [number, number] = [ai, ai + text.length];
        if (text.trim()) result.aRanges.push(range);
        pending.a = [pending.a ? pending.a[0] : ai, range[1]];
        ai = range[1];
      } else {
        const range: [number, number] = [bi, bi + text.length];
        if (text.trim()) result.bRanges.push(range);
        pending.b = [pending.b ? pending.b[0] : bi, range[1]];
        bi = range[1];
      }
    }
  }
  if (pending) result.hunks.push(pending);
  return result;
}
