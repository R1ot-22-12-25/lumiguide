import { Nfc, ShieldAlert, X } from 'lucide-react';
import { useRoomSync } from '../hooks/useRoomSync';
import { useGuide } from '../store/useGuideStore';
import type { ConnectionStatus } from '../utils/peerSync';

function dotTone(status: ConnectionStatus): string {
  if (status === 'connected') return 'bg-emerald-400';
  if (status === 'rejected' || status === 'occupied' || status === 'error') return 'bg-red-400';
  return 'animate-pulse bg-amber-300';
}

/** 联机时顶部的轻量状态胶囊：已连接 / 等待对方上线 / 重连中；真机实时共享时明确说明画面来源 */
function StatusCapsule() {
  const { label, status } = useRoomSync();
  const { state } = useGuide();
  const text = state.isLiveNativeStream ? '已连接真机屏幕 · 实时共享中' : label;
  if (!text) return null;
  return (
    <div className="pointer-events-none fixed left-1/2 top-1.5 z-[60] flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-stone-900/75 px-3 py-1 text-[12px] font-bold text-white shadow">
      <span className={`h-2 w-2 rounded-full ${dotTone(status)}`} />
      {text}
    </div>
  );
}

/** NFC 一碰直呼的唤醒提示条：温暖脉冲波纹，播放完自动呼叫孩子 */
function NfcWakeBanner() {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[65] flex justify-center px-3">
      <div className="flex w-full max-w-[430px] items-center gap-3 rounded-3xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-4 py-3 text-white shadow-2xl">
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center">
          <span className="animate-nfc-pulse absolute inset-0 rounded-full bg-white/45" />
          <span className="animate-nfc-pulse absolute inset-0 rounded-full bg-white/30" style={{ animationDelay: '0.4s' }} />
          <Nfc className="relative h-6 w-6" />
        </span>
        <p className="text-[17px] font-extrabold leading-snug">已通过 NFC 贴纸唤醒指路灯，正在呼叫孩子…</p>
      </div>
    </div>
  );
}

/** 拦截未授权访问等安全提示 */
function SecurityNotice() {
  const { securityNotice, dismissSecurityNotice } = useRoomSync();
  if (!securityNotice) return null;
  return (
    <div className="fixed inset-x-3 top-10 z-[70] mx-auto flex max-w-[430px] items-start gap-2 rounded-2xl bg-red-600 px-3 py-2.5 text-white shadow-2xl">
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
      <p className="min-w-0 flex-1 text-[14px] font-bold leading-snug">{securityNotice}</p>
      <button type="button" onClick={dismissSecurityNotice} aria-label="关闭提示" className="rounded p-0.5 hover:bg-white/20">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** 子女端：长辈结束屏幕共享后的 3 秒轻提示（自动消失，不拦任何操作） */
function SessionNotice() {
  const { sessionNotice } = useRoomSync();
  if (!sessionNotice) return null;
  return (
    <div className="pointer-events-none fixed left-1/2 top-9 z-[60] -translate-x-1/2 whitespace-nowrap rounded-full bg-stone-900/85 px-3.5 py-1.5 text-[12px] font-bold text-white shadow-lg">
      {sessionNotice}
    </div>
  );
}

/** 联机相关的全局浮层：状态胶囊 + NFC 唤醒提示条 + 安全提示 + 结束共享轻提示。桌面演示模式下什么都不渲染 */
export function RoomSyncLayer() {
  const { nfcWake } = useRoomSync();
  return (
    <>
      <StatusCapsule />
      <SessionNotice />
      {nfcWake && <NfcWakeBanner />}
      <SecurityNotice />
    </>
  );
}
