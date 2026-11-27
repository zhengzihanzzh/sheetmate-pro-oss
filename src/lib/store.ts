import { create } from 'zustand';
import { DEFAULT_SETTINGS, PANE_IDS, emptyPane, isDirty, uid } from './types.ts';
import type { Annotation, CellRef, ContentType, PaneId, PaneState, Settings } from './types.ts';
import type { Granularity, Hunk } from './diff.ts';
import { hashText } from './textindex.ts';
import { normalizeMessageColors } from './appearance.ts';

export interface LiveCell {
  isSheet: boolean;
  cell: CellRef | null;
  content: string;
  tabId: number | null;
}

export interface SearchState {
  query: string;
  caseSensitive: boolean;
  regex: boolean;
  current: number;
  counts: Partial<Record<PaneId, number>>;
}

export interface PromptAction {
  label: string;
  kind?: 'primary' | 'danger';
  disabled?: boolean;
  title?: string;
  run: () => void | Promise<void>;
}

export interface Prompt {
  title: string;
  message: string;
  actions: PromptAction[];
}

export interface ToastState {
  text: string;
  seq: number;
}

export interface CompareState {
  open: boolean;
  a: PaneId;
  b: PaneId;
  granularity: Granularity;
  syncScroll: boolean;
  current: number;
  result: { a: PaneId; b: PaneId; hunks: Hunk[] } | null;
}

export interface RevealRequest {
  paneId: PaneId;
  start: number;
  end: number;
  seq: number;
}

export interface SelectionMenuState {
  paneId: PaneId;
  start: number;
  end: number;
  text: string;
  x: number;
  y: number;
  bottom: number;
}

export interface StoreState {
  hydrated: boolean;
  live: LiveCell;
  activePane: PaneId;
  panes: Record<PaneId, PaneState>;
  settings: Settings;
  prompt: Prompt | null;
  toast: ToastState | null;
  compare: CompareState;
  search: SearchState;
  reveal: RevealRequest | null;
  annPanel: PaneId | null;
  selMenu: SelectionMenuState | null;
  settingsOpen: boolean;
  maximized: PaneId | null;
}

const initialPanes = Object.fromEntries(PANE_IDS.map((id) => [id, emptyPane(id)])) as Record<PaneId, PaneState>;

const initialState: StoreState = {
  hydrated: false,
  live: { isSheet: false, cell: null, content: '', tabId: null },
  activePane: 'A',
  panes: initialPanes,
  settings: { ...DEFAULT_SETTINGS, legend: { ...DEFAULT_SETTINGS.legend }, columnTypes: { ...DEFAULT_SETTINGS.columnTypes }, sizes: { ...DEFAULT_SETTINGS.sizes }, columnBindings: { ...(DEFAULT_SETTINGS as Settings).columnBindings } },
  prompt: null,
  toast: null,
  compare: { open: false, a: 'A', b: 'B', granularity: 'char', syncScroll: false, current: 0, result: null },
  search: { query: '', caseSensitive: false, regex: false, current: 0, counts: {} },
  reveal: null,
  annPanel: null,
  selMenu: null,
  settingsOpen: false,
  maximized: null
};

export const useStore = create<StoreState>(() => initialState);
const { getState: get, setState: set } = useStore;

export function cellKey(cell: CellRef | null | undefined): string {
  if (!cell) return '';
  return [cell.token, cell.sheetId, cell.cell].join('|');
}

function recoveredCellKey(cell: CellRef): string {
  return [cell.tokenType || '', cell.token || '', cell.sheetId || '', cell.cell || ''].join('::');
}

function columnKey(cell: CellRef | null | undefined): string {
  if (!cell?.cell) return '';
  const col = (cell.cell.match(/^[A-Za-z]+/)?.[0] || '').toUpperCase();
  return col ? `${cell.token}|${cell.sheetId}|${col}` : '';
}

function rememberedType(cell: CellRef, settings: Settings): ContentType | null {
  const col = (cell.cell.match(/^[A-Za-z]+/)?.[0] || '').toUpperCase();
  const recovered = `${cell.tokenType || ''}:${cell.token || ''}:${cell.sheetId || ''}:${col}`;
  return settings.columnTypes[columnKey(cell)] || settings.columnTypes[recovered] || null;
}

export function visiblePanes(): PaneId[] {
  return PANE_IDS.slice(0, get().settings.paneCount);
}

export function toast(text: string) {
  set({ toast: { text, seq: Date.now() + Math.random() } });
}

export function closePrompt() {
  set({ prompt: null });
}

export function showPrompt(p: Prompt) {
  set({ prompt: p });
}

