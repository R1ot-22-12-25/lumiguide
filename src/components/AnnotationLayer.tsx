import { useId, type CSSProperties, type ReactNode } from 'react';
import { Volume2 } from 'lucide-react';
import type { Annotation } from '../types';
import { edgePointToward } from '../utils/geometry';

/** 屏幕的逻辑尺寸。SVG viewBox 用它，百分比坐标乘以这两个系数即得 viewBox 坐标 */
const UNIT_X = 3.4;
const UNIT_Y = 6.9;
const BOUNCE = 10;
/** 顶部进度条 + 指引条约占屏幕高度的 18%，加上胶囊自身高度：红框顶部高于这个比例时胶囊不往上放 */
const TOP_LIMIT = 25;
/** 胶囊自身宽度约 17%：放到红框左侧时左边要留够位置 */
const LEFT_ROOM = 20;
/** 放到红框下方时，底部要留够位置 */
const BOTTOM_ROOM = 92;
/** 红框右边缘超过这个比例就算靠右：胶囊改放左侧，避免被屏幕右边缘裁掉 */
const RIGHT_LIMIT = 72;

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

function GuideBox({ annotation, children }: { annotation: Annotation; children?: ReactNode }) {
  return (
    <div
      className="absolute"
      style={{
        left: `${annotation.x}%`,
        top: `${annotation.y}%`,
        width: `${annotation.w}%`,
        height: `${annotation.h}%`,
      }}
    >
      <div className="animate-guide-blink absolute inset-0 rounded-[10px] border-[4px] border-guide bg-guide/10">
        <span className="animate-guide-ring absolute inset-0 rounded-[10px] border-[4px] border-guide" />
      </div>
      {children}
    </div>
  );
}

/**
 * 回放模式的极短胶囊：只说「点这里」，完整说明在顶部指引条里。
 * 靠上的红框放下方、靠右的红框放左侧，箭头从上方来时也放下方：
 * 不压顶部指引条、不压红框、不被屏幕边缘裁掉。
 */
function GuideCapsule({ annotation }: { annotation: Annotation }) {
  const center = annotation.x + annotation.w / 2;
  const nearTop = annotation.y < TOP_LIMIT;
  const nearRight = annotation.x + annotation.w > RIGHT_LIMIT;
  const roomLeft = annotation.x > LEFT_ROOM;
  const roomBelow = annotation.y + annotation.h < BOTTOM_ROOM;
  const arrowFromAbove = annotation.tail.y <= annotation.y + annotation.h / 2;
  const side = nearTop
    ? roomBelow || !roomLeft
      ? 'below'
      : 'left'
    : nearRight && roomLeft
      ? 'left'
      : arrowFromAbove && roomBelow
        ? 'below'
        : 'above';
  const align = center > 70 ? 'right-0' : center < 30 ? 'left-0' : 'left-1/2 -translate-x-1/2';
  const position =
    side === 'below'
      ? `top-full mt-1.5 ${align}`
      : side === 'left'
        ? 'right-full top-1/2 mr-1.5 -translate-y-1/2'
        : `bottom-full mb-1.5 ${align}`;
  return (
    <span
      className={`absolute whitespace-nowrap rounded-full bg-guide px-2 py-0.5 text-[13px] font-extrabold leading-tight text-white shadow-md ${position}`}
    >
      点这里
    </span>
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

/**
 * 指引浮层：脉冲闪烁红框 + 跳动箭头 + 文字。子女手动标注带大号气泡；
 * 指南回放（source === 'guide'）不重复渲染气泡，只留一个「点这里」胶囊。全部使用百分比坐标，不拦截父母的点击
 */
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
        <GuideBox key={annotation.id} annotation={annotation}>
          {annotation.source === 'guide' && <GuideCapsule annotation={annotation} />}
        </GuideBox>
      ))}
      {annotations
        .filter((annotation) => annotation.source !== 'guide')
        .map((annotation) => (
          <GuideBubble key={annotation.id} annotation={annotation} onRead={onRead} />
        ))}
    </div>
  );
}
