import type { ContentType } from './types';

export type Resolved =
  | { type: 'empty'; body: ''; urls?: []; delimiter?: '\t' | ','; notes?: string[] }
  | { type: 'text' | 'markdown' | 'xml' | 'html' | 'mermaid' | 'table'; body: string; urls?: string[]; delimiter?: '\t' | ','; notes?: string[] }
  | { type: 'json' | 'dialog'; body: string; value: unknown; urls?: string[]; delimiter?: '\t' | ','; notes?: string[] }
  | { type: 'images' | 'audio' | 'video' | 'url'; body: string; urls: string[]; delimiter?: '\t' | ','; notes?: string[] };

// 转义文本识别工具
export function looksEscaped(text: string): boolean {
  return !text.includes('\n') && /\\n|\\t|\\"|\\u[0-9a-fA-F]{4}/.test(text) && (text.match(/\\n/g) || []).length >= 1;
}

export function unescapeText(text: string): string {
  return text.replace(/\\(u[0-9a-fA-F]{4}|n|t|r|"|'|\\|\/)/g, (_match, seq: string) => {
    if (seq[0] === 'u') return String.fromCharCode(parseInt(seq.slice(1), 16));
    switch (seq) {
      case 'n': return '\n';
      case 't': return '\t';
      case 'r': return '';
      case '"': return '"';
      case "'": return "'";
      case '\\': return '\\';
      case '/': return '/';
    }
    return seq;
  });
}

export function reescapeText(text: string): string {
  return JSON.stringify(text).slice(1, -1);
}

