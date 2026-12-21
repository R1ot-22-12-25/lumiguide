import { PartyPopper, ShieldAlert, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';

/** 父母端指南回放浮层：顶部进度条 + 紧凑指引条（AI 定位状态 / 反诈警示 / 本步大白话三合一）+ 全部走完后的鼓励卡 */
export function PlaybackOverlay({ mode, native = false }: { mode: 'device' | 'mirror'; native?: boolean }) {
  const { state, startPlayback, exitPlayback, setSpeechOn, readAloud, notifyChild } = useGuide();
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
  const instruction = step?.instruction || step?.message || '';
  const fraud = state.fraud;
  // 反诈步骤只给一句极简动作指引：位置交给红框和「点这里」胶囊，画面保持干净可点
  const scamHint = state.scene.popupStep === 'claim' ? '点红框处的返回，退出来' : '点红框处关闭这个假弹窗';
  const spoken = fraud ? scamHint : instruction;
  // 进度条 + 指引条约占屏幕高度的 19%：红框落在这段里时指引条改停到屏幕底部，绝不盖住红框
  const box = state.annotations.find((annotation) => annotation.source === 'guide');
  const docked = Boolean(box && box.y < 19);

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

      {/* 唯一的一条紧凑指引条：默认紧贴进度条下方，高度远小于屏幕的 18%；
          红框在顶部这段里时改停到屏幕底部。点在条上不算点错地方，所以不把点击上报给屏幕 */}
      <div
        className={`absolute inset-x-0 z-40 px-2 ${docked ? 'bottom-2' : 'top-[46px] pt-1.5'}`}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {playback.locating ? (
          <div className="animate-pop-in flex items-center gap-2 rounded-2xl border border-orange-200 bg-[#FFF7ED] px-3 py-2 shadow-sm">
            <span className="relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-elder-orange/20">
              <span className="animate-ai-scan absolute inset-x-0 h-[5px] bg-elder-orange" />
              <Sparkles className="h-3.5 w-3.5 text-elder-orange" />
            </span>
            <p className="min-w-0 flex-1 truncate text-[15px] font-bold text-stone-700">
              AI 正在当前界面寻找{target}…
            </p>
          </div>
        ) : fraud ? (
          <div className="animate-pop-in rounded-2xl border border-red-200 bg-red-50 px-3 py-1.5 shadow-sm">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
              <span className="min-w-0 flex-1 truncate text-[11px] font-extrabold leading-tight text-red-600">
                反诈提醒 · 别点领钱
              </span>
              <button
                type="button"
                onClick={notifyChild}
                disabled={fraud.notified}
                className="h-7 shrink-0 rounded-lg bg-red-600 px-2 text-[12px] font-extrabold text-white disabled:bg-red-200"
              >
                {fraud.notified ? '已通知' : '通知孩子'}
              </button>
              <button
                type="button"
                onClick={() => readAloud(spoken)}
                aria-label="朗读"
                title="朗读"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-0.5 line-clamp-2 text-[16px] font-bold leading-snug text-red-900">{scamHint}</p>
          </div>
        ) : (
          <div className="animate-pop-in flex items-start gap-2 rounded-2xl border border-orange-200 bg-[#FFF7ED] px-3 py-1.5 shadow-sm">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-elder-orange/15 px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-elder-orange">
                <Sparkles className="h-3 w-3" />
                AI 已定位
              </span>
              <p className="mt-1 line-clamp-2 text-[16px] font-bold leading-snug text-stone-800">{instruction}</p>
            </div>
            <button
              type="button"
              onClick={() => readAloud(spoken)}
              aria-label="重听"
              title="重听"
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-elder-orange/15 text-elder-orange"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
