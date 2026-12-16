import { useEffect, useRef, type PointerEvent } from 'react';
import { BatteryFull, Signal, Wifi } from 'lucide-react';
import { useZoneRects } from '../hooks/useZoneRects';
import { useGuide } from '../store/useGuideStore';
import { pointerToPercent } from '../utils/geometry';
import { AnnotationLayer } from './AnnotationLayer';
import { MockAppScreens } from './MockAppScreens';
import { AiAnswerBanner } from './parent/AiAnswerBanner';
import { AiAssistantSheet } from './parent/AiAssistantSheet';
import { AskAiButton } from './parent/AskAiButton';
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
  const { state, reportTap, setCallState, setParentScreen, updateScene, showPlaybackBox } = useGuide();
  const device = mode === 'device';
  const screenRef = useRef<HTMLDivElement>(null);
  const { targets } = useZoneRects(screenRef);
  const { playback } = state;
  const step =
    playback && !playback.finished
      ? state.guides.find((guide) => guide.id === playback.guideId)?.steps[playback.stepIndex]
      : undefined;

  // 预置指南只记了元素 id：画面渲染出来后现场测量，红框才能精确贴合真实按钮
  useEffect(() => {
    if (!step?.zoneId || playback?.boxShown) return;
    const zone = targets.find((item) => item.id === step.zoneId);
    if (zone) showPlaybackBox({ x: zone.x, y: zone.y, w: zone.w, h: zone.h });
  }, [step, playback?.boxShown, targets, showPlaybackBox]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    reportTap(pointerToPercent(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect()));
  };

  return (
    <div
      ref={screenRef}
      className={`relative h-full w-full overflow-hidden bg-elder-bg ${device ? '' : 'pointer-events-none'}`}
      onPointerDown={device ? handlePointerDown : undefined}
    >
      <StatusBar />
      <div className="h-[calc(100%-28px)]">
        {state.parentScreen === 'home' && <HomeScreen />}
        {state.parentScreen === 'guidebook' && <GuidebookScreen />}
        {state.parentScreen === 'scenario' && (
          <MockAppScreens
            sceneId={state.sceneId}
            screenshotUrl={state.screenshotUrl}
            scene={state.scene}
            update={updateScene}
            onExit={() => setParentScreen('home')}
          />
        )}
      </div>
      <AnnotationLayer annotations={state.annotations} tip={state.tip} />
      <FraudShield zones={targets} />
      {device && state.parentScreen === 'scenario' && !state.playback && <AskAiButton />}
      {device && <AiAnswerBanner />}
      {device && <AiAssistantSheet zones={targets} />}
      <PlaybackOverlay mode={mode} />
      {state.callState === 'ringing' && <CallingOverlay onCancel={() => setCallState('idle')} />}
    </div>
  );
}