export function setSettings(patch: Partial<Settings>) {
  set((state) => ({
    settings: {
      ...state.settings,
      ...patch,
      theme: (patch.theme ?? state.settings.theme) === 'dark' ? 'dark' : 'light',
      messageColors: patch.messageColors ? normalizeMessageColors(patch.messageColors) : state.settings.messageColors,
      legend: patch.legend ? { ...state.settings.legend, ...patch.legend } : state.settings.legend,
      columnTypes: patch.columnTypes ? { ...patch.columnTypes } : state.settings.columnTypes,
      sizes: patch.sizes ? { ...patch.sizes } : state.settings.sizes,
      columnBindings: patch.columnBindings ? { ...patch.columnBindings } : state.settings.columnBindings
    }
  }));
}

export function updatePane(id: PaneId, patch: Partial<PaneState> | ((pane: PaneState) => Partial<PaneState>)) {
  set((state) => {
    const prev = state.panes[id];
    const nextPatch = typeof patch === 'function' ? patch(prev) : patch;
    const next = { ...prev, ...nextPatch, id };
    return {
      panes: { ...state.panes, [id]: next },
      compare: state.compare.result && (state.compare.result.a === id || state.compare.result.b === id) ? { ...state.compare, result: null, current: 0 } : state.compare
    };
  });
}

let rotateCursor = 0;
export function handleIncoming(live: LiveCell) {
  set({ live });
  if (!live.isSheet || !live.cell) return;
  const s = get();
  let target: PaneId | null = null;
  if (s.settings.assign === 'active') {
    const p = s.panes[s.activePane];
    if (visiblePanes().includes(s.activePane) && !p.locked && !isDirty(p)) target = s.activePane;
  } else {
    for (let i = 0; i < s.settings.paneCount; i++) {
      const id = PANE_IDS[(rotateCursor + i) % s.settings.paneCount];
      const p = s.panes[id];
      if (!p.locked && !isDirty(p)) {
        target = id;
        rotateCursor = (PANE_IDS.indexOf(id) + 1) % s.settings.paneCount;
        break;
      }
    }
  }
  if (!target) return;
  const p = s.panes[target];
  if (cellKey(p.cell) === cellKey(live.cell) && p.original === live.content) return;
  loadIntoPane(target, live.cell, live.content);
  if (s.settings.assign === 'rotate') set({ activePane: target });
}

export function loadIntoPane(id: PaneId, cell: CellRef, content: string) {
  const s = get();
  const p = s.panes[id];
  const ck = columnKey(cell);
  updatePane(id, {
    cell,
    original: content,
    text: content,
    annotations: [],
    formula: null,
    apiLoading: false,
    apiError: '',
    writing: false,
    forcedType: rememberedType(cell, s.settings),
    mode: p.mode === 'edit' ? 'preview' : p.mode,
    loadedAt: Date.now()
  });
  restoreAnnotations(id, cell, content);
}

export function loadApiIntoPane(id: PaneId, cell: CellRef, content: string, annotations: Annotation[], formula: string | null) {
  const s = get();
  const p = s.panes[id];
  if (p.locked || isDirty(p)) return;
  const ck = columnKey(cell);
  updatePane(id, {
    cell,
    original: content,
    text: content,
    annotations,
    formula,
    apiLoading: false,
    apiError: '',
    writing: false,
    forcedType: (ck && s.settings.columnTypes[ck]) || null,
    mode: p.mode === 'edit' ? 'preview' : p.mode,
    loadedAt: Date.now()
  });
}

// ---------------- annotations ----------------

export function addAnnotations(id: PaneId, list: Omit<Annotation, 'id'>[], replaceOverlapping = true) {
  updatePane(id, (p) => {
    let anns = p.annotations;
    if (replaceOverlapping) {
      for (const a of list) {
        if (a.kind !== 'color') continue;
        anns = anns.filter((x) => !(x.kind === 'color' && x.start >= a.start && x.end <= a.end));
      }
    }
    return {
      annotations: [...anns, ...list.map((a) => ({ ...a, id: uid() }))].sort((x, y) => x.start - y.start || x.end - y.end)
    };
  });
}

export function removeAnnotations(id: PaneId, pred: (a: Annotation) => boolean) {
  updatePane(id, (p) => ({ annotations: p.annotations.filter((a) => !pred(a)) }));
}

export function updateAnnotation(id: PaneId, annId: string, patch: Partial<Annotation>) {
  updatePane(id, (p) => ({ annotations: p.annotations.map((a) => (a.id === annId ? { ...a, ...patch, id: annId } : a)) }));
}

const ANN_PREFIX = 'ann:';

