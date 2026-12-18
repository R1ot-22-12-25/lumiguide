import { BookOpen, Lightbulb, PhoneCall } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';

/** 父母端首页：极简的两个超大按钮，文字都在 28px 以上 */
export function HomeScreen() {
  const { setCallState, setParentScreen } = useGuide();
  return (
    <div className="flex h-full flex-col px-5 pb-5 pt-3">
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-elder-orange text-white">
          <Lightbulb className="h-8 w-8" />
        </div>
        <div>
          <h1 className="text-[30px] font-extrabold leading-tight text-stone-800">指路灯</h1>
          <p className="text-[18px] text-stone-500">需要帮忙，就点下面的大按钮</p>
        </div>
      </div>

      <button
        type="button"
        data-zone="home-call"
        data-zone-label="喊孩子指路"
        onClick={() => setCallState('ringing')}
        className="mt-6 flex h-[168px] w-full flex-col items-center justify-center gap-1 rounded-3xl bg-elder-green text-white shadow-lg shadow-elder-green/30 active:scale-[0.98]"
      >
        <span className="flex items-center gap-3 text-[32px] font-extrabold">
          <PhoneCall className="h-10 w-10" />
          喊孩子指路
        </span>
        <span className="text-[21px] font-bold opacity-90">（孩子实时视频教你）</span>
      </button>

      <button
        type="button"
        data-zone="home-guidebook"
        data-zone-label="已学指南"
        onClick={() => setParentScreen('guidebook')}
        className="mt-5 flex h-[150px] w-full flex-col items-center justify-center gap-1 rounded-3xl border-[3px] border-elder-orange bg-orange-50 text-elder-orange active:scale-[0.98]"
      >
        <span className="flex items-center gap-3 text-[32px] font-extrabold">
          <BookOpen className="h-10 w-10" />
          已学指南
        </span>
        <span className="text-[21px] font-bold opacity-80">（照着步骤自己点）</span>
      </button>

      <p className="mt-auto text-center text-[18px] text-stone-400">点错了别担心，孩子会一步一步教你</p>
    </div>
  );
}
