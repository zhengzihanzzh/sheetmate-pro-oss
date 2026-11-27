import { useEffect, useState } from 'react';
import { useStore, setSettings, closePrompt, clearAnnotationCache, toast } from '../lib/store';
import { COLOR_KEYS, PALETTE, DEFAULT_LEGEND, MESSAGE_ROLES, DEFAULT_MESSAGE_COLORS, type ThemeMode } from '../lib/types';

export function PromptModal() {
  const p = useStore((s) => s.prompt);
  if (!p) return null;
  return (
    <div className="modal-mask">
      <div className="modal">
        <div className="modal-title">{p.title}</div>
        <div className="modal-body">{p.message}</div>
        <div className="modal-actions">
          {p.actions.map((a) => (
            <button key={a.label} className={a.kind || ''} disabled={a.disabled} title={a.title} onClick={a.run}>
              {a.label}
              {a.disabled && a.title ? <small>（{a.title}）</small> : null}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Toast() {
  const t = useStore((s) => s.toast);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!t) return;
    setShow(true);
    const h = setTimeout(() => setShow(false), 2200);
    return () => clearTimeout(h);
  }, [t?.seq]);
  if (!t || !show) return null;
  return <div className="toast">{t.text}</div>;
}

export function SettingsModal() {
  const open = useStore((s) => s.settingsOpen);
  const s = useStore((st) => st.settings);
  if (!open) return null;
  const close = () => useStore.setState({ settingsOpen: false });
  return (
    <div className="modal-mask" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal wide">
        <div className="modal-title">
          设置
          <button className="x" onClick={close}>
            ✕
          </button>
        </div>
        <div className="modal-body form">
          <label className="row">
            <span>显示模式</span>
            <select aria-label="显示模式" value={s.theme} onChange={e => setSettings({ theme: e.target.value as ThemeMode })}>
              <option value="light">亮色</option>
              <option value="dark">暗色</option>
            </select>
          </label>
          <div className="row top">
            <span>消息底色</span>
            <div className="message-color-settings">
              <small className="muted">当前{s.theme === 'dark' ? '暗色' : '亮色'}模式；两种模式分别保存</small>
              {MESSAGE_ROLES.map(role => <label className="message-color-row" key={role}>
                <span>{role.toUpperCase()}</span>
                <input type="color" aria-label={`${role.toUpperCase()}消息底色`} value={s.messageColors[s.theme][role]} onChange={e => setSettings({ messageColors: { ...s.messageColors, [s.theme]: { ...s.messageColors[s.theme], [role]: e.target.value } } })} />
                <code>{s.messageColors[s.theme][role]}</code>
              </label>)}
              <button onClick={() => setSettings({ messageColors: { ...s.messageColors, [s.theme]: { ...DEFAULT_MESSAGE_COLORS[s.theme] } } })}>恢复当前模式默认底色</button>
            </div>
          </div>
          <label className="row">
            <span>新单元格进入</span>
            <select value={s.assign} onChange={(e) => setSettings({ assign: e.target.value as 'active' | 'rotate' })}>
              <option value="active">当前激活的窗口</option>
              <option value="rotate">按 A→F 轮流进入未锁定窗口</option>
            </select>
          </label>
          <label className="row">
            <span>自动反转义</span>
            <input type="checkbox" checked={s.autoUnescape} onChange={(e) => setSettings({ autoUnescape: e.target.checked })} />
            <small className="muted">单行文本含字面量 \n 时，预览自动还原换行</small>
          </label>
          <label className="row">
            <span>原文 / 编辑</span>
            <label className="chk">
              <input type="checkbox" checked={s.wrap} onChange={(e) => setSettings({ wrap: e.target.checked })} /> 自动换行
            </label>
            <label className="chk">
              <input type="checkbox" checked={s.lineNumbers} onChange={(e) => setSettings({ lineNumbers: e.target.checked })} /> 行号
            </label>
          </label>
          <div className="row top">
            <span>颜色图例</span>
            <div className="legend-grid">
              {COLOR_KEYS.map((c, i) => (
                <label key={c} className="legend-item">
                  <span className="ann-dot" style={{ background: PALETTE[c].bg, borderColor: PALETTE[c].fg }} />
                  <span className="muted">{i + 1}</span>
                  <input value={s.legend[c]} onChange={(e) => setSettings({ legend: { ...s.legend, [c]: e.target.value } })} />
                </label>
              ))}
              <button onClick={() => setSettings({ legend: { ...DEFAULT_LEGEND } })}>恢复默认</button>
            </div>
          </div>
          <div className="row">
            <span>本地数据</span>
            <button
              onClick={async () => {
                const n = await clearAnnotationCache();
                toast(`已清除 ${n} 个单元格的本地标注缓存`);
              }}
            >
              清除标注缓存
            </button>
            <button onClick={() => setSettings({ columnTypes: {} })}>清除渲染类型记忆（{Object.keys(s.columnTypes).length}）</button>
            <button onClick={() => setSettings({ sizes: {} })}>重置窗口比例</button>
          </div>
          <div className="shortcuts muted">
            快捷键：Ctrl/⌘+F 搜索 · Enter / Shift+Enter 下一个 / 上一个 · Ctrl/⌘+滚轮 整体缩放 · Ctrl/⌘+E 切换编辑 · Ctrl/⌘+Shift+D 对比 · 选中文字后按 1-6 快速飘色 · 视频暂停时 ← / → 逐帧
          </div>
        </div>
      </div>
    </div>
  );
}

export { closePrompt };
