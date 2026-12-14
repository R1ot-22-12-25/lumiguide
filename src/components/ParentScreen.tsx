import { useState, type PointerEvent } from 'react';
import { BatteryFull, BookOpen, ChevronLeft, ChevronRight, Lightbulb, PhoneCall, Signal, Wifi } from 'lucide-react';
import { useGuide } from '../store/useGuideStore';
import { pointerToPercent } from '../utils/geometry';
import { AnnotationLayer } from './AnnotationLayer';
import { MockAppScreens } from './MockAppScreens';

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

/** 父母端首页：只有两个超大按钮 */
function HomeScreen() {
  const { setCallState, setParentScreen } = useGuide();
  return (
    <div className="flex h-full flex-col px-5 pb-6 pt-3">
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-elder-orange text-white">
          <Lightbulb className="h-8 w-8" />
        </div>
        <div>
          <h1 className="text-[30px] font-extrabold leading-tight text-stone-800">指路灯</h1>
          <p className="text-[18px] text-stone-500">需要帮忙，就点下面的大按钮</p>
        </div>
      </div>

      <button
        type="button"
        data-zone="home-call"
        data-zone-label="喊孩子指路"
        onClick={() => setCallState('ringing')}
        className="mt-7 flex h-[150px] w-full flex-col items-center justify-center gap-1 rounded-3xl bg-elder-green text-white shadow-lg shadow-elder-green/30 active:scale-[0.98]"
      >
        <span className="flex items-center gap-3 text-[30px] font-extrabold">
          <PhoneCall className="h-9 w-9" />
          喊孩子指路
        </span>
        <span className="text-[20px] font-bold opacity-90">（实时同步）</span>
      </button>

      <button
        type="button"
        data-zone="home-guidebook"
        data-zone-label="先看已学指南"
        onClick={() => setParentScreen('guidebook')}
        className="mt-5 flex h-[120px] w-full flex-col items-center justify-center gap-1 rounded-3xl border-[3px] border-elder-orange bg-orange-50 text-elder-orange active:scale-[0.98]"
      >
        <span className="flex items-center gap-3 text-[28px] font-extrabold">
          <BookOpen className="h-8 w-8" />
          先看已学指南
        </span>
        <span className="text-[19px] font-bold opacity-80">（占位预览）</span>
      </button>

      <p className="mt-auto text-center text-[18px] text-stone-400">点错了别担心，孩子会一步一步教你</p>
    </div>
  );
}

const GUIDES = ['怎么给孩子发语音', '怎么视频通话', '怎么调大手机字号', '怎么放大看相册里的照片'];

function GuidebookScreen() {
  const { setParentScreen } = useGuide();
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <div className="flex h-full flex-col bg-[#F5F7FA]">
      <div className="flex h-[60px] shrink-0 items-center gap-2 bg-elder-orange px-2 text-white">
        <button
          type="button"
          data-zone="guidebook-back"
          data-zone-label="左上角返回"
          onClick={() => setParentScreen('home')}
          aria-label="返回"
          className="flex h-[48px] w-[48px] items-center justify-center rounded-full active:bg-black/15"
        >
          <ChevronLeft className="h-8 w-8" />
        </button>
        <span className="text-[24px] font-bold">已学指南</span>
        <span className="ml-auto mr-2 rounded-full bg-white/25 px-2.5 py-1 text-[15px] font-bold">占位预览</span>
      </div>
      <div className="flex-1 space-y-3 px-4 pt-4">
        {GUIDES.map((title, index) => (
          <button
            key={title}
            type="button"
            data-zone={`guide-${index}`}
            data-zone-label={title}
            onClick={() => setOpened(title)}
            className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm active:bg-stone-100"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-elder-green text-[20px] font-bold text-white">
              {index + 1}
            </span>
            <span className="flex-1 text-[22px] font-bold text-stone-800">{title}</span>
            <ChevronRight className="h-6 w-6 text-stone-400" />
          </button>
        ))}
        {opened && (
          <p className="animate-pop-in rounded-2xl bg-orange-50 p-4 text-[19px] leading-relaxed text-elder-orange">
            「{opened}」的图文步骤将在第 2 阶段由 AI 生成。现在想学，请回首页点「喊孩子指路」。
          </p>
        )}
      </div>
    </div>
  );
}

function CallingOverlay({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-elder-bg/95 px-6 text-center">
      <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-elder-green text-white">
        <span className="animate-call-ring absolute inset-0 rounded-full" />
        <PhoneCall className="h-14 w-14" />
      </div>
      <h2 className="mt-6 text-[30px] font-extrabold text-stone-800">正在呼叫孩子…</h2>
      <p className="mt-2 text-[20px] leading-relaxed text-stone-500">孩子接通后，会在你的手机上画红框、读给你听</p>
      <button
        type="button"
        onClick={onCancel}
        className="mt-8 h-[64px] w-full rounded-2xl border-[3px] border-stone-300 text-[22px] font-bold text-stone-600"
      >
        不叫了
      </button>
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
  const { state, reportTap, setCallState, setParentScreen, updateScene } = useGuide();
  const device = mode === 'device';

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    reportTap(pointerToPercent(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect()));
  };

  return (
    <div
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
      {state.callState === 'ringing' && <CallingOverlay onCancel={() => setCallState('idle')} />}
    </div>
  );
}
