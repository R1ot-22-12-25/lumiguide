import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useCallMedia, type CallMedia } from '../../hooks/useCallMedia';
import { useGuide } from '../../store/useGuideStore';

export interface CallMediaState extends CallMedia {
  /** 本次通话已进行的秒数 */
  seconds: number;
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
  const connected = state.callState === 'connected';
  const media = useCallMedia({ active: connected, micOn: state.micOn, videoOn: state.videoOn });
  const seconds = useCallSeconds(connected ? state.callStartedAt : null);
  const value = useMemo<CallMediaState>(() => ({ ...media, seconds }), [media, seconds]);

  return <CallMediaContext.Provider value={value}>{children}</CallMediaContext.Provider>;
}

export function useCallMediaState(): CallMediaState {
  const context = useContext(CallMediaContext);
  if (!context) throw new Error('useCallMediaState 必须在 CallMediaProvider 内使用');
  return context;
}
