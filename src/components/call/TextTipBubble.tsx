import { Volume2 } from 'lucide-react';

interface TextTipBubbleProps {
  text: string;
  /** 气泡距屏幕顶部的距离，用来避开回放进度条 */
  top: number;
  /** 手动朗读；子女端镜像里不传，按钮就不显示 */
  onRead?: () => void;
}

/** 父母端顶部的大字文字气泡：子女发来的文字提示，旁边始终留一个「点此朗读」 */
export function TextTipBubble({ text, top, onRead }: TextTipBubbleProps) {
  return (
    <div
      className="animate-pop-in absolute inset-x-2 z-40 rounded-2xl bg-guide px-4 py-3 text-white shadow-xl"
      style={{ top }}
    >
      <span className="block text-[14px] font-bold opacity-85">孩子的提示</span>
      <p className="mt-0.5 text-[22px] font-bold leading-snug">{text}</p>
      {onRead && (
        <button
          type="button"
          onClick={onRead}
          className="mt-2 flex h-[40px] items-center gap-1.5 rounded-xl bg-white/20 px-3 text-[16px] font-bold active:bg-white/30"
        >
          <Volume2 className="h-5 w-5" />
          点此朗读
        </button>
      )}
    </div>
  );
}
