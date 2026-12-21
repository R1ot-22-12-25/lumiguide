import { useRef, useState, type ChangeEvent } from 'react';
import {
  Columns2,
  HelpCircle,
  ImagePlus,
  Lightbulb,
  QrCode,
  RefreshCw,
  Settings,
  Smartphone,
  Tablet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SCENARIOS } from '../data/scenarios';
import { useGuide } from '../store/useGuideStore';
import type { ViewMode } from '../types';
import { AiSettingsDrawer } from './AiSettingsDrawer';
import { JudgeGuideCard, hasSeenJudgeGuide } from './JudgeGuideCard';
import { PairingModal } from './PairingModal';

const VIEW_MODES: { id: ViewMode; label: string; icon: LucideIcon }[] = [
  { id: 'dual', label: '双机对比', icon: Columns2 },
  { id: 'parent', label: '仅父母端', icon: Smartphone },
  { id: 'child', label: '仅子女端', icon: Tablet },
];

export function TopBar() {
  const { state, setViewMode, selectScene, setParentScreen, uploadScreenshot, setPopupRedesigned } = useGuide();
  const fileRef = useRef<HTMLInputElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pairingOpen, setPairingOpen] = useState(false);
  // 评委上手引导：桌面双机对比模式首次打开时弹出一次，关掉后不再打扰，可从「? 使用说明」重新打开
  const [guideOpen, setGuideOpen] = useState(() => state.viewMode === 'dual' && !hasSeenJudgeGuide());
  const inScenario = state.parentScreen === 'scenario';

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') uploadScreenshot(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const tabClass = (active: boolean) =>
    `h-9 shrink-0 whitespace-nowrap rounded-xl px-2.5 text-[13px] font-bold transition-colors ${
      active ? 'bg-elder-orange text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
    }`;

  return (
    <header className="relative flex flex-wrap items-center gap-x-2.5 gap-y-2 border-b border-orange-200/70 bg-white/80 px-4 py-2.5 backdrop-blur sm:px-5 sm:py-3">
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-elder-orange text-white">
          <Lightbulb className="h-6 w-6" />
        </div>
        <div>
          <h1 className="whitespace-nowrap text-[18px] font-extrabold leading-tight text-stone-800">指路灯</h1>
          {/* 宽屏单行排布时横向空间紧张：标语只在两行排布且够宽、或屏幕足够宽时显示 */}
          <p className="hidden whitespace-nowrap text-[12px] text-stone-500 xl:block 2xl:hidden min-[1900px]:block">
            异地子女教父母用手机的实时悬浮指引与 AI 助手
          </p>
        </div>
      </div>

      <div className="ml-auto flex shrink-0 rounded-xl bg-stone-100 p-1 2xl:ml-0">
        {VIEW_MODES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setViewMode(id)}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-bold ${
              state.viewMode === id ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
            }`}
          >
            <Icon className="hidden h-4 w-4 sm:block" />
            {label}
          </button>
        ))}
      </div>

      {/* 场景栏 + 演示开关 + 联机入口：窄于 2xl 时独占第二行，场景按钮永远横排、空间不够就横向滑动；
          宽屏并回同一行居中排布，任何宽度都不会被压成竖排 */}
      <div className="order-last flex w-full basis-full flex-nowrap items-center gap-1.5 2xl:order-none 2xl:w-auto 2xl:basis-auto 2xl:flex-1">
        <nav className="flex min-w-0 flex-1 overflow-x-auto">
          <div className="mx-auto flex flex-nowrap items-center gap-1">
            <button
              type="button"
              onClick={() => setParentScreen('home')}
              className={tabClass(state.parentScreen === 'home')}
            >
              首页
            </button>
            {SCENARIOS.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                title={scenario.hint}
                onClick={() => selectScene(scenario.id)}
                className={tabClass(inScenario && state.sceneId === scenario.id)}
              >
                {scenario.tag} {scenario.title}
              </button>
            ))}
            {state.screenshotUrl && (
              <button
                type="button"
                onClick={() => selectScene('screenshot')}
                className={tabClass(inScenario && state.sceneId === 'screenshot')}
              >
                我的截图
              </button>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-dashed border-stone-400 px-2.5 text-[13px] font-bold text-stone-600 hover:bg-stone-100"
            >
              <ImagePlus className="h-4 w-4 shrink-0" />
              上传真实截图
            </button>
            <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
          </div>
        </nav>

        {/* 演示开关：模拟 App 改版，验证指南不依赖死坐标 */}
        <button
          type="button"
          onClick={() => setPopupRedesigned(!state.popupRedesigned)}
          aria-pressed={state.popupRedesigned}
          title="开启后，场景 B 广告弹窗的关闭按钮会从右上角叉号换到左下角「跳过广告」"
          className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[13px] font-bold transition-colors ${
            state.popupRedesigned
              ? 'bg-elder-orange text-white'
              : 'border border-dashed border-elder-orange text-elder-orange hover:bg-orange-50'
          }`}
        >
          <RefreshCw className="h-4 w-4 shrink-0" />
          <span className="2xl:hidden">模拟 App 改版（关闭按钮换位）</span>
          <span className="hidden 2xl:inline">模拟 App 改版</span>
        </button>

        {/* 跨设备真机联机与 NFC 贴纸配置 */}
        <button
          type="button"
          onClick={() => setPairingOpen(true)}
          className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-stone-900 px-3 text-[13px] font-bold text-white transition-colors hover:bg-stone-800"
        >
          <QrCode className="h-4 w-4 shrink-0" />
          真机联机 / NFC
        </button>
        {pairingOpen && <PairingModal onClose={() => setPairingOpen(false)} />}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {/* 低调的说明入口：随时重新打开评委上手引导 */}
        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          title="使用说明"
          className="flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2 text-[13px] font-bold text-stone-500 hover:bg-stone-100 hover:text-stone-700"
        >
          <HelpCircle className="h-4 w-4" />
          使用说明
        </button>

        {/* 不显眼的设置入口：临时配置 AI 视觉模型接口 */}
        <button
          type="button"
          onClick={() => setSettingsOpen((open) => !open)}
          aria-label="AI 设置"
          title="AI 设置"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-stone-400 hover:bg-stone-100 hover:text-stone-600"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
      {settingsOpen && <AiSettingsDrawer onClose={() => setSettingsOpen(false)} />}
      {guideOpen && <JudgeGuideCard onClose={() => setGuideOpen(false)} />}
    </header>
  );
}
