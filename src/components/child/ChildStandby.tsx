import { Lightbulb, PhoneCall, Smartphone } from 'lucide-react';
import type { CallState } from '../../types';

interface ChildStandbyProps {
  callState: CallState;
  /** 正在求助的长辈称呼 */
  elderName: string;
  onAccept: () => void;
  onDecline: () => void;
}

/** 子女端未接通时的待机页：等待父母求助，或展示来电提示 */
export function ChildStandby({ callState, elderName, onAccept, onDecline }: ChildStandbyProps) {
  return (
    <div className="flex h-full flex-col bg-slate-50 px-5 pt-6">
      <div className="flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-elder-orange text-white">
          <Lightbulb className="h-6 w-6" />
        </div>
        <div>
          <p className="text-[17px] font-bold text-slate-800">指路灯 · 子女端</p>
          <p className="text-[12px] text-slate-500">异地也能教爸妈用手机</p>
        </div>
      </div>

      {callState === 'ringing' ? (
        <div className="animate-pop-in mt-8 rounded-3xl bg-white p-6 text-center shadow-lg ring-1 ring-slate-200">
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-elder-green text-[36px] font-extrabold text-white">
            <span className="animate-call-ring absolute inset-0 rounded-full" />
            {elderName.slice(0, 1)}
          </div>
          <p className="mt-5 text-[22px] font-extrabold text-slate-800">
            <span className="text-elder-green">{elderName}</span> 正在呼叫你指路
          </p>
          <p className="mt-1 text-[15px] text-slate-500">
            接通后可以看到{elderName}的屏幕，画框教{elderName}点哪里
          </p>
          <button
            type="button"
            onClick={onAccept}
            className="mt-6 flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-elder-green text-[20px] font-bold text-white"
          >
            <PhoneCall className="h-5 w-5" />
            接通
          </button>
          <button
            type="button"
            onClick={onDecline}
            className="mt-2 h-[44px] w-full rounded-2xl text-[16px] font-bold text-slate-400 hover:bg-slate-100"
          >
            稍后再说
          </button>
        </div>
      ) : (
        <div className="mt-10 rounded-3xl border-2 border-dashed border-slate-300 px-5 py-10 text-center">
          <Smartphone className="mx-auto h-12 w-12 text-slate-300" />
          <p className="mt-3 text-[18px] font-bold text-slate-600">等待父母发起求助</p>
          <p className="mt-1 text-[14px] leading-relaxed text-slate-400">
            {elderName}在首页点「喊孩子指路」后，这里会收到协助请求
          </p>
        </div>
      )}
    </div>
  );
}
