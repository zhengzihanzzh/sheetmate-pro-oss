// reconstructed: Pane was truncated in the recovered workspace; rebuilt from surviving reads, patches, and surrounding call sites.
import { createPortal } from 'react-dom';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeSet } from '@codemirror/state';
import CodeEditor, { type DecoSpec } from './CodeEditor';
import Preview from './Preview';
import AnnotationPanel from './AnnotationPanel';
import { formatJson, formatXml, minifyJson, reescapeText, resolveContent, unescapeText } from '../lib/detect';
import { annCmClass, coloredHtml, textStats } from '../lib/annotate';
import { relocate } from '../lib/annotate';
import { clearPaneHighlights, rawToRendered, renderedToRaw, setPaneHighlights } from '../lib/textindex';
import { closePane, confirmUnsaved, copyHtml, copyText, requestReveal, setSettings, toast, updatePane, useStore, visiblePanes } from '../lib/store';
import { EDITABLE_TYPES, FONT_MAX, FONT_MIN, PALETTE, TYPE_LABELS, type Annotation, type ContentType, type PaneId, type ViewMode } from '../lib/types';

const TYPE_OPTIONS: ContentType[] = ['markdown', 'text', 'json', 'xml', 'html', 'mermaid', 'dialog', 'images', 'audio', 'video', 'url', 'table'];

function columnKey(cell: { tokenType?: string; token?: string; sheetId?: string; cell?: string } | null) {
  if (!cell?.cell) return '';
  const col = (cell.cell.match(/^[A-Za-z]+/)?.[0] || '').toUpperCase();
  return col ? `${cell.tokenType || ''}:${cell.token || ''}:${cell.sheetId || ''}:${col}` : '';
}

function describe(a: Annotation, legend: Record<string, string>) {
  if (a.kind === 'note') return `备注：${a.note || ''}（仅存本地）`;
  const c = a.color || 'yellow';
  return `${PALETTE[c].name}·${legend[c]}${a.source === 'diff' ? '（对比差异）' : ''}（仅存本地）`;
}

function flattenText(root: HTMLElement) {
  const nodes: Array<{ node: Text; start: number; end: number }> = [];
  let text = '';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (parent?.closest('[data-sm-ignore]')) return NodeFilter.FILTER_REJECT;
      if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  let cur: Node | null;
  while ((cur = walker.nextNode())) {
    const value = cur.nodeValue || '';
    const start = text.length;
    text += value;
    nodes.push({ node: cur as Text, start, end: text.length });
  }
  return { text, nodes };
}

function selectionOffsets(root: HTMLElement) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  const flat = flattenText(root);
  const point = (container: Node, offset: number) => {
    if (container.nodeType === Node.TEXT_NODE) {
      const hit = flat.nodes.find((item) => item.node === container);
      return hit ? Math.min(hit.end, hit.start + offset) : null;
    }
    let pos = 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (container.contains(node)) pos = (node.nodeValue || '').length;
      if (node === container.childNodes[offset - 1]) return pos;
    }
    return null;
  };
  const start = point(range.startContainer, range.startOffset);
  const end = point(range.endContainer, range.endOffset);
  if (start === null || end === null || end <= start) return null;
  return { text: range.toString(), start, end, rect: range.getBoundingClientRect(), flat: flat.text };
}

export function setForcedType(id: PaneId, type: ContentType | null) {
  const pane = useStore.getState().panes[id];
  updatePane(id, { forcedType: type });
  const ck = columnKey(pane.cell);
  if (!ck) return;
  const next = { ...useStore.getState().settings.columnTypes };
  if (type) next[ck] = type;
  else delete next[ck];
  setSettings({ columnTypes: next });
}

