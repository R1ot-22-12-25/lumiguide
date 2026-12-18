import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { Maximize2, MicOff, Minimize2, VideoOff } from 'lucide-react';
import { formatDuration } from './CallMediaProvider';
import { SimulatedVideo } from './SimulatedVideo';

interface VideoFloatProps {
  stream: MediaStream | null;
  simulated: boolean;
  /** 画面里的人是谁 */
  name: string;
  seconds: number;
  micOn: boolean;
  videoOn: boolean;
  collapsed: boolean;
  onToggle: () => void;
  /** md：父母端角落的大一点浮窗；sm：子女端顶部的小窗预览 */
  size?: 'md' | 'sm';
  className?: string;
  /** 是否允许拖动（默认 true） */
  draggable?: boolean;
  /** 拖动边界的参照容器，不传则用最近的 offsetParent */
  containerRef?: RefObject<HTMLElement | null>;
  /** 初始位置（百分比，0~100，相对于容器），没传时保持 className 的 top/left */
  initialPos?: { x: number; y: number };
}

const SIZES = {
  md: { w: 104, h: 136, cls: 'h-[136px] w-[104px]' },
  sm: { w: 58, h: 78, cls: 'h-[78px] w-[58px]' },
} as const;

/** 拖动超过 5px 才算拖动，否则视作点击 */
const CLICK_THRESHOLD = 5;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 通话小窗：真实摄像头画面 / 演示模拟画面 / 摄像头已关，三种状态都不报错。
 *  无论折叠、展开、拖动，<video> 元素始终常驻挂载，MediaStream 绝不丢失绑定。 */
