// 图片 / 音频 / 媒体渲染组件
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../../lib/store';
import type { ContentType } from '../../lib/types';
import FrameViewport from './FrameViewport';

const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

function fmtTime(t: number): string {
  if (!isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t * 1000) % 1000);
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  const mss = String(ms).padStart(3, '0');
  return h ? `${h}:${mm}:${ss}.${mss}` : `${mm}:${ss}.${mss}`;
}

function parseJump(text: string): number | null {
  const v = text.trim();
  if (!v) return null;
  const parts = v.split(':').map(Number);
  if (parts.some((n) => isNaN(n))) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

type MediaKind = 'audio' | 'video';

function MediaItem({ src, kind }: { src: string; kind: MediaKind }) {
  const mediaRef = useRef<HTMLMediaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRateState] = useState(1);
  const [vol, setVol] = useState(1);
  const [muted, setMuted] = useState(false);
  const [fps, setFps] = useState(30);
  const [fpsKnown, setFpsKnown] = useState(false);
  const [err, setErr] = useState('');
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [jumpInput, setJumpInput] = useState('');
  const [rateInput, setRateInput] = useState('');
  const loopRef = useRef<{ a: number | null; b: number | null }>({ a: null, b: null });
  loopRef.current = { a: loopA, b: loopB };

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = mediaRef.current;
      if (el) {
        setCur(el.currentTime);
        const { a, b } = loopRef.current;
        if (a !== null && b !== null && b > a && el.currentTime >= b) el.currentTime = a;
      }
      raf = requestAnimationFrame(tick);
    };
    if (playing) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    const el = mediaRef.current;
    if (kind !== 'video' || !el || !('requestVideoFrameCallback' in el)) return;
    const video = el as HTMLVideoElement;
    let handle = -1;
    let prevTime = -1;
    let prevFrames = -1;
    const deltas: number[] = [];
    const onFrame = (_now: number, meta: { mediaTime: number; presentedFrames: number }) => {
      if (prevTime >= 0 && meta.presentedFrames === prevFrames + 1) {
        const delta = meta.mediaTime - prevTime;
        if (delta > 0.004 && delta < 0.2) deltas.push(delta);
      }
      prevTime = meta.mediaTime;
      prevFrames = meta.presentedFrames;
      if (deltas.length >= 20) {
        const sorted = [...deltas].sort((x, y) => x - y);
        const median = sorted[Math.floor(sorted.length / 2)];
        const detected = Math.round(1 / median);
        if (detected >= 5 && detected <= 240) {
          setFps(detected);
          setFpsKnown(true);
        }
        return;
      }
      handle = video.requestVideoFrameCallback!(onFrame);
    };
    handle = video.requestVideoFrameCallback(onFrame);
    return () => video.cancelVideoFrameCallback?.(handle);
  }, [src, kind]);

  useEffect(() => {
    setErr('');
    setCur(0);
    setDur(0);
    setPlaying(false);
    setLoopA(null);
    setLoopB(null);
  }, [src]);

  const toggle = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) el.play().catch((e) => setErr(String(e.message || e)));
    else el.pause();
  }, []);

  const seek = (t: number) => {
    const el = mediaRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(t, el.duration || t));
    setCur(el.currentTime);
  };

  const frameNum = (t: number) => Math.floor(t * fps + 0.02);

  const stepFrame = (dir: number) => {
    const el = mediaRef.current;
    if (!el) return;
    el.pause();
    const frame = Math.max(0, frameNum(el.currentTime) + dir);
    seek(frame / fps + 0.0005);
  };

  const applyRate = (v: number) => {
    const el = mediaRef.current;
    if (!el || !(v > 0) || v > 16) return;
    el.playbackRate = v;
    (el as HTMLMediaElement & { preservesPitch?: boolean }).preservesPitch = true;
    setRateState(v);
  };

  const captureFrame = async () => {
    const el = mediaRef.current as HTMLVideoElement | null;
    if (!el || !el.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext('2d')!.drawImage(el, 0, 0);
    try {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/png')
      );
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        toast(`已复制第 ${frameNum(el.currentTime)} 帧画面`);
      } catch {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `frame_${fmtTime(el.currentTime).replace(/[:.]/g, '-')}.png`;
        a.click();
        toast('已下载当前帧画面');
      }
    } catch {
      toast('视频服务器不允许跨域读取画面，无法截图');
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = mediaRef.current;
    if (!el) return;
    if (e.target instanceof HTMLElement && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (e.key === ' ') {
      e.preventDefault();
      toggle();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      if (kind === 'video' && el.paused && !e.shiftKey) stepFrame(dir);
      else seek(el.currentTime + dir * (e.shiftKey ? 1 : 5));
    } else if ((e.key === ',' || e.key === '.') && kind === 'video') {
      stepFrame(e.key === ',' ? -1 : 1);
    }
  };

  const currentFrame = frameNum(cur);

  return (
    <div className={`media-player ${kind}`} ref={rootRef} tabIndex={0} onKeyDown={onKeyDown} data-sm-ignore>
      {kind === 'video' ? (
        <video
          ref={mediaRef as React.RefObject<HTMLVideoElement>}
          src={src}
          preload="metadata"
          playsInline
          onClick={toggle}
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
          onDurationChange={(e) => setDur(e.currentTarget.duration)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onSeeked={(e) => setCur(e.currentTarget.currentTime)}
          onTimeUpdate={(e) => !playing && setCur(e.currentTarget.currentTime)}
          onError={() => setErr('无法加载该视频（链接失效、需要登录或格式不支持）')}
        />
      ) : (
        <audio
          ref={mediaRef as React.RefObject<HTMLAudioElement>}
          src={src}
          preload="metadata"
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
          onDurationChange={(e) => setDur(e.currentTarget.duration)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onSeeked={(e) => setCur(e.currentTarget.currentTime)}
          onTimeUpdate={(e) => !playing && setCur(e.currentTarget.currentTime)}
          onError={() => setErr('无法加载该音频（链接失效、需要登录或格式不支持）')}
        />
      )}
      {err && (
        <div className="render-error">
          {err} <a href={src} target="_blank" rel="noreferrer">在新标签打开</a>
        </div>
      )}
      <div className="mp-progress">
        <input
          type="range"
          min={0}
          max={dur || 0}
          step={0.001}
          value={Math.min(cur, dur || 0)}
          onChange={(e) => seek(Number(e.target.value))}
          style={{ ['--pct' as string]: dur ? `${(cur / dur) * 100}%` : '0%' }}
        />
        {loopA !== null && dur > 0 && <i className="mp-mark" style={{ left: `${(loopA / dur) * 100}%` }} title="A 点" />}
        {loopB !== null && dur > 0 && <i className="mp-mark b" style={{ left: `${(loopB / dur) * 100}%` }} title="B 点" />}
      </div>
      <div className="mp-controls" data-sm-ignore>
        <button className="mp-play" onClick={toggle} title="播放 / 暂停（空格）">{playing ? '❚❚' : '▶'}</button>
        {kind === 'video' && (
          <>
            <button onClick={() => stepFrame(-1)} title="上一帧（暂停时按 ← 或 ,）">⏮帧</button>
            <button onClick={() => stepFrame(1)} title="下一帧（暂停时按 → 或 .）">帧⏭</button>
          </>
        )}
        <span className="mp-time">{fmtTime(cur)} / {fmtTime(dur)}</span>
        {kind === 'video' && (
          <span
            className="mp-frame"
            title={fpsKnown ? `检测到帧率 ${fps} fps` : '未检测到帧率，按 30 fps 计算；播放一会儿后自动检测'}
          >
            第 {currentFrame} 帧 · {fps}fps{fpsKnown ? '' : '?'}
          </span>
        )}
      </div>
      <div className="mp-controls">
        <label title="倍速">
          倍速
          <select value={RATES.includes(rate) ? rate : 'custom'} onChange={(e) => e.target.value !== 'custom' && applyRate(Number(e.target.value))}>
            {RATES.map((r) => (
              <option key={r} value={r}>{r}x</option>
            ))}
            {!RATES.includes(rate) && (
              <option value="custom">{rate}x</option>
            )}
          </select>
        </label>
        <input
          className="mp-input"
          placeholder="自定义"
          value={rateInput}
          onChange={(e) => setRateInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              applyRate(Number(rateInput));
              setRateInput('');
            }
          }}
          title="输入任意倍速后回车，如 1.8"
        />
        <input
          className="mp-input wide"
          placeholder="跳转 01:23.450"
          value={jumpInput}
          onChange={(e) => setJumpInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const t = parseJump(jumpInput);
              if (t !== null) seek(t);
            }
          }}
        />
        <button
          onClick={() => setMuted((m) => {
            if (mediaRef.current) mediaRef.current.muted = !m;
            return !m;
          })}
          title="静音"
        >
          {muted ? '🔇' : '🔊'}
        </button>
        <input
          type="range"
          className="mp-vol"
          min={0}
          max={1}
          step={0.05}
          value={vol}
          onChange={(e) => {
            const v = Number(e.target.value);
            setVol(v);
            if (mediaRef.current) mediaRef.current.volume = v;
          }}
        />
      </div>
      <div className="mp-controls">
        <button onClick={() => setLoopA(cur)} title="把当前位置设为循环起点">A 点</button>
        <button onClick={() => setLoopB(cur)} title="把当前位置设为循环终点">B 点</button>
        {(loopA !== null || loopB !== null) && (
          <>
            <span className="mp-time small">
              {loopA !== null ? fmtTime(loopA) : '--'} → {loopB !== null ? fmtTime(loopB) : '--'}
            </span>
            <button onClick={() => { setLoopA(null); setLoopB(null); }}>清除循环</button>
          </>
        )}
        {kind === 'video' && (
          <>
            <button onClick={() => void captureFrame()} title="复制当前帧画面到剪贴板">截图</button>
            <button onClick={() => void mediaRef.current?.requestFullscreen?.()}>全屏</button>
          </>
        )}
        <a className="mp-link" href={src} target="_blank" rel="noreferrer">新标签打开</a>
      </div>
    </div>
  );
}

