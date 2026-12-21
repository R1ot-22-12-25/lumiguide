import { createPortal } from 'react-dom';
import { Lightbulb, Nfc, ShieldCheck, Sparkles, Video, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useRoomSync } from '../hooks/useRoomSync';
import { useGuide } from '../store/useGuideStore';

const STORAGE_KEY = 'zhilu-judge-guide-v1';

/** 评委上手引导是否已经关过一次：关过就不再自动弹出，仍可从顶部「? 使用说明」重新打开 */
export function hasSeenJudgeGuide(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

const STEPS: { icon: LucideIcon; title: string; detail: string }[] = [
  {
    icon: Video,
    title: '实时悬浮指路 + 可选视频',
    detail:
      '点左侧「喊孩子指路」→ 右侧接通后可自由开关视频 / 麦克风 / 语音播报，点击或画框即可在父母屏同步闪烁红框。',
  },
  {
    icon: Sparkles,
    title: 'AI 自适应指南（不怕 App 改版）',
    detail:
      '打开顶部「模拟 App 改版」开关，再点左侧「已学指南 → 关闭广告」，看 AI 如何动态寻路把红框精准框到换位后的按钮。',
  },
  {
    icon: ShieldCheck,
    title: '隐私脱敏 + 全家 NFC 一碰直呼',
    detail:
      '切到「场景 C 密码页」体验子女端自动打码；点顶部「真机联机 / NFC」可为爸妈、外婆等不同亲属生成独立 NFC 贴纸链接。',
  },
];

interface JudgeGuideCardProps {
  onClose: () => void;
}

/** 评委 3 秒上手引导：极简 3 步说清 30 秒怎么验完所有亮点，一键关闭，可随时重新打开 */
export function JudgeGuideCard({ onClose }: JudgeGuideCardProps) {
  const { setActiveElderName } = useGuide();
  const { triggerNfcWake } = useRoomSync();

  const close = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // 隐私模式下不持久化，下次打开还会再提示一次
    }
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" onClick={close}>
      <div
        className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-elder-orange text-white">
            <Lightbulb className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-extrabold text-stone-800">30 秒验完所有亮点</h2>
            <p className="mt-0.5 text-[12px] leading-relaxed text-stone-500">
              指路灯 · 评委上手引导（随时可在顶部「? 使用说明」重新打开）
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="关闭"
            className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ol className="mt-4 space-y-2.5">
          {STEPS.map(({ icon: Icon, title, detail }, index) => (
            <li key={title} className="flex gap-3 rounded-2xl bg-stone-50 p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-elder-orange/15 text-[13px] font-extrabold text-elder-orange">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-stone-800">
                  <Icon className="h-4 w-4 shrink-0 text-elder-orange" />
                  {title}
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-stone-600">{detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={close}
            className="h-10 flex-1 rounded-xl border border-stone-300 text-[13px] font-bold text-stone-600 hover:bg-stone-100"
          >
            开始自由体验
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveElderName('妈妈');
              triggerNfcWake();
              close();
            }}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-elder-orange px-3 text-[13px] font-extrabold text-white hover:bg-orange-600"
          >
            <Nfc className="h-4 w-4 shrink-0" />
            一键演示：模拟妈妈碰 NFC 呼叫
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
