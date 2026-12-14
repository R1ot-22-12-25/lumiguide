import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import {
  Eraser,
  Lightbulb,
  MessageCircle,
  MousePointerClick,
  PhoneCall,
  PhoneOff,
  Send,
  ShieldCheck,
  Smartphone,
  SquareDashedMousePointer,
  Undo2,
} from 'lucide-react';
import { DEFAULT_GUIDE_MESSAGE, QUICK_PHRASES } from '../data/scenarios';
import { useZoneRects } from '../hooks/useZoneRects';
import { useGuide } from '../store/useGuideStore';
import {
  boxAround,
  defaultTail,
  intersects,
  pointerToPercent,
  rectFromPoints,
  snapToZone,
} from '../utils/geometry';
import type { AnnotationKind, AnnotationTool, CallState, PercentRect, Point } from '../types';
import { ParentScreen } from './ParentScreen';
import {
  CHILD_FOOTER_HEIGHT,
  CHILD_SCREEN_HEIGHT,
  PARENT_SCREEN_HEIGHT,
  PhoneFrame,
  SCREEN_WIDTH,
} from './PhoneFrame';
import { PrivacyLabels, PrivacyShield } from './PrivacyShield';

/** 子女端画面是父母端屏幕的缩小镜像。标注用百分比坐标，缩小后红框位置依然精确对应 */
const MIRROR_SCALE = CHILD_SCREEN_HEIGHT / PARENT_SCREEN_HEIGHT;
const MIRROR_WIDTH = SCREEN_WIDTH * MIRROR_SCALE;
const MIRROR_HEIGHT = CHILD_SCREEN_HEIGHT;
/** 拖动超过这个距离（百分比）才算画框，否则按点击处理 */
const DRAG_THRESHOLD = 3;

function ChildStandby({
  callState,
  onAccept,
  onDecline,
}: {
  callState: CallState;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-slate-50 px-5 pt-6">
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-elder-orange text-white">
          <Lightbulb className="h-6 w-6" />
        </div>
        <div>
          <p className="text-[17px] font-bold text-slate-800">指路灯 · 子女端</p>
          <p className="text-[12px] text-slate-500">异地也能教爸妈用手机</p>
        </div>
      </div>

      {callState === 'ringing' ? (
        <div className="animate-pop-in mt-8 rounded-3xl bg-white p-6 text-center shadow-lg ring-1 ring-slate-200">
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-elder-green text-[36px] font-extrabold text-white">
            <span className="animate-call-ring absolute inset-0 rounded-full" />
            妈
          </div>
          <p className="mt-5 text-[22px] font-extrabold text-slate-800">妈妈想请你帮忙</p>
          <p className="mt-1 text-[15px] text-slate-500">接通后可以看到她的屏幕，画框教她点哪里</p>
          <button
            type="button"
            onClick={onAccept}
            className="mt-6 flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-elder-green text-[20px] font-bold text-white"
          >
            <PhoneCall className="h-5 w-5" />
            接通
          </button>
          <button
            type="button"
            onClick={onDecline}
            className="mt-2 h-[44px] w-full rounded-2xl text-[16px] font-bold text-slate-400 hover:bg-slate-100"
          >
            稍后再说
          </button>
        </div>
      ) : (
        <div className="mt-10 rounded-3xl border-2 border-dashed border-slate-300 px-5 py-10 text-center">
          <Smartphone className="mx-auto h-12 w-12 text-slate-300" />
          <p className="mt-3 text-[18px] font-bold text-slate-600">等待父母发起求助</p>
          <p className="mt-1 text-[14px] leading-relaxed text-slate-400">
            妈妈在首页点「喊孩子指路」后，这里会收到协助请求
          </p>
        </div>
      )}
    </div>
  );
}

interface ToolbarProps {
  tool: AnnotationTool;
  onTool: (tool: AnnotationTool) => void;
  draft: string;
  onDraft: (value: string) => void;
  onSend: () => void;
  onPhrase: (phrase: string) => void;
  onUndo: () => void;
  onClear: () => void;
  hasAnnotations: boolean;
  shieldOn: boolean;
  onHangUp: () => void;
}

function ToolButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-full flex-1 items-center justify-center gap-1 rounded-lg border text-[12px] font-bold ${
        active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function Toolbar({ tool, onTool, draft, onDraft, onSend, onPhrase, onUndo, onClear, hasAnnotations, shieldOn, onHangUp }: ToolbarProps) {
  return (
    <div className="flex h-full flex-col gap-1.5 border-t-2 border-slate-200 bg-slate-50 px-3 py-2">
      <div className="flex h-[28px] items-center gap-2">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
        <span className="flex-1 text-[12px] font-bold text-slate-700">已接通 · 正在看妈妈的屏幕</span>
        {shieldOn && (
          <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-bold text-violet-700">保护盾</span>
        )}
        <button
          type="button"
          onClick={onHangUp}
          className="flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-bold text-red-600 hover:bg-red-50"
        >
          <PhoneOff className="h-3.5 w-3.5" />
          挂断
        </button>
      </div>

      <div className="flex h-[40px] items-center gap-1.5">
        <ToolButton
          active={tool === 'point'}
          onClick={() => onTool('point')}
          icon={<MousePointerClick className="h-4 w-4 shrink-0" />}
        >
          点一点高亮红框
        </ToolButton>
        <ToolButton
          active={tool === 'arrow'}
          onClick={() => onTool('arrow')}
          icon={<SquareDashedMousePointer className="h-4 w-4 shrink-0" />}
        >
          画框/指向箭头
        </ToolButton>
        <button
          type="button"
          onClick={onUndo}
          disabled={!hasAnnotations}
          aria-label="撤销上一条标注"
          className="flex h-full w-[34px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:text-slate-300"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={!hasAnnotations}
          aria-label="清空全部标注"
          className="flex h-full w-[34px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:text-slate-300"
        >
          <Eraser className="h-4 w-4" />
        </button>
      </div>

      <div className="flex h-[38px] items-center gap-1.5">
        <input
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onSend();
          }}
          placeholder="输入要告诉爸妈的话…"
          className="h-full min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-800 outline-none focus:border-slate-500"
        />
        <button
          type="button"
          onClick={onSend}
          disabled={!draft.trim()}
          className="flex h-full items-center gap-1 rounded-lg bg-slate-900 px-3 text-[13px] font-bold text-white disabled:bg-slate-300"
        >
          <Send className="h-3.5 w-3.5" />
          发送
        </button>
      </div>

      {QUICK_PHRASES.map((phrase) => (
        <button
          key={phrase}
          type="button"
          onClick={() => onPhrase(phrase)}
          className="flex h-[26px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 text-left text-[12px] text-slate-700 hover:bg-slate-100"
        >
          <MessageCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{phrase}</span>
        </button>
      ))}

      <p className="text-[11px] text-slate-400">
        {tool === 'point'
          ? '点一下画面：父母端出现红框、箭头和气泡，并朗读'
          : '按住拖动画框：父母端出现红框和指向箭头'}
      </p>
    </div>
  );
}

