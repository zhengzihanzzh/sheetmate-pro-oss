import { useStore, addAnnotations, removeAnnotations, requestReveal, toast, updatePane } from '../lib/store';
import { computeDiff, Granularity } from '../lib/diff';
import { formatJson } from '../lib/detect';
import { relocate } from '../lib/annotate';
import { PANE_IDS, PaneId } from '../lib/types';

export function runCompare() {
  const st = useStore.getState();
  const { a, b, granularity } = st.compare;
  if (a === b) return toast('请选择两个不同的窗口');
  const pa = st.panes[a];
  const pb = st.panes[b];
  const r = computeDiff(pa.text, pb.text, granularity);
  removeAnnotations(a, (x) => x.source === 'diff');
  removeAnnotations(b, (x) => x.source === 'diff');
  addAnnotations(a, r.aRanges.map(([s, e]) => ({ start: s, end: e, kind: 'color' as const, color: 'red' as const, source: 'diff' as const })), false);
  addAnnotations(b, r.bRanges.map(([s, e]) => ({ start: s, end: e, kind: 'color' as const, color: 'green' as const, source: 'diff' as const })), false);
  useStore.setState((s) => ({ compare: { ...s.compare, result: { a, b, hunks: r.hunks }, current: 0 } }));
  if (!r.hunks.length) toast('两个窗口内容完全一致');
  else {
    toast(`发现 ${r.hunks.length} 处差异`);
    revealHunk(0);
  }
}

function revealHunk(i: number) {
  const { compare } = useStore.getState();
  const res = compare.result;
  if (!res || !res.hunks.length) return;
  const h = res.hunks[i];
  if (h.a) requestRevealDeferred(res.a, h.a[0], h.a[1]);
  if (h.b) setTimeout(() => requestRevealDeferred(res.b, h.b![0], h.b![1]), 30);
}

function requestRevealDeferred(id: PaneId, s: number, e: number) {
  requestReveal(id, s, e);
}

function formatBoth() {
  const st = useStore.getState();
  const { a, b } = st.compare;
  let ok = 0;
  for (const id of [a, b]) {
    const p = st.panes[id];
    try {
      const next = formatJson(p.text, 2, true);
      updatePane(id, { text: next, annotations: relocate(p.annotations.filter((x) => x.source !== 'diff'), p.text, next) });
      ok++;
    } catch {
      /* not json */
    }
  }
  if (ok < 2) toast('至少有一个窗口不是合法 JSON，已跳过');
  runCompare();
}

export default function CompareBar() {
  const c = useStore((s) => s.compare);
  const paneCount = useStore((s) => s.settings.paneCount);
  const vis = PANE_IDS.slice(0, paneCount);
  if (!c.open) return null;
  const set = (p: Partial<typeof c>) => useStore.setState((s) => ({ compare: { ...s.compare, ...p } }));
  const n = c.result?.hunks.length || 0;
  const go = (d: number) => {
    if (!n) return;
    const next = (((c.current + d) % n) + n) % n;
    set({ current: next });
    revealHunk(next);
  };
  const clear = () => {
    if (c.result) {
      removeAnnotations(c.result.a, (x) => x.source === 'diff');
      removeAnnotations(c.result.b, (x) => x.source === 'diff');
    }
    set({ result: null, current: 0 });
  };
  return (
    <div className="compare-bar">
      <div className="cb-row">
        <b>对比</b>
        <select value={c.a} onChange={(e) => set({ a: e.target.value as PaneId })}>
          {vis.map((id) => (
            <option key={id} value={id}>
              窗口 {id}
            </option>
          ))}
        </select>
        <span className="muted">与</span>
        <select value={c.b} onChange={(e) => set({ b: e.target.value as PaneId })}>
          {vis.map((id) => (
            <option key={id} value={id}>
              窗口 {id}
            </option>
          ))}
        </select>
        <span className="seg">
          {(
            [
              ['char', '字'],
              ['word', '词'],
              ['line', '行']
            ] as [Granularity, string][]
          ).map(([g, l]) => (
            <button key={g} className={c.granularity === g ? 'on' : ''} onClick={() => set({ granularity: g })} title={`按${l}对比`}>
              {l}
            </button>
          ))}
        </span>
        <button className="primary" onClick={runCompare}>
          开始对比
        </button>
        <button onClick={formatBoth} title="两侧都是 JSON 时，先格式化并排序 key 再对比，忽略格式和字段顺序差异（会产生编辑）">
          JSON 结构化对比
        </button>
        <button className="x" onClick={() => set({ open: false })} title="收起">
          ✕
        </button>
      </div>
      {c.result && (
        <div className="cb-row">
          <span className="legend-dot red" /> 仅 {c.result.a} 有
          <span className="legend-dot green" /> 仅 {c.result.b} 有
          <span className="count">{n ? `差异 ${c.current + 1} / ${n}` : '无差异'}</span>
          <button onClick={() => go(-1)} disabled={!n}>
            ↑
          </button>
          <button onClick={() => go(1)} disabled={!n}>
            ↓
          </button>
          <label className="chk">
            <input type="checkbox" checked={c.syncScroll} onChange={(e) => set({ syncScroll: e.target.checked })} /> 同步滚动
          </label>
          <button onClick={clear}>清除对比</button>
        </div>
      )}
    </div>
  );
}
