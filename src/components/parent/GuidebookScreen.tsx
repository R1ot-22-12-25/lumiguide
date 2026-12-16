import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useGuide } from '../../store/useGuideStore';

/** 父母端「已学指南」：内置示例 + 子女刚录下来的指南，点开进入步进式回放 */
export function GuidebookScreen() {
  const { state, setParentScreen, startPlayback } = useGuide();

  return (
    <div className="flex h-full flex-col bg-[#F5F7FA]">
      <div className="flex h-[60px] shrink-0 items-center gap-2 bg-elder-orange px-2 text-white">
        <button
          type="button"
          data-zone="guidebook-back"
          data-zone-label="左上角返回"
          onClick={() => setParentScreen('home')}
          aria-label="返回"
          className="flex h-[48px] w-[48px] items-center justify-center rounded-full active:bg-black/15"
        >
          <ChevronLeft className="h-8 w-8" />
        </button>
        <span className="text-[24px] font-bold">已学指南</span>
        <span className="ml-auto mr-2 rounded-full bg-white/25 px-2.5 py-1 text-[15px] font-bold">
          共 {state.guides.length} 条
        </span>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-6 pt-4">
        {state.guides.map((guide, index) => (
          <button
            key={guide.id}
            type="button"
            data-zone={`guide-${index}`}
            data-zone-label={guide.title}
            onClick={() => startPlayback(guide.id)}
            className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm active:bg-stone-100"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-elder-green text-[20px] font-bold text-white">
              {guide.steps.length}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[22px] font-bold leading-snug text-stone-800">{guide.title}</span>
              <span className="mt-0.5 block text-[16px] text-stone-500">
                {guide.origin === 'recorded' ? '孩子刚录给你的' : '示例'} · 共 {guide.steps.length} 步
              </span>
            </span>
            <ChevronRight className="h-6 w-6 shrink-0 text-stone-400" />
          </button>
        ))}
      </div>
    </div>
  );
}
