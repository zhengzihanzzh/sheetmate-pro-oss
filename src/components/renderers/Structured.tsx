// 树形 / XML / 对话渲染组件
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { MarkdownView } from './Basic';
import { copyText } from '../../lib/store';
import { highlightCode } from '../../lib/markdown';
import { formatXml, parseXmlDocument } from '../../lib/detect';

interface JsonCtxValue {
  version: number;
  expandAll: boolean;
  markdownStrings: boolean;
}
const JsonCtx = createContext<JsonCtxValue>({ version: 0, expandAll: false, markdownStrings: false });

function childPath(parent: string, key: string | number): string {
  if (typeof key === 'number') return `${parent}[${key}]`;
  if (/^[A-Za-z_$][\w$]*$/.test(key)) return parent ? `${parent}.${key}` : key;
  return `${parent}[${JSON.stringify(key)}]`;
}

function tryNested(text: string): unknown | undefined {
  const t = text.trim();
  if (t.length < 2 || !((t[0] === '{' && t.endsWith('}')) || (t[0] === '[' && t.endsWith(']')))) return undefined;
  try {
    const v = JSON.parse(t);
    return v && typeof v === 'object' ? v : undefined;
  } catch {
    return undefined;
  }
}

function KeyLabel({ k, path }: { k: string | number | null; path: string }) {
  if (k === null) return null;
  return (
    <>
      <span
        className="j-key"
        title={`点击复制路径：${path}`}
        onClick={() => void copyText(path, `已复制路径 ${path}`)}
      >
        {typeof k === 'number' ? k : JSON.stringify(k)}
      </span>
      <span className="j-punc">: </span>
    </>
  );
}

function StringValue({ v, path, depth, comma, last }: {
  v: string;
  path: string;
  depth: number;
  comma: React.ReactNode;
  last: boolean;
}) {
  const ctx = useContext(JsonCtx);
  const nested = useMemo(() => tryNested(v), [v]);
  const [open, setOpen] = useState(true);
  if (nested !== undefined) {
    return (
      <span className="j-nested">
        <span className="j-badge" data-sm-ignore onClick={() => setOpen((o) => !o)}>
          {open ? '▾' : '▸'} JSON 字符串
        </span>
        {open ? (
          <JsonNode k={null} v={nested} path={path} depth={depth + 1} last={last} />
        ) : (
          <>
            <span className="j-str">{JSON.stringify(v).slice(0, 80)}…</span>
            {comma}
          </>
        )}
      </span>
    );
  }
  if (ctx.markdownStrings && (v.includes('\n') || v.length > 80)) {
    return (
      <>
        <div className="j-md">
          <MarkdownView text={v} />
        </div>
        {comma}
      </>
    );
  }
  return (
    <>
      <span className="j-str">"{v}"</span>
      {comma}
    </>
  );
}

function JsonNode({ k, v, path, depth, last = true }: {
  k: string | number | null;
  v: unknown;
  path: string;
  depth: number;
  last?: boolean;
}) {
  const ctx = useContext(JsonCtx);
  const isObject = v !== null && typeof v === 'object';
  const [open, setOpen] = useState(depth < 4);
  useEffect(() => {
    if (ctx.version) setOpen(ctx.expandAll ? true : depth < 1);
  }, [ctx.version]);
  const comma = last ? null : <span className="j-punc">,</span>;

  if (!isObject) {
    if (typeof v === 'string') {
      return (
        <div className="j-line">
          <KeyLabel k={k} path={path} />
          <StringValue v={v} path={path} depth={depth} comma={comma} last={last} />
        </div>
      );
    }
    let primitive: React.ReactNode;
    if (typeof v === 'number') primitive = <span className="j-num">{String(v)}</span>;
    else if (typeof v === 'boolean') primitive = <span className="j-bool">{String(v)}</span>;
    else primitive = <span className="j-null">null</span>;
    return (
      <div className="j-line">
        <KeyLabel k={k} path={path} />
        {primitive}
        {comma}
      </div>
    );
  }

  const isArray = Array.isArray(v);
  const entries: Array<[string | number, unknown]> = isArray
    ? (v as unknown[]).map((item, index) => [index, item])
    : Object.entries(v as Record<string, unknown>);
  const [openBracket, closeBracket] = isArray ? ['[', ']'] : ['{', '}'];

  if (!entries.length) {
    return (
      <div className="j-line">
        <KeyLabel k={k} path={path} />
        <span className="j-punc">{openBracket}{closeBracket}</span>
        {comma}
      </div>
    );
  }

  return (
    <div className="j-block">
      <div className="j-line">
        <span className="j-toggle" data-sm-ignore onClick={() => setOpen((o) => !o)}>{open ? '▾' : '▸'}</span>
        <KeyLabel k={k} path={path} />
        <span className="j-punc">{openBracket}</span>
        {!open && (
          <>
            <span className="j-more" data-sm-ignore onClick={() => setOpen(true)}>
              {isArray ? `${entries.length} 项` : `${entries.length} 个字段`}
            </span>
            <span className="j-punc">{closeBracket}</span>
            {comma}
          </>
        )}
      </div>
      {open && (
        <>
          <div className="j-children">
            {entries.map(([key, value], index) => (
              <JsonNode
                key={String(key)}
                k={key}
                v={value}
                path={childPath(path, key)}
                depth={depth + 1}
                last={index === entries.length - 1}
              />
            ))}
          </div>
          <div className="j-line">
            <span className="j-punc">{closeBracket}</span>
            {comma}
          </div>
        </>
      )}
    </div>
  );
}

