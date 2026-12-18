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
}

/**
 * 展开 / 折叠两种形态的尺寸。
 * 夹紧边界时按「目标尺寸」算，而不是量 DOM，这样过渡动画进行中也不会算错。
 */
const SIZES = {
  md: {
    w: 104,
    h: 136,
    collapsedW: 48,
    collapsedH: 48,
    expanded: 'h-[136px] w-[104px] rounded-2xl',
    collapsed: 'h-12 w-12 rounded-full',
  },
  sm: {
    w: 58,
    h: 78,
    collapsedW: 40,
    collapsedH: 40,
    expanded: 'h-[78px] w-[58px] rounded-2xl',
    collapsed: 'h-10 w-10 rounded-full',
  },
} as const;

/** 位移小于 5px 算点击，大于等于 5px 算拖动 */
const CLICK_THRESHOLD = 5;
/** 浮窗与手机屏幕边缘至少留这么宽的空隙 */
const EDGE = 4;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * 通话小窗：真实摄像头画面 / 演示模拟画面 / 摄像头已关，三种状态都不报错。
 * 无论折叠、展开、拖动，<video> 始终常驻挂载，MediaStream 绝不丢失绑定。
 */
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
}: VideoFloatProps) {
  // 用 | null 声明，current 才可写：bindVideo 需要把真实元素回填给下面的防黑屏 useEffect
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  /** 当前位置（容器内部坐标，像素）；null 表示还没手动拖过，靠 className 里的 top/right */
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragState = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dims = SIZES[size];
  const targetW = collapsed ? dims.collapsedW : dims.w;
  const targetH = collapsed ? dims.collapsedH : dims.h;

  // ======= 1. <video> 双保险重绑：折叠 / 展开 / 切换画面都不会丢流 =======
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    // live 时 <video> 才真的在 DOM 上；否则是模拟画面或摄像头已关占位
    if (!videoOn || simulated || !stream) return;
    try {
      if (videoEl.srcObject !== stream) videoEl.srcObject = stream;
      const playing = videoEl.play();
      if (playing && typeof playing.catch === 'function') playing.catch(() => undefined);
    } catch {
      // 个别浏览器对 srcObject 赋值有额外限制，静默忽略
    }
  }, [stream, videoOn, simulated, collapsed]);

  // ref 回调：元素挂载时立刻绑一次，并把元素回填给 videoRef
  const bindVideo = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      if (!el || !stream) return;
      try {
        if (el.srcObject !== stream) el.srcObject = stream;
        const playing = el.play();
        if (playing && typeof playing.catch === 'function') playing.catch(() => undefined);
      } catch {
        /* 同上 */
      }
    },
    [stream],
  );

  // ======= 2. 拖动：Pointer Events 通吃鼠标与触屏 =======
  const getContainer = useCallback((): HTMLElement | null => {
    const el = containerRef?.current ?? rootRef.current?.offsetParent;
    return (el as HTMLElement | null) ?? null;
  }, [containerRef]);

  /** 整台手机被等比缩放时，把视口里的位移换算回容器内部坐标 */
  const getScale = useCallback((container: HTMLElement): number => {
    const rect = container.getBoundingClientRect();
    return container.offsetWidth > 0 ? rect.width / container.offsetWidth : 1;
  }, []);

  const clampToContainer = useCallback(
    (x: number, y: number, w: number, h: number): { x: number; y: number } => {
      const container = getContainer();
      if (!container) return { x, y };
      const maxX = container.clientWidth - w - EDGE;
      const maxY = container.clientHeight - h - EDGE;
      return { x: clamp(x, EDGE, Math.max(EDGE, maxX)), y: clamp(y, EDGE, Math.max(EDGE, maxY)) };
    },
    [getContainer],
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const root = rootRef.current;
    const container = getContainer();
    if (!root || !container) return;
    if (draggable) {
      e.preventDefault();
      try {
        root.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    const rootRect = root.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const scale = getScale(container) || 1;
    dragState.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: (rootRect.left - containerRect.left) / scale,
      origY: (rootRect.top - containerRect.top) / scale,
      moved: false,
    };
    setIsDragging(draggable);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== e.pointerId || !draggable) return;
    const container = getContainer();
    if (!container) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) >= CLICK_THRESHOLD) {
      drag.moved = true;
    }
    // 还没超过阈值：先别动，免得手指轻微抖动就带走浮窗
    if (!drag.moved) return;
    const scale = getScale(container) || 1;
    const dx = (e.clientX - drag.startClientX) / scale;
    const dy = (e.clientY - drag.startClientY) / scale;
    setPos(clampToContainer(drag.origX + dx, drag.origY + dy, targetW, targetH));
  };

  const releasePointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    if (!root) return;
    try {
      if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    releasePointer(e);
    const wasMoved = drag.moved;
    dragState.current = null;
    setIsDragging(false);
    // 没拖过（位移 < 5px）才当作点击 → 折叠 / 展开
    if (!wasMoved) onToggle();
  };

  const handlePointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    releasePointer(e);
    dragState.current = null;
    setIsDragging(false);
  };

  // 圆球 ↔ 矩形切换后尺寸变了：按新尺寸重新夹紧，边缘超出屏幕就自动修正回容器内
  useEffect(() => {
    setPos((current) => {
      if (!current) return current;
      const clamped = clampToContainer(current.x, current.y, targetW, targetH);
      return clamped.x === current.x && clamped.y === current.y ? current : clamped;
    });
  }, [collapsed, size, targetW, targetH, clampToContainer]);

  // ======= 3. 渲染：画面层常驻挂载，折叠时只隐藏不卸载 =======
  const live = videoOn && !simulated && Boolean(stream);
  const sizeCls = collapsed ? dims.collapsed : dims.expanded;
  const cursorCls = draggable ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : '';
  // 折叠时外层不再裁切，展开角标贴着圆球边也不会被切掉
  const overflowCls = collapsed ? 'overflow-visible' : 'overflow-hidden';
  // 拖过之后用内联坐标定位：必须把 className 里的 right / bottom 置为 auto，否则两边打架
  const positionStyle = pos
    ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' }
    : undefined;

  return (
    <div
      ref={rootRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      style={positionStyle}
      aria-label={collapsed ? '展开视频小窗' : '折叠视频小窗'}
      className={`absolute z-40 touch-none select-none bg-stone-900 shadow-lg ring-2 ring-white/70 transition-[width,height,border-radius] duration-200 ${sizeCls} ${overflowCls} ${cursorCls} ${className}`}
    >
      {/* 画面层：折叠时只加 opacity-0 / pointer-events-none，<video> 始终留在 DOM 里 */}
      <div className={`h-full w-full ${collapsed ? 'pointer-events-none opacity-0' : ''}`}>
        {live ? (
          <video ref={bindVideo} autoPlay muted playsInline className="h-full w-full object-cover" />
        ) : videoOn ? (
          <SimulatedVideo name={name} seconds={seconds} micOn={micOn} compact={size === 'sm'} />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-white/80">
            <VideoOff className={size === 'sm' ? 'h-5 w-5' : 'h-7 w-7'} />
            {size === 'md' && <span className="text-[11px] font-bold">摄像头已关</span>}
          </div>
        )}
      </div>

      {/* 折叠态：100% 不透明的纯色圆球，彻底盖住背后画面 */}
      {collapsed && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-full bg-stone-800">
          <span className="text-[15px] font-extrabold leading-none text-white">{name.slice(0, 1)}</span>
          <span className="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-white text-stone-700 shadow">
            <Maximize2 className="h-2.5 w-2.5" />
          </span>
        </div>
      )}

      {/* 展开态：拖拽小横条 + 计时条 + 折叠图标 */}
      {!collapsed && (
        <>
          {draggable && (
            <div className="pointer-events-none absolute left-1/2 top-1 z-20 h-[4px] w-5 -translate-x-1/2 rounded-full bg-white/40" />
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/50 px-1.5 py-0.5 text-[10px] font-bold text-white">
            <span>{formatDuration(seconds)}</span>
            {!micOn && <MicOff className="h-3 w-3 text-red-300" />}
          </div>
          <div className="pointer-events-none absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/45 text-white">
            <Minimize2 className="h-3 w-3" />
          </div>
        </>
      )}
    </div>
  );
}
