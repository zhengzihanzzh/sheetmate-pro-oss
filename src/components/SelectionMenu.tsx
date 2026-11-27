import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore, addAnnotations, removeAnnotations, copyText, toast } from '../lib/store';
import { COLOR_KEYS, PALETTE, ColorKey } from '../lib/types';

export default function SelectionMenu() {
  const sel = useStore((s) => s.selMenu);
  const legend = useStore((s) => s.settings.legend);
  const pane = useStore((s) => (s.selMenu ? s.panes[s.selMenu.paneId] : null));
  const [noteMode, setNoteMode] = useState(false);
  const [note, setNote] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNoteMode(false);
    setNote('');
  }, [sel?.paneId, sel?.start, sel?.end]);

  useEffect(() => {
    if (!sel) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && ref.current.contains(e.target as Node)) return;
      useStore.setState({ selMenu: null });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useStore.setState({ selMenu: null });
      const t = e.target instanceof Element ? e.target : null;
      if (!noteMode && /^[1-6]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !(t && t.closest('input,textarea,select,[contenteditable="true"]'))) {
        e.preventDefault();
        mark(COLOR_KEYS[Number(e.key) - 1]);
      }
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  });

  if (!sel || !pane) return null;
  const mapped = sel.start >= 0 && sel.end > sel.start;
  const overlaps = mapped && pane.annotations.some((a) => a.start < sel.end && a.end > sel.start);

  function mark(color: ColorKey) {
    if (!sel || !mapped) return;
    addAnnotations(sel.paneId, [{ start: sel.start, end: sel.end, kind: 'color', color, source: 'manual' }]);
    useStore.setState({ selMenu: null });
    window.getSelection()?.removeAllRanges();
  }

  const saveNote = () => {
    if (!sel || !mapped) return;
    if (!note.trim()) return toast('请输入备注内容');
    addAnnotations(sel.paneId, [{ start: sel.start, end: sel.end, kind: 'note', note: note.trim(), source: 'manual' }], false);
    useStore.setState({ selMenu: null });
    window.getSelection()?.removeAllRanges();
  };

  const W = noteMode ? 280 : 300;
  const left = Math.max(6, Math.min(window.innerWidth - W - 6, sel.x - W / 2));
  const above = sel.y > 70;
  const top = above ? sel.y - (noteMode ? 118 : 44) : sel.bottom + 8;

  return createPortal(
    <div className="sel-menu" ref={ref} style={{ left, top, width: noteMode ? W : undefined }} onMouseDown={(e) => e.preventDefault()}>
      {noteMode ? (
        <div className="note-box" onMouseDown={(e) => e.stopPropagation()}>
          <div className="note-quote">“{sel.text.slice(0, 60)}{sel.text.length > 60 ? '…' : ''}”</div>
          <textarea
            autoFocus
            rows={3}
            placeholder="输入备注，Ctrl/⌘+Enter 保存"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveNote();
            }}
          />
          <div className="note-actions">
            <button className="primary" onClick={saveNote}>
              保存备注
            </button>
            <button onClick={() => setNoteMode(false)}>返回</button>
          </div>
        </div>
      ) : (
        <>
          {mapped ? (
            <>
              {COLOR_KEYS.map((c, i) => (
                <button
                  key={c}
                  className="color-btn"
                  style={{ background: PALETTE[c].bg, borderColor: PALETTE[c].fg }}
                  title={`${PALETTE[c].name}·${legend[c]}（快捷键 ${i + 1}）`}
                  onClick={() => mark(c)}
                />
              ))}
              <button className="txt-btn" onClick={() => setNoteMode(true)} title="为选中文字添加备注">
                📝
              </button>
              {overlaps && (
                <button
                  className="txt-btn"
                  title="清除与选区重叠的飘色和备注"
                  onClick={() => {
                    removeAnnotations(sel.paneId, (a) => a.start < sel.end && a.end > sel.start);
                    useStore.setState({ selMenu: null });
                  }}
                >
                  清除
                </button>
              )}
            </>
          ) : (
            <span className="muted small">无法定位到原文，请切换到「原文」后标注</span>
          )}
          <button
            className="txt-btn"
            onClick={() => {
              copyText(sel.text);
              useStore.setState({ selMenu: null });
            }}
          >
            复制
          </button>
        </>
      )}
    </div>,
    document.body
  );
}