export interface JsonViewProps {
  value: unknown;
  markdownStrings: boolean;
  onToggleMarkdown: () => void;
  onFormat?: (indent: number, sort: boolean) => void;
  onMinify?: () => void;
}

export function JsonView({ value, markdownStrings, onToggleMarkdown, onFormat, onMinify }: JsonViewProps) {
  const [ctl, setCtl] = useState({ version: 0, expandAll: false });
  const [view, setView] = useState<'tree' | 'single' | 'pretty'>('tree');
  const single = useMemo(() => JSON.stringify(value), [value]);
  const pretty = useMemo(() => JSON.stringify(value, null, 2), [value]);
  const shown = view === 'single' ? single : pretty;
  return (
    <div className="json-view">
      <div className="mini-bar" data-sm-ignore>
        <span className="seg" title="只切换预览方式，不修改本地草稿">
          <button className={view === 'tree' ? 'on' : ''} onClick={() => setView('tree')}>树形</button>
          <button className={view === 'single' ? 'on' : ''} onClick={() => setView('single')}>单行</button>
          <button className={view === 'pretty' ? 'on' : ''} onClick={() => setView('pretty')}>Pretty Print</button>
        </span>
        {view === 'tree' && (
          <button onClick={() => setCtl((h) => ({ version: h.version + 1, expandAll: true }))}>全部展开</button>
        )}
        {view === 'tree' && (
          <button onClick={() => setCtl((h) => ({ version: h.version + 1, expandAll: false }))}>全部折叠</button>
        )}
        {onFormat && (
          <button onClick={() => onFormat(2, false)} title="将 Pretty Print 结果写入本地编辑草稿">格式化原文</button>
        )}
        {onFormat && (
          <button onClick={() => onFormat(2, true)} title="格式化、按 key 排序并写入本地编辑草稿">格式化原文+排序</button>
        )}
        {onMinify && (
          <button onClick={onMinify} title="压缩为一行并写入本地编辑草稿">压缩原文</button>
        )}
        {view === 'tree' && (
          <label className="chk">
            <input type="checkbox" checked={markdownStrings} onChange={onToggleMarkdown} /> 字符串按 Markdown 渲染
          </label>
        )}
      </div>
      {view === 'tree' ? (
        <JsonCtx.Provider value={{ ...ctl, markdownStrings }}>
          <div className="json-tree">
            <JsonNode k={null} v={value} path="" depth={0} />
          </div>
        </JsonCtx.Provider>
      ) : (
        <pre className={`pretty-print ${view === 'single' ? 'single-line' : ''}`}>
          <code className="hljs" dangerouslySetInnerHTML={{ __html: highlightCode(shown, 'json') }} />
        </pre>
      )}
    </div>
  );
}

