import { useState } from 'react';
import { useStore, removeAnnotations, updateAnnotation, requestReveal } from '../lib/store';
import { COLOR_KEYS, PALETTE, PaneId, Annotation, ColorKey } from '../lib/types';

export default function AnnotationPanel({ id }: { id: PaneId }) {
  const pane = useStore((s) => s.panes[id]);
  const legend = useStore((s) => s.settings.legend);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const anns = pane.annotations;
  const quote = (a: Annotation) => pane.text.slice(a.start, a.end).replace(/\s+/g, ' ');
  const byColor = COLOR_KEYS.map((c) => ({ c, list: anns.filter((a) => a.kind === 'color' && a.color === c) })).filter((g) => g.list.length);
  const notes = anns.filter((a) => a.kind === 'note');
  const close = () => useStore.setState({ annPanel: null });

  const exportJson = () => {
    const data = {
      cell: pane.cell,
      exportedAt: new Date().toISOString(),
      storage: 'extension-local',
      annotations: anns.map((a) => ({
        text: pane.text.slice(a.start, a.end),
        start: a.start,
        end: a.end,
        type: a.kind === 'note' ? '备注' : '飘色',
        color: a.color ? `${PALETTE[a.color].name}·${legend[a.color]}` : undefined,
        note: a.note,
        source: a.source === 'diff' ? '对比' : '手动'
      }))
    };
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    link.href = url;
    link.download = `标注_${pane.cell?.cell || id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const Item = ({ annotation }: { annotation: Annotation }) => (
    <div className="ann-item" onClick={() => requestReveal(id, annotation.start, annotation.end)}>
      {annotation.kind === 'note' ? (
        <span className="ann-dot note" title="备注">记</span>
      ) : (
        <span className="ann-dot" style={{ background: PALETTE[annotation.color as ColorKey].bg, borderColor: PALETTE[annotation.color as ColorKey].fg }} />
      )}
      <div className="ann-main">
        <div className="ann-quote" title={pane.text.slice(annotation.start, annotation.end)}>
          {quote(annotation).slice(0, 80) || '（空白）'}
          {annotation.source === 'diff' && <span className="chip tiny">对比</span>}
        </div>
        {annotation.kind === 'note' &&
          (editing === annotation.id ? (
            <div className="ann-note-edit" onClick={(event) => event.stopPropagation()}>
              <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={2} autoFocus />
              <button
                onClick={() => {
                  updateAnnotation(id, annotation.id, { note: draft });
                  setEditing(null);
                }}
              >
                保存
              </button>
              <button onClick={() => setEditing(null)}>取消</button>
            </div>
          ) : (
            <div
              className="ann-note"
              onClick={(event) => {
                event.stopPropagation();
                setEditing(annotation.id);
                setDraft(annotation.note || '');
              }}
              title="点击编辑备注"
            >
              {annotation.note || '（空备注）'}
            </div>
          ))}
      </div>
      <button
        className="x"
        onClick={(event) => {
          event.stopPropagation();
          removeAnnotations(id, (a) => a.id === annotation.id);
        }}
        title="删除这条本地标注"
      >
        ×
      </button>
    </div>
  );

  return (
    <div className="ann-panel" data-sm-ignore onMouseDown={(event) => event.stopPropagation()}>
      <div className="ann-head">
        <b>本地标注 · 窗口 {id}</b>
        <span className="muted">共 {anns.length}</span>
        <button className="x" onClick={close}>×</button>
      </div>
      <div className="ann-actions">
        <button className="danger" onClick={() => removeAnnotations(id, () => true)} disabled={!anns.length}>清除全部</button>
        <button onClick={exportJson} disabled={!anns.length}>导出 JSON</button>
      </div>
      <div className="ann-list">
        {!anns.length && <div className="empty-hint">选中文字后，可添加仅存于插件本地的飘色或备注。</div>}
        {byColor.map(({ c, list }) => (
          <div key={c} className="ann-group">
            <div className="ann-group-head">
              <span className="ann-dot" style={{ background: PALETTE[c].bg, borderColor: PALETTE[c].fg }} />
              <b>{PALETTE[c].name}·{legend[c]}</b>
              <span className="muted">{list.length}</span>
              <span className="grow" />
              <button className="x" title="清除该颜色的全部本地飘色" onClick={() => removeAnnotations(id, (a) => a.kind === 'color' && a.color === c)}>×</button>
            </div>
            {list.map((annotation) => <Item key={annotation.id} annotation={annotation} />)}
          </div>
        ))}
        {notes.length > 0 && (
          <div className="ann-group">
            <div className="ann-group-head">
              <b>备注</b>
              <span className="muted">{notes.length}</span>
            </div>
            {notes.map((annotation) => <Item key={annotation.id} annotation={annotation} />)}
          </div>
        )}
      </div>
      <div className="ann-foot muted">飘色和备注只保存在插件本地；需要迁移或备份时请导出 JSON。</div>
    </div>
  );
}
