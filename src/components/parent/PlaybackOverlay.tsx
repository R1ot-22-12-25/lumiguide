import { PartyPopper, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';

/** 父母端指南回放浮层：顶部进度条 + 朗读开关 + AI 定位提示 + 全部走完后的鼓励卡 */
export function PlaybackOverlay({ mode, native = false }: { mode: 'device' | 'mirror'; native?: boolean }) {
  const { state, startPlayback, exitPlayback, setSpeechOn } = useGuide();
  const playback = state.playback;
  const guide = state.guides.find((item) => item.id === playback?.guideId);
  if (!playback || !guide) return null;

  if (playback.finished) {
    if (mode !== 'device') return null;
    return (
      <div className="animate-pop-in absolute inset-0 z-50 flex flex-col items-center justify-center bg-elder-green/95 px-6 text-center text-white">
        <div className="flex h-28 w-28 items-center justify-center rounded-full bg-white text-elder-orange">
          <PartyPopper className="h-16 w-16" />
        </div>
        <p className="mt-5 text-[40px] font-extrabold">学会啦，真棒！</p>
        <p className="mt-2 text-[21px] font-bold leading-relaxed">
          「{guide.title}」一共 {guide.steps.length} 步，你都走完了
        </p>
        <button
          type="button"
          onClick={() => startPlayback(guide.id)}
          className="mt-7 h-[60px] w-full rounded-2xl bg-white text-[22px] font-extrabold text-elder-green"
        >
          再学一遍
        </button>
        <button
          type="button"
          onClick={exitPlayback}
          className="mt-3 h-[60px] w-full rounded-2xl border-[3px] border-white text-[22px] font-bold"
        >
          回到指南列表
        </button>
      </div>
    );
  }

  const step = guide.steps[playback.stepIndex];
  const target = step?.intent ? `「${step.intent}」` : '目标按钮';

  return (
    <>
      {/* 真机全屏时左上角有设置入口：进度条左侧留出空位，步骤文字不被压住 */}
      <div
        className={`absolute inset-x-0 top-0 z-40 flex h-[46px] items-center gap-2 bg-stone-900/95 pr-3 text-white ${
          native ? 'pl-10' : 'pl-3'
        }`}
      >
        <span className="shrink-0 text-[18px] font-extrabold">
          第 {playback.stepIndex + 1} 步 / 共 {guide.steps.length} 步
        </span>
        <div className="flex min-w-0 flex-1 gap-1">
          {guide.steps.map((item, index) => (
            <span
              key={item.id}
              className={`h-2 flex-1 rounded-full ${index <= playback.stepIndex ? 'bg-elder-orange' : 'bg-white/30'}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setSpeechOn(!state.speechOn)}
          aria-label={state.speechOn ? '静音' : '开启朗读'}
          title={state.speechOn ? '静音' : '开启朗读'}
          className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-white/15"
        >
          {state.speechOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-red-300" />}
        </button>
        <button
          type="button"
          onClick={exitPlayback}
          className="h-[38px] shrink-0 rounded-xl bg-white/15 px-3 text-[17px] font-bold"
        >
          退出
        </button>
      </div>

      {playback.locating && (
        <div className="animate-pop-in pointer-events-none absolute left-3 top-[54px] z-40 flex max-w-[212px] items-center gap-2 rounded-2xl bg-stone-900/90 px-3 py-2 text-white shadow-lg">
          <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-elder-orange/25">
            <span className="animate-ai-scan absolute inset-x-0 h-[6px] bg-elder-orange" />
            <Sparkles className="h-4 w-4 text-elder-orange" />
          </span>
          <p className="text-[16px] font-bold leading-snug">AI 正在当前界面寻找{target}…</p>
        </div>
      )}
    </>
  );
}