export function ChildPhone() {
  const { state, setCallState, addAnnotation, sendVoiceMessage, removeAnnotation, clearAnnotations } = useGuide();
  const [tool, setTool] = useState<AnnotationTool>('point');
  const [draft, setDraft] = useState('');
  const [drag, setDrag] = useState<{ from: Point; to: Point } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const { targets, privacy } = useZoneRects(screenRef);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const toPercent = (event: PointerEvent<HTMLDivElement>) =>
    pointerToPercent(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());

  const commit = (kind: AnnotationKind, rect: PercentRect) => {
    if (privacy.some((zone) => intersects(rect, zone))) {
      setNotice('隐私区域已脱敏，无法标注');
      return;
    }
    addAnnotation({ kind, rect, tail: defaultTail(rect), message: draft.trim() || DEFAULT_GUIDE_MESSAGE });
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = toPercent(event);
    setDrag({ from: point, to: point });
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    setDrag({ ...drag, to: toPercent(event) });
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const to = toPercent(event);
    setDrag(null);
    const dragged = Math.abs(to.x - drag.from.x) > DRAG_THRESHOLD || Math.abs(to.y - drag.from.y) > DRAG_THRESHOLD;
    if (tool === 'arrow' && dragged) {
      commit('arrow', rectFromPoints(drag.from, to));
      return;
    }
    commit(tool, snapToZone(to, targets) ?? boxAround(to));
  };

  const handleSend = () => {
    const text = draft.trim();
    if (!text) return;
    sendVoiceMessage(text);
    setDraft('');
  };

  const handlePhrase = (phrase: string) => {
    if (state.annotations.length > 0) {
      sendVoiceMessage(phrase);
      return;
    }
    setDraft(phrase);
    setNotice('提示语已填好，请点画面上的目标');
  };

  const latest = state.annotations[state.annotations.length - 1];

  if (state.callState !== 'connected') {
    return (
      <PhoneFrame
        tag="子女端 · 女儿的手机"
        tone="child"
        screenHeight={CHILD_SCREEN_HEIGHT}
        footerHeight={CHILD_FOOTER_HEIGHT}
        footer={
          <div className="flex h-full items-center justify-center border-t-2 border-slate-200 bg-slate-50 px-6 text-center">
            <p className="text-[13px] text-slate-400">未接通时，父母的手机画面不会传到子女端</p>
          </div>
        }
      >
        <ChildStandby
          callState={state.callState}
          onAccept={() => setCallState('connected')}
          onDecline={() => setCallState('idle')}
        />
      </PhoneFrame>
    );
  }

  const preview = drag && tool === 'arrow' ? rectFromPoints(drag.from, drag.to) : null;

  return (
    <PhoneFrame
      tag="子女端 · 女儿的手机"
      tone="child"
      screenHeight={CHILD_SCREEN_HEIGHT}
      footerHeight={CHILD_FOOTER_HEIGHT}
      footer={
        <Toolbar
          tool={tool}
          onTool={setTool}
          draft={draft}
          onDraft={setDraft}
          onSend={handleSend}
          onPhrase={handlePhrase}
          onUndo={() => latest && removeAnnotation(latest.id)}
          onClear={clearAnnotations}
          hasAnnotations={state.annotations.length > 0}
          shieldOn={privacy.length > 0}
          onHangUp={() => setCallState('idle')}
        />
      }
    >
      <div className="relative h-full w-full overflow-hidden bg-slate-900">
        <div className="flex h-full w-full justify-center">
          <div className="relative" style={{ width: MIRROR_WIDTH, height: MIRROR_HEIGHT }}>
            <div
              ref={screenRef}
              className="absolute left-0 top-0 origin-top-left"
              style={{ width: SCREEN_WIDTH, height: PARENT_SCREEN_HEIGHT, transform: `scale(${MIRROR_SCALE})` }}
            >
              <ParentScreen mode="mirror" />
              <PrivacyShield zones={privacy} />
            </div>
            <div
              className="absolute inset-0 cursor-crosshair touch-none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={() => setDrag(null)}
            />
            <PrivacyLabels zones={privacy} />
            {preview && (
              <div
                className="pointer-events-none absolute rounded border-2 border-dashed border-red-500 bg-red-500/10"
                style={{
                  left: `${preview.x}%`,
                  top: `${preview.y}%`,
                  width: `${preview.w}%`,
                  height: `${preview.h}%`,
                }}
              />
            )}
          </div>
        </div>

        {privacy.length > 0 && (
          <div
            key={state.sceneId}
            className="animate-pop-in pointer-events-none absolute left-2 right-2 top-[46px] z-20 flex items-center gap-2 rounded-xl bg-violet-600 px-3 py-2 text-white shadow-lg"
          >
            <ShieldCheck className="h-5 w-5 shrink-0" />
            <p className="text-[12px] font-bold leading-snug">
              隐私保护盾已生效：敏感输入区域已自动对子女端脱敏
            </p>
          </div>
        )}

        {notice && (
          <p className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-900/90 px-3 py-1.5 text-[12px] font-bold text-white">
            {notice}
          </p>
        )}
      </div>
    </PhoneFrame>
  );
}
