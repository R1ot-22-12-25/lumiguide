import { useEffect, useState } from 'react';
import { Check, ChevronRight, Info, Volume2 } from 'lucide-react';
import { useSpeech } from '../hooks/useSpeech';
import { useGuide } from '../store/useGuideStore';
import type { CallState, Feedback, Playback } from '../types';
import { ParentScreen } from './ParentScreen';
import { PARENT_FOOTER_HEIGHT, PARENT_SCREEN_HEIGHT, PhoneFrame } from './PhoneFrame';
import { CallControls } from './call/CallControls';
import { pickCallVideo, useCallMediaState } from './call/CallMediaProvider';
import { VideoFloat } from './call/VideoFloat';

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
  playback: Playback | null;
  lastStep: boolean;
  micOn: boolean;
  videoOn: boolean;
  speechOn: boolean;
  onReplay: () => void;
  onNext: () => void;
  onExitPlayback: () => void;
  onMic: () => void;
  onVideo: () => void;
  onSpeech: () => void;
  onEnd: () => void;
}

function ParentFooter({
  callState,
  canReplay,
  speaking,
  speechSupported,
  playback,
  lastStep,
  micOn,
  videoOn,
  speechOn,
  onReplay,
  onNext,
  onExitPlayback,
  onMic,
  onVideo,
  onSpeech,
  onEnd,
}: ParentFooterProps) {
  // 指南回放：超大「下一步」按钮，不点红框也能前进
  if (playback) {
    if (playback.finished) {
      return (
        <div className="flex h-full items-center border-t-2 border-stone-200 bg-elder-bg px-3">
          <button
            type="button"
            onClick={onExitPlayback}
            className="h-[58px] w-full rounded-2xl bg-elder-green text-[22px] font-bold text-white"
          >
            回到指南列表
          </button>
        </div>
      );
    }
    return (
      <div className="flex h-full items-center gap-2 border-t-2 border-stone-200 bg-elder-bg px-3">
        <button
          type="button"
          onClick={onReplay}
          className="h-[58px] w-[84px] rounded-2xl border-2 border-stone-300 text-[19px] font-bold text-stone-600"
        >
          重听
        </button>
        <button
          type="button"
          onClick={onNext}
          className="flex h-[62px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-elder-orange text-[26px] font-extrabold text-white"
        >
          {lastStep ? '我学会了' : '下一步'}
          <ChevronRight className="h-7 w-7" />
        </button>
      </div>
    );
  }

  // 通话中：微信风格的圆形控制按钮，说话就能指路，不强制打字
  if (callState === 'connected') {
    return (
      <div className="flex h-full items-center border-t-2 border-stone-200 bg-elder-bg px-2">
        <CallControls
          micOn={micOn}
          videoOn={videoOn}
          speechOn={speechOn}
          onMic={onMic}
          onVideo={onVideo}
          onSpeech={onSpeech}
          onHangUp={onEnd}
        />
      </div>
    );
  }

  if (canReplay) {
    return (
      <div className="flex h-full items-center border-t-2 border-stone-200 bg-elder-bg px-3">
        <button
          type="button"
          onClick={onReplay}
          className="flex h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-elder-green text-[22px] font-bold text-white"
        >
          <Volume2 className={`h-7 w-7 ${speaking ? 'animate-pulse' : ''}`} />
          {speaking ? '正在朗读…' : '重听一遍'}
        </button>
      </div>
    );
  }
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

export function ParentPhone({ fullscreen = false }: { fullscreen?: boolean }) {
  const {
    state,
    readAloud,
    setCallState,
    advancePlayback,
    exitPlayback,
    toggleMic,
    toggleVideo,
    setSpeechOn,
  } = useGuide();
  const { supported, speaking, speak } = useSpeech();
  const { callState, lastSpoken, speechTick, speechOn, speechForce, playback, micOn, videoOn } = state;
  const call = useCallMediaState();
  const video = pickCallVideo(call, videoOn);
  const [videoCollapsed, setVideoCollapsed] = useState(false);

  // 子女每下发一条指引（或父母点「重听 / 点此朗读」），都在父母这台设备上朗读出来；
  // 自动播报关闭时只朗读手动触发的内容
  useEffect(() => {
    if (speechTick > 0 && (speechOn || speechForce)) speak(lastSpoken);
    // 只在朗读触发时执行：手动切换播报开关不会把上一条重读一遍
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speechTick, lastSpoken, speak]);

  useEffect(() => {
    if (!speechOn && supported) window.speechSynthesis.cancel();
  }, [speechOn, supported]);

  const guide = state.guides.find((item) => item.id === playback?.guideId);
  const lastStep = Boolean(guide && playback && playback.stepIndex >= guide.steps.length - 1);

  return (
    <PhoneFrame
      tag={`长辈端 · ${state.activeElderName}的手机`}
      tone="parent"
      screenHeight={PARENT_SCREEN_HEIGHT}
      footerHeight={PARENT_FOOTER_HEIGHT}
      fullscreen={fullscreen}
      footer={
        <ParentFooter
          callState={callState}
          canReplay={Boolean(lastSpoken)}
          speaking={speaking}
          speechSupported={supported}
          playback={playback}
          lastStep={lastStep}
          micOn={micOn}
          videoOn={videoOn}
          speechOn={speechOn}
          onReplay={() => readAloud(lastSpoken)}
          onNext={advancePlayback}
          onExitPlayback={exitPlayback}
          onMic={toggleMic}
          onVideo={toggleVideo}
          onSpeech={() => setSpeechOn(!speechOn)}
          onEnd={() => setCallState('idle')}
        />
      }
    >
      <ParentScreen mode="device" />
      {state.feedback && <FeedbackOverlay feedback={state.feedback} />}
      {callState === 'connected' && (
        <VideoFloat
          size="md"
          stream={video.stream}
          simulated={video.simulated}
          name="女儿"
          seconds={call.seconds}
          micOn={micOn}
          videoOn={video.videoOn}
          collapsed={videoCollapsed}
          onToggle={() => setVideoCollapsed((v) => !v)}
          className="right-2 top-2"
        />
      )}
    </PhoneFrame>
  );
}
