import { useId, type CSSProperties } from 'react';
import { Volume2 } from 'lucide-react';
import type { Annotation } from '../types';
import { edgePointToward } from '../utils/geometry';

/** 屏幕的逻辑尺寸。SVG viewBox 用它，百分比坐标乘以这两个系数即得 viewBox 坐标 */
const UNIT_X = 3.4;
const UNIT_Y = 6.9;
const BOUNCE = 10;

function GuideArrow({ annotation, markerId }: { annotation: Annotation; markerId: string }) {
  const { tail } = annotation;
  const edge = edgePointToward(annotation, tail);
  const x1 = tail.x * UNIT_X;
  const y1 = tail.y * UNIT_Y;
  const x2 = edge.x * UNIT_X;
  const y2 = edge.y * UNIT_Y;
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 1) return null;
  const style = {
    '--bx': `${((x2 - x1) / length) * BOUNCE}px`,
    '--by': `${((y2 - y1) / length) * BOUNCE}px`,
  } as CSSProperties;
  return (
    <g className="animate-guide-arrow" style={style}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#ffffff" strokeWidth={10} />
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="#EF4444"
        strokeWidth={5}
        strokeLinecap="round"
        markerEnd={`url(#${markerId})`}
      />
    </g>
  );
}

function GuideBox({ annotation }: { annotation: Annotation }) {
  return (
    <div
      className="animate-guide-blink absolute rounded-[10px] border-[4px] border-guide bg-guide/10"
      style={{
        left: `${annotation.x}%`,
        top: `${annotation.y}%`,
        width: `${annotation.w}%`,
        height: `${annotation.h}%`,
      }}
    >
      <span className="animate-guide-ring absolute inset-0 rounded-[10px] border-[4px] border-guide" />
    </div>
  );
}

function GuideBubble({ annotation, onRead }: { annotation: Annotation; onRead?: (text: string) => void }) {
  const { tail } = annotation;
  const fromAbove = tail.y <= annotation.y + annotation.h / 2;
  // 定位交给外层：弹入动画的最后一帧会覆盖 transform，不能和 translate 写在同一个元素上
  const style: CSSProperties = fromAbove
    ? { bottom: `${Math.min(100 - (tail.y - 1.5), 83)}%` }
    : { top: `${Math.min(tail.y + 1.5, 83)}%` };
  return (
    <div className="absolute inset-x-0 flex justify-center" style={style}>
      <div className="animate-pop-in max-w-[286px] rounded-2xl bg-guide px-4 py-3 text-[20px] font-bold leading-snug text-white shadow-xl">
        {annotation.badge && <span className="mb-1 block text-[14px] font-bold opacity-90">{annotation.badge}</span>}
        {annotation.message}
        {onRead && (
          <button
            type="button"
            onClick={() => onRead(annotation.message)}
            className="pointer-events-auto mt-2 flex items-center gap-1 rounded-lg bg-white/20 px-2 py-1 text-[14px] font-bold active:bg-white/30"
          >
            <Volume2 className="h-4 w-4" />
            点此朗读
          </button>
        )}
      </div>
    </div>
  );
}

interface AnnotationLayerProps {
  annotations: Annotation[];
  /** 手动朗读气泡文字；子女端镜像里不传 */
  onRead?: (text: string) => void;
}

/** 指引浮层：脉冲闪烁红框 + 跳动箭头 + 大号气泡文字。全部使用百分比坐标，不拦截父母的点击 */
export function AnnotationLayer({ annotations, onRead }: AnnotationLayerProps) {
  const markerId = `guide-arrowhead-${useId().replace(/:/g, '')}`;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 340 690" preserveAspectRatio="none">
        <defs>
          <marker
            id={markerId}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="4.4"
            markerHeight="4.4"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="#EF4444" />
          </marker>
        </defs>
        {annotations.map((annotation) => (
          <GuideArrow key={annotation.id} annotation={annotation} markerId={markerId} />
        ))}
      </svg>
      {annotations.map((annotation) => (
        <GuideBox key={annotation.id} annotation={annotation} />
      ))}
      {annotations.map((annotation) => (
        <GuideBubble key={annotation.id} annotation={annotation} onRead={onRead} />
      ))}
    </div>
  );
}
