import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { renderMarkdown } from '../../lib/markdown';
import { renderMermaid } from '../../lib/mermaid';
import FrameViewport from './FrameViewport';

/** HTML rendered inside the sandboxed extension page so that scripts are isolated. */
export function HtmlFrame({ html, fill }: { html: string; fill?: boolean }) {
  const [device, setDevice] = useState<'web' | 'iphone'>('web');
  const ref = useRef<HTMLIFrameElement>(null);
  const [seq, setSeq] = useState(0);
  useEffect(() => setSeq((s) => s + 1), [html, device]);
  const src = typeof chrome !== 'undefined' && chrome.runtime?.getURL ? chrome.runtime.getURL('sandbox.html') : 'sandbox.html';

  const openTab = () => {
    const w = window.open(src, '_blank');
    if (!w) return;
    const onMsg = (e: MessageEvent) => {
      if (e.source === w && e.data?.type === 'sm:sandbox-ready') {
        w.postMessage({ type: 'sm:html', html }, '*');
        window.removeEventListener('message', onMsg);
      }
    };
    window.addEventListener('message', onMsg);
    setTimeout(() => window.removeEventListener('message', onMsg), 10000);
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = 'preview.html';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <FrameViewport className={`html-frame ${fill ? 'fill' : ''}`} device={device} resetKey={html} toolbar={<>
        <span className="seg">
          <button className={device === 'web' ? 'on' : ''} onClick={() => setDevice('web')}>Web</button>
          <button className={device === 'iphone' ? 'on' : ''} onClick={() => setDevice('iphone')}>iPhone</button>
        </span>
        <button onClick={download}>下载 HTML</button>
        <button onClick={openTab}>新标签打开</button>
      </>}>
        <iframe
          key={seq}
          ref={ref}
          src={src}
          sandbox="allow-scripts allow-popups allow-forms allow-modals"
          onLoad={() => ref.current?.contentWindow?.postMessage({ type: 'sm:html', html }, '*')}
          title="HTML 预览"
        />
    </FrameViewport>
  );
}

export function MermaidView({ code }: { code: string }) {
  const [svg, setSvg] = useState('');
  const [err, setErr] = useState('');
  const [scale, setScale] = useState(1);
  useEffect(() => {
    let alive = true;
    setErr('');
    renderMermaid(code)
      .then((s) => alive && setSvg(s))
      .catch((e) => alive && (setErr(String(e?.message || e)), setSvg('')));
    return () => {
      alive = false;
    };
  }, [code]);
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    a.download = 'diagram.svg';
    a.click();
  };
  if (err)
    return (
      <div className="render-error">
        <div>Mermaid 渲染失败：{err}</div>
        <pre>{code}</pre>
      </div>
    );
  return (
    <div className="mermaid-view">
      <div className="mini-bar" data-sm-ignore>
        <button onClick={() => setScale((s) => Math.max(0.2, +(s - 0.2).toFixed(1)))}>−</button>
        <span>{Math.round(scale * 100)}%</span>
        <button onClick={() => setScale((s) => Math.min(5, +(s + 0.2).toFixed(1)))}>＋</button>
        <button onClick={() => setScale(1)}>重置</button>
        <button onClick={download} disabled={!svg}>下载 SVG</button>
      </div>
      <div className="mermaid-canvas" style={{ zoom: scale }} dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}

function enhance(root: HTMLElement) {
  // mermaid fences
  root.querySelectorAll<HTMLElement>('.sm-mermaid:not([data-done])').forEach((el) => {
    el.setAttribute('data-done', '1');
    const code = el.getAttribute('data-code') || '';
    renderMermaid(code)
      .then((svg) => {
        el.innerHTML = svg;
      })
      .catch((e) => {
        const err = document.createElement('div');
        err.className = 'render-error';
        err.setAttribute('data-sm-ignore', '');
        err.textContent = 'Mermaid 渲染失败：' + (e?.message || e);
        el.prepend(err);
      });
  });
  // html fences: add a preview toggle
  root.querySelectorAll<HTMLElement>('pre[data-lang="html"]:not([data-done])').forEach((pre) => {
    pre.setAttribute('data-done', '1');
    const bar = document.createElement('div');
    bar.className = 'code-bar';
    bar.setAttribute('data-sm-ignore', '');
    const btn = document.createElement('button');
    btn.textContent = '预览 HTML';
    btn.className = 'code-bar-btn';
    bar.appendChild(btn);
    pre.parentNode?.insertBefore(bar, pre);
    let frame: HTMLIFrameElement | null = null;
    btn.onclick = () => {
      if (frame) {
        frame.remove();
        frame = null;
        btn.textContent = '预览 HTML';
        return;
      }
      const html = pre.textContent || '';
      frame = document.createElement('iframe');
      frame.className = 'inline-html-frame';
      frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-forms allow-modals');
      frame.setAttribute('data-sm-ignore', '');
      frame.src = chrome.runtime.getURL('sandbox.html');
      frame.onload = () => frame?.contentWindow?.postMessage({ type: 'sm:html', html }, '*');
      pre.parentNode?.insertBefore(frame, pre.nextSibling);
      btn.textContent = '收起预览';
    };
  });
  // code copy buttons
  root.querySelectorAll<HTMLElement>('pre.hljs:not([data-copy])').forEach((pre) => {
    pre.setAttribute('data-copy', '1');
    const b = document.createElement('button');
    b.className = 'copy-code';
    b.textContent = '复制';
    b.setAttribute('data-sm-ignore', '');
    b.onclick = () => {
      navigator.clipboard.writeText(pre.querySelector('code')?.textContent || pre.textContent || '');
      b.textContent = '已复制';
      setTimeout(() => (b.textContent = '复制'), 1200);
    };
    pre.appendChild(b);
  });
}

export const MarkdownView = memo(function MarkdownView({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    try {
      return renderMarkdown(text);
    } catch (e) {
      return `<pre>${text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))}</pre>`;
    }
  }, [text]);
  useEffect(() => {
    if (ref.current) enhance(ref.current);
  }, [html]);
  return <div className="markdown-body" ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
});

export function TextView({ text }: { text: string }) {
  return <pre className="plain-text">{text}</pre>;
}

function parseDelimited(text: string, delim: string): string[][] {
  if (delim === '\t') return text.split('\n').filter((l) => l.length).map((l) => l.split('\t'));
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function TableView({ text, delimiter }: { text: string; delimiter: string }) {
  const rows = useMemo(() => parseDelimited(text, delimiter).slice(0, 2000), [text, delimiter]);
  if (!rows.length) return null;
  return (
    <div className="table-view">
      <table>
        <thead>
          <tr>{rows[0].map((c, i) => <th key={i}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice(1).map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
