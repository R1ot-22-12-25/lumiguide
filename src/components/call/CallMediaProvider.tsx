import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useCallMedia, type CallMedia } from '../../hooks/useCallMedia';
import { useRoomSync } from '../../hooks/useRoomSync';
import { useGuide } from '../../store/useGuideStore';

export interface CallMediaState extends CallMedia {
  /** 本次通话已进行的秒数 */
  seconds: number;
  /** 真机联机时对方传过来的真实音视频流 */
  remoteStream: MediaStream | null;
  /** 是否处于真机联机模式 */
  linked: boolean;
}

/**
 * 小窗该放哪一路画面：联机时放对方的真实画面，单机演示时放本机画面。
 * 媒体通道没建立（权限被拒、通道失败）时回退到演示画面，红框指引与文字/语音提示不受影响。
 */
export function pickCallVideo(call: CallMediaState, videoOn: boolean) {
  if (!call.linked) return { stream: call.stream, simulated: call.simulated, videoOn };
  const remote = call.remoteStream;
  const hasVideo = Boolean(remote && remote.getVideoTracks().length > 0);
  return { stream: hasVideo ? remote : null, simulated: !hasVideo, videoOn: true };
}

const CallMediaContext = createContext<CallMediaState | null>(null);

/** 通话计时：接通后每秒 +1，挂断后归零 */
function useCallSeconds(startedAt: number | null): number {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (startedAt === null) {
      setSeconds(0);
      return;
    }
    const update = () => setSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  return seconds;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

/** 两台手机共用同一份通话媒体：真实摄像头画面只申请一次，演示画面也只生成一次 */
export function CallMediaProvider({ children }: { children: ReactNode }) {
  const { state } = useGuide();
  const { link, remoteStream, publishLocalStream } = useRoomSync();
  const connected = state.callState === 'connected';
  const media = useCallMedia({ active: connected, micOn: state.micOn, videoOn: state.videoOn });
  const seconds = useCallSeconds(connected ? state.callStartedAt : null);
  // 本机摄像头 / 麦克风交给联机通道，对方的小窗才会出现真实画面
  useEffect(() => {
    publishLocalStream(media.stream);
  }, [media.stream, publishLocalStream]);
  const value = useMemo<CallMediaState>(
    () => ({ ...media, seconds, remoteStream, linked: link !== null }),
    [media, seconds, remoteStream, link],
  );

  return <CallMediaContext.Provider value={value}>{children}</CallMediaContext.Provider>;
}

export function useCallMediaState(): CallMediaState {
  const context = useContext(CallMediaContext);
  if (!context) throw new Error('useCallMediaState 必须在 CallMediaProvider 内使用');
  return context;
}
