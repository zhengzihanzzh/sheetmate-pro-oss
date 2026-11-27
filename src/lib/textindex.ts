import type { PaneId } from './types.ts';

// ---------- text index helpers (reconstructed) ----------

function countBefore(text: string, needle: string, before: number): number {
  if (!needle) return 0;
  let count = 0;
  let idx = text.indexOf(needle);
  while (idx >= 0 && idx < before) {
    count++;
    idx = text.indexOf(needle, idx + needle.length);
  }
  return count;
}

function nthIndexOf(text: string, needle: string, n: number): number {
  if (!needle || n < 0) return -1;
  let idx = -1;
  for (let i = 0; i <= n; i++) {
    idx = text.indexOf(needle, idx + 1);
    if (idx < 0) return -1;
  }
  return idx;
}

function fuzzyFind(text: string, needle: string, hint: number): [number, number] | null {
  if (!needle) return null;
  const direct = text.indexOf(needle, Math.max(0, hint - needle.length));
  if (direct >= 0) return [direct, direct + needle.length];
  const fallback = text.indexOf(needle);
  if (fallback >= 0) return [fallback, fallback + needle.length];
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
  const flat = norm(text);
  const target = norm(needle);
  const at = flat.indexOf(target);
  if (at >= 0) return [at, Math.min(text.length, at + target.length)];
  return null;
}

/** Map a rendered-text range to the raw text. */
export function renderedToRaw(rendered: string, raw: string, rs: number, re: number): [number, number] | null {
  const sel = rendered.slice(rs, re);
  if (!sel.trim()) return null;
  const tryNeedle = (needle: string, shift: number): [number, number] | null => {
    if (!needle) return null;
    const k = countBefore(rendered, needle, rs + shift + 1);
    let i = nthIndexOf(raw, needle, Math.max(0, k - 1));
    if (i < 0) i = raw.indexOf(needle);
    return i >= 0 ? [i, i + needle.length] : null;
  };
  const exact = tryNeedle(sel, 0);
  if (exact) return exact;
  const lead = sel.length - sel.trimStart().length;
  const trimmed = tryNeedle(sel.trim(), lead);
  if (trimmed) return trimmed;
  const ratio = rendered.length ? rs / rendered.length : 0;
  return fuzzyFind(raw, sel.trim(), Math.round(ratio * raw.length));
}

/** Map a raw-text range to the rendered text. */
export function rawToRendered(rendered: string, raw: string, s: number, e: number): [number, number] | null {
  const quote = raw.slice(s, e);
  if (!quote.trim()) return null;
  const k = countBefore(raw, quote, s);
  let i = nthIndexOf(rendered, quote, k);
  if (i < 0) i = rendered.indexOf(quote);
  if (i >= 0) return [i, i + quote.length];
  const ratio = raw.length ? s / raw.length : 0;
  return fuzzyFind(rendered, quote.trim(), Math.round(ratio * rendered.length));
}

// ---------- CSS Custom Highlight registry ----------

type Groups = Map<string, Range[]>;
const registry = new Map<string, Groups>();
const usedNames = new Set<string>();
let flushQueued = false;

const PRIORITY: Record<string, number> = { 'sm-s': 10, 'sm-sc': 20, 'sm-flash': 30, 'sm-note': 5 };

function flush() {
  flushQueued = false;
  const hl = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
  const HighlightCtor = (window as unknown as { Highlight?: new (...r: Range[]) => { priority: number } }).Highlight;
  if (!hl || !HighlightCtor) return;
  const merged = new Map<string, Range[]>();
  registry.forEach((groups) => groups.forEach((ranges, name) => {
    if (!merged.has(name)) merged.set(name, []);
    merged.get(name)!.push(...ranges);
  }));
  usedNames.forEach((name) => {
    if (!merged.has(name)) hl.delete(name);
  });
  merged.forEach((ranges, name) => {
    const h = new HighlightCtor(...ranges);
    h.priority = PRIORITY[name] ?? 1;
    hl.set(name, h);
    usedNames.add(name);
  });
}

export function setPaneHighlights(key: PaneId | string, groups: Groups) {
  registry.set(key, groups);
  if (!flushQueued) {
    flushQueued = true;
    queueMicrotask(flush);
  }
}

export function clearPaneHighlights(key: PaneId | string) {
  if (!registry.has(key)) return;
  registry.delete(key);
  if (!flushQueued) {
    flushQueued = true;
    queueMicrotask(flush);
  }
}

export interface FindOptions {
  caseSensitive: boolean;
  regex: boolean;
}

/** Return every [start, end) match of query inside text. */
export function findAll(text: string, query: string, opts: FindOptions): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (!query) return out;
  const { caseSensitive, regex } = opts;
  if (regex) {
    try {
      const re = new RegExp(query, caseSensitive ? 'g' : 'gi');
      for (const m of text.matchAll(re)) {
        const start = m.index ?? 0;
        out.push([start, start + m[0].length]);
      }
    } catch {
      return [];
    }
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

export function hashText(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ':' + s.length;
}
