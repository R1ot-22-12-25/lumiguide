import { MessageCircle } from 'lucide-react';
import { QUICK_PHRASES } from '../../data/scenarios';

interface QuickPhraseListProps {
  onPhrase: (phrase: string) => void;
}

/** 子女端快捷语：点一下就发给爸妈，不用每次打字 */
export function QuickPhraseList({ onPhrase }: QuickPhraseListProps) {
  return (
    <div className="flex gap-1.5 overflow-x-auto">
      {QUICK_PHRASES.map((phrase) => (
        <button
          key={phrase}
          type="button"
          onClick={() => onPhrase(phrase)}
          className="flex h-[26px] shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 text-[12px] text-slate-700 hover:bg-slate-100"
        >
          <MessageCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="whitespace-nowrap">{phrase}</span>
        </button>
      ))}
    </div>
  );
}
