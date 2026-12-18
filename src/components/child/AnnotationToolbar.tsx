import type { ReactNode } from 'react';
import { BookMarked, Eraser, MousePointerClick, Send, SquareDashedMousePointer, Undo2 } from 'lucide-react';
import type { AnnotationTool } from '../../types';
import { CallControls } from '../call/CallControls';
import { QuickPhraseList } from './QuickPhraseList';

interface AnnotationToolbarProps {
  tool: AnnotationTool;
  onTool: (tool: AnnotationTool) => void;
  draft: string;
  onDraft: (value: string) => void;
  onSend: () => void;
  onPhrase: (phrase: string) => void;
  onUndo: () => void;
  onClear: () => void;
  hasAnnotations: boolean;
  shieldOn: boolean;
  /** 本次协助已自动记录的指南步骤数 */
  recordedCount: number;
  onOpenSave: () => void;
  micOn: boolean;
  videoOn: boolean;
  speechOn: boolean;
  onMic: () => void;
  onVideo: () => void;
  onSpeech: () => void;
  onHangUp: () => void;
  /** 文字提示面板默认收起，保持界面清爽 */
  tipOpen: boolean;
  onToggleTip: () => void;
}

function ToolButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-full flex-1 items-center justify-center gap-1 rounded-lg border text-[12px] font-bold ${
        active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

/** 子女端工具栏：通话控制 + 标注工具 + 可选文字提示 + 存为爸妈指南 */
export function AnnotationToolbar({
  tool,
  onTool,
  draft,
  onDraft,
  onSend,
  onPhrase,
  onUndo,
  onClear,
  hasAnnotations,
  shieldOn,
  recordedCount,
  onOpenSave,
  micOn,
  videoOn,
  speechOn,
  onMic,
  onVideo,
  onSpeech,
  onHangUp,
  tipOpen,
  onToggleTip,
}: AnnotationToolbarProps) {
  return (
    <div className="flex h-full flex-col gap-1.5 border-t-2 border-slate-200 bg-slate-50 px-3 py-1.5">
      <div className="pt-0.5">
        <CallControls
          size="sm"
          micOn={micOn}
          videoOn={videoOn}
          speechOn={speechOn}
          onMic={onMic}
          onVideo={onVideo}
          onSpeech={onSpeech}
          onHangUp={onHangUp}
          tipOpen={tipOpen}
          onTip={onToggleTip}
        />
      </div>

      <div className="flex h-[38px] items-center gap-1.5">
        <ToolButton
          active={tool === 'point'}
          onClick={() => onTool('point')}
          icon={<MousePointerClick className="h-4 w-4 shrink-0" />}
        >
          点一点高亮红框
        </ToolButton>
        <ToolButton
          active={tool === 'arrow'}
          onClick={() => onTool('arrow')}
          icon={<SquareDashedMousePointer className="h-4 w-4 shrink-0" />}
        >
          画框/指向箭头
        </ToolButton>
        <button
          type="button"
          onClick={onUndo}
          disabled={!hasAnnotations}
          aria-label="撤销上一条标注"
          className="flex h-full w-[34px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:text-slate-300"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={!hasAnnotations}
          aria-label="清空全部标注"
          className="flex h-full w-[34px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:text-slate-300"
        >
          <Eraser className="h-4 w-4" />
        </button>
        {shieldOn && (
          <span className="shrink-0 rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-bold text-violet-700">保护盾</span>
        )}
      </div>

      {tipOpen && (
        <>
          <div className="flex h-[38px] items-center gap-1.5">
            <input
              value={draft}
              onChange={(event) => onDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') onSend();
              }}
              placeholder="输入要告诉爸妈的话…"
              className="h-full min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-800 outline-none focus:border-slate-500"
            />
            <button
              type="button"
              onClick={onSend}
              disabled={!draft.trim()}
              className="flex h-full items-center gap-1 rounded-lg bg-slate-900 px-3 text-[13px] font-bold text-white disabled:bg-slate-300"
            >
              <Send className="h-3.5 w-3.5" />
              发送
            </button>
          </div>
          <QuickPhraseList onPhrase={onPhrase} />
        </>
      )}

      <button
        type="button"
        onClick={onOpenSave}
        disabled={recordedCount === 0}
        className="mt-auto flex h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 text-[12px] font-bold text-elder-orange disabled:border-slate-200 disabled:bg-white disabled:text-slate-300"
      >
        <BookMarked className="h-3.5 w-3.5" />
        {recordedCount > 0 ? `存为爸妈指南（已记录 ${recordedCount} 步）` : '存为爸妈指南（指路时自动记录步骤）'}
      </button>
    </div>
  );
}