async function restoreAnnotations(id: PaneId, cell: CellRef, content: string) {
  const key = ANN_PREFIX + cellKey(cell);
  try {
    const recoveredKey = ANN_PREFIX + recoveredCellKey(cell);
    const r = await chrome.storage.local.get([key, recoveredKey]);
    const rec = (r[key] || r[recoveredKey]) as { h: string; list: Annotation[] } | undefined;
    if (!rec || rec.h !== hashText(content)) return;
    const p = get().panes[id];
    if (cellKey(p.cell) !== cellKey(cell) || p.original !== content || p.annotations.length) return;
    updatePane(id, {
      annotations: rec.list
        .filter((a) => a.source === 'manual')
        .map((a) => ({ id: a.id, start: a.start, end: a.end, kind: a.kind, color: a.color, note: a.note, source: 'manual', persist: 'temp' }))
    });
  } catch {
    /* storage unavailable */
  }
}

const annSaveTimers = new Map<PaneId, number>();
function scheduleAnnSave(p: PaneState) {
  if (!p.cell || isDirty(p)) return;
  const prev = annSaveTimers.get(p.id);
  if (prev) clearTimeout(prev);
  const key = ANN_PREFIX + cellKey(p.cell);
  const original = p.original;
  const list = p.annotations.filter(a => a.source === 'manual');
  annSaveTimers.set(
    p.id,
    window.setTimeout(async () => {
      annSaveTimers.delete(p.id);
      try {
        if (list.length) await chrome.storage.local.set({ [key]: { h: hashText(original), list, t: Date.now() } });
        else await chrome.storage.local.remove(key);
      } catch {
        /* ignore */
      }
    }, 400)
  );
}

export async function clearAnnotationCache() {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => k.startsWith(ANN_PREFIX));
  if (keys.length) await chrome.storage.local.remove(keys);
  return keys.length;
}

// ---------------- persistence ----------------

const STATE_KEY = 'sm:state';
const ONE_PANE_MIGRATION_KEY = 'sm:migration:1.1.1-one-pane';

export async function hydrate() {
  try {
    // 清理已废弃的旧存储键。
    await chrome.storage.local.remove(['sm:auth', 'sm:app-secret']);
    const r = await chrome.storage.local.get([STATE_KEY, ONE_PANE_MIGRATION_KEY]);
    const migratedToOnePane = Boolean(r[ONE_PANE_MIGRATION_KEY]);
    const saved = r[STATE_KEY] as { settings?: Partial<Settings>; panes?: Record<PaneId, PaneState>; activePane?: PaneId } | undefined;
    if (saved) {
      const panes = { ...initialPanes };
      if (saved.panes) {
        for (const id of PANE_IDS) {
          const old = saved.panes[id];
          if (!old) continue;
          panes[id] = {
            ...emptyPane(id),
            id,
            cell: old.cell || null,
            original: old.original || '',
            text: old.text || '',
            forcedType: old.forcedType || null,
            mode: old.mode || 'preview',
            locked: Boolean(old.locked),
            fontSize: old.fontSize ?? null,
            annotations: (old.annotations || [])
              .filter((a) => a.source === 'manual' || a.source === 'diff' || a.source === 'api')
              .map((a) => ({
                id: a.id,
                start: a.start,
                end: a.end,
                kind: a.kind,
                color: a.color,
                note: a.note,
                source: a.source,
                persist: a.persist,
                fontColor: a.fontColor
              })),
            loadedAt: old.loadedAt || 0,
            formula: old.formula || null,
            apiLoading: false,
            writing: false,
            apiError: ''
          };
        }
      }
      const settings = {
        ...DEFAULT_SETTINGS,
        legend: { ...DEFAULT_SETTINGS.legend },
        columnTypes: { ...DEFAULT_SETTINGS.columnTypes },
        sizes: { ...DEFAULT_SETTINGS.sizes },
        columnBindings: { ...(DEFAULT_SETTINGS as Settings).columnBindings }
      } as Settings;
      for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
        const value = saved.settings?.[key];
        if (value !== undefined) (settings as Record<keyof Settings, unknown>)[key] = value as unknown;
      }
      settings.legend = { ...DEFAULT_SETTINGS.legend, ...(saved.settings?.legend || {}) };
      settings.theme = settings.theme === 'dark' ? 'dark' : 'light';
      settings.messageColors = normalizeMessageColors(saved.settings?.messageColors);
      settings.columnTypes = { ...(saved.settings?.columnTypes || {}) };
      settings.sizes = { ...(saved.settings?.sizes || {}) };
      settings.columnBindings = { ...((saved.settings?.columnBindings || {}) as Settings['columnBindings']) };
      if (!migratedToOnePane) settings.paneCount = 1;
      set({ settings, panes, activePane: !migratedToOnePane ? 'A' : saved.activePane || 'A' });
    }
    if (!migratedToOnePane) await chrome.storage.local.set({ [ONE_PANE_MIGRATION_KEY]: true });
  } catch {
    /* not running as extension */
  }
  set({ hydrated: true });
  let timer = 0;
  let prevPanes = get().panes;
  useStore.subscribe((s, prev) => {
    if (s.settings === prev.settings && s.panes === prev.panes && s.activePane === prev.activePane) return;
    if (s.panes !== prevPanes) {
      for (const id of PANE_IDS) if (s.panes[id] !== prevPanes[id] && s.panes[id].annotations !== prevPanes[id].annotations) scheduleAnnSave(s.panes[id]);
      prevPanes = s.panes;
    }
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const st = get();
      try {
        chrome.storage.local.set({ [STATE_KEY]: { settings: st.settings, panes: st.panes, activePane: st.activePane } });
      } catch {
        /* ignore */
      }
    }, 300);
  });
}

