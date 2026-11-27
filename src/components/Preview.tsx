import { ContentType } from '../lib/types';
import type { Resolved } from '../lib/detect';
import { MarkdownView, MermaidView, HtmlFrame, TextView, TableView } from './renderers/Basic';
import { JsonView, XmlView, DialogView } from './renderers/Structured';
import { ImagesView, MediaList, UrlView } from './renderers/Media';

export interface PreviewProps {
  resolved: Resolved;
  markdownStrings: boolean;
  onToggleMarkdownStrings: () => void;
  onForce: (t: ContentType) => void;
  onFormatJson?: (indent: number, sort: boolean) => void;
  onMinifyJson?: () => void;
  onFormatXml?: () => void;
}

export default function Preview({ resolved, markdownStrings, onToggleMarkdownStrings, onForce, onFormatJson, onMinifyJson, onFormatXml }: PreviewProps) {
  const r = resolved;
  switch (r.type) {
    case 'empty':
      return <div className="empty-hint" data-sm-ignore>（空单元格）</div>;
    case 'markdown':
      return <MarkdownView text={r.body} />;
    case 'text':
      return <TextView text={r.body} />;
    case 'json':
      return <JsonView value={r.value} markdownStrings={markdownStrings} onToggleMarkdown={onToggleMarkdownStrings} onFormat={onFormatJson} onMinify={onMinifyJson} />;
    case 'xml':
      return <XmlView text={r.body} onFormat={onFormatXml} />;
    case 'html':
      return <HtmlFrame html={r.body} fill />;
    case 'mermaid':
      return <MermaidView code={r.body} />;
    case 'dialog':
      return <DialogView messages={r.value as unknown[]} />;
    case 'images':
      return <ImagesView urls={r.urls || []} />;
    case 'audio':
      return <MediaList urls={r.urls || []} kind="audio" />;
    case 'video':
      return <MediaList urls={r.urls || []} kind="video" />;
    case 'url':
      return <UrlView url={(r.urls || [r.body])[0]} onForce={onForce} />;
    case 'table':
      return <TableView text={r.body} delimiter={r.delimiter || '\t'} />;
    default:
      return <TextView text={(r as { body: string }).body} />;
  }
}
