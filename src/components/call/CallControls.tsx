import type { ReactNode } from 'react';
import { MessageSquareText, Mic, MicOff, PhoneOff, Video, VideoOff, Volume2, VolumeX } from 'lucide-react';

interface CallControlsProps {
  micOn: boolean;
  videoOn: boolean;
  speechOn: boolean;
  onMic: () => void;
  onVideo: () => void;
  onSpeech: () => void;
  onHangUp: () => void;
  /** 发文字提示按钮：不传就不显示（父母端不需要） */
  tipOpen?: boolean;
  onTip?: () => void;
  size?: 'md' | 'sm';
}

function CallButton({
  label,
  active,
  danger,
  onClick,
  children,
  size,
}: {
  label: string;
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
  size: 'md' | 'sm';
}) {
  const tone = danger
    ? 'bg-red-500 text-white'
    : active
      ? 'bg-stone-800 text-white'
      : 'bg-stone-200 text-stone-500';
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-0.5">
      <span
        className={`flex items-center justify-center rounded-full shadow-sm transition-transform active:scale-95 ${tone} ${
          size === 'md' ? 'h-[46px] w-[46px]' : 'h-[40px] w-[40px]'
        }`}
      >
        {children}
      </span>
      <span className={`font-bold text-stone-600 ${size === 'md' ? 'text-[12px]' : 'text-[11px]'}`}>{label}</span>
    </button>
  );
}

/** 微信风格的圆形通话控制栏：开关麦、开关视频、语音播报、发文字提示、挂断，全部可选 */
export function CallControls({
  micOn,
  videoOn,
  speechOn,
  onMic,
  onVideo,
  onSpeech,
  onHangUp,
  tipOpen,
  onTip,
  size = 'md',
}: CallControlsProps) {
  const icon = size === 'md' ? 'h-5 w-5' : 'h-[18px] w-[18px]';
  return (
    <div className="flex w-full items-center justify-around">
      <CallButton label={micOn ? '麦克风开' : '已闭麦'} active={micOn} onClick={onMic} size={size}>
        {micOn ? <Mic className={icon} /> : <MicOff className={icon} />}
      </CallButton>
      <CallButton label={videoOn ? '视频开' : '视频关'} active={videoOn} onClick={onVideo} size={size}>
        {videoOn ? <Video className={icon} /> : <VideoOff className={icon} />}
      </CallButton>
      <CallButton label={speechOn ? '语音播报开' : '语音播报关'} active={speechOn} onClick={onSpeech} size={size}>
        {speechOn ? <Volume2 className={icon} /> : <VolumeX className={icon} />}
      </CallButton>
      {onTip && (
        <CallButton label="发文字提示" active={Boolean(tipOpen)} onClick={onTip} size={size}>
          <MessageSquareText className={icon} />
        </CallButton>
      )}
      <CallButton label="挂断" danger onClick={onHangUp} size={size}>
        <PhoneOff className={icon} />
      </CallButton>
    </div>
  );
}
