import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { DEFAULT_GUIDE_MESSAGE } from '../data/scenarios';
import { containsSensitiveWords } from '../data/savedGuides';
import { useRoomSync } from '../hooks/useRoomSync';
import { useZoneRects } from '../hooks/useZoneRects';
import { useGuide } from '../store/useGuideStore';
import { playRing } from '../utils/sound';
import {
  boxAround,
  defaultTail,
  intersects,
  pointerToPercent,
  rectFromPoints,
  shotContentRect,
  snapToZone,
} from '../utils/geometry';
import type { AnnotationKind, AnnotationTool, PercentRect, Point, Zone } from '../types';
import { ParentScreen } from './ParentScreen';
import {
  CHILD_FOOTER_HEIGHT,
  CHILD_SCREEN_HEIGHT,
  PARENT_SCREEN_HEIGHT,
  PhoneFrame,
  SCREEN_WIDTH,
} from './PhoneFrame';
import { PrivacyLabels, PrivacyShield } from './PrivacyShield';
import { AnnotationToolbar } from './child/AnnotationToolbar';
import { ChildAlertCard } from './child/ChildAlertCard';
import { ChildStandby } from './child/ChildStandby';
import { SaveGuidePanel } from './child/SaveGuidePanel';
import { pickCallVideo, useCallMediaState } from './call/CallMediaProvider';
import { VideoFloat } from './call/VideoFloat';

/** 另一位长辈也打来了：柔和的排队提示，点一下就切过去，不打断当前通话 */
function ElderQueueBar() {
  const { queuedElders, switchToElder, link, mobile, desktopForced } = useRoomSync();
  if (queuedElders.length === 0) return null;
  const [next, ...rest] = queuedElders;
  // 真机全屏时左上角有设置入口：提示条整体右移，别压住它
  const native = !desktopForced && (link !== null || mobile);
  return (
    <div
      className={`absolute right-[76px] top-2 z-30 flex items-center gap-2 rounded-2xl bg-amber-50/95 px-2.5 py-2 shadow-lg ring-1 ring-amber-200 ${
        native ? 'left-9' : 'left-2'
      }`}
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 text-[13px] font-extrabold text-white">
        {next.slice(0, 1)}
      </span>
      <p className="min-w-0 flex-1 text-[11px] font-bold leading-snug text-amber-900">
        {next}也打来了{rest.length > 0 ? `，另有 ${rest.length} 位排队` : '，正在排队'}
      </p>
      <button
        type="button"
        onClick={() => switchToElder(next)}
        className="h-7 shrink-0 rounded-full bg-amber-500 px-2 text-[11px] font-extrabold text-white"
      >
        先接{next}
      </button>
    </div>
  );
}

/** 长辈拿不准当前页面：顶部轻提醒横幅。整条不拦截触摸，子女可以直接在实时画面上画红框指路 */
function ElderHelpBanner() {
  const { elderHelp, dismissElderHelp } = useRoomSync();
  if (!elderHelp) return null;
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 z-40 flex justify-center">
      <div className="animate-pop-in flex w-full items-center gap-2 rounded-2xl bg-amber-500 px-3 py-2 text-white shadow-lg">
        <p className="min-w-0 flex-1 text-[12px] font-extrabold leading-snug">
          {elderHelp.elderName}拿不准当前页面，发来截图请你帮忙看看
          {elderHelp.summary && (
            <span className="mt-0.5 block text-[11px] font-bold text-amber-50">{elderHelp.summary}</span>
          )}
        </p>
        <button
          type="button"
          onClick={dismissElderHelp}
          className="pointer-events-auto h-7 shrink-0 rounded-full bg-white/25 px-2 text-[11px] font-extrabold"
        >
          知道了
        </button>
      </div>
    </div>
  );
}

/** 子女端画面是父母端屏幕的缩小镜像。标注用百分比坐标，缩小后红框位置依然精确对应 */
const MIRROR_SCALE = CHILD_SCREEN_HEIGHT / PARENT_SCREEN_HEIGHT;
/** 拖动超过这个距离（百分比）才算画框，否则按点击处理 */
const DRAG_THRESHOLD = 3;