export function MediaList({ urls, kind }: { urls: string[]; kind: MediaKind }) {
  return (
    <div className="media-list">
      {urls.map((url, index) => (
        <div className="media-item" key={url + index}>
          {urls.length > 1 && <div className="media-idx" data-sm-ignore>#{index + 1}</div>}
          <MediaItem src={url} kind={kind} />
          <div className="media-url">{url}</div>
        </div>
      ))}
    </div>
  );
}

export function ImagesView({ urls }: { urls: string[] }) {
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  return (
    <div className="images-view">
      {urls.map((url, index) => (
        <figure className="img-item" key={url + index}>
          <img
            src={url}
            alt={`图片 ${index + 1}`}
            loading="lazy"
            onClick={() => {
              setLightbox(url);
              setScale(1);
              setPos({ x: 0, y: 0 });
            }}
            onError={(e) => e.currentTarget.classList.add('broken')}
          />
          <figcaption>{url}</figcaption>
        </figure>
      ))}
      {lightbox && (
        <div
          className="lightbox"
          data-sm-ignore
          onClick={(e) => e.target === e.currentTarget && setLightbox(null)}
          onWheel={(e) => setScale((s) => Math.min(10, Math.max(0.1, s * (e.deltaY < 0 ? 1.1 : 0.9))))}
          onMouseMove={(e) => {
            if (dragRef.current) {
              setPos({
                x: dragRef.current.px + e.clientX - dragRef.current.x,
                y: dragRef.current.py + e.clientY - dragRef.current.y
              });
            }
          }}
          onMouseUp={() => { dragRef.current = null; }}
        >
          <img
            src={lightbox}
            alt=""
            draggable={false}
            style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})` }}
            onMouseDown={(e) => {
              dragRef.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
            }}
          />
          <div className="lb-bar">
            <span>{Math.round(scale * 100)}%</span>
            <button onClick={() => { setScale(1); setPos({ x: 0, y: 0 }); }}>重置</button>
            <a href={lightbox} target="_blank" rel="noreferrer">新标签打开</a>
            <button onClick={() => setLightbox(null)}>关闭</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function UrlView({ url, onForce }: { url: string; onForce: (t: ContentType) => void }) {
  return (
    <FrameViewport className="url-view" resetKey={url} caption={<div className="url-text">{url}</div>} toolbar={<>
        <a href={url} target="_blank" rel="noreferrer" className="btn-like">新标签打开</a>
        <button onClick={() => onForce('video')}>按视频播放</button>
        <button onClick={() => onForce('audio')}>按音频播放</button>
        <button onClick={() => onForce('images')}>按图片显示</button>
      </>}>
      <iframe className="url-frame" src={url} title="网页预览" referrerPolicy="no-referrer" />
    </FrameViewport>
  );
}
