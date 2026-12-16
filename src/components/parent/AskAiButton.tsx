import { Sparkles } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';

/** 场景页右上角的悬浮工具栏：孩子上课、开会接不了电话时，父母点它问 AI */
export function AskAiButton() {
  const { openAi } = useGuide();
  return (
    <div className="absolute right-2 top-[36px] z-40">
      <button
        type="button"
        onClick={openAi}
        className="flex h-[52px] items-center gap-1.5 rounded-full bg-elder-orange px-4 text-[20px] font-extrabold text-white shadow-lg ring-2 ring-white active:scale-[0.98]"
      >
        <Sparkles className="h-6 w-6" />
        问问 AI 助手
      </button>
    </div>
  );
}
