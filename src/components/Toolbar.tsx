import { forwardRef, useEffect } from 'react';
import { useStore, setSettings, setPaneCount, visiblePanes } from '../lib/store';
import { FONT_MAX, FONT_MIN, LayoutMode, ZOOM_MAX, ZOOM_MIN } from '../lib/types';

export function clampZoom(z: number) {
  return Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;
}

const LayoutIcon = ({ mode }: { mode: LayoutMode }) => {
  if (mode === 'vertical')
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
        <rect x="2" y="2" width="12" height="12" rx="1" />
        <line x1="2" y1="6" x2="14" y2="6" />
        <line x1="2" y1="10" x2="14" y2="10" />
      </svg>
    );
  if (mode === 'horizontal')
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
        <rect x="2" y="2" width="12" height="12" rx="1" />
        <line x1="6" y1="2" x2="6" y2="14" />
        <line x1="10" y1="2" x2="10" y2="14" />
      </svg>
    );
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
      <rect x="2" y="2" width="12" height="12" rx="1" />
      <line x1="2" y1="8" x2="14" y2="8" />
      <line x1="6" y1="2" x2="6" y2="14" />
      <line x1="10" y1="2" x2="10" y2="14" />
    </svg>
  );
};

export function Toolbar() {
  const s = useStore((st) => st.settings);
  const compareOpen = useStore((st) => st.compare.open);
  return (
    <div className="toolbar">
      <div className="tb-group" title="窗口数量">
        <span className="tb-label">窗口</span>
        <span className="seg">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button key={n} className={s.paneCount === n ? 'on' : ''} onClick={() => setPaneCount(n)}>
              {n}
            </button>
          ))}
        </span>
      </div>
      <div className="tb-group" title="布局">
        <span className="seg">
          {(
            [
              ['vertical', '纵向布局（上下堆叠）'],
              ['horizontal', '横向布局（左右并排）'],
              ['grid', '上三下三布局']
            ] as [LayoutMode, string][]
          ).map(([m, t]) => (
            <button key={m} className={s.layout === m ? 'on' : ''} title={t} onClick={() => setSettings({ layout: m })}>
              <LayoutIcon mode={m} />
            </button>
          ))}
        </span>
      </div>
      <div className="tb-group" title={`全局字号（${FONT_MIN}-${FONT_MAX}）`}>
        <span className="tb-label">字号</span>
        <button className="sq" onClick={() => setSettings({ fontSize: Math.max(FONT_MIN, s.fontSize - 1) })}>
          −
        </button>
        <input
          className="num"
          type="number"
          min={FONT_MIN}
          max={FONT_MAX}
          value={s.fontSize}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (v) setSettings({ fontSize: Math.min(FONT_MAX, Math.max(FONT_MIN, v)) });
          }}
        />
        <button className="sq" onClick={() => setSettings({ fontSize: Math.min(FONT_MAX, s.fontSize + 1) })}>
          ＋
        </button>
      </div>
      <div className="tb-group" title="整体缩放（Ctrl/⌘ + 滚轮，或触控板双指缩放）">
        <span className="tb-label">缩放</span>
        <button className="sq" onClick={() => setSettings({ zoom: clampZoom(s.zoom - 0.1) })}>
          −
        </button>
        <button className="zoom-val" onClick={() => setSettings({ zoom: 1 })} title="点击恢复 100%">
          {Math.round(s.zoom * 100)}%
        </button>
        <button className="sq" onClick={() => setSettings({ zoom: clampZoom(s.zoom + 0.1) })}>
          ＋
        </button>
      </div>
      <div className="tb-group">
        <button
          className={`tb-btn ${compareOpen ? 'on' : ''}`}
          onClick={() =>
            useStore.setState((st) => {
              const vis = visiblePanes();
              const a = vis.includes(st.compare.a) ? st.compare.a : vis[0];
              const b = vis.includes(st.compare.b) && st.compare.b !== a ? st.compare.b : vis.find((x) => x !== a) || a;
              return { compare: { ...st.compare, open: !st.compare.open, a, b } };
            })
          }
          title="任选两个窗口对比差异（Ctrl/⌘+Shift+D）"
        >
          ⇄ 对比
        </button>
        <button className="tb-btn" onClick={() => useStore.setState({ settingsOpen: true })} title="设置">
          ⚙
        </button>
        <button className="tb-btn theme-toggle" aria-label="切换亮色/暗色模式" aria-pressed={s.theme === 'dark'} title={s.theme === 'dark' ? '切换为亮色模式' : '切换为暗色模式'} onClick={() => setSettings({ theme: s.theme === 'dark' ? 'light' : 'dark' })}>
          {s.theme === 'dark' ? '☀ 亮色' : '☾ 暗色'}
        </button>
      </div>
    </div>
  );
}

export const SearchBar = forwardRef<HTMLInputElement>(function SearchBar(_p, ref) {
  const search = useStore((s) => s.search);
  const total = useStore((s) => visiblePanes().reduce((acc, id) => acc + (s.search.counts[id] || 0), 0));
  const go = (d: number) => {
    if (!total) return;
    useStore.setState((s) => ({ search: { ...s.search, current: (((s.search.current + d) % total) + total) % total } }));
  };
  useEffect(() => {
    if (search.current >= total && total > 0) useStore.setState((s) => ({ search: { ...s.search, current: 0 } }));
  }, [total, search.current]);
  const set = (p: Partial<typeof search>) => useStore.setState((s) => ({ search: { ...s.search, ...p, current: 0 } }));
  return (
    <div className="searchbar">
      <span className="search-icon">🔍</span>
      <input
        ref={ref}
        value={search.query}
        placeholder="在所有窗口中搜索（Ctrl/⌘+F）"
        onChange={(e) => set({ query: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') go(e.shiftKey ? -1 : 1);
          if (e.key === 'Escape') set({ query: '' });
        }}
      />
      <button className={`opt ${search.caseSensitive ? 'on' : ''}`} title="区分大小写" onClick={() => set({ caseSensitive: !search.caseSensitive })}>
        Aa
      </button>
      <button className={`opt ${search.regex ? 'on' : ''}`} title="正则表达式" onClick={() => set({ regex: !search.regex })}>
        .*
      </button>
      <span className={`count ${search.query && !total ? 'none' : ''}`}>{search.query ? (total ? `${search.current + 1} / ${total}` : '无结果') : ''}</span>
      <button className="opt" title="上一个（Shift+Enter）" onClick={() => go(-1)} disabled={!total}>
        ↑
      </button>
      <button className="opt" title="下一个（Enter）" onClick={() => go(1)} disabled={!total}>
        ↓
      </button>
      {search.query && (
        <button className="opt" title="清除" onClick={() => set({ query: '' })}>
          ✕
        </button>
      )}
    </div>
  );
});
