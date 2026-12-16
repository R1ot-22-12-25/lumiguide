import { useState } from 'react';
import { CircleHelp, Sparkles, X } from 'lucide-react';
import { AI_QUICK_QUESTIONS } from '../../data/scenarios';
import { useGuide } from '../../store/useGuideStore';
import type { Zone } from '../../types';

interface AiAssistantSheetProps {
  /** 当前画面上测得的可交互元素，AI 据此给出精确红框 */
  zones: Zone[];
}

/** 父母端「拍屏问 AI」面板：3 个适老化快捷问题 + 自定义提问，AI 直接看当前屏幕 */
export function AiAssistantSheet({ zones }: AiAssistantSheetProps) {
  const { state, closeAi, askAi } = useGuide();
  const [question, setQuestion] = useState('');

  if (!state.aiOpen) return null;

  const ask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || state.aiPending) return;
    setQuestion('');
    void askAi(trimmed, zones);
  };

  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end bg-stone-900/45">
      <div className="animate-pop-in rounded-t-3xl bg-elder-bg px-4 pb-5 pt-4 shadow-2xl">
        <div className="flex items-center gap-2.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-elder-orange text-white">
            <Sparkles className="h-7 w-7" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[24px] font-extrabold leading-tight text-stone-800">问问 AI 助手</p>
            <p className="text-[16px] text-stone-500">AI 会看你现在的屏幕，告诉你怎么点</p>
          </div>
          <button
            type="button"
            onClick={closeAi}
            aria-label="关闭"
            className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500"
          >
            <X className="h-7 w-7" />
          </button>
        </div>

        {state.aiPending ? (
          <div className="my-5 flex flex-col items-center">
            <div className="relative h-[92px] w-[64px] overflow-hidden rounded-2xl border-[3px] border-elder-orange bg-orange-50">
              <span className="animate-ai-scan absolute inset-x-0 h-[14px] bg-elder-orange/70" />
            </div>
            <p className="mt-3 text-[22px] font-bold text-stone-700">正在看你的屏幕…</p>
            <p className="mt-1 text-[16px] text-stone-400">请稍等，马上告诉你</p>
          </div>
        ) : (
          <>
            <div className="mt-3 space-y-2">
              {AI_QUICK_QUESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => ask(item)}
                  className="flex h-[58px] w-full items-center gap-2.5 rounded-2xl border-2 border-orange-200 bg-orange-50 px-4 text-left text-[21px] font-bold text-stone-800 active:bg-orange-100"
                >
                  <CircleHelp className="h-6 w-6 shrink-0 text-elder-orange" />
                  {item}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') ask(question);
                }}
                placeholder="也可以自己打字问"
                className="h-[56px] min-w-0 flex-1 rounded-2xl border-2 border-stone-300 bg-white px-3 text-[20px] text-stone-800 outline-none focus:border-elder-orange"
              />
              <button
                type="button"
                onClick={() => ask(question)}
                disabled={!question.trim()}
                className="h-[56px] w-[96px] shrink-0 rounded-2xl bg-elder-orange text-[21px] font-extrabold text-white disabled:bg-stone-300"
              >
                问一问
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
