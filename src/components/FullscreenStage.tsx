import { useState } from 'react';
import { Monitor, QrCode, Settings, Smartphone, Tablet } from 'lucide-react';
import { useRoomSync } from '../hooks/useRoomSync';
import { useGuide } from '../store/useGuideStore';
import { ChildPhone } from './ChildPhone';
import { PairingModal } from './PairingModal';
import { ParentPhone } from './ParentPhone';

/** 屏幕角落的极低调入口：查看连接状态、打开联机配置、切回桌面演示模式 */
function CornerEntry() {
  const { link, label, exitToDesktop } = useRoomSync();
  const { state, setViewMode } = useGuide();
  const [open, setOpen] = useState(false);
  const [pairing, setPairing] = useState(false);
  const child = state.viewMode === 'child';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="设置"
        className="absolute left-1.5 top-1.5 z-50 flex h-7 w-7 items-center justify-center rounded-full bg-stone-900/20 text-white backdrop-blur transition-colors hover:bg-stone-900/60"
      >
        <Settings className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div className="absolute left-1.5 top-10 z-50 w-[228px] rounded-2xl bg-white/95 p-2.5 shadow-2xl">
          <p className="px-1 text-[12px] font-bold text-stone-500">{link ? label || '联机中' : '本机演示模式'}</p>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setPairing(true);
            }}
            className="mt-1.5 flex h-9 w-full items-center gap-2 rounded-xl px-2 text-[13px] font-bold text-stone-700 hover:bg-stone-100"
          >
            <QrCode className="h-4 w-4 text-elder-orange" />
            真机联机 / NFC 配置
          </button>
          {!link && (
            <button
              type="button"
              onClick={() => setViewMode(child ? 'parent' : 'child')}
              className="flex h-9 w-full items-center gap-2 rounded-xl px-2 text-[13px] font-bold text-stone-700 hover:bg-stone-100"
            >
              {child ? <Smartphone className="h-4 w-4" /> : <Tablet className="h-4 w-4" />}
              切换到{child ? '父母端' : '子女端'}
            </button>
          )}
          <button
            type="button"
            onClick={exitToDesktop}
            className="flex h-9 w-full items-center gap-2 rounded-xl px-2 text-[13px] font-bold text-stone-700 hover:bg-stone-100"
          >
            <Monitor className="h-4 w-4" />
            切回桌面演示模式
          </button>
        </div>
      )}
      {pairing && <PairingModal onClose={() => setPairing(false)} />}
    </>
  );
}

/**
 * 真机全屏舞台：链接指定了角色就只显示那一端；
 * 手机浏览器打开单机模式时按视图模式显示一端（双机对比在真机上只展示父母端）。
 */
export function FullscreenStage() {
  const { state } = useGuide();
  const { link } = useRoomSync();
  const mode = link?.mode ?? (state.viewMode === 'child' ? 'child' : 'parent');

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden">
      {mode === 'parent' ? <ParentPhone fullscreen /> : <ChildPhone fullscreen />}
      <CornerEntry />
    </div>
  );
}
