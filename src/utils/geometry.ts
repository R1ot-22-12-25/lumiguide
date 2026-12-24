import type { PercentRect, Point, Zone } from '../types';

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** 把指针位置换算成相对某个容器的百分比坐标（0–100） */
export function pointerToPercent(clientX: number, clientY: number, rect: DOMRect): Point {
  return {
    x: clamp(((clientX - rect.left) / rect.width) * 100, 0, 100),
    y: clamp(((clientY - rect.top) / rect.height) * 100, 0, 100),
  };
}

/**
 * 真实屏幕画面（sceneId === 'screenshot'）专用：
 * 标注坐标必须以图片实际绘制的内容矩形为基准（扣掉 object-contain 的黑边留白），
 * 这样子女端画的红框才能与安卓真机的整屏像素 1:1 对应。量不到内容矩形时退回容器矩形。
 */
export function shotContentRect(root: HTMLElement | null, fallback: DOMRect): DOMRect {
  const rect = root?.querySelector<HTMLElement>('[data-shot-content]')?.getBoundingClientRect();
  return rect && rect.width > 0 && rect.height > 0 ? rect : fallback;
}

export function containsPoint(rect: PercentRect, point: Point, tolerance = 0): boolean {
  return (
    point.x >= rect.x - tolerance &&
    point.x <= rect.x + rect.w + tolerance &&
    point.y >= rect.y - tolerance &&
    point.y <= rect.y + rect.h + tolerance
  );
}

export function intersects(a: PercentRect, b: PercentRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function rectFromPoints(a: Point, b: Point): PercentRect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}

/** 点高亮工具：点到可交互区域附近时，红框自动吸附到该元素的真实边界 */
export function snapToZone(point: Point, zones: Zone[], tolerance = 3): Zone | null {
  const hits = zones.filter((zone) => containsPoint(zone, point, tolerance));
  // 区域重叠时（例如弹窗盖在列表上）取面积最小的，保证吸附到最精确的那个
  return hits.sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
}

/** 没有可吸附元素时，以点击处为中心的默认红框尺寸 */
export const DEFAULT_BOX = { w: 36, h: 10 };

export function boxAround(point: Point, size = DEFAULT_BOX): PercentRect {
  return {
    x: clamp(point.x - size.w / 2, 0, 100 - size.w),
    y: clamp(point.y - size.h / 2, 0, 100 - size.h),
    w: size.w,
    h: size.h,
  };
}

/** 箭头起点与目标区域之间留出的间距（百分比） */
const TAIL_GAP = 13;

/** 点高亮工具：箭头默认从目标区域正上方（空间不够时从正下方）指向目标 */
export function defaultTail(rect: PercentRect): Point {
  const cx = rect.x + rect.w / 2;
  const fitsAbove = rect.y >= TAIL_GAP + 9;
  const fitsBelow = rect.y + rect.h + TAIL_GAP + 9 <= 100;
  if (fitsAbove || !fitsBelow) {
    return { x: cx, y: Math.max(rect.y - TAIL_GAP, 2) };
  }
  return { x: cx, y: rect.y + rect.h + TAIL_GAP };
}

/** 箭头终点：从目标区域中心朝箭头起点方向，落在区域边界上的那一点 */
export function edgePointToward(rect: PercentRect, from: Point): Point {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const dx = from.x - cx;
  const dy = from.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const k = Math.min(
    dx === 0 ? Infinity : rect.w / 2 / Math.abs(dx),
    dy === 0 ? Infinity : rect.h / 2 / Math.abs(dy),
  );
  return { x: cx + dx * k, y: cy + dy * k };
}
