import type { CSSProperties } from 'react';
import { useStore } from '../../lib/store';
import { messageIndex, messageRole, readableText } from '../../lib/appearance';
import { highlightCode } from '../../lib/markdown';
import { MarkdownView } from './Basic';

type RecordValue = Record<string, unknown>;
const asRecord = (v: unknown): RecordValue => v && typeof v === 'object' && !Array.isArray(v) ? v as RecordValue : {};

function JsonContent({ value }: { value: unknown }) {
  let parsed = value;
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value); } catch { return <pre className="plain-text">{value}</pre>; }
  }
  const text = JSON.stringify(parsed, null, 2) ?? '';
  return <pre className="dlg-json"><code className="hljs" dangerouslySetInnerHTML={{ __html: highlightCode(text, 'json') }} /></pre>;
}

function ToolCard({ kind, name, id, children }: { kind: 'call' | 'result'; name?: string; id?: string; children: React.ReactNode }) {
  return <section className={`dlg-tool tool-${kind}`}>
    <div className="dlg-tool-title" data-sm-ignore>
      <span>{kind === 'call' ? 'TOOL CALL' : 'TOOL RESULT'}</span>
      <strong>{kind === 'call' ? '工具调用' : '工具返回'}{name ? ` · ${name}` : ''}</strong>
    </div>
    <div className="dlg-tool-body">{children}</div>
    {id && <div className="dlg-tool-id" data-sm-ignore>call_id: {id}</div>}
  </section>;
}

function ToolCall({ call }: { call: unknown }) {
  const rec = asRecord(call), fn = asRecord(rec.function);
  const name = String(fn.name ?? rec.name ?? rec.type ?? 'function');
  return <ToolCard kind="call" name={name} id={typeof rec.id === 'string' ? rec.id : undefined}>
    <JsonContent value={fn.arguments ?? rec.arguments ?? rec.input ?? {}} />
  </ToolCard>;
}

function DialogPart({ part }: { part: unknown }) {
  if (typeof part === 'string') {
    const think = part.match(/^\s*<think>([\s\S]*?)<\/think>\s*/);
    return <>
      {think && <details className="think"><summary data-sm-ignore>思考过程</summary><MarkdownView text={think[1].trim()} /></details>}
      <MarkdownView text={think ? part.slice(think[0].length) : part} />
    </>;
  }
  if (part && typeof part === 'object') {
    const rec = asRecord(part);
    if (rec.type === 'text' && typeof rec.text === 'string') return <DialogPart part={rec.text} />;
    if ((rec.type === 'thinking' || rec.type === 'reasoning') && typeof (rec.thinking ?? rec.text) === 'string') {
      return <details className="think"><summary data-sm-ignore>思考过程</summary><MarkdownView text={String(rec.thinking ?? rec.text)} /></details>;
    }
    if (rec.type === 'tool_use' || rec.type === 'tool_call') return <ToolCall call={rec} />;
    if (rec.type === 'tool_result') return <ToolCard kind="result" id={typeof rec.tool_use_id === 'string' ? rec.tool_use_id : undefined}><Parts content={rec.content} /></ToolCard>;
    if (rec.type === 'image_url') {
      const ref = rec.image_url, url = typeof ref === 'string' ? ref : asRecord(ref).url;
      if (typeof url === 'string') return <img className="dlg-img" src={url} alt="对话图片" />;
    }
    if (rec.type === 'image') {
      const source = asRecord(rec.source);
      const url = source.url || (source.data ? `data:${source.media_type || 'image/png'};base64,${source.data}` : '');
      if (typeof url === 'string' && url) return <img className="dlg-img" src={url} alt="对话图片" />;
    }
    return <JsonContent value={part} />;
  }
  return part != null ? <JsonContent value={part} /> : null;
}

function Parts({ content, result = false }: { content: unknown; result?: boolean }) {
  if (result && typeof content === 'string') {
    try {
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object') return <JsonContent value={parsed} />;
    } catch { /* 普通返回文本使用 Markdown */ }
  }
  return Array.isArray(content) ? <>{content.map((part, i) => <DialogPart key={i} part={part} />)}</> : <DialogPart part={content} />;
}

export function DialogView({ messages }: { messages: unknown[] }) {
  const theme = useStore(s => s.settings.theme);
  const colors = useStore(s => s.settings.messageColors);
  return <div className="dialog-view">
    {messages.map((item, index) => {
      const rec = asRecord(item), role = String(rec.role || 'message').toLowerCase();
      const canonical = messageRole(role), idx = messageIndex(rec.message_index, index);
      const background = canonical ? colors[theme][canonical] : undefined;
      const style = background ? { '--message-bg': background, '--message-fg': readableText(background) } as CSSProperties : undefined;
      return <article key={index} className={`dlg-msg ${canonical === 'user' ? 'align-right' : 'align-left'} role-${canonical || 'other'}`} style={style} data-message-index={idx}>
        <header className="dlg-role" data-sm-ignore title={`message_index: ${idx}`}>
          <span className="dlg-role-label">#{idx} {role.toUpperCase()}</span>
          {typeof rec.name === 'string' && <span className="dlg-name">{rec.name}</span>}
        </header>
        {canonical === 'tool'
          ? <ToolCard kind="result" name={typeof rec.name === 'string' ? rec.name : undefined} id={typeof rec.tool_call_id === 'string' ? rec.tool_call_id : undefined}><Parts content={rec.content} result /></ToolCard>
          : <Parts content={rec.content} />}
        {Array.isArray(rec.tool_calls) && rec.tool_calls.map((call, i) => <ToolCall key={i} call={call} />)}
        {rec.function_call != null && typeof rec.function_call === 'object' && <ToolCall call={rec.function_call} />}
      </article>;
    })}
  </div>;
}
