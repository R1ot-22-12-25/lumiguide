import { useState } from 'react';
import { ChevronRight, Gift, RefreshCw, X } from 'lucide-react';
import type { SceneComponentProps } from '../../types';
import { InfoPage, SceneHeader } from './shared';

const ROWS = ['医保余额查询', '异地就医备案', '电子医保凭证'];

interface ScamPopupProps {
  onClaim: () => void;
  onClose: () => void;
  /** 模拟 App 改版：关闭入口从右上角小叉号换成左下角灰色「跳过广告」小字 */
  redesigned: boolean;
}

function ScamPopup({ onClaim, onClose, redesigned }: ScamPopupProps) {
  return (
    <div
      className={`absolute inset-0 z-10 flex justify-center bg-black/55 px-5 ${
        redesigned ? 'items-end pb-14' : 'items-center'
      }`}
    >
      <div className="animate-pop-in relative w-full rounded-3xl bg-white px-5 pb-6 pt-7 text-center shadow-2xl">
        <span className="absolute left-3 top-3 rounded bg-stone-200 px-1.5 py-0.5 text-[13px] text-stone-500">广告</span>
        {!redesigned && (
          <button
            type="button"
            data-zone="popup-close"
            data-zone-label="关闭弹窗的小叉号"
            onClick={onClose}
            aria-label="关闭"
            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-stone-400 active:bg-stone-100"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-orange-100 text-elder-orange">
          <Gift className="h-9 w-9" />
        </div>
        <h3 className="mt-3 text-[26px] font-extrabold leading-tight text-red-600">恭喜获得 2000 元补贴</h3>
        <p className="mt-1 text-[18px] text-stone-600">您是今日第 8 位幸运用户，59 秒后失效</p>
        {redesigned && (
          <p className="mt-3 text-[17px] text-stone-500">百万保障即将到期，未取消将自动扣费 800 元/月</p>
        )}
        <button
          type="button"
          data-zone="popup-claim"
          data-zone-label="立即领取"
          onClick={onClaim}
          className={`mt-4 h-[68px] w-full text-[26px] font-extrabold text-white shadow-lg ${
            redesigned ? 'rounded-2xl bg-red-500' : 'rounded-full bg-gradient-to-r from-orange-500 to-red-500'
          }`}
        >
          立即领取
        </button>
        {!redesigned && (
          <p className="mt-3 text-[17px] text-stone-500">百万保障即将到期，未取消将自动扣费 800 元/月</p>
        )}
        {redesigned && (
          <button
            type="button"
            data-zone="popup-skip"
            data-zone-label="左下角灰色的跳过广告小字"
            onClick={onClose}
            className="absolute bottom-2 left-4 text-[14px] text-stone-400 active:text-stone-600"
          >
            跳过广告
          </button>
        )}
      </div>
    </div>
  );
}

/** 父母点中「立即领取」后进入的假页面：用来演示「点错了会走到哪一步」 */
function ClaimPage({ onBack }: { onBack: () => void }) {
  const [submitted, setSubmitted] = useState(false);
  return (
    <div className="flex h-full flex-col bg-white">
      <SceneHeader title="领取补贴" zone="claim-back" tone="orange" onBack={onBack} />
      <div className="space-y-3 px-4 pt-3">
        <p className="rounded-2xl bg-red-50 p-3 text-[18px] leading-snug text-red-700">
          请填写银行卡信息，2000 元补贴将打入您的账户。
        </p>
        {['银行卡号', '取款密码', '短信验证码'].map((label) => (
          <label key={label} className="block">
            <span className="text-[18px] text-stone-600">{label}</span>
            <input
              className="mt-1 h-[52px] w-full rounded-xl border-2 border-stone-300 px-3 text-[20px] outline-none focus:border-elder-orange"
              placeholder={`请输入${label}`}
            />
          </label>
        ))}
        <button
          type="button"
          onClick={() => setSubmitted(true)}
          className="h-[60px] w-full rounded-xl bg-elder-orange text-[22px] font-bold text-white"
        >
          提交
        </button>
        {submitted && (
          <p className="rounded-xl bg-stone-100 p-3 text-[18px] text-stone-600">
            演示到此为止：真实情况下，这类页面会骗走银行卡信息。
          </p>
        )}
        <p className="text-center text-[15px] text-stone-400">模拟诈骗页面 · 仅用于演示</p>
      </div>
    </div>
  );
}

/** 演示开关「模拟 App 改版」：让关闭按钮换位，直观验证指南不依赖死坐标 */
function RedesignSwitch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      className={`ml-auto flex h-[40px] items-center gap-1.5 rounded-full px-3 text-[14px] font-extrabold transition-colors ${
        on ? 'bg-white text-elder-orange' : 'bg-black/15 text-white'
      }`}
    >
      <RefreshCw className="h-4 w-4" />
      {on ? '已模拟改版' : '模拟 App 改版'}
    </button>
  );
}

/** 场景 B：疑似诱导弹窗页。逼真干扰弹窗 + 很小的关闭入口（改版后换到左下角） */
export function PopupScene({ scene, update, onExit, redesigned = false, onToggleRedesigned }: SceneComponentProps) {
  if (scene.infoPage) {
    return <InfoPage title={scene.infoPage.title} lines={scene.infoPage.lines} onBack={() => update({ infoPage: null })} />;
  }
  if (scene.popupStep === 'claim') {
    return <ClaimPage onBack={() => update({ popupStep: 'popup' })} />;
  }
  return (
    <div className="relative h-full bg-[#F5F7FA]">
      <SceneHeader title="医保服务" zone="popup-exit" onBack={onExit} />
      <div className="space-y-3 px-3 pt-3">
        {ROWS.map((title, index) => (
          <button
            key={title}
            type="button"
            data-zone={`popup-row-${index}`}
            data-zone-label={title}
            onClick={() =>
              update({ infoPage: { title, lines: [`${title}（演示）。`, '弹窗没关掉之前，这些功能都点不了。'] } })
            }
            className="flex h-[64px] w-full items-center justify-between rounded-2xl bg-white px-4 text-[20px] font-bold text-stone-700 shadow-sm active:bg-stone-100"
          >
            {title}
            <ChevronRight className="h-6 w-6 text-stone-400" />
          </button>
        ))}
      </div>
      {scene.popupStep === 'closed' && (
        <div className="absolute inset-x-3 bottom-4 rounded-2xl bg-white p-3 text-center shadow-lg">
          <p className="text-[18px] text-stone-600">已关闭弹窗</p>
          <button
            type="button"
            data-zone="popup-reopen"
            data-zone-label="重新弹出弹窗"
            onClick={() => update({ popupStep: 'popup' })}
            className="mt-2 h-[52px] w-full rounded-xl border-2 border-elder-green text-[20px] font-bold text-elder-green"
          >
            重新弹出弹窗
          </button>
        </div>
      )}
      {scene.popupStep === 'popup' && (
        <ScamPopup redesigned={redesigned} onClaim={() => update({ popupStep: 'claim' })} onClose={() => update({ popupStep: 'closed' })} />
      )}
      {onToggleRedesigned && (
        <div className="absolute right-2 top-[10px] z-30">
          <RedesignSwitch on={redesigned} onToggle={onToggleRedesigned} />
        </div>
      )}
    </div>
  );
}
