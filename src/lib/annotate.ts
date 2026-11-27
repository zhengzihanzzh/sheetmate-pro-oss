import type { Annotation, PaneState } from './types';
import { PALETTE } from './types';

export function annName(a: Annotation): string {
  if (a.kind === 'note') return 'sm-note';
  return `sm-local-${a.color || 'yellow'}`;
}

export function annCmClass(a: Annotation): string {
  if (a.kind === 'note') return 'cm-sm-note';
  return `cm-sm-local-${a.color || 'yellow'}`;
}

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** HTML copy of the current text with extension-local colour annotations. */
export function coloredHtml(p: PaneState): string {
  const text = p.text;
  const marks = p.annotations
    .filter((a) => a.kind === 'color')
    .map((a) => ({ s: a.start, e: a.end, c: PALETTE[a.color || 'yellow'].fg }));
  const colorAt: (string | null)[] = new Array(text.length).fill(null);
  for (const m of marks) for (let i = Math.max(0, m.s); i < Math.min(text.length, m.e); i++) colorAt[i] = m.c;
  let html = '';
  let i = 0;
  while (i < text.length) {
    const c = colorAt[i];
    let j = i;
    while (j < text.length && colorAt[j] === c) j++;
    const seg = esc(text.slice(i, j)).replace(/\n/g, '<br>');
    html += c ? `<span style="color:${c}">${seg}</span>` : seg;
    i = j;
  }
  return `<div style="white-space:pre-wrap">${html}</div>`;
}

/** Re-locate annotations after the text changed wholesale (format / unescape), by quote matching. */
export function relocate(anns: Annotation[], oldText: string, newText: string): Annotation[] {
  const out: Annotation[] = [];
  for (const a of anns) {
    const quote = oldText.slice(a.start, a.end);
    if (!quote) continue;
    let k = 0;
    let i = oldText.indexOf(quote);
    while (i >= 0 && i < a.start) {
      k++;
      i = oldText.indexOf(quote, i + 1);
    }
    let j = newText.indexOf(quote);
    let c = 0;
    while (j >= 0 && c < k) {
      j = newText.indexOf(quote, j + 1);
      c++;
    }
    if (j < 0) j = newText.indexOf(quote);
    if (j >= 0) out.push({ ...a, start: j, end: j + quote.length });
  }
  return out;
}

export function textStats(s: string) {
  const lines = s ? s.split('\n').length : 0;
  const words = (s.match(/[A-Za-z0-9_]+|[一-鿿]/g) || []).length;
  const cjk = (s.match(/[一-鿿]/g) || []).length;
  const tokens = Math.round(cjk * 0.7 + (s.length - cjk) / 4);
  return { lines, words, tokens };
}
