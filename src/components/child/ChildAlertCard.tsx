import { PhoneCall, ShieldAlert } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';

/** 子女端紧急提醒卡片：父母点了「一键通知孩子核实」后立刻弹出 */
export function ChildAlertCard() {
  const { state, setCallState, dismissChildAlert } = useGuide();
  const alert = state.childAlerts[0];
  if (!alert) return null;
  const connected = state.callState === 'connected';

  return (
    <div className="animate-pop-in absolute inset-x-2 top-2 z-50 rounded-2xl bg-red-600 p-3 text-white shadow-xl">
      <div className="flex items-start gap-2">
        <ShieldAlert className="h-6 w-6 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-wide text-red-100">紧急提醒</p>
          <p className="text-[16px] font-extrabold leading-snug">{alert.title}</p>
          <p className="mt-0.5 text-[12px] leading-snug text-red-100">{alert.detail}</p>
        </div>
      </div>
      <div className="mt-2.5 flex gap-2">
        {!connected && (
          <button
            type="button"
            onClick={() => setCallState('connected')}
            className="flex h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white text-[13px] font-extrabold text-red-600"
          >
            <PhoneCall className="h-4 w-4" />
            马上接通
          </button>
        )}
        <button
          type="button"
          onClick={() => dismissChildAlert(alert.id)}
          className={`h-[36px] flex-1 rounded-lg text-[13px] font-bold ${
            connected ? 'bg-white text-red-600' : 'border border-white/60 text-white'
          }`}
        >
          {connected ? '我来处理' : '知道了'}
        </button>
      </div>
    </div>
  );
}
