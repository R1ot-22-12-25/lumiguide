import { PhoneCall } from 'lucide-react';

/** 父母端呼叫中的全屏浮层 */
export function CallingOverlay({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-elder-bg/95 px-6 text-center">
      <div className="relative flex h-28 w-28 items-center justify-center rounded-full bg-elder-green text-white">
        <span className="animate-call-ring absolute inset-0 rounded-full" />
        <PhoneCall className="h-14 w-14" />
      </div>
      <h2 className="mt-6 text-[30px] font-extrabold text-stone-800">正在呼叫孩子…</h2>
      <p className="mt-2 text-[20px] leading-relaxed text-stone-500">孩子接通后，会在你的手机上画红框、读给你听</p>
      <button
        type="button"
        onClick={onCancel}
        className="mt-8 h-[64px] w-full rounded-2xl border-[3px] border-stone-300 text-[22px] font-bold text-stone-600"
      >
        不叫了
      </button>
    </div>
  );
}
