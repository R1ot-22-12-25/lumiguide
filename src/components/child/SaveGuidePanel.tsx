import { useState } from 'react';
import { BookMarked, Sparkles } from 'lucide-react';
import { GUIDE_TITLE_SUGGESTIONS } from '../../data/scenarios';
import { useGuide } from '../../store/useGuideStore';

interface SaveGuidePanelProps {
  onClose: () => void;
  onSaved: () => void;
}

/** 把本次协助自动录下的步骤存成爸妈指南：AI 先把每步提炼成语义步骤，改个标题就能保存 */
export function SaveGuidePanel({ onClose, onSaved }: SaveGuidePanelProps) {
  const { state, saveGuide } = useGuide();
  const [title, setTitle] = useState(GUIDE_TITLE_SUGGESTIONS[state.sceneId]);
  const steps = state.recorded;
  const busy = state.summarizing;

  const handleSave = async () => {
    if (busy) return;
    await saveGuide(title.trim() || GUIDE_TITLE_SUGGESTIONS[state.sceneId]);
    onSaved();
  };

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end bg-slate-900/50 p-3">
      <div className="animate-pop-in rounded-2xl bg-white p-3.5 shadow-2xl">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-elder-orange text-white">
            <BookMarked className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[15px] font-extrabold text-slate-800">存为爸妈指南</p>
            <p className="text-[11px] text-slate-500">共 {steps.length} 步，爸妈可在「已学指南」里一步步回放</p>
          </div>
        </div>

        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-orange-50 px-2 py-1.5 text-[11px] font-bold leading-snug text-elder-orange">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          保存时 AI 会把每一步提炼成「操作意图 + 目标特征」，不记死坐标，软件改版也能跟着回放。
        </p>

        <label className="mt-2.5 block">
          <span className="text-[12px] font-bold text-slate-600">指南标题</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例如：手机挂号缴费怎么点"
            className="mt-1 h-[38px] w-full rounded-lg border border-slate-300 px-2.5 text-[13px] text-slate-800 outline-none focus:border-slate-500"
          />
        </label>

        <ol className="mt-2 max-h-[96px] space-y-1 overflow-y-auto">
          {steps.map((step, index) => (
            <li key={step.id} className="flex gap-1.5 text-[12px] leading-snug text-slate-600">
              <span className="font-bold text-slate-400">{index + 1}.</span>
              <span className="line-clamp-1">{step.message}</span>
            </li>
          ))}
        </ol>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-[40px] flex-1 rounded-lg border border-slate-300 text-[13px] font-bold text-slate-600 hover:bg-slate-100 disabled:text-slate-300"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={busy}
            className="h-[40px] flex-1 rounded-lg bg-elder-orange text-[13px] font-extrabold text-white disabled:bg-orange-300"
          >
            {busy ? 'AI 正在提炼步骤…' : '保存到爸妈手机'}
          </button>
        </div>
      </div>
    </div>
  );
}
