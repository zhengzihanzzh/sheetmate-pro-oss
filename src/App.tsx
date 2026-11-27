import { useEffect, useLayoutEffect, useRef } from 'react';
import { useStore, setSettings, updatePane, showPrompt, closePrompt, discardEdits, copyText, toast } from './lib/store';
import { PANE_IDS, isDirty, EDITABLE_TYPES } from './lib/types';
import { refreshNow } from './lib/bridge';
import { resolveContent } from './lib/detect';
import { Toolbar, SearchBar, clampZoom } from './components/Toolbar';
import CompareBar, { runCompare } from './components/CompareBar';
import Layout from './components/Layout';
import SelectionMenu from './components/SelectionMenu';
import { PromptModal, SettingsModal, Toast } from './components/Modals';

function StatusBar() {
  const live = useStore((s) => s.live);
  const active = useStore((s) => s.activePane);
  const p = useStore((s) => s.panes[s.activePane]);
  const assign = useStore((s) => s.settings.assign);
  const blocked = p.locked ? '已锁定' : isDirty(p) ? '编辑中' : '';
  return (
    <div className="statusbar">
      {live.isSheet && live.cell ? (
        <span className="ok" title={live.cell.url}>
          ● {live.cell.sheetName ? `${live.cell.sheetName} · ` : ''}
          {live.cell.cell || '未选中'}
        </span>
      ) : (
        <span className="off">
          ○ 未检测到飞书电子表格 <button onClick={refreshNow}>重新检测</button>
        </span>
      )}
      <span className="grow" />
      {assign === 'active' ? (
        blocked ? (
          <span className="warn">窗口 {active} {blocked}，新单元格不会进入</span>
        ) : (
          <span className="muted">新单元格 → 窗口 {active}</span>
        )
      ) : (
        <span className="muted">新单元格轮流进入未锁定窗口</span>
      )}
    </div>
  );
}

export default function App() {
  const searchRef = useRef<HTMLInputElement>(null);
  const theme = useStore(s => s.settings.theme);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  // keyboard shortcuts & ctrl+wheel zoom
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const st = useStore.getState();
        if (!st.compare.open) useStore.setState({ compare: { ...st.compare, open: true } });
        else runCompare();
      } else if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        const st = useStore.getState();
        const p = st.panes[st.activePane];
        const t = resolveContent(p.text, p.forcedType, st.settings.autoUnescape).type;
        if (p.mode === 'edit') updatePane(p.id, { mode: 'preview' });
        else if (EDITABLE_TYPES.includes(t)) updatePane(p.id, { mode: 'edit' });
      } else if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setSettings({ zoom: clampZoom(useStore.getState().settings.zoom + 0.1) });
      } else if (mod && e.key === '-') {
        e.preventDefault();
        setSettings({ zoom: clampZoom(useStore.getState().settings.zoom - 0.1) });
      } else if (mod && e.key === '0') {
        e.preventDefault();
        setSettings({ zoom: 1 });
      } else if (e.key === 'Escape') {
        useStore.setState({ annPanel: null });
      }
    };
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      acc += e.deltaY;
      if (Math.abs(acc) < 20) return;
      const z = useStore.getState().settings.zoom;
      setSettings({ zoom: clampZoom(z + (acc < 0 ? 0.1 : -0.1)) });
      acc = 0;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
    };
  }, []);

  // restore prompt for drafts left from the last session
  useEffect(() => {
    const st = useStore.getState();
    const dirty = PANE_IDS.slice(0, st.settings.paneCount).filter((id) => isDirty(st.panes[id]));
    if (!dirty.length) return;
    showPrompt({
      title: '已恢复本地编辑草稿',
      message: `窗口 ${dirty.join('、')} 的编辑草稿已从插件本地恢复。`,
      actions: [
        { label: '保留草稿', kind: 'primary', run: closePrompt },
        { label: '复制编辑内容', run: () => copyText(dirty.map((id) => useStore.getState().panes[id].text).join('\n\n'), '已复制编辑内容') },
        {
          label: '放弃修改',
          kind: 'danger',
          run: () => {
            dirty.forEach(discardEdits);
            closePrompt();
            toast('已放弃本地编辑草稿');
          }
        },
        { label: '取消', run: closePrompt }
      ]
    });
  }, []);

  return (
    <div className="app">
      <div className="top">
        <Toolbar />
        <SearchBar ref={searchRef} />
        <CompareBar />
      </div>
      <Layout />
      <StatusBar />
      <SelectionMenu />
      <PromptModal />
      <SettingsModal />
      <Toast />
    </div>
  );
}
