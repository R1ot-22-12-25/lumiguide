import { MicOff, UserRound } from 'lucide-react';
import { formatDuration } from './CallMediaProvider';

interface SimulatedVideoProps {
  /** 画面里的人是谁，例如「孩子」 */
  name: string;
  seconds: number;
  micOn: boolean;
  /** 紧凑模式：只显示头像，用在子女端的小窗里 */
  compact?: boolean;
}

const WAVE_DELAYS = ['0s', '0.18s', '0.36s', '0.12s', '0.3s'];

/** 演示模拟通话画面：没有摄像头时也有一张温暖的人像剪影 + 通话计时 + 麦音声波 */
export function SimulatedVideo({ name, seconds, micOn, compact = false }: SimulatedVideoProps) {
  if (compact) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-amber-200 via-orange-200 to-rose-200">
        <UserRound className="h-6 w-6 text-stone-600" />
      </div>
    );
  }
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-amber-200 via-orange-200 to-rose-200 px-2 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/80 shadow-sm">
        <UserRound className="h-8 w-8 text-stone-600" />
      </div>
      <p className="mt-1.5 text-[14px] font-extrabold leading-tight text-stone-800">{name}</p>
      <p className="text-[12px] font-bold text-stone-600">{formatDuration(seconds)}</p>
      <div className="mt-1 flex h-4 items-end gap-1">
        {micOn ? (
          WAVE_DELAYS.map((delay) => (
            <span
              key={delay}
              className="animate-mic-wave h-3.5 w-1 rounded-full bg-emerald-600"
              style={{ animationDelay: delay }}
            />
          ))
        ) : (
          <MicOff className="h-3.5 w-3.5 text-stone-500" />
        )}
      </div>
    </div>
  );
}
