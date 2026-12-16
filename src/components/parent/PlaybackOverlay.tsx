import { PartyPopper } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';

/** 父母端指南回放浮层：顶部进度条 + 全部走完后的鼓励卡片 */
export function PlaybackOverlay({ mode }: { mode: 'device' | 'mirror' }) {
  const { state, startPlayback, exitPlayback } = useGuide();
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

  return (
    <div className="absolute inset-x-0 top-0 z-40 flex h-[46px] items-center gap-2 bg-stone-900/95 px-3 text-white">
      <span className="shrink-0 text-[20px] font-extrabold">
        第 {playback.stepIndex + 1} 步 / 共 {guide.steps.length} 步
      </span>
      <div className="flex min-w-0 flex-1 gap-1">
        {guide.steps.map((step, index) => (
          <span
            key={step.id}
            className={`h-2 flex-1 rounded-full ${index <= playback.stepIndex ? 'bg-elder-orange' : 'bg-white/30'}`}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={exitPlayback}
        className="h-[38px] shrink-0 rounded-xl bg-white/15 px-3 text-[17px] font-bold"
      >
        退出
      </button>
    </div>
  );
}