function XmlNode({ node, depth }: { node: Node; depth: number }) {
  const [open, setOpen] = useState(depth < 6);
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.nodeValue || '';
    return text.trim() ? <div className="x-text">{text.trim()}</div> : null;
  }
  if (node.nodeType === Node.CDATA_SECTION_NODE) {
    return <div className="x-cdata">{`<![CDATA[${node.nodeValue}]]>`}</div>;
  }
  if (node.nodeType === Node.COMMENT_NODE) {
    return <div className="x-comment">{`<!--${node.nodeValue}-->`}</div>;
  }
  if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
    const pi = node as ProcessingInstruction;
    return <div className="x-comment">{`<?${pi.target} ${pi.data}?>`}</div>;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  const kids = Array.from(el.childNodes).filter((child) => !(child.nodeType === Node.TEXT_NODE && !child.nodeValue?.trim()));
  const attrs = Array.from(el.attributes).map((attr) => (
    <span key={attr.name}>
      {' '}
      <span className="x-attr">{attr.name}</span>
      <span className="x-punc">=</span>
      <span className="x-val">"{attr.value}"</span>
    </span>
  ));
  const tag = (
    <>
      <span className="x-punc">&lt;</span>
      <span className="x-tag">{el.tagName}</span>
      {attrs}
    </>
  );
  if (!kids.length) {
    return (
      <div className="x-line">
        {tag}
        <span className="x-punc">/&gt;</span>
      </div>
    );
  }
  if (kids.length === 1 && kids[0].nodeType === Node.TEXT_NODE) {
    return (
      <div className="x-line">
        {tag}
        <span className="x-punc">&gt;</span>
        <span className="x-text-inline">{kids[0].nodeValue?.trim()}</span>
        <span className="x-punc">&lt;/</span>
        <span className="x-tag">{el.tagName}</span>
        <span className="x-punc">&gt;</span>
      </div>
    );
  }
  return (
    <div className="x-block">
      <div className="x-line">
        <span className="j-toggle" data-sm-ignore onClick={() => setOpen((o) => !o)}>{open ? '▾' : '▸'}</span>
        {tag}
        <span className="x-punc">&gt;</span>
        {!open && (
          <span className="j-more" data-sm-ignore onClick={() => setOpen(true)}>
            {kids.length} 个子节点
          </span>
        )}
      </div>
      {open && (
        <div className="j-children">
          {kids.map((child, index) => <XmlNode key={index} node={child} depth={depth + 1} />)}
        </div>
      )}
      <div className="x-line">
        <span className="x-punc">&lt;/</span>
        <span className="x-tag">{el.tagName}</span>
        <span className="x-punc">&gt;</span>
      </div>
    </div>
  );
}

export function XmlView({ text, onFormat }: { text: string; onFormat?: () => void }) {
  const [view, setView] = useState<'tree' | 'single' | 'pretty'>('tree');
  const parsed = useMemo(() => {
    const result = parseXmlDocument(text);
    if (!result) return { err: 'XML 解析失败' };
    result.injectedPrefixes.forEach((prefix) => result.doc.documentElement?.removeAttribute(`xmlns:${prefix}`));
    try {
      const pretty = formatXml(text);
      return { doc: result.doc, pretty, single: pretty.replace(/>\s+</g, '><').trim() };
    } catch (error) {
      return { err: (error as Error).message };
    }
  }, [text]);
  if (parsed.err) {
    return (
      <div>
        <div className="render-error" data-sm-ignore>{parsed.err}</div>
        <pre className="plain-text">{text}</pre>
      </div>
    );
  }
  const shown = view === 'single' ? parsed.single! : parsed.pretty!;
  return (
    <div className="xml-view">
      <div className="mini-bar" data-sm-ignore>
        <span className="seg" title="只切换预览方式，不修改本地草稿">
          <button className={view === 'tree' ? 'on' : ''} onClick={() => setView('tree')}>树形</button>
          <button className={view === 'single' ? 'on' : ''} onClick={() => setView('single')}>单行</button>
          <button className={view === 'pretty' ? 'on' : ''} onClick={() => setView('pretty')}>Pretty Print</button>
        </span>
        {onFormat && (
          <button onClick={onFormat} title="将 Pretty Print 结果写入本地编辑草稿">格式化原文</button>
        )}
      </div>
      {view === 'tree' ? (
        <div className="json-tree">
          {Array.from(parsed.doc!.childNodes).map((n, i) => <XmlNode key={i} node={n} depth={0} />)}
        </div>
      ) : (
        <pre className={`pretty-print ${view === 'single' ? 'single-line' : ''}`}>
          <code className="hljs" dangerouslySetInnerHTML={{ __html: highlightCode(shown, 'xml') }} />
        </pre>
      )}
    </div>
  );
}

export { DialogView } from './Dialog';
