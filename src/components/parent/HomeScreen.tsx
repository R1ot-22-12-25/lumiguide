import { BookOpen, Lightbulb, PhoneCall, Sparkles } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';

/** 父母端首页：三个超大按钮，文字都在 28px 以上 */
export function HomeScreen() {
  const { setCallState, setParentScreen, openAi } = useGuide();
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
        className="mt-5 flex h-[140px] w-full flex-col items-center justify-center gap-1 rounded-3xl bg-elder-green text-white shadow-lg shadow-elder-green/30 active:scale-[0.98]"
      >
        <span className="flex items-center gap-3 text-[30px] font-extrabold">
          <PhoneCall className="h-9 w-9" />
          喊孩子指路
        </span>
        <span className="text-[20px] font-bold opacity-90">（孩子实时教你）</span>
      </button>

      <button
        type="button"
        data-zone="home-ai"
        data-zone-label="问问 AI 助手"
        onClick={openAi}
        className="mt-4 flex h-[124px] w-full flex-col items-center justify-center gap-1 rounded-3xl bg-elder-orange text-white shadow-lg shadow-elder-orange/30 active:scale-[0.98]"
      >
        <span className="flex items-center gap-3 text-[30px] font-extrabold">
          <Sparkles className="h-9 w-9" />
          问问 AI 助手
        </span>
        <span className="text-[20px] font-bold opacity-90">（孩子忙时，AI 帮你看）</span>
      </button>

      <button
        type="button"
        data-zone="home-guidebook"
        data-zone-label="先看已学指南"
        onClick={() => setParentScreen('guidebook')}
        className="mt-4 flex h-[112px] w-full flex-col items-center justify-center gap-1 rounded-3xl border-[3px] border-elder-orange bg-orange-50 text-elder-orange active:scale-[0.98]"
      >
        <span className="flex items-center gap-3 text-[28px] font-extrabold">
          <BookOpen className="h-8 w-8" />
          先看已学指南
        </span>
        <span className="text-[19px] font-bold opacity-80">（照着步骤自己点）</span>
      </button>

      <p className="mt-auto text-center text-[18px] text-stone-400">点错了别担心，孩子会一步一步教你</p>
    </div>
  );
}
