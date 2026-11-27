import { ReactNode, useEffect, useRef, useState } from 'react';

interface Size { width: number; height: number }
interface Drag extends Size { x: number; y: number; scaleX: number; scaleY: number }

/** 网页/HTML 共用的可调视口；尺寸只影响展示，不修改单元格或本地草稿。 */
export default function FrameViewport({ className, toolbar, caption, device = 'web', resetKey, children }: {
  className: string;
  toolbar: ReactNode;
  caption?: ReactNode;
  device?: 'web' | 'iphone';
  resetKey: string;
  children: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [resizing, setResizing] = useState(false);

  const fit = () => { setSize(null); drag.current = null; setResizing(false); };
  const clamp = (next: Size): Size => {
    const width = Math.min(stage.current?.clientWidth || 0, device === 'iphone' ? 375 : Infinity);
    const height = stage.current?.clientHeight || 0;
    return {
      width: Math.max(Math.min(120, width), Math.min(width, next.width)),
      height: Math.max(Math.min(80, height), Math.min(height, next.height))
    };
  };

  useEffect(fit, [resetKey]);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize(current => {
      if (!current) return current;
      const next = clamp(current);
      return next.width === current.width && next.height === current.height ? current : next;
    }));
    observer.observe(el);
    setSize(current => current ? clamp(current) : null);
    return () => observer.disconnect();
  }, [device]);

  return (
    <div className={`${className} frame-preview ${resizing ? 'is-resizing' : ''}`} data-sm-ignore>
      <div className="mini-bar">
        {toolbar}
        <button onClick={fit} title="让预览区域适配当前窗口">适配窗口</button>
        <span className="frame-size-hint">拖动右下角调整</span>
      </div>
      {caption}
      <div className="frame-viewport" ref={stage}>
        <div className={`frame-wrap ${device}`} ref={frame} style={{ width: size?.width ?? '100%', height: size?.height ?? '100%' }}>
          {children}
          <button
            className="frame-resize-handle"
            aria-label="调整预览区域大小"
            title="拖动调整预览宽高；方向键微调，Home 适配窗口"
            onPointerDown={e => {
              if (e.button !== 0 || !frame.current) return;
              e.preventDefault();
              const el = frame.current;
              const rect = el.getBoundingClientRect();
              drag.current = { x: e.clientX, y: e.clientY, width: el.offsetWidth, height: el.offsetHeight, scaleX: rect.width ? el.offsetWidth / rect.width : 1, scaleY: rect.height ? el.offsetHeight / rect.height : 1 };
              e.currentTarget.setPointerCapture(e.pointerId);
              setResizing(true);
            }}
            onPointerMove={e => {
              const start = drag.current;
              if (!start) return;
              setSize(clamp({ width: start.width + (e.clientX - start.x) * start.scaleX, height: start.height + (e.clientY - start.y) * start.scaleY }));
            }}
            onPointerUp={e => {
              drag.current = null;
              setResizing(false);
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            }}
            onLostPointerCapture={() => { drag.current = null; setResizing(false); }}
            onKeyDown={e => {
              if (e.key === 'Home') { e.preventDefault(); fit(); return; }
              const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
              const delta = directions[e.key];
              if (!delta || !frame.current) return;
              e.preventDefault();
              const step = e.shiftKey ? 40 : 10;
              setSize(clamp({ width: frame.current.offsetWidth + delta[0] * step, height: frame.current.offsetHeight + delta[1] * step }));
            }}
          >↘</button>
        </div>
      </div>
    </div>
  );
}
