import { Fragment, ReactNode, useRef } from 'react';
import { useStore, setSettings } from '../lib/store';
import { GridSizes, PANE_IDS, PaneId } from '../lib/types';
import Pane from './Pane';

const MIN = 0.06;

function normalize(sizes: number[] | undefined, n: number): number[] {
  if (!sizes || sizes.length !== n || sizes.some((x) => !(x > 0))) return new Array(n).fill(1 / n);
  const sum = sizes.reduce((a, b) => a + b, 0);
  return sizes.map((x) => x / sum);
}

function SplitView({ dir, sizes, onChange, children }: { dir: 'row' | 'column'; sizes: number[]; onChange: (s: number[]) => void; children: ReactNode[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const startDrag = (i: number, e: React.MouseEvent) => {
    e.preventDefault();
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const total = dir === 'row' ? rect.width : rect.height;
    const start = dir === 'row' ? e.clientX : e.clientY;
    const init = [...sizes];
    const move = (ev: MouseEvent) => {
      const delta = ((dir === 'row' ? ev.clientX : ev.clientY) - start) / total;
      const pair = init[i] + init[i + 1];
      let a = init[i] + delta;
      a = Math.max(MIN, Math.min(pair - MIN, a));
      const next = [...init];
      next[i] = a;
      next[i + 1] = pair - a;
      onChange(next);
    };
    const up = () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      document.body.classList.remove('dragging', 'drag-row', 'drag-col');
    };
    document.body.classList.add('dragging', dir === 'row' ? 'drag-row' : 'drag-col');
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };
  return (
    <div className={`split split-${dir}`} ref={ref}>
      {children.map((c, i) => (
        <Fragment key={i}>
          <div className="split-cell" style={{ flex: `${sizes[i]} 1 0px` }}>
            {c}
          </div>
          {i < children.length - 1 && (
            <div className={`gutter gutter-${dir}`} onMouseDown={(e) => startDrag(i, e)} onDoubleClick={() => onChange(new Array(sizes.length).fill(1 / sizes.length))} title="拖动调整大小，双击均分" />
          )}
        </Fragment>
      ))}
    </div>
  );
}

export default function Layout() {
  const paneCount = useStore((s) => s.settings.paneCount);
  const layout = useStore((s) => s.settings.layout);
  const allSizes = useStore((s) => s.settings.sizes);
  const maximized = useStore((s) => s.maximized);
  const zoom = useStore((s) => s.settings.zoom);

  const ids = maximized ? [maximized] : PANE_IDS.slice(0, paneCount);
  const key = `${layout}-${ids.length}`;
  const saveSizes = (v: number[] | GridSizes) => setSettings({ sizes: { ...useStore.getState().settings.sizes, [key]: v } });
  const pane = (id: PaneId) => <Pane key={id} id={id} />;

  let content: ReactNode;
  if (ids.length === 1) content = pane(ids[0]);
  else if (layout === 'grid') {
    const topN = Math.ceil(ids.length / 2);
    const top = ids.slice(0, topN);
    const bottom = ids.slice(topN);
    const g = (allSizes[key] as GridSizes | undefined) || { rows: [0.5, 0.5], top: [], bottom: [] };
    const rows = normalize(g.rows, 2);
    const ts = normalize(g.top, top.length);
    const bs = normalize(g.bottom, bottom.length);
    content = (
      <SplitView dir="column" sizes={rows} onChange={(r) => saveSizes({ rows: r, top: ts, bottom: bs })}>
        {[
          <SplitView key="t" dir="row" sizes={ts} onChange={(t) => saveSizes({ rows, top: t, bottom: bs })}>
            {top.map(pane)}
          </SplitView>,
          <SplitView key="b" dir="row" sizes={bs} onChange={(b) => saveSizes({ rows, top: ts, bottom: b })}>
            {bottom.map(pane)}
          </SplitView>
        ]}
      </SplitView>
    );
  } else {
    const sizes = normalize(allSizes[key] as number[] | undefined, ids.length);
    content = (
      <SplitView dir={layout === 'horizontal' ? 'row' : 'column'} sizes={sizes} onChange={saveSizes}>
        {ids.map(pane)}
      </SplitView>
    );
  }
  return (
    <div className="panes-root" style={{ zoom }}>
      {content}
    </div>
  );
}
