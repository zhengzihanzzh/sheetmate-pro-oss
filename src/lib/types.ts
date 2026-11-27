export type PaneId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const PANE_IDS: PaneId[] = ['A', 'B', 'C', 'D', 'E', 'F'];

export type ContentType =
  | 'empty'
  | 'markdown'
  | 'text'
  | 'json'
  | 'xml'
  | 'html'
  | 'mermaid'
  | 'dialog'
  | 'images'
  | 'audio'
  | 'video'
  | 'url'
  | 'table';

export const TYPE_LABELS: Record<ContentType, string> = {
  empty: '空',
  markdown: 'Markdown',
  text: '纯文本',
  json: 'JSON',
  xml: 'XML',
  html: 'HTML',
  mermaid: 'Mermaid',
  dialog: '对话',
  images: '图片',
  audio: '音频',
  video: '视频',
  url: '网页',
  table: '表格'
};

/** Types whose text can be edited with a live preview. */
export const EDITABLE_TYPES: ContentType[] = ['empty', 'markdown', 'text', 'json', 'xml', 'html', 'mermaid', 'dialog', 'table'];

export type ViewMode = 'preview' | 'raw' | 'edit';
export type ColorKey = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple';
export const COLOR_KEYS: ColorKey[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
export type Persist = 'temp' | 'cell'; // reconstructed
export type AnnotationSource = 'manual' | 'diff' | 'api'; // reconstructed

export const PALETTE: Record<ColorKey, { name: string; bg: string; fg: string }> = {
  red: { name: '红', bg: '#ffccc7', fg: '#cf1322' },
  orange: { name: '橙', bg: '#ffe7ba', fg: '#d46b08' },
  yellow: { name: '黄', bg: '#fff1a8', fg: '#ad8b00' },
  green: { name: '绿', bg: '#d9f7be', fg: '#389e0d' },
  blue: { name: '蓝', bg: '#d6e4ff', fg: '#1d39c4' },
  purple: { name: '紫', bg: '#efdbff', fg: '#722ed1' }
};

export const DEFAULT_LEGEND: Record<ColorKey, string> = {
  red: '错误',
  orange: '待修改',
  yellow: '存疑',
  green: '正确',
  blue: '参考',
  purple: '其他'
};

export interface CellRef {
  token: string;
  tokenType: string;
  sheetId: string;
  sheetName: string;
  cell: string;
  url: string;
  title: string;
}

export interface Annotation {
  id: string;
  /** Offsets in pane.text. */
  start: number;
  end: number;
  kind: 'color' | 'note';
  color?: ColorKey;
  note?: string;
  source: AnnotationSource;
  persist?: Persist; // reconstructed
  fontColor?: string; // reconstructed
}

export interface PaneState {
  id: PaneId;
  cell: CellRef | null;
  /** Content as read from the cell */
  original: string;
  /** Current content (may be edited) */
  text: string;
  forcedType: ContentType | null;
  mode: ViewMode;
  locked: boolean;
  fontSize: number | null;
  annotations: Annotation[];
  loadedAt: number;
  formula?: string | null; // reconstructed
  apiLoading?: boolean; // reconstructed
  apiError?: string; // reconstructed
  writing?: boolean; // reconstructed
}

export type LayoutMode = 'vertical' | 'horizontal' | 'grid';

export type ThemeMode = 'light' | 'dark';
export const MESSAGE_ROLES = ['system', 'user', 'assistant', 'tool'] as const;
export type MessageRole = typeof MESSAGE_ROLES[number];
export type MessageColors = Record<ThemeMode, Record<MessageRole, string>>;
export const DEFAULT_MESSAGE_COLORS: MessageColors = {
  light: { system: '#f2f3f5', user: '#e8f0ff', assistant: '#ffffff', tool: '#f1eafb' },
  dark: { system: '#30343d', user: '#253f63', assistant: '#282c34', tool: '#3a2e4b' }
};

export interface GridSizes {
  rows: number[];
  top: number[];
  bottom: number[];
}

export interface Settings {
  theme: ThemeMode;
  messageColors: MessageColors;
  paneCount: number;
  layout: LayoutMode;
  sizes: Record<string, number[] | GridSizes>;
  fontSize: number;
  zoom: number;
  assign: 'active' | 'rotate';
  autoUnescape: boolean;
  legend: Record<ColorKey, string>;
  wrap: boolean;
  lineNumbers: boolean;
  jsonMarkdownStrings: boolean;
  columnTypes: Record<string, ContentType>;
  rawJsonDiffFormat: boolean;
  appId: string; // reconstructed
  columnBindings: Partial<Record<PaneId, string>>; // reconstructed
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  messageColors: DEFAULT_MESSAGE_COLORS,
  paneCount: 1,
  layout: 'vertical',
  sizes: {},
  fontSize: 14,
  zoom: 1,
  assign: 'active',
  autoUnescape: true,
  legend: { ...DEFAULT_LEGEND },
  wrap: true,
  lineNumbers: true,
  jsonMarkdownStrings: false,
  columnTypes: {},
  rawJsonDiffFormat: false,
  appId: '', // reconstructed
  columnBindings: {} // reconstructed
};

export const FONT_MIN = 6;
export const FONT_MAX = 40;
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2;

export function emptyPane(id: PaneId): PaneState {
  return {
    id,
    cell: null,
    original: '',
    text: '',
    forcedType: null,
    mode: 'preview',
    locked: false,
    fontSize: null,
    annotations: [],
    loadedAt: 0,
    formula: null,
    apiLoading: false,
    apiError: '',
    writing: false
  };
}

export function isDirty(p: PaneState): boolean {
  return p.text !== p.original;
}

export function cellLabel(c: CellRef | null): string {
  if (!c) return '';
  return c.cell || '';
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
