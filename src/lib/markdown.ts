import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js/lib/common';
import texmath from 'markdown-it-texmath';
import katex from 'katex';
import DOMPurify from 'dompurify';

let md: MarkdownIt | null = null;

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function highlightCode(code: string, lang?: string): string {
  if (lang && hljs.getLanguage(lang)) {
    try {
      return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } catch {
      /* fallthrough */
    }
  }
  return escapeHtml(code);
}

function getMd(): MarkdownIt {
  if (md) return md;
  md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    breaks: true,
    highlight(code, lang) {
      const l = (lang || '').trim().toLowerCase();
      const body = highlightCode(code, l);
      return `<pre class="hljs" data-lang="${escapeHtml(l)}"><code>${body}</code></pre>`;
    }
  });
  // mermaid fences become a placeholder div (code is URI-encoded: DOMPurify drops attribute values containing "-->")
  const fence = md.renderer.rules.fence!;
  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const t = tokens[idx];
    if (t.info.trim().toLowerCase() === 'mermaid') {
      return `<div class="sm-mermaid" data-code="${encodeURIComponent(t.content)}"><pre class="hljs"><code>${escapeHtml(t.content)}</code></pre></div>`;
    }
    return fence(tokens, idx, options, env, self);
  };
  md.use(texmath, {
    engine: katex,
    delimiters: ['dollars', 'brackets'],
    katexOptions: { throwOnError: false, strict: false, trust: false, macros: { '\\RR': '\\mathbb{R}' } }
  });
  return md;
}

let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
    if (node.tagName === 'VIDEO' || node.tagName === 'AUDIO') node.setAttribute('controls', '');
  });
}

export function preprocessLatex(s: string): string {
  return s
    .replace(/\\\((.*?)\\\)/g, (m) => m.replace(/\n/g, ' '))
    .replace(/\\\[([\s\S]*?)\\\]/g, (m) => `\n\n${m}\n\n`);
}

export function renderMarkdown(src: string): string {
  hook();
  const html = getMd().render(preprocessLatex(src));
  return DOMPurify.sanitize(html, {
    ADD_TAGS: ['audio', 'video', 'source', 'eq', 'eqn', 'section'],
    ADD_ATTR: ['target', 'controls', 'data-code', 'data-lang', 'start', 'preload'],
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe', 'object', 'embed']
  });
}