export function ChildPhone({ fullscreen = false }: { fullscreen?: boolean }) {
  const {
    state,
    setCallState,
    addAnnotation,
    sendVoiceMessage,
    removeAnnotation,
    clearAnnotations,
    guardScreen,
    toggleMic,
    toggleVideo,
    setSpeechOn,
  } = useGuide();
  const [tool, setTool] = useState<AnnotationTool>('point');
  const [draft, setDraft] = useState('');
  const [drag, setDrag] = useState<{ from: Point; to: Point } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const [previewCollapsed, setPreviewCollapsed] = useState(false);
  const screenRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const { targets, privacy } = useZoneRects(screenRef);
  const call = useCallMediaState();
  const video = pickCallVideo(call, state.videoOn);
  // 镜像区按实际可用高度等比缩放：桌面固定尺寸下正好是原来的 0.62，真机全屏时自动放大
  const [area, setArea] = useState({ width: 0, height: 0 });
  const areaObserver = useRef<ResizeObserver | null>(null);
  const bindArea = useCallback((el: HTMLDivElement | null) => {
    areaObserver.current?.disconnect();
    areaObserver.current = null;
    if (!el) return;
    const update = () => setArea({ width: el.clientWidth, height: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    areaObserver.current = observer;
  }, []);
  const mirrorScale =
    area.height > 0
      ? Math.min(area.height / PARENT_SCREEN_HEIGHT, area.width / SCREEN_WIDTH, 1.15)
      : MIRROR_SCALE;
  const mirrorWidth = SCREEN_WIDTH * mirrorScale;
  const mirrorHeight = PARENT_SCREEN_HEIGHT * mirrorScale;

  // 长辈来电时响一声温和提示音
  useEffect(() => {
    if (state.callState !== 'ringing') return;
    playRing();
  }, [state.callState]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // 真实屏幕画面（上传截图 / 安卓真机实时帧）必须按 <img> 实际绘制的内容矩形换算，
  // 画出来的红框才能与真机整屏像素 1:1 对应；内置场景沿用屏幕容器
  const toPercent = (event: PointerEvent<HTMLDivElement>) => {
    const base = event.currentTarget.getBoundingClientRect();
    const rect = state.sceneId === 'screenshot' ? shotContentRect(screenRef.current, base) : base;
    return pointerToPercent(event.clientX, event.clientY, rect);
  };

  const commit = (kind: AnnotationKind, rect: PercentRect, zone: Zone | null) => {
    if (privacy.some((item) => intersects(rect, item))) {
      setNotice('隐私区域已脱敏，无法标注');
      return;
    }
    const message = draft.trim() || DEFAULT_GUIDE_MESSAGE;
    // 画面上有密码、验证码等脱敏区域，或提示语里带敏感词时，这一步不录进爸妈指南
    const sensitive = privacy.length > 0 || containsSensitiveWords(message);
    addAnnotation({
      kind,
      rect,
      tail: defaultTail(rect),
      message,
      sensitive,
      zoneId: zone?.id ?? null,
      zoneLabel: zone?.label ?? null,
      // 真机实时画面下，新框直接顶掉旧框，屏幕上不留过期的红框
      replace: state.isLiveNativeStream,
    });
    if (sensitive) setNotice('这一步涉及密码/验证码，不会存进爸妈指南');
    // 这一步落在疑似诈骗页面上时，给父母盖上反诈红灯提醒
    void guardScreen(targets);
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
      commit('arrow', rectFromPoints(drag.from, to), null);
      return;
    }
    const zone = snapToZone(to, targets);
    commit(tool, zone ?? boxAround(to), zone);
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
        fullscreen={fullscreen}
        footer={
          <div className="flex h-full items-center justify-center border-t-2 border-slate-200 bg-slate-50 px-6 text-center">
            <p className="text-[13px] text-slate-400">未接通时，父母的手机画面不会传到子女端</p>
          </div>
        }
      >
        <div className="relative h-full">
          <ChildStandby
            callState={state.callState}
            elderName={state.activeElderName}
            onAccept={() => setCallState('connected')}
            onDecline={() => setCallState('idle')}
          />
          <ElderQueueBar />
          <ElderHelpBanner />
          <ChildAlertCard />
        </div>
      </PhoneFrame>
    );
  }

  const preview = drag && tool === 'arrow' ? rectFromPoints(drag.from, drag.to) : null;
  // 拖拽预览画在图片真实内容矩形里，和最终落下的红框完全重合
  const stageRect = stageRef.current?.getBoundingClientRect();
  const contentRect = stageRect ? shotContentRect(screenRef.current, stageRect) : null;
  const previewFrame =
    stageRect && contentRect
      ? {
          left: contentRect.left - stageRect.left,
          top: contentRect.top - stageRect.top,
          width: contentRect.width,
          height: contentRect.height,
        }
      : null;

  return (
    <PhoneFrame
      tag="子女端 · 女儿的手机"
      tone="child"
      screenHeight={CHILD_SCREEN_HEIGHT}
      footerHeight={CHILD_FOOTER_HEIGHT}
      fullscreen={fullscreen}
      footer={
        <AnnotationToolbar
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
          recordedCount={state.recorded.length}
          onOpenSave={() => setSaving(true)}
          micOn={state.micOn}
          videoOn={state.videoOn}
          speechOn={state.speechOn}
          onMic={toggleMic}
          onVideo={toggleVideo}
          onSpeech={() => setSpeechOn(!state.speechOn)}
          onHangUp={() => setCallState('idle')}
          tipOpen={tipOpen}
          onToggleTip={() => setTipOpen((open) => !open)}
        />
      }
    >
      <div ref={bindArea} className="relative h-full w-full overflow-hidden bg-slate-900">
        <div className="flex h-full w-full justify-center">
          <div className="relative" style={{ width: mirrorWidth, height: mirrorHeight }}>
            <div
              ref={screenRef}
              className="absolute left-0 top-0 origin-top-left"
              style={{ width: SCREEN_WIDTH, height: PARENT_SCREEN_HEIGHT, transform: `scale(${mirrorScale})` }}
            >
              <ParentScreen mode="mirror" />
              <PrivacyShield zones={privacy} />
            </div>
            <div
              ref={stageRef}
              className="absolute inset-0 cursor-crosshair touch-none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={() => setDrag(null)}
            />
            <PrivacyLabels zones={privacy} />
            {preview && previewFrame && (
              <div className="pointer-events-none absolute" style={previewFrame}>
                <div
                  className="absolute rounded border-2 border-dashed border-red-500 bg-red-500/10"
                  style={{
                    left: `${preview.x}%`,
                    top: `${preview.y}%`,
                    width: `${preview.w}%`,
                    height: `${preview.h}%`,
                  }}
                />
              </div>
            )}
          </div>
        </div>

        {/* 子女端右上角的小窗预览 + 对方通话状态；真机实时共享时隐藏模拟人像，改由顶部胶囊说明状态 */}
        {!state.isLiveNativeStream && (
          <>
            <VideoFloat
              size="sm"
              stream={video.stream}
              simulated={video.simulated}
              name={state.activeElderName}
              seconds={call.seconds}
              micOn={state.micOn}
              videoOn={video.videoOn}
              collapsed={previewCollapsed}
              onToggle={() => setPreviewCollapsed((collapsed) => !collapsed)}
              className="right-1 top-2"
            />
            {!previewCollapsed && (
              <p className="pointer-events-none absolute right-1 top-[86px] z-30 w-[58px] text-center text-[10px] font-bold leading-tight text-white/90">
                {state.activeElderName}通话中
              </p>
            )}
          </>
        )}

        {/* 长辈拿不准当前页面：醒目但不拦截触摸，子女可以直接在实时画面上画红框指路 */}
        <ElderHelpBanner />

        {privacy.length > 0 && (
          <div
            key={state.sceneId}
            className="animate-pop-in pointer-events-none absolute left-2 right-[66px] top-[46px] z-20 flex items-center gap-2 rounded-xl bg-violet-600 px-3 py-2 text-white shadow-lg"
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

        <ChildAlertCard />
        <ElderQueueBar />

        {saving && (
          <SaveGuidePanel
            onClose={() => setSaving(false)}
            onSaved={() => {
              setSaving(false);
              setNotice('已保存，爸妈在「已学指南」里就能回放');
            }}
          />
        )}
      </div>
    </PhoneFrame>
  );
}
