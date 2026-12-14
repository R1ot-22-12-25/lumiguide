import { useLayoutEffect, useState, type RefObject } from 'react';
import type { Zone } from '../types';

interface ZoneRects {
  /** 带 data-zone 的可交互元素，子女端红框会吸附到它们 */
  targets: Zone[];
  /** 带 data-privacy-zone 的敏感元素，子女端自动脱敏 */
  privacy: Zone[];
}

const EMPTY: ZoneRects = { targets: [], privacy: [] };

function collect(root: HTMLElement, attribute: string): Zone[] {
  const base = root.getBoundingClientRect();
  return Array.from(root.querySelectorAll<HTMLElement>(`[${attribute}]`)).map((el) => {
    const rect = el.getBoundingClientRect();
    return {
      id: el.getAttribute(attribute) ?? '',
      label: el.getAttribute(`${attribute}-label`) ?? '',
      x: ((rect.left - base.left) / base.width) * 100,
      y: ((rect.top - base.top) / base.height) * 100,
      w: (rect.width / base.width) * 100,
      h: (rect.height / base.height) * 100,
    };
  });
}

/**
 * 测量容器内带 data-zone / data-privacy-zone 的元素，换算成相对容器的百分比矩形。
 * 场景切换、弹窗开关都会改变布局，所以每次渲染后都重新测量；结果没变时不更新 state。
 */
export function useZoneRects(rootRef: RefObject<HTMLElement | null>): ZoneRects {
  const [zones, setZones] = useState<ZoneRects>(EMPTY);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const base = root.getBoundingClientRect();
    if (base.width === 0 || base.height === 0) return;
    const next: ZoneRects = {
      targets: collect(root, 'data-zone'),
      privacy: collect(root, 'data-privacy-zone'),
    };
    setZones((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  });

  return zones;
}
