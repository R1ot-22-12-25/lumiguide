import { useEffect } from 'react';
import { Check, Info, Volume2 } from 'lucide-react';
import { useSpeech } from '../hooks/useSpeech';
import { useGuide } from '../store/useGuideStore';
import type { CallState, Feedback } from '../types';
import { ParentScreen } from './ParentScreen';
import { PARENT_FOOTER_HEIGHT, PARENT_SCREEN_HEIGHT, PhoneFrame } from './PhoneFrame';

function FeedbackOverlay({ feedback }: { feedback: Feedback }) {
  if (feedback.kind === 'correct') {
    return (
      <div
        key={feedback.id}
        className="animate-pop-in pointer-events-none absolute inset-0 z-50 flex flex-col items-center justify-center bg-elder-green/90 px-6 text-center text-white"
      >
        <div className="flex h-28 w-28 items-center justify-center rounded-full bg-white text-elder-green">
          <Check className="h-16 w-16" strokeWidth={3.5} />
        </div>
        <p className="mt-5 text-[40px] font-extrabold">点对了！</p>
        <p className="mt-2 text-[22px] font-bold">下一步，等孩子指路</p>
      </div>
    );
  }
  return (
    <div
      key={feedback.id}
      className="animate-shake pointer-events-none absolute inset-x-3 top-[44px] z-50 flex items-center gap-2 rounded-2xl bg-stone-800/95 px-4 py-3 text-white shadow-lg"
    >
      <Info className="h-6 w-6 shrink-0 text-elder-orange" />
      <p className="text-[19px] font-bold">{feedback.text}</p>
    </div>
  );
}

interface ParentFooterProps {
  callState: CallState;
  canReplay: boolean;
  speaking: boolean;
  speechSupported: boolean;
  onReplay: () => void;
  onEnd: () => void;
}

function ParentFooter({ callState, canReplay, speaking, speechSupported, onReplay, onEnd }: ParentFooterProps) {
  if (callState !== 'connected') {
    return (
      <div className="flex h-full items-center justify-center border-t-2 border-stone-200 bg-elder-bg px-4 text-center">
        <p className="text-[17px] text-stone-400">
          {callState === 'ringing'
            ? '正在呼叫孩子…'
            : speechSupported
              ? '需要帮忙时，在首页点「喊孩子指路」'
              : '当前浏览器不支持语音朗读'}
        </p>
      </div>
    );
  }
  return (
    <div className="flex h-full items-center gap-2 border-t-2 border-stone-200 bg-elder-bg px-3">
      <button
        type="button"
        onClick={onReplay}
        disabled={!canReplay}
        className="flex h-[58px] flex-1 items-center justify-center gap-2 rounded-2xl bg-elder-green text-[22px] font-bold text-white disabled:bg-stone-300"
      >
        <Volume2 className={`h-7 w-7 ${speaking ? 'animate-pulse' : ''}`} />
        {speaking ? '正在朗读…' : '重听一遍'}
      </button>
      <button
        type="button"
        onClick={onEnd}
        className="h-[58px] w-[92px] rounded-2xl border-2 border-elder-orange text-[20px] font-bold text-elder-orange"
      >
        结束
      </button>
    </div>
  );
}

export function ParentPhone() {
  const { state, replaySpeech, setCallState } = useGuide();
  const { supported, speaking, speak } = useSpeech();
  const { callState, lastSpoken, speechTick } = state;

  // 子女每下发一条指引（或父母点「重听一遍」），都在父母这台设备上朗读出来
  useEffect(() => {
    if (speechTick > 0) speak(lastSpoken);
  }, [speechTick, lastSpoken, speak]);

  return (
    <PhoneFrame
      tag="父母端 · 妈妈的手机"
      tone="parent"
      screenHeight={PARENT_SCREEN_HEIGHT}
      footerHeight={PARENT_FOOTER_HEIGHT}
      footer={
        <ParentFooter
          callState={callState}
          canReplay={Boolean(lastSpoken)}
          speaking={speaking}
          speechSupported={supported}
          onReplay={replaySpeech}
          onEnd={() => setCallState('idle')}
        />
      }
    >
      <ParentScreen mode="device" />
      {state.feedback && <FeedbackOverlay feedback={state.feedback} />}
    </PhoneFrame>
  );
}