// ---------------- prompts ----------------

export async function copyText(text: string, okMsg = '已复制') {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast(okMsg);
  }
}

export async function copyHtml(html: string, text: string, okMsg = '已复制') {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    toast(okMsg);
  } catch { await copyText(text, okMsg); }
}

/** Ask what to do with unsaved edits. Resolves true when the caller may proceed. */
export function confirmUnsaved(ids: PaneId[], title = '有未保存的编辑'): Promise<boolean> {
  const dirty = ids.filter((id) => isDirty(get().panes[id]));
  if (!dirty.length) return Promise.resolve(true);
  return new Promise((resolve) => {
    const names = dirty.map((id) => `窗口 ${id}${get().panes[id].cell ? `（${get().panes[id].cell!.cell}）` : ''}`).join('、');
    showPrompt({
      title,
      message: `${names} 有尚未处理的本地编辑草稿。你可以继续编辑、复制内容，或放弃修改后继续当前操作。`,
      actions: [
        {
          label: '继续编辑',
          kind: 'primary',
          run: () => {
            closePrompt();
            resolve(false);
          }
        },
        {
          label: '复制编辑内容',
          run: () => {
            copyText(dirty.map((id) => get().panes[id].text).join('\n\n'), '已复制编辑内容');
          }
        },
        {
          label: '放弃修改',
          kind: 'danger',
          run: () => {
            dirty.forEach((id) => discardEdits(id));
            closePrompt();
            resolve(true);
          }
        },
        {
          label: '取消',
          run: () => {
            closePrompt();
            resolve(false);
          }
        }
      ]
    });
  });
}

export function discardEdits(id: PaneId) {
  updatePane(id, (p) => ({
    text: p.original,
    annotations: p.annotations.filter((a) => a.start >= 0 && a.end <= p.original.length),
    mode: p.mode === 'edit' ? 'preview' : p.mode
  }));
}

export async function setPaneCount(n: number) {
  const cur = get().settings.paneCount;
  if (n < cur) {
    const removed = PANE_IDS.slice(n, cur);
    const ok = await confirmUnsaved(removed, '关闭窗口前确认');
    if (!ok) return;
  }
  setSettings({ paneCount: n });
  const s = get();
  if (PANE_IDS.indexOf(s.activePane) >= n) set({ activePane: 'A' });
  if (s.maximized && PANE_IDS.indexOf(s.maximized) >= n) set({ maximized: null });
}

export async function closePane(id: PaneId) {
  const ok = await confirmUnsaved([id], '关闭窗口前确认');
  if (!ok) return;
  const s = get();
  const n = s.settings.paneCount;
  if (n <= 1) {
    updatePane(id, { ...emptyPane(id), mode: s.panes[id].mode });
    return;
  }
  const idx = PANE_IDS.indexOf(id);
  const panes = { ...s.panes };
  for (let i = idx; i < n - 1; i++) {
    const next = PANE_IDS[i + 1];
    panes[PANE_IDS[i]] = { ...s.panes[next], id: PANE_IDS[i] };
  }
  panes[PANE_IDS[n - 1]] = emptyPane(PANE_IDS[n - 1]);
  set({ panes, maximized: null, compare: { ...s.compare, result: null } });
  setSettings({ paneCount: n - 1 });
  if (PANE_IDS.indexOf(get().activePane) >= n - 1) set({ activePane: PANE_IDS[Math.max(0, n - 2)] });
}

export function requestReveal(paneId: PaneId, start: number, end: number) {
  set({ reveal: { paneId, start, end, seq: Date.now() + Math.random() } });
}
