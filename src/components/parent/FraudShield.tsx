import { PhoneCall, ShieldAlert } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';
import type { FraudAlert, PercentRect, SceneState, Zone } from '../../types';

interface CloseGuide {
  rect: PercentRect | null;
  hint: string;
  /** 父母已经点进了骗人的领奖页 */
  onClaimPage: boolean;
}

/** 关闭指引：内置场景按真实元素现场测量，截图场景用模型给的矩形 */
function resolveClose(fraud: FraudAlert, scene: SceneState, zones: Zone[]): CloseGuide {
  if (fraud.sceneId === 'popup') {
    const onClaimPage = scene.popupStep === 'claim';
    if (onClaimPage) {
      const back = zones.find((item) => item.id === 'claim-back');
      return { rect: back ?? null, hint: '点左上角返回', onClaimPage };
    }
    // 软件改版后关闭入口可能从右上角叉号换成左下角「跳过广告」，以当前画面上真实存在的为准
    const zone = zones.find((item) => item.id === 'popup-close') ?? zones.find((item) => item.id === 'popup-skip');
    return {
      rect: zone ?? null,
      hint: zone?.id === 'popup-skip' ? '点左下角的「跳过广告」' : '点右上角的小叉号',
      onClaimPage,
    };
  }
  const zone = zones.find((item) => item.id === fraud.close?.zoneId);
  return { rect: zone ?? fraud.close?.rect ?? null, hint: fraud.closeHint, onClaimPage: false };
}

function CloseBox({ rect, hint }: { rect: PercentRect; hint: string }) {
  const center = rect.x + rect.w / 2;
  // 靠边的目标，提示文字贴边对齐，避免被屏幕边缘裁掉
  const align = center > 62 ? 'right-0' : center < 38 ? 'left-0' : 'left-1/2 -translate-x-1/2';
  const place = rect.y + rect.h < 78 ? 'top-full mt-2' : 'bottom-full mb-2';
  return (
    <div
      className="pointer-events-none absolute z-30"
      style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` }}
    >
      <div className="animate-guide-blink h-full w-full rounded-[10px] border-[4px] border-guide bg-guide/10">
        <span className="animate-guide-ring absolute inset-0 rounded-[10px] border-[4px] border-guide" />
      </div>
      <span
        className={`absolute whitespace-nowrap rounded-full bg-guide px-3 py-1 text-[17px] font-bold text-white shadow-lg ${align} ${place}`}
      >
        {hint}
      </span>
    </div>
  );
}

/**
 * 反诈红灯拦截浮层：高对比度但不吓人。盖住诱导弹窗的领取按钮，标出真正的关闭入口，
 * 并提供「一键通知孩子核实」。遮罩不拦截点击，父母照着红框就能把弹窗关掉。
 */
export function FraudShield({ zones }: { zones: Zone[] }) {
  const { state, dismissFraud, notifyChild } = useGuide();
  const fraud = state.fraud;
  if (!fraud) return null;

  const close = resolveClose(fraud, state.scene, zones);
  // 关闭入口在画面上方时，拦截面板停到下方，别挡住父母要点的叉号
  const dockBottom = close.rect ? close.rect.y < 45 : false;

  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-20 bg-red-950/30" />
      {close.rect && <CloseBox rect={close.rect} hint={close.hint} />}
      <div
        className={`animate-pop-in absolute inset-x-2 z-40 rounded-3xl bg-red-700 p-4 text-white shadow-2xl ${
          dockBottom ? 'bottom-3' : 'top-[36px]'
        }`}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-red-700">
            <ShieldAlert className="h-9 w-9" />
          </span>
          <div>
            <p className="text-[30px] font-extrabold leading-tight">先别点！</p>
            <p className="text-[19px] font-bold text-red-100">
              {close.onClaimPage ? '这是骗人的页面' : '疑似诱导扣费 / 诈骗弹窗'}
            </p>
          </div>
        </div>

        {!close.onClaimPage && fraud.reason && (
          <p className="mt-2.5 rounded-2xl bg-white/15 px-3 py-2 text-[18px] font-bold leading-snug">{fraud.reason}</p>
        )}
        <p className="mt-2 text-[20px] font-bold leading-snug">
          {close.onClaimPage ? '千万别填银行卡、密码和验证码！点左上角的返回，退出来。' : fraud.answer}
        </p>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={notifyChild}
            disabled={fraud.notified}
            className="flex h-[56px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-white text-[20px] font-extrabold text-red-700 disabled:bg-white/60"
          >
            <PhoneCall className="h-6 w-6 shrink-0" />
            {fraud.notified ? '已通知孩子' : '一键通知孩子核实'}
          </button>
          <button
            type="button"
            onClick={dismissFraud}
            className="h-[56px] w-[84px] shrink-0 rounded-2xl border-2 border-white/70 text-[19px] font-bold"
          >
            知道了
          </button>
        </div>
      </div>
    </>
  );
}
