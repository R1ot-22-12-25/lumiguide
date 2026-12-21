import { useRef, type ReactNode } from 'react';
import { ChildPhone } from './components/ChildPhone';
import { FullscreenStage } from './components/FullscreenStage';
import { ParentPhone } from './components/ParentPhone';
import { PHONE_HEIGHT, PHONE_WIDTH, TAG_HEIGHT } from './components/PhoneFrame';
import { RoomSyncLayer } from './components/RoomSyncLayer';
import { TopBar } from './components/TopBar';
import { CallMediaProvider } from './components/call/CallMediaProvider';
import { useElementSize } from './hooks/useElementSize';
import { useRoomSync } from './hooks/useRoomSync';
import { GuideProvider, useGuide } from './store/useGuideStore';

const GAP = 48;
const PADDING_X = 24;
/** 上下留白，避免手机外壳贴住标题栏和窗口底边 */
const PADDING_Y = 24;
const MAX_SCALE = 1.3;

/** 整台手机等比缩放后放进固定大小的占位框，页面布局不会跟着抖动 */
function PhoneSlot({ scale, children }: { scale: number; children: ReactNode }) {
  return (
    <div style={{ width: PHONE_WIDTH * scale, height: (PHONE_HEIGHT + TAG_HEIGHT) * scale }}>
      {/* 内部先按手机的原始尺寸排版，再整体缩放；否则外壳会被占位框挤窄，右侧边框丢失 */}
      <div
        className="origin-top-left"
        style={{ width: PHONE_WIDTH, height: PHONE_HEIGHT + TAG_HEIGHT, transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}

function Stage() {
  const { state } = useGuide();
  const stageRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(stageRef);
  const dual = state.viewMode === 'dual';
  const availableWidth = size.width - PADDING_X * 2 - (dual ? GAP : 0);
  const scale = Math.max(
    0.3,
    Math.min(
      availableWidth / (dual ? PHONE_WIDTH * 2 : PHONE_WIDTH),
      (size.height - PADDING_Y) / (PHONE_HEIGHT + TAG_HEIGHT),
      MAX_SCALE,
    ),
  );

  return (
    <main ref={stageRef} className="flex min-h-0 flex-1 items-center justify-center gap-12 overflow-hidden px-6">
      {state.viewMode !== 'child' && (
        <PhoneSlot scale={scale}>
          <ParentPhone />
        </PhoneSlot>
      )}
      {state.viewMode !== 'parent' && (
        <PhoneSlot scale={scale}>
          <ChildPhone />
        </PhoneSlot>
      )}
    </main>
  );
}

function Shell() {
  const { link, mobile, desktopForced } = useRoomSync();
  // 链接指定了角色，或在手机浏览器里打开：去掉仿真外壳与桌面顶栏，铺满整台真机屏幕
  const fullscreen = !desktopForced && (link !== null || mobile);
  if (fullscreen) {
    return (
      <div className="relative bg-paper text-stone-800">
        <FullscreenStage />
        <RoomSyncLayer />
      </div>
    );
  }
  return (
    <div className="flex h-screen flex-col bg-paper text-stone-800">
      <TopBar />
      <Stage />
      <RoomSyncLayer />
    </div>
  );
}

export default function App() {
  return (
    <GuideProvider>
      <CallMediaProvider>
        <Shell />
      </CallMediaProvider>
    </GuideProvider>
  );
}