const URL_RE = /https?:\/\/[^\s"'<>]+/g;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg)(?:[?#].*)?$/i;
const AUDIO_EXT = /\.(mp3|wav|ogg|m4a|aac|flac)(?:[?#].*)?$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|m3u8|ogg)(?:[?#].*)?$/i;

function tryJson(text: string): unknown | undefined {
  const t = text.trim();
  if (!t) return undefined;
  if (!((t.startsWith('{') && t.endsWith('}')) || (t.startsWith('[') && t.endsWith(']')))) return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}

function tryDialog(value: unknown): unknown[] | undefined {
  const messages = Array.isArray(value) ? value : value && typeof value === 'object' ? (value as { messages?: unknown }).messages : undefined;
  if (!Array.isArray(messages) || !messages.length) return undefined;
  if (messages.every(item => {
    if (!item || typeof item !== 'object') return false;
    const message = item as Record<string, unknown>;
    return typeof message.role === 'string' && ('content' in message || 'tool_calls' in message) && ['system', 'user', 'assistant', 'tool', 'function', 'developer', 'human', 'ai', 'model'].includes(message.role.toLowerCase());
  })) return messages;
  return undefined;
}

function parseUrls(text: string): string[] {
  return Array.from(new Set(text.match(URL_RE) || []));
}

function isMarkdown(text: string) {
  // 只检查块级结构；CSV 字段中的链接、粗体和行内代码不应改变表格类型。
  return /(?:^|\n) {0,3}(?:#{1,6}[ \t]+|(?:[-*+]|\d+[.)])[ \t]+|>[ \t]?|`{3,}|~{3,})/.test(text)
    || /(?:^|\n) {0,3}(?:\|?[ \t]*:?-{3,}:?[ \t]*\|(?:[ \t]*:?-{3,}:?[ \t]*\|?)+|(?:={3,}|-{3,}|\*{3,}|_{3,})[ \t]*)(?:\r?\n|$)/.test(text);
}

function isMermaid(text: string) {
  return /^(graph|flowchart|sequenceDiagram|classDiagram|erDiagram|stateDiagram|gantt|pie|mindmap|timeline|journey|gitGraph|quadrantChart|xychart)/m.test(text.trim());
}

function looksLikeHtml(text: string) {
  const head = text.trim().slice(0, 200).toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html') || (head.startsWith('<head') && text.includes('<body'));
}

function csvShape(text: string): { widths: number[]; outsideQuotes: string } | null {
  const widths: number[] = [];
  let width = 1;
  let active = false;
  let fieldStart = true;
  let quoted = false;
  let afterQuote = false;
  let outsideQuotes = '';
  const endRow = () => {
    if (active) widths.push(width);
    width = 1;
    active = false;
    fieldStart = true;
    afterQuote = false;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      // 保留行界，屏蔽字段中的 Markdown；引号内逗号和换行不分列/分行。
      outsideQuotes += c === '\n' ? '\n' : ' ';
      if (c === '"') {
        if (text[i + 1] === '"') { i++; outsideQuotes += ' '; }
        else { quoted = false; afterQuote = true; }
      }
      continue;
    }
    if (c === '\r' || c === '\n') {
      outsideQuotes += '\n';
      if (c === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else if (c === ',') {
      outsideQuotes += c;
      width++;
      active = true;
      fieldStart = true;
      afterQuote = false;
    } else if (c === '"') {
      if (!fieldStart || afterQuote) return null;
      quoted = true;
      active = true;
      fieldStart = false;
      outsideQuotes += ' ';
    } else {
      if (afterQuote && !/[ \t]/.test(c)) return null;
      outsideQuotes += c;
      if (/\S/.test(c)) { active = true; fieldStart = false; }
    }
  }
  if (quoted) return null;
  endRow();
  return { widths, outsideQuotes };
}

function tryTable(text: string): { delimiter: '\t' | ',' } | undefined {
  const rectangular = (widths: number[]) => widths.length >= 2 && widths[0] >= 2 && widths.every(width => width === widths[0]);
  const csv = text.includes(',') ? csvShape(text) : null;
  const lines = text.split(/\r?\n/).filter(line => line.trim().length || line.includes('\t'));
  const tabWidths = lines.map(line => line.split('\t').length);
  // TSV 保持逐行拆分；CSV 中被引号包裹的制表符不触发 TSV。
  if (rectangular(tabWidths) && (!csv || csv.outsideQuotes.includes('\t')) && !isMarkdown(csv?.outsideQuotes ?? text)) return { delimiter: '\t' };
  if (csv && rectangular(csv.widths) && !isMarkdown(csv.outsideQuotes)) return { delimiter: ',' };
  return undefined;
}

export function formatJson(text: string, indent = 2, sort = false): string {
  const value = JSON.parse(text);
  const normalize = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(normalize);
    if (!input || typeof input !== 'object') return input;
    const entries = Object.entries(input as Record<string, unknown>).map(([k, v]) => [k, normalize(v)] as const);
    if (sort) entries.sort(([a], [b]) => a.localeCompare(b));
    return Object.fromEntries(entries);
  };
  return JSON.stringify(normalize(value), null, indent);
}

export function minifyJson(text: string): string {
  return JSON.stringify(JSON.parse(text));
}

export function parseXmlDocument(xml: string): { doc: Document; injectedPrefixes: string[] } | null {
  const raw = xml.trim();
  if (!raw.startsWith('<') || !raw.endsWith('>') || looksLikeHtml(raw)) return null;
  try {
    const used = new Set(Array.from(raw.matchAll(/<\/?([A-Za-z_][\w.-]*):[A-Za-z_][\w.-]*/g), m => m[1]));
    const declared = new Set(Array.from(raw.matchAll(/\sxmlns:([A-Za-z_][\w.-]*)\s*=/g), m => m[1]));
    const prefixes = [...used].filter(prefix => !declared.has(prefix));
    const patched = prefixes.length ? raw.replace(/^(\s*(?:<\?xml[\s\S]*?\?>\s*)?)<([A-Za-z_][\w.:-]*)(?=[\s/>])/, (_all, before, tag) => `${before}<${tag}${prefixes.map(prefix => ` xmlns:${prefix}="urn:sheetmate:${prefix}"`).join('')}`) : raw;
    const doc = new DOMParser().parseFromString(patched, 'application/xml');
    return doc.querySelector('parsererror') ? null : { doc, injectedPrefixes: prefixes };
  } catch { return null; }
}

export function formatXml(xml: string): string {
  const raw = xml.trim();
  const parsed = parseXmlDocument(xml);
  if (!parsed) throw new Error('XML 解析失败');
  const { doc, injectedPrefixes } = parsed;
  const injectedAttrs = new Set(injectedPrefixes.map((prefix) => `xmlns:${prefix}`));
  const out: string[] = [];
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const walk = (n: Node, depth: number) => {
    const pad = '  '.repeat(depth);
    if (n.nodeType === Node.DOCUMENT_TYPE_NODE) {
      const dt = n as DocumentType;
      const pub = dt.publicId ? ` PUBLIC \"${dt.publicId}\"` : dt.systemId ? ' SYSTEM' : '';
      const sys = dt.systemId ? ` \"${dt.systemId}\"` : '';
      out.push(`${pad}<!DOCTYPE ${dt.name}${pub}${sys}>`);
    } else if (n.nodeType === Node.ELEMENT_NODE) {
      const el = n as Element;
      const attrs = Array.from(el.attributes)
        .filter((a) => !injectedAttrs.has(a.name))
        .map((a) => ` ${a.name}="${esc(a.value).replace(/"/g, '&quot;')}"`)
        .join('');
      const kids = Array.from(el.childNodes).filter((c) => !(c.nodeType === Node.TEXT_NODE && !c.nodeValue?.trim()));
      if (!kids.length) out.push(`${pad}<${el.tagName}${attrs}/>`);
      else if (kids.length === 1 && kids[0].nodeType === Node.TEXT_NODE) out.push(`${pad}<${el.tagName}${attrs}>${esc(kids[0].nodeValue!.trim())}</${el.tagName}>`);
      else {
        out.push(`${pad}<${el.tagName}${attrs}>`);
        kids.forEach((k) => walk(k, depth + 1));
        out.push(`${pad}</${el.tagName}>`);
      }
    } else if (n.nodeType === Node.TEXT_NODE) {
      const t = n.nodeValue?.trim();
      if (t) out.push(pad + esc(t));
    } else if (n.nodeType === Node.COMMENT_NODE) {
      out.push(`${pad}<!--${n.nodeValue || ''}-->`);
    } else if (n.nodeType === Node.CDATA_SECTION_NODE) {
      out.push(`${pad}<![CDATA[${n.nodeValue || ''}]]>`);
    } else if (n.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
      const pi = n as ProcessingInstruction;
      out.push(`${pad}<?${pi.target} ${pi.data}?>`);
    }
  };
  const decl = raw.match(/^<\?xml[^?]*\?>/);
  if (decl) out.push(decl[0]);
  Array.from(doc.childNodes).forEach((c) => walk(c, 0));
  return out.join('\n');
}

export function resolveContent(text: string, forcedType: ContentType | null, autoUnescape = true): Resolved {
  const source = text || '';
  const notes: string[] = [];

  const force = (type: ContentType): Resolved => {
    const trimmed = source.trim();
    switch (type) {
      case 'empty':
        return { type, body: '', notes };
      case 'json':
      case 'dialog': {
        let inner = trimmed;
        const fence = inner.match(/^```(?:json)?\s*\n([\s\S]*?)\n?```$/i);
        if (fence) inner = fence[1];
        try {
          let value: unknown = JSON.parse(inner);
          if (typeof value === 'string') {
            try {
              value = JSON.parse(value);
              notes.push('JSON 字符串已解析');
            } catch {
              /* 保留字符串值 */
            }
          }
          if (type === 'dialog') {
            const dialog = tryDialog(value);
            if (dialog) return { type: 'dialog', body: inner, value: dialog, notes };
            notes.push('不是对话格式，按 JSON 显示');
          }
          return { type: 'json', body: inner, value, notes };
        } catch (err) {
          notes.push(`JSON 解析失败：${(err as Error).message}`);
          return { type: 'text', body: source, notes };
        }
      }
      case 'images':
      case 'audio':
      case 'video':
      case 'url': {
        let urls = trimmed.split(/\s+/).filter(Boolean);
        if (!urls.length) {
          try {
            const parsed: unknown = JSON.parse(trimmed);
            if (Array.isArray(parsed)) urls = parsed.filter((x): x is string => typeof x === 'string');
          } catch {
            /* 忽略 */
          }
        }
        if (!urls.length) urls = trimmed.match(/https?:\/\/[^\s"'<>)\]]+/g) || [];
        if (urls.length) return { type, body: trimmed, urls, notes };
        notes.push('未找到链接');
        return { type: 'text', body: source, notes };
      }
      case 'table':
        return { type: 'table', body: source, delimiter: source.includes('\t') ? '\t' : ',', notes };
      case 'markdown': {
        let body = source;
        if (looksEscaped(body)) {
          body = unescapeText(body);
          notes.push('已自动反转义');
        }
        return { type: 'markdown', body, notes };
      }
      default:
        return { type, body: source, notes } as Resolved;
    }
  };

  if (forcedType) return force(forcedType);

  const trimmed = source.trim();
  if (!trimmed) return { type: 'empty', body: '', notes };

  const isUrl = (s: string) => /^https?:\/\/[^\s"'<>]+$/.test(s);
  const kindOfUrl = (url: string): 'image' | 'audio' | 'video' | null => {
    if (IMAGE_EXT.test(url)) return 'image';
    if (AUDIO_EXT.test(url)) return 'audio';
    if (VIDEO_EXT.test(url)) return 'video';
    return null;
  };

  const lines = trimmed.split(/\s*\n\s*/);
  if (lines.length && lines.every((line) => line && isUrl(line))) {
    const kinds = lines.map(kindOfUrl);
    if (lines.length === 1) {
      const kind = kinds[0];
      if (kind === 'audio') return { type: 'audio', body: trimmed, urls: lines, notes };
      if (kind === 'video') return { type: 'video', body: trimmed, urls: lines, notes };
      if (kind === 'image') return { type: 'images', body: trimmed, urls: lines, notes };
      return { type: 'url', body: trimmed, urls: lines, notes };
    }
    if (kinds.every((k) => k === 'image')) return { type: 'images', body: trimmed, urls: lines, notes };
    if (kinds.every((k) => k === 'audio')) return { type: 'audio', body: trimmed, urls: lines, notes };
    if (kinds.every((k) => k === 'video')) return { type: 'video', body: trimmed, urls: lines, notes };
  }

  const fence = trimmed.match(/^```(json|xml|mermaid|html)?\s*\n([\s\S]*?)\n?```$/i);
  if (fence) {
    const lang = (fence[1] || '').toLowerCase();
    const inner = fence[2];
    if (lang === 'json') {
      try {
        const value: unknown = JSON.parse(inner);
        notes.push('已去除 ```json 包裹');
        const dialog = tryDialog(value);
        if (dialog) return { type: 'dialog', body: inner, value: dialog, notes };
        return { type: 'json', body: inner, value, notes };
      } catch {
        /* 落到常规识别 */
      }
    } else if (lang === 'mermaid') {
      return { type: 'mermaid', body: inner, notes };
    } else if (lang === 'xml' && parseXmlDocument(inner)) {
      return { type: 'xml', body: inner, notes };
    }
  }

  const first = trimmed[0];
  if (first === '{' || first === '[' || first === '"') {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === 'string') {
        notes.push('JSON 字符串已解析');
        const inner = resolveContent(parsed, null, autoUnescape);
        return { ...inner, notes: [...notes, ...(inner.notes || [])] };
      }
      const dialog = tryDialog(parsed);
      if (dialog) return { type: 'dialog', body: trimmed, value: dialog, notes };
      return { type: 'json', body: trimmed, value: parsed, notes };
    } catch {
      /* 不是 JSON，继续后续识别 */
    }
  }

  if (looksLikeHtml(trimmed)) return { type: 'html', body: trimmed, notes };
  if (parseXmlDocument(trimmed)) return { type: 'xml', body: trimmed, notes };
  if (isMermaid(trimmed)) return { type: 'mermaid', body: trimmed, notes };

  let body = trimmed;
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length > 1) {
    body = trimmed.slice(1, -1);
    notes.push('已去除外层引号');
  }
  if (autoUnescape && looksEscaped(body)) {
    body = unescapeText(body);
    notes.push('已自动反转义');
    const redetect = resolveContent(body, null, false);
    if (redetect.type !== 'markdown') return { ...redetect, notes: [...notes, ...(redetect.notes || [])] };
  }

  const table = tryTable(body);
  if (table) return { type: 'table', body, delimiter: table.delimiter, notes };
  return { type: 'markdown', body, notes };
}
