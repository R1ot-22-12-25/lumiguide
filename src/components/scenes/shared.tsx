import { Check, ChevronLeft } from 'lucide-react';

interface SceneHeaderProps {
  title: string;
  zone: string;
  tone?: 'green' | 'orange';
  onBack: () => void;
}

export function SceneHeader({ title, zone, tone = 'green', onBack }: SceneHeaderProps) {
  return (
    <div
      className={`flex h-[56px] shrink-0 items-center gap-1 px-2 text-white ${
        tone === 'green' ? 'bg-elder-green' : 'bg-elder-orange'
      }`}
    >
      <button
        type="button"
        data-zone={zone}
        data-zone-label="左上角返回"
        onClick={onBack}
        aria-label="返回"
        className="flex h-[48px] w-[48px] items-center justify-center rounded-full active:bg-black/15"
      >
        <ChevronLeft className="h-8 w-8" />
      </button>
      <span className="text-[22px] font-bold">{title}</span>
    </div>
  );
}

interface InfoPageProps {
  title: string;
  lines: string[];
  onBack: () => void;
}

/** 干扰按钮打开的详情页：让父母真的「点进去了」，需要孩子指路返回 */
export function InfoPage({ title, lines, onBack }: InfoPageProps) {
  return (
    <div className="flex h-full flex-col bg-[#F5F7FA]">
      <SceneHeader title={title} zone="info-back" onBack={onBack} />
      <div className="space-y-3 px-4 pt-4">
        {lines.map((line) => (
          <p key={line} className="rounded-2xl bg-white p-4 text-[20px] leading-relaxed text-stone-700 shadow-sm">
            {line}
          </p>
        ))}
      </div>
    </div>
  );
}

interface SuccessCardProps {
  title: string;
  detail: string;
  action: string;
  zone: string;
  onDone: () => void;
}

export function SuccessCard({ title, detail, action, zone, onDone }: SuccessCardProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-[#F5F7FA] px-6">
      <div className="flex h-24 w-24 items-center justify-center rounded-full bg-elder-green text-white">
        <Check className="h-14 w-14" strokeWidth={3} />
      </div>
      <h2 className="mt-4 text-[30px] font-extrabold text-stone-800">{title}</h2>
      <p className="mt-1 text-[20px] text-stone-500">{detail}</p>
      <button
        type="button"
        data-zone={zone}
        data-zone-label={action}
        onClick={onDone}
        className="mt-8 h-[64px] w-full rounded-2xl bg-elder-green text-[24px] font-bold text-white"
      >
        {action}
      </button>
    </div>
  );
}
