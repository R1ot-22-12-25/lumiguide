import { useEffect, useRef } from 'react';
import { Maximize2, MicOff, Minimize2, VideoOff } from 'lucide-react';
import { formatDuration } from './CallMediaProvider';
import { SimulatedVideo } from './SimulatedVideo';

interface VideoFloatProps {
  stream: MediaStream | null;
  simulated: boolean;
  /** 画面里的人是谁 */
  name: string;
  seconds: number;
  micOn: boolean;
  videoOn: boolean;
  collapsed: boolean;
  onToggle: () => void;
  /** md：父母端角落的小浮窗；sm：子女端顶部的小窗预览 */
  size?: 'md' | 'sm';
  className?: string;
}

const SIZES = {
  md: 'h-[136px] w-[104px]',
  sm: 'h-[78px] w-[58px]',
} as const;

/** 通话小窗：真实摄像头画面 / 演示模拟画面 / 摄像头已关，三种状态都不报错 */
export function VideoFloat({
  stream,
  simulated,
  name,
  seconds,
  micOn,
  videoOn,
  collapsed,
  onToggle,
  size = 'md',
  className = '',
}: VideoFloatProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label="展开视频小窗"
        className={`absolute z-40 flex h-11 w-11 items-center justify-center rounded-full bg-stone-900/80 text-white shadow-lg ring-2 ring-white/70 ${className}`}
      >
        <span className="text-[16px] font-extrabold">{name.slice(0, 1)}</span>
        <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-stone-700">
          <Maximize2 className="h-3 w-3" />
        </span>
      </button>
    );
  }

  const live = videoOn && !simulated && Boolean(stream);

  return (
    <div
      className={`absolute z-40 overflow-hidden rounded-2xl bg-stone-900/80 shadow-lg ring-2 ring-white/70 ${SIZES[size]} ${className}`}
    >
      {live ? (
        <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
      ) : videoOn ? (
        <SimulatedVideo name={name} seconds={seconds} micOn={micOn} compact={size === 'sm'} />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-white/80">
          <VideoOff className={size === 'sm' ? 'h-5 w-5' : 'h-7 w-7'} />
          {size === 'md' && <span className="text-[11px] font-bold">摄像头已关</span>}
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/50 px-1.5 py-0.5 text-[10px] font-bold text-white">
        <span>{formatDuration(seconds)}</span>
        {!micOn && <MicOff className="h-3 w-3 text-red-300" />}
      </div>

      <button
        type="button"
        onClick={onToggle}
        aria-label="折叠视频小窗"
        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/45 text-white"
      >
        <Minimize2 className="h-3 w-3" />
      </button>
    </div>
  );
}
