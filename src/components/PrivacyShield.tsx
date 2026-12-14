import { Lock } from 'lucide-react';
import type { Zone } from '../types';

/** 隐私区域脱敏蒙版：高斯模糊 + 马赛克底纹，只出现在子女端画面上 */
export function PrivacyShield({ zones }: { zones: Zone[] }) {
  if (zones.length === 0) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {zones.map((zone) => (
        <div
          key={zone.id}
          className="privacy-mosaic absolute overflow-hidden rounded-lg border-2 border-violet-500"
          style={{
            left: `${zone.x}%`,
            top: `${zone.y}%`,
            width: `${zone.w}%`,
            height: `${zone.h}%`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * 脱敏区域的文字标签。渲染在缩小镜像之外的同坐标层上，
 * 这样镜像缩放后标签字号仍然清晰可读。
 */
export function PrivacyLabels({ zones }: { zones: Zone[] }) {
  return (
    <>
      {zones
        .filter((zone) => zone.h >= 7 && zone.y > 15)
        .map((zone) => (
          <span
            key={zone.id}
            className="pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-violet-700/90 px-2 py-0.5 text-[11px] font-bold text-white"
            style={{ left: `${zone.x + zone.w / 2}%`, top: `${zone.y + zone.h / 2}%` }}
          >
            <Lock className="h-3 w-3" />
            {zone.label}已脱敏
          </span>
        ))}
    </>
  );
}