function buildPreviewHighlights(root: HTMLElement, paneId: PaneId, paneText: string, anns: Annotation[], query: string, caseSensitive: boolean, regex: boolean, current: number, visibleIndexBase: number) {
  const flat = flattenText(root);
  const groups = new Map<string, Range[]>();
  const push = (name: string, range: Range) => {
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(range);
  };
  const addRange = (name: string, s: number, e: number) => {
    if (e <= s) return;
    const mapped = rawToRendered(flat.text, paneText, s, e);
    if (!mapped) return;
    const [rs, re] = mapped;
    const startNode = flat.nodes.find((item) => rs >= item.start && rs <= item.end);
    const endNode = [...flat.nodes].reverse().find((item) => re >= item.start && re <= item.end);
    if (!startNode || !endNode) return;
    const range = document.createRange();
    range.setStart(startNode.node, Math.max(0, rs - startNode.start));
    range.setEnd(endNode.node, Math.max(0, re - endNode.start));
    push(name, range);
  };

  anns.forEach((ann) => addRange(ann.kind === 'note' ? 'sm-note' : ann.source === 'diff' ? 'sm-flash' : `sm-local-${ann.color || 'yellow'}`, ann.start, ann.end));

  if (query) {
    let matches: Array<[number, number]> = [];
    try {
      if (regex) {
        const re = new RegExp(query, caseSensitive ? 'g' : 'gi');
        for (const m of paneText.matchAll(re)) matches.push([m.index || 0, (m.index || 0) + m[0].length]);
      } else {
        const hay = caseSensitive ? paneText : paneText.toLowerCase();
        const needle = caseSensitive ? query : query.toLowerCase();
        let i = hay.indexOf(needle);
        while (i >= 0) {
          matches.push([i, i + needle.length]);
          i = hay.indexOf(needle, i + Math.max(1, needle.length));
        }
      }
    } catch {
      matches = [];
    }
    matches.forEach(([s, e], index) => addRange(visibleIndexBase + index === current ? 'sm-sc' : 'sm-s', s, e));
  }
  setPaneHighlights(paneId, groups);
  return (groups.get('sm-s')?.length || 0) + (groups.get('sm-sc')?.length || 0);
}

/**
 * Center a raw-text range inside this pane's own scroll container only.
 * Adjusts that container's scrollTop directly; does not call scrollIntoView,
 * so other panes, the sidepanel page, layout and local storage are untouched.
 */
function scrollRangeInPaneContainer(container: HTMLElement, root: HTMLElement, paneText: string, start: number, end: number) {
  const flat = flattenText(root);
  const mapped = rawToRendered(flat.text, paneText, start, end);
  if (!mapped) return;
  const [rs, re] = mapped;
  const startNode = flat.nodes.find((item) => rs >= item.start && rs <= item.end);
  const endNode = [...flat.nodes].reverse().find((item) => re >= item.start && re <= item.end);
  if (!startNode || !endNode) return;
  const range = document.createRange();
  range.setStart(startNode.node, Math.max(0, rs - startNode.start));
  range.setEnd(endNode.node, Math.min(endNode.node.length, Math.max(0, re - endNode.start)));
  const rect = range.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return;
  const cRect = container.getBoundingClientRect();
  const center = rect.top - cRect.top + rect.height / 2;
  container.scrollTop = Math.max(0, container.scrollTop + center - container.clientHeight / 2);
}

function searchRanges(text: string, query: string, caseSensitive: boolean, regex: boolean) {
  const out: Array<[number, number]> = [];
  if (!query) return out;
  try {
    if (regex) {
      const re = new RegExp(query, caseSensitive ? 'g' : 'gi');
      for (const m of text.matchAll(re)) out.push([m.index || 0, (m.index || 0) + m[0].length]);
      return out;
    }
  } catch {
    return out;
  }
  const hay = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  let i = hay.indexOf(needle);
  while (i >= 0) {
    out.push([i, i + needle.length]);
    i = hay.indexOf(needle, i + Math.max(1, needle.length));
  }
  return out;
}