export function VideoFloat({
  stream,
  simulated,
  name,
  seconds,
  micOn,
  videoOn,
  collapsed,
  onToggle,
  size = 'md',
  className = '',
  draggable = true,
  containerRef,
  initialPos,
}: VideoFloatProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  /** 当前位置（像素，相对于容器）；null 表示还没手动拖过，靠 className 里的 top/left */
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  /** 正在拖动中：用于区分点击 */
  const dragState = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // ======= 1. <video> 元素双保险重绑：保持常驻挂载，绝不丢流 =======
  // 无论 collapsed / 展开 / 切换 simulated，只要 <video> 真实渲染出来，
  // 就保证 srcObject 正确绑定并主动 play().catch(() => {})
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    // live=true 时 <video> 才真的在 DOM 上；否则是 SimulatedVideo 或摄像头已关占位
    if (!videoOn || simulated || !stream) return;
    try {
      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
      const p = videoEl.play();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    } catch {
      // iOS 等某些浏览器对 srcObject 赋值有额外限制，静默忽略
    }
  }, [stream, videoOn, simulated, collapsed]);

  // video 元素本身也加 ref 回调，确保挂载时就绑定一次（与上面 useEffect 双保险）
  const bindVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      if (!el) return;
      if (stream && el.srcObject !== stream) {
        el.srcObject = stream;
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(() => undefined);
      }
    },
    [stream],
  );

  // ======= 2. 拖动逻辑 =======
  const getContainerRect = useCallback((): DOMRect | null => {
    const container = containerRef?.current ?? rootRef.current?.offsetParent;
    if (!container) return null;
    return (container as HTMLElement).getBoundingClientRect();
  }, [containerRef]);

  const clampToContainer = useCallback(
    (x: number, y: number): { x: number; y: number } => {
      const root = rootRef.current;
      if (!root) return { x, y };
      const containerRect = getContainerRect();
      if (!containerRect) return { x, y };
      const floatRect = root.getBoundingClientRect();
      const maxX = containerRect.width - floatRect.width - 4;
      const maxY = containerRect.height - floatRect.height - 4;
      return { x: clamp(x, 4, Math.max(4, maxX)), y: clamp(y, 4, Math.max(4, maxY)) };
    },
    [getContainerRect],
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggable) return;
    // 只有鼠标左键 / 触屏才算拖动
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const root = rootRef.current;
    if (!root) return;
    e.preventDefault();
    root.setPointerCapture(e.pointerId);
    const rootRect = root.getBoundingClientRect();
    dragState.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: rootRect.left,
      origY: rootRect.top,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) >= CLICK_THRESHOLD) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const containerRect = getContainerRect();
    if (!containerRect) return;
    const newLeft = drag.origX - containerRect.left + dx;
    const newTop = drag.origY - containerRect.top + dy;
    const clamped = clampToContainer(newLeft, newTop);
    setPos({ x: clamped.x, y: clamped.y });
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const root = rootRef.current;
    if (root) {
      try {
        root.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    const wasMoved = drag.moved;
    dragState.current = null;
    setIsDragging(false);
    // 没拖过（位移 < 5px）：视作点击 → 切换折叠
    if (!wasMoved) {
      onToggle();
    }
  };

  const handlePointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const root = rootRef.current;
    if (root) {
      try {
        root.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    dragState.current = null;
    setIsDragging(false);
  };

  // 放大/展开后若浮窗有位置，自动重新夹紧边界（防止放大后超出容器）
  useEffect(() => {
    if (collapsed || !pos) return;
    // 下一帧测量实际尺寸再夹紧
    const raf = requestAnimationFrame(() => {
      const clamped = clampToContainer(pos.x, pos.y);
      if (clamped.x !== pos.x || clamped.y !== pos.y) {
        setPos(clamped);
      }
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collapsed, size]);

  // ======= 3. 渲染：video 常驻挂载，collapsed 用覆盖层遮盖 =======
  const live = videoOn && !simulated && Boolean(stream);
  const sizeCls = SIZES[size].cls;

  // 初始位置（仅首次）：若传了 initialPos 且还没手动拖过，就用 initialPos
  useEffect(() => {
    if (pos === null && initialPos && rootRef.current) {
      const containerRect = getContainerRect();
      const rootRect = rootRef.current.getBoundingClientRect();
      if (containerRect) {
        const x = (initialPos.x / 100) * containerRect.width - rootRect.width / 2;
        const y = (initialPos.y / 100) * containerRect.height - rootRect.height / 2;
        const clamped = clampToContainer(x, y);
        setPos(clamped);
      }
    }
    // 仅挂载时跑一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const positionStyle = pos
    ? { position: 'absolute' as const, left: pos.x, top: pos.y }
    : undefined;

  const cursorCls = draggable ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : '';

  return (
    <div
      ref={rootRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      style={positionStyle}
      className={`absolute z-40 touch-none select-none overflow-hidden rounded-2xl bg-stone-900/80 shadow-lg ring-2 ring-white/70 ${sizeCls} ${cursorCls} ${className}`}
    >
      {/* 顶部拖拽提示小横条 —— 只有可拖动且非 collapsed 时可见 */}
      {draggable && !collapsed && (
        <div className="pointer-events-none absolute left-1/2 top-1 z-20 h-[4px] w-5 -translate-x-1/2 rounded-full bg-white/40" />
      )}

      {/* 视频 / 占位内容：常驻渲染，绝不因 collapsed 卸载 */}
      {live ? (
        <video
          ref={bindVideo}
          autoPlay
          muted
          playsInline
          className="h-full w-full object-cover"
        />
      ) : videoOn ? (
        <SimulatedVideo name={name} seconds={seconds} micOn={micOn} compact={size === 'sm'} />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-white/80">
          <VideoOff className={size === 'sm' ? 'h-5 w-5' : 'h-7 w-7'} />
          {size === 'md' && <span className="text-[11px] font-bold">摄像头已关</span>}
        </div>
      )}

      {/* collapsed 时：整层盖一张圆形头像按钮 */}
      {collapsed && (
        <button
          type="button"
          aria-label="展开视频小窗"
          // collapsed 时整层按钮只在"没被拖动"时才响应点击——但上面已用 PointerUp 区分过了，
          // 这里的 onClick 只是兜底，正常路径走 PointerUp
          onClick={() => {}}
          className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-stone-900/80"
        >
          <span className="text-[16px] font-extrabold text-white">{name.slice(0, 1)}</span>
          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-stone-700 shadow">
            <Maximize2 className="h-3 w-3" />
          </span>
        </button>
      )}

      {/* 展开时：底部计时 + 闭麦指示 */}
      {!collapsed && (
        <>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/50 px-1.5 py-0.5 text-[10px] font-bold text-white">
            <span>{formatDuration(seconds)}</span>
            {!micOn && <MicOff className="h-3 w-3 text-red-300" />}
          </div>
          {/* 右上角折叠按钮：为避免与拖动冲突，整层靠 PointerUp 已能处理点击，
              这里保留一个小型 Minimize2 图标作视觉提示，但不绑独立 onClick */}
          <div className="pointer-events-none absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/45 text-white">
            <Minimize2 className="h-3 w-3" />
          </div>
        </>
      )}
    </div>
  );
}
