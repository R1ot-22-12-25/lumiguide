import { useEffect, useRef, type PointerEvent } from 'react';
import { BatteryFull, Signal, Wifi } from 'lucide-react';
import { useRoomSync } from '../hooks/useRoomSync';
import { useZoneRects } from '../hooks/useZoneRects';
import { useGuide } from '../store/useGuideStore';
import { pointerToPercent, shotContentRect } from '../utils/geometry';
import { AnnotationLayer } from './AnnotationLayer';
import { MockAppScreens } from './MockAppScreens';
import { TextTipBubble } from './call/TextTipBubble';
import { CallingOverlay } from './parent/CallingOverlay';
import { FraudShield } from './parent/FraudShield';
import { GuidebookScreen } from './parent/GuidebookScreen';
import { HomeScreen } from './parent/HomeScreen';
import { PlaybackOverlay } from './parent/PlaybackOverlay';

function StatusBar() {
  return (
    <div className="flex h-[28px] items-center justify-between bg-elder-bg px-5 text-[14px] font-bold text-stone-700">
      <span>9:41</span>
      <span className="flex items-center gap-1.5">
        <Signal className="h-3.5 w-3.5" />
        <Wifi className="h-3.5 w-3.5" />
        <BatteryFull className="h-4 w-4" />
      </span>
    </div>
  );
}

interface ParentScreenProps {
  /** device：父母手里的手机，可点击；mirror：子女端看到的同步画面，只读 */
  mode: 'device' | 'mirror';
}

/**
 * 父母端屏幕内容。父母端手机与子女端镜像渲染的是同一个组件、同一份状态，
 * 指引浮层使用百分比坐标，所以两台手机尺寸不同红框位置也精确对应。
 */
export function ParentScreen({ mode }: ParentScreenProps) {
  const {
    state,
    reportTap,
    setCallState,
    setParentScreen,
    updateScene,
    locatePlaybackStep,
    syncPlaybackBox,
    readAloud,
    setPopupRedesigned,
  } = useGuide();
  const device = mode === 'device';
  const { link, mobile, desktopForced } = useRoomSync();
  // 真机全屏（手机浏览器或带角色参数的单机联机）时系统自带状态栏：隐藏 9:41 假状态栏，只留干净的顶部安全区，
  // 左上角的设置入口不再压在任何文字上。两端同时隐藏，百分比坐标依旧精确对应
  const native = !desktopForced && (link !== null || mobile);
  const screenRef = useRef<HTMLDivElement>(null);
  const { targets } = useZoneRects(screenRef);
  const zonesRef = useRef(targets);
  zonesRef.current = targets;
  const locatedRef = useRef<string | null>(null);
  const { playback, tip } = state;
  const step =
    playback && !playback.finished
      ? state.guides.find((guide) => guide.id === playback.guideId)?.steps[playback.stepIndex]
      : undefined;

  // 进入新的一步：让 AI 按语义在当前界面上定位目标，而不是照搬录制时的死坐标
  useEffect(() => {
    if (!device || !step || !playback || playback.finished) {
      // 退出或走完指南后清掉记录，下次重新打开同一条指南时还要再定位一次
      locatedRef.current = null;
      return;
    }
    if (locatedRef.current === step.id) return;
    locatedRef.current = step.id;
    // 等这一帧的布局测量完成后再定位，保证拿到的是新画面上的元素
    window.setTimeout(() => void locatePlaybackStep(zonesRef.current), 0);
  }, [device, step, playback, locatePlaybackStep]);

  // 布局变化（弹窗挪位、窗口缩放、软件改版）后，红框实时跟回真实元素
  useEffect(() => {
    if (!device || !step || !playback || playback.finished || playback.locating) return;
    const zone = playback.targetZoneId ? targets.find((item) => item.id === playback.targetZoneId) : null;
    if (playback.targetZoneId && !zone && targets.length > 0) {
      // 原来的目标元素不见了（软件改版）：让 AI 重新在当前界面上找
      void locatePlaybackStep(targets);
      return;
    }
    if (zone) syncPlaybackBox({ x: zone.x, y: zone.y, w: zone.w, h: zone.h });
  }, [device, step, playback, targets, locatePlaybackStep, syncPlaybackBox]);

  // 真实屏幕画面（上传截图 / 安卓真机实时帧）：标注与反诈红框必须画在图片真实的内容矩形里，
  // 坐标才与真机整屏像素 1:1 对应
  const realShot = state.parentScreen === 'scenario' && state.sceneId === 'screenshot' && Boolean(state.screenshotUrl);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const base = event.currentTarget.getBoundingClientRect();
    const rect = realShot ? shotContentRect(screenRef.current, base) : base;
    reportTap(pointerToPercent(event.clientX, event.clientY, rect));
  };

  return (
    <div
      ref={screenRef}
      className={`relative h-full w-full overflow-hidden bg-elder-bg ${device ? '' : 'pointer-events-none'}`}
      onPointerDown={device ? handlePointerDown : undefined}
    >
      {!native && <StatusBar />}
      <div className={native ? 'h-full pt-2' : 'h-[calc(100%-28px)]'}>
        {state.parentScreen === 'home' && <HomeScreen />}
        {state.parentScreen === 'guidebook' && <GuidebookScreen />}
        {state.parentScreen === 'scenario' && (
          <MockAppScreens
            sceneId={state.sceneId}
            screenshotUrl={state.screenshotUrl}
            scene={state.scene}
            update={updateScene}
            onExit={() => setParentScreen('home')}
            redesigned={state.popupRedesigned}
            // 桌面端顶部栏已有「模拟 App 改版」开关，手机画面里不再重复；单机 / 移动端没有顶部栏时才保留
            onToggleRedesigned={native ? () => setPopupRedesigned(!state.popupRedesigned) : undefined}
            overlay={
              realShot ? (
                <>
                  <AnnotationLayer annotations={state.annotations} onRead={device ? readAloud : undefined} />
                  {!playback && <FraudShield zones={targets} />}
                </>
              ) : undefined
            }
          />
        )}
      </div>
      {!realShot && <AnnotationLayer annotations={state.annotations} onRead={device ? readAloud : undefined} />}
      {/* 回放期间提示层三合一：反诈大卡和文字气泡都交给顶部紧凑指引条，底下的真实画面保持干净、可直接点 */}
      {!realShot && !playback && <FraudShield zones={targets} />}
      {tip && !playback && <TextTipBubble text={tip} top={36} onRead={device ? () => readAloud(tip) : undefined} />}
      <PlaybackOverlay mode={mode} native={native} />
      {state.toast && (
        <p className="animate-pop-in pointer-events-none absolute inset-x-6 bottom-4 z-50 rounded-2xl bg-stone-900/90 px-3 py-2 text-center text-[16px] font-bold text-white shadow-lg">
          {state.toast}
        </p>
      )}
      {state.callState === 'ringing' && <CallingOverlay onCancel={() => setCallState('idle')} />}
    </div>
  );
}