function Pane({ id }: { id: PaneId }) {
  const pane = useStore((s) => s.panes[id]);
  const settings = useStore((s) => s.settings);
  const activePane = useStore((s) => s.activePane);
  const annOpen = useStore((s) => s.annPanel === id);
  const search = useStore((s) => s.search);
  const reveal = useStore((s) => s.reveal);
  const maximized = useStore((s) => s.maximized === id);
  const legend = settings.legend;

  const bodyRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const cmView = useRef<any>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [editSplit, setEditSplit] = useState<'auto' | 'editor'>('auto');
  const [bodyWide, setBodyWide] = useState(false);
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);
  const [renderTick, setRenderTick] = useState(0);
  const dirty = pane.text !== pane.original;
  const autoType = resolveContent(pane.text, null, settings.autoUnescape).type;
  const resolved = resolveContent(pane.text, pane.forcedType, settings.autoUnescape);
  const editable = EDITABLE_TYPES.includes(resolved.type);
  const mode = pane.mode;
  const fontSize = pane.fontSize ?? settings.fontSize;
  const stats = useMemo(() => textStats(pane.text), [pane.text]);
  const notes = useMemo(() => pane.annotations.filter((a) => a.kind === 'note'), [pane.annotations]);
  const searchHits = useMemo(() => searchRanges(pane.text, search.query, search.caseSensitive, search.regex), [pane.text, search.query, search.caseSensitive, search.regex]);
  // Visible pane order matches the SearchBar total (visiblePanes); hidden or
  // closed panes must not contribute their stale counts to the global index.
  const priorMatches = useMemo(() => {
    const ids = visiblePanes();
    let acc = 0;
    for (const pid of ids) {
      if (pid === id) break;
      acc += search.counts[pid] || 0;
    }
    return acc;
  }, [id, search.counts, settings.paneCount]);
  const localIndex = search.current - priorMatches;
  const currentRange: [number, number] | null =
    search.query && localIndex >= 0 && localIndex < searchHits.length ? searchHits[localIndex] : null;

  useEffect(() => {
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      setBodyWide(Boolean(rect && rect.width > 860));
    });
    if (bodyRef.current) ro.observe(bodyRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    useStore.setState((s) => ({ search: { ...s.search, counts: { ...s.search.counts, [id]: searchHits.length } } }));
  }, [id, searchHits.length]);

  useEffect(() => {
    const root = previewRef.current;
    if (!root || mode === 'raw') return;
    buildPreviewHighlights(root, id, pane.text, pane.annotations, search.query, search.caseSensitive, search.regex, search.current, priorMatches);
    return () => clearPaneHighlights(id);
  }, [id, pane.text, pane.annotations, search.query, search.caseSensitive, search.regex, search.current, priorMatches, mode, resolved.body, renderTick]);

  useEffect(() => () => clearPaneHighlights(id), [id]);

  // Scroll the current search match into view inside this pane's preview
  // container only. Runs on first valid hit and on every next/previous move.
  useEffect(() => {
    if (!currentRange) return;
    const container = scrollRef.current;
    const root = previewRef.current;
    if (!container || !root) return;
    const [start, end] = currentRange;
    const raf = requestAnimationFrame(() => {
      scrollRangeInPaneContainer(container, root, pane.text, start, end);
    });
    return () => cancelAnimationFrame(raf);
  }, [search.current, priorMatches, searchHits, pane.text, mode, resolved.body, renderTick, currentRange]);

  useEffect(() => {
    if (!reveal || reveal.paneId !== id) return;
    const target = mode === 'preview' ? scrollRef.current : cmView.current;
    if (mode === 'preview') {
      const root = previewRef.current;
      if (!root) return;
      const flat = flattenText(root);
      const mapped = rawToRendered(flat.text, pane.text, reveal.start, reveal.end);
      if (!mapped) return;
      const [rs] = mapped;
      const node = flat.nodes.find((item) => rs >= item.start && rs <= item.end);
      if (!node) return;
      const range = document.createRange();
      range.setStart(node.node, Math.max(0, rs - node.start));
      range.setEnd(node.node, Math.min(node.node.length, Math.max(0, rs - node.start + 1)));
      range.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else if (target) {
      cmView.current?.dispatch({ effects: { from: reveal.start, to: reveal.end, seq: reveal.seq } as any });
    }
  }, [reveal?.seq]);

  const decos: DecoSpec[] = useMemo(() => {
    const out: DecoSpec[] = [];
    pane.annotations.forEach((a) => out.push({ from: a.start, to: a.end, cls: annCmClass(a) }));
    searchHits.forEach(([from, to], index) => out.push({ from, to, cls: priorMatches + index === search.current ? 'cm-sm-sc' : 'cm-sm-s' }));
    return out;
  }, [pane.annotations, searchHits, search.current, priorMatches]);

  const showSplitPreview = mode === 'edit' && editSplit === 'auto' && editable;

  const onEditChange = (text: string, changes: ChangeSet) => {
    const prev = useStore.getState().panes[id];
    updatePane(id, {
      text,
      annotations: prev.annotations
        .map((a) => ({ ...a, start: changes.mapPos(a.start, 1), end: changes.mapPos(a.end, -1) }))
        .filter((a) => a.end > a.start)
    });
  };

  const applyText = (text: string, okMsg: string) => {
    const prev = useStore.getState().panes[id];
    updatePane(id, { text, annotations: relocate(prev.annotations.filter((x) => x.source !== 'diff'), prev.text, text) });
    toast(okMsg);
  };

  const onFormatJson = (indent: number, sort: boolean) => {
    try {
      applyText(formatJson(resolved.body, indent, sort), sort ? '已格式化并按 key 排序' : '已格式化');
    } catch (error) {
      toast(`JSON 格式化失败：${(error as Error).message}`);
    }
  };
  const onMinifyJson = () => {
    try {
      applyText(minifyJson(resolved.body), '已压缩为一行');
    } catch (error) {
      toast(`压缩失败：${(error as Error).message}`);
    }
  };
  const onFormatXml = () => {
    try {
      applyText(formatXml(resolved.body), '已格式化 XML');
    } catch (error) {
      toast((error as Error).message);
    }
  };

  const onCmSelection = (from: number, to: number, rect: DOMRect | null) => {
    if (!rect || to <= from) return useStore.setState({ selMenu: null });
    useStore.setState({
      activePane: id,
      selMenu: { paneId: id, start: from, end: to, text: pane.text.slice(from, to), x: rect.left + rect.width / 2, y: rect.top, bottom: rect.bottom }
    });
  };

  const onPreviewMouseUp = () => {
    const root = previewRef.current;
    if (!root) return;
    const data = selectionOffsets(root);
    if (!data) return useStore.setState({ selMenu: null });
    const mapped = renderedToRaw(data.flat, pane.text, data.start, data.end);
    if (!mapped) {
      useStore.setState({ selMenu: { paneId: id, start: -1, end: -1, text: data.text, x: data.rect.left + data.rect.width / 2, y: data.rect.top, bottom: data.rect.bottom } });
      return;
    }
    useStore.setState({ selMenu: { paneId: id, start: mapped[0], end: mapped[1], text: data.text, x: data.rect.left + data.rect.width / 2, y: data.rect.top, bottom: data.rect.bottom } });
  };

  const onCmHover = (pos: number | null, x: number, y: number) => {
    if (pos === null) return setTip(null);
    const hits = notes.filter((a) => pos >= a.start && pos < a.end);
    setTip(hits.length ? { x, y, lines: hits.map((a) => describe(a, legend)) } : null);
  };

  const onPreviewMove = (e: React.MouseEvent) => {
    const root = previewRef.current;
    if (!root) return;
    const flat = flattenText(root);
    const pos = flat.text.length ? Math.min(flat.text.length - 1, Math.max(0, Math.round((e.nativeEvent.offsetY / Math.max(1, root.clientHeight)) * flat.text.length))) : 0;
    const mapped = renderedToRaw(flat.text, pane.text, pos, Math.min(flat.text.length, pos + 1));
    if (!mapped) return setTip(null);
    const hits = notes.filter((a) => mapped[0] >= a.start && mapped[0] < a.end);
    setTip(hits.length ? { x: e.clientX, y: e.clientY, lines: hits.map((a) => describe(a, legend)) } : null);
  };

  const toggleLock = () => {
    if (pane.locked && dirty) toast('该窗口有本地编辑草稿，新单元格不会覆盖它');
    updatePane(id, { locked: !pane.locked });
  };

  const setMode = (next: ViewMode) => {
    if (next === 'edit' && !editable) {
      toast('该类型不支持编辑，可切换到「原文」查看');
      return;
    }
    updatePane(id, { mode: next });
  };

  const restoreOriginal = () => {
    updatePane(id, {
      text: pane.original,
      annotations: pane.annotations.filter((a) => a.end <= pane.original.length),
      mode: pane.mode === 'edit' ? 'preview' : pane.mode
    });
    setMenuOpen(false);
  };

  const clearPane = async () => {
    setMenuOpen(false);
    const ok = await confirmUnsaved([id], '清空窗口前确认');
    if (!ok) return;
    updatePane(id, { cell: null, original: '', text: '', annotations: [], locked: false });
  };

  const renderedText = () => previewRef.current?.innerText || resolved.body;
  const cell = pane.cell;
  const menu = (
    <div className="dropdown" onMouseLeave={() => setMenuOpen(false)}>
      <div className="dd-row">
        <span>窗口字号</span>
        <button onClick={() => updatePane(id, { fontSize: Math.max(FONT_MIN, fontSize - 1) })}>−</button>
        <input className="num" type="number" min={FONT_MIN} max={FONT_MAX} value={fontSize} onChange={(e) => updatePane(id, { fontSize: Math.min(FONT_MAX, Math.max(FONT_MIN, Number(e.target.value) || FONT_MIN)) })} />
        <button onClick={() => updatePane(id, { fontSize: Math.min(FONT_MAX, fontSize + 1) })}>＋</button>
        {pane.fontSize !== null && <button onClick={() => updatePane(id, { fontSize: null })}>跟随全局</button>}
      </div>
      <button onClick={() => (copyText(pane.text, '已复制原文'), setMenuOpen(false))}>复制原文</button>
      <button onClick={() => (copyText(renderedText(), '已复制渲染文本'), setMenuOpen(false))}>复制渲染文本</button>
      <button onClick={() => (copyHtml(coloredHtml(pane), pane.text, pane.annotations.some((a) => a.kind === 'color') ? '已复制带本地飘色的文本' : '没有飘色，已复制纯文本'), setMenuOpen(false))}>复制带颜色文本（本地飘色）</button>
      <div className="dd-sep" />
      <button onClick={() => { updatePane(id, { text: unescapeText(pane.text) }); toast('已反转义'); setMenuOpen(false); }}>一键反转义（\n → 换行）</button>
      <button onClick={() => { updatePane(id, { text: reescapeText(pane.text) }); toast('已转义为单行'); setMenuOpen(false); }}>重新转义（换行 → \n）</button>
      {(resolved.type === 'json' || resolved.type === 'dialog') && (
        <button onClick={() => { onFormatJson(2, false); setMenuOpen(false); }}>格式化 JSON</button>
      )}
      {resolved.type === 'xml' && (
        <button onClick={() => { onFormatXml(); setMenuOpen(false); }}>格式化 XML</button>
      )}
      <div className="dd-sep" />
      {dirty && <button onClick={restoreOriginal}>恢复原文（放弃编辑）</button>}
      <button onClick={() => void clearPane()}>清空窗口</button>
      <button className="danger" onClick={() => { setMenuOpen(false); void closePane(id); }}>关闭窗口</button>
    </div>
  );

  return (
    <div className={`pane ${activePane === id ? 'active' : ''} ${dirty ? 'dirty' : ''}`} data-pane-id={id} onMouseDown={() => useStore.setState({ activePane: id })}>
      <div className="pane-head">
        <div className="ph-left">
          <div className="pane-label" title="双击最大化 / 还原" onDoubleClick={() => useStore.setState((s) => ({ maximized: s.maximized === id ? null : id }))}>{id}</div>
          {cell ? (
            <span
              className="cell-ref"
              title={`${cell.title || ''}\n工作表：${cell.sheetName || cell.sheetId || '-'}\n单元格：${cell.cell}`}
            >
              <b>{cell.cell || '?'}</b>
              {(cell.sheetName || cell.sheetId) && <span className="sheet-name">{cell.sheetName || cell.sheetId}</span>}
            </span>
          ) : (
            <span className="cell-ref" title="尚未载入单元格"><span className="muted">未载入</span></span>
          )}
          <span className="char-count" title={`${stats.lines} 行 · ${stats.words} 词 · 约 ${stats.tokens} tokens`}>{pane.text.length.toLocaleString()} 字符</span>
          {dirty && <span className="chip warn">已编辑</span>}
          {(resolved.notes || []).map((n) => <span key={n} className="chip">{n}</span>)}
        </div>
        <div className="ph-right">
          <select className="type-select" value={pane.forcedType || ''} onChange={(e) => setForcedType(id, (e.target.value || null) as ContentType | null)} title="渲染类型（可手动指定）">
            <option value="">自动·{TYPE_LABELS[autoType]}</option>
            {TYPE_OPTIONS.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
          </select>
          <span className="seg">
            <button className={mode === 'preview' ? 'on' : ''} onClick={() => setMode('preview')} title="解析预览">预览</button>
            <button className={mode === 'raw' ? 'on' : ''} onClick={() => setMode('raw')} title="原始文本">原文</button>
            <button className={mode === 'edit' ? 'on' : ''} onClick={() => setMode('edit')} disabled={!editable} title={editable ? '编辑并实时预览（Ctrl/⌘+E）' : '该类型不支持编辑'}>编辑</button>
          </span>
          <button className={`icon-btn ${pane.locked ? 'on' : ''}`} onClick={toggleLock} title={pane.locked ? '已锁定：切换单元格不会改变此窗口（点击解锁）' : '锁定此窗口'}>{pane.locked ? '🔒' : '🔓'}</button>
          <button className={`icon-btn ${annOpen ? 'on' : ''}`} onClick={() => useStore.setState((s) => ({ annPanel: s.annPanel === id ? null : id }))} title="本地标注列表：查看、跳转、编辑备注、清除或导出">🎨{pane.annotations.length ? <sup>{pane.annotations.length}</sup> : null}</button>
          <span className="dd-wrap">
            <button className="icon-btn" onClick={() => setMenuOpen((o) => !o)} title="更多">⋯</button>
            {menuOpen && menu}
          </span>
          <button className="icon-btn close" onClick={() => void closePane(id)} title="关闭窗口">×</button>
        </div>
      </div>
      <div className={`pane-body mode-${mode} ${bodyWide ? 'wide' : 'narrow'}`} ref={bodyRef}>
        {mode === 'edit' && (
          <div className="edit-bar">
            <span className="muted">编辑中 · 窗口已暂停接收新单元格</span>
            <span className="seg">
              <button className={editSplit === 'auto' ? 'on' : ''} onClick={() => setEditSplit('auto')}>编辑+预览</button>
              <button className={editSplit === 'editor' ? 'on' : ''} onClick={() => setEditSplit('editor')}>仅编辑</button>
            </span>
            <button onClick={() => updatePane(id, { mode: 'preview' })}>完成</button>
          </div>
        )}
        <div className={`pane-main ${showSplitPreview ? 'split' : ''}`}>
          {mode !== 'preview' && (
            <div className="cm-wrap">
              <CodeEditor
                value={pane.text}
                editable={mode === 'edit'}
                wrap={settings.wrap}
                lineNumbers={settings.lineNumbers}
                lang={resolved.type === 'json' || resolved.type === 'dialog' ? 'json' : resolved.type === 'xml' || resolved.type === 'html' ? 'xml' : resolved.type === 'markdown' ? 'markdown' : 'none'}
                fontSize={fontSize}
                decos={decos}
                scrollTo={
                  reveal && reveal.paneId === id
                    ? { from: reveal.start, to: reveal.end, seq: reveal.seq }
                    : currentRange
                      ? { from: currentRange[0], to: currentRange[1], seq: search.current }
                      : null
                }
                onChange={onEditChange}
                onSelectionEnd={onCmSelection}
                onHoverPos={onCmHover}
                onView={(v) => { cmView.current = v; setRenderTick((x) => x + 1); }}
              />
            </div>
          )}
          {(mode === 'preview' || showSplitPreview) && (
            <div className="pane-scroll" ref={scrollRef} onMouseUp={onPreviewMouseUp} onMouseMove={onPreviewMove} onMouseLeave={() => tip && setTip(null)}>
              <div className="preview-root" ref={previewRef} style={{ fontSize }}>
                <Preview resolved={resolved} markdownStrings={settings.jsonMarkdownStrings} onToggleMarkdownStrings={() => setSettings({ jsonMarkdownStrings: !settings.jsonMarkdownStrings })} onForce={(t) => setForcedType(id, t)} onFormatJson={onFormatJson} onMinifyJson={onMinifyJson} onFormatXml={onFormatXml} />
              </div>
            </div>
          )}
        </div>
        {annOpen && <AnnotationPanel id={id} />}
      </div>
      {tip && createPortal(<div className="ann-tip" style={{ left: tip.x + 12, top: tip.y + 14 }}>{tip.lines.map((l, i) => <div key={i}>{l}</div>)}</div>, document.body)}
      {maximized && <div className="max-hint">已最大化 · 双击窗口字母还原</div>}
    </div>
  );
}

export default memo(Pane);
