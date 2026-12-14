import { useId, type CSSProperties } from 'react';
import type { Annotation } from '../types';
import { clamp, edgePointToward } from '../utils/geometry';

/** 屏幕的逻辑尺寸。SVG viewBox 用它，百分比坐标乘以这两个系数即得 viewBox 坐标 */
const UNIT_X = 3.4;
const UNIT_Y = 6.9;
const BOUNCE = 10;
/** 气泡最多占屏幕宽度的 84%，中心点限制在 45%–55% 之间就不会溢出屏幕 */
const BUBBLE_CENTER_MIN = 45;
const BUBBLE_CENTER_MAX = 55;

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

function GuideBubble({ annotation }: { annotation: Annotation }) {
  const { tail } = annotation;
  const fromAbove = tail.y <= annotation.y + annotation.h / 2;
  const style: CSSProperties = fromAbove
    ? { left: `${clamp(tail.x, BUBBLE_CENTER_MIN, BUBBLE_CENTER_MAX)}%`, top: `${Math.max(tail.y - 1.5, 17)}%`, transform: 'translate(-50%, -100%)' }
    : { left: `${clamp(tail.x, BUBBLE_CENTER_MIN, BUBBLE_CENTER_MAX)}%`, top: `${Math.min(tail.y + 1.5, 83)}%`, transform: 'translate(-50%, 0)' };
  return (
    <div
      className="animate-pop-in absolute max-w-[84%] rounded-2xl bg-guide px-4 py-3 text-[20px] font-bold leading-snug text-white shadow-xl"
      style={style}
    >
      {annotation.message}
    </div>
  );
}

interface AnnotationLayerProps {
  annotations: Annotation[];
  tip: string | null;
}

/** 指引浮层：脉冲闪烁红框 + 跳动箭头 + 大号气泡文字。全部使用百分比坐标，不拦截父母的点击 */
export function AnnotationLayer({ annotations, tip }: AnnotationLayerProps) {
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
        <GuideBubble key={annotation.id} annotation={annotation} />
      ))}
      {tip && (
        <div className="animate-pop-in absolute inset-x-3 top-[40px] rounded-2xl bg-guide px-4 py-3 text-white shadow-xl">
          <span className="block text-[14px] font-bold opacity-85">孩子的提示</span>
          <span className="block text-[20px] font-bold leading-snug">{tip}</span>
        </div>
      )}
    </div>
  );
}
