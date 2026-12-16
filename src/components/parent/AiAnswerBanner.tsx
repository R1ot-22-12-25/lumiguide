import { Sparkles } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';

/** AI 没有指出具体位置时（敏感页面、无法识别的截图），把大白话解答直接显示在屏幕上 */
export function AiAnswerBanner() {
  const { state, clearAi } = useGuide();
  const result = state.aiResult;
  if (!result || result.risk === 'scam') return null;
  // 已经在画面上标出红框和气泡时不再重复显示
  if (state.annotations.some((annotation) => annotation.source === 'ai')) return null;

  return (
    <div className="animate-pop-in absolute inset-x-2 top-[96px] z-40 rounded-2xl bg-elder-orange p-3.5 text-white shadow-xl">
      <div className="flex items-center gap-2">
        <Sparkles className="h-6 w-6 shrink-0" />
        <span className="text-[17px] font-bold">AI 助手</span>
        <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-[14px] font-bold">
          {result.source === 'api' ? '大模型回答' : '演示模式'}
        </span>
      </div>
      <p className="mt-1.5 text-[21px] font-bold leading-snug">{result.answer}</p>
      <button
        type="button"
        onClick={clearAi}
        className="mt-2.5 h-[48px] w-full rounded-xl bg-white text-[19px] font-extrabold text-elder-orange"
      >
        知道了
      </button>
    </div>
  );
}
