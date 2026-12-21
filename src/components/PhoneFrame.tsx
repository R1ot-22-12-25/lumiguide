import type { ReactNode } from 'react';
import { useRoomSync } from '../hooks/useRoomSync';

/** 两台手机共用的逻辑尺寸。屏幕内容始终按这个尺寸排版，外层整体缩放适配窗口 */
export const SCREEN_WIDTH = 340;
/** 父母端：整屏是手机画面，下方留一条放「重听一遍」 */
export const PARENT_SCREEN_HEIGHT = 690;
export const PARENT_FOOTER_HEIGHT = 78;
/** 子女端：上半屏是父母画面的镜像，下半屏是标注工具栏 */
export const CHILD_SCREEN_HEIGHT = 428;
export const CHILD_FOOTER_HEIGHT = 262;
export const BEZEL = 14;
export const TAG_HEIGHT = 36;
export const PHONE_WIDTH = SCREEN_WIDTH + BEZEL * 2;
/** 两台手机等高 */
export const PHONE_HEIGHT = PARENT_SCREEN_HEIGHT + PARENT_FOOTER_HEIGHT + BEZEL * 2;

interface PhoneFrameProps {
  tag: string;
  tone: 'parent' | 'child';
  screenHeight: number;
  footerHeight: number;
  /** 屏幕内容 */
  children: ReactNode;
  /** 屏幕下方的操作区：父母端放「重听一遍」，子女端放标注工具栏 */
  footer: ReactNode;
  /** 单机 / 真机模式：去掉标签与仿真外壳。宽屏居中显示一个标准手机尺寸容器，真机无边框铺满 */
  fullscreen?: boolean;
}

export function PhoneFrame({
  tag,
  tone,
  screenHeight,
  footerHeight,
  children,
  footer,
  fullscreen = false,
}: PhoneFrameProps) {
  const { mobile } = useRoomSync();

  if (fullscreen) {
    // 不按屏幕宽度无限放大手机界面：宽屏只显示一个标准手机尺寸容器，真机才铺满整屏
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-[#FFFBF5]">
        <div
          className={`flex h-full w-full flex-col overflow-hidden ${
            tone === 'parent' ? 'bg-elder-bg' : 'bg-slate-50'
          } ${
            mobile
              ? ''
              : 'max-h-[860px] max-w-[420px] rounded-[36px] shadow-[0_24px_60px_-20px_rgba(120,80,40,0.45)]'
          }`}
        >
          {/* 中间可滚动：内容比屏幕矮时铺满，比屏幕高时能滚动，按钮和来电卡片不会被裁在屏幕外 */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="relative h-full w-full" style={{ minHeight: screenHeight }}>
              {children}
            </div>
          </div>
          <div className="shrink-0" style={{ height: footerHeight }}>
            {footer}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="select-none">
      <div className="mb-2 flex h-[28px] items-center justify-center">
        <span
          className={`rounded-full px-3 py-1 text-[13px] font-bold ${
            tone === 'parent' ? 'bg-elder-green/15 text-emerald-800' : 'bg-slate-200 text-slate-700'
          }`}
        >
          {tag}
        </span>
      </div>
      <div
        className="relative rounded-[46px] bg-stone-900 shadow-[0_24px_60px_-20px_rgba(120,80,40,0.45)]"
        style={{ padding: BEZEL }}
      >
        <div className="absolute left-1/2 top-[20px] z-40 h-[22px] w-[84px] -translate-x-1/2 rounded-full bg-stone-900" />
        <div
          className={`relative overflow-hidden rounded-[32px] ${tone === 'parent' ? 'bg-elder-bg' : 'bg-slate-50'}`}
          style={{ width: SCREEN_WIDTH, height: screenHeight + footerHeight }}
        >
          <div className="relative" style={{ width: SCREEN_WIDTH, height: screenHeight }}>
            {children}
          </div>
          <div style={{ width: SCREEN_WIDTH, height: footerHeight }}>{footer}</div>
        </div>
      </div>
    </div>
  );
}
