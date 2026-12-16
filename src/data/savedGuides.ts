import type { GuideStep, SavedGuide, SceneId, SceneState } from '../types';
import { initialSceneState } from './scenarios';

const STORAGE_KEY = 'zhilu-saved-guides-v1';

/** 提示语里出现这些词时，这一步不录入指南，确保教程里不留敏感信息 */
const SENSITIVE_WORDS = ['密码', '验证码', '银行卡', '身份证', '取款'];

export function containsSensitiveWords(text: string): boolean {
  return SENSITIVE_WORDS.some((word) => text.includes(word));
}

/** 预置步骤只给 zoneId：回放时由父母端画面现场测量，红框永远贴合真实按钮 */
function presetStep(id: string, sceneId: SceneId, scene: SceneState, zoneId: string, message: string): GuideStep {
  return { id, sceneId, scene, kind: 'point', message, zoneId, rect: null, tail: null, annotationId: null };
}

/** 开箱即用的 2 条示例指南 */
export const PRESET_GUIDES: SavedGuide[] = [
  {
    id: 'preset-popup',
    title: '如何安全关闭广告弹窗',
    origin: 'preset',
    createdAt: 0,
    steps: [
      presetStep(
        'preset-popup-1',
        'popup',
        initialSceneState(),
        'popup-close',
        '这是广告弹窗，千万别点“立即领取”。点右上角这个小小的叉号，把它关掉。',
      ),
      presetStep(
        'preset-popup-2',
        'popup',
        { ...initialSceneState(), popupStep: 'closed' },
        'popup-row-0',
        '弹窗关掉了，页面恢复正常。以后再看到这种弹窗，都点右上角的小叉号。',
      ),
    ],
  },
  {
    id: 'preset-hospital',
    title: '医院挂号去哪缴费',
    origin: 'preset',
    createdAt: 0,
    steps: [
      presetStep(
        'preset-hospital-1',
        'hospital',
        initialSceneState(),
        'hospital-pay',
        '周围那些都是广告，别点。点中间绿色的“去缴费”按钮。',
      ),
      presetStep(
        'preset-hospital-2',
        'hospital',
        { ...initialSceneState(), hospitalStep: 'pay' },
        'hospital-confirm',
        '核对一下金额，没问题就点绿色的“确认支付”。',
      ),
      presetStep(
        'preset-hospital-3',
        'hospital',
        { ...initialSceneState(), hospitalStep: 'done' },
        'hospital-done',
        '缴费成功！点下面的按钮，回到挂号页。',
      ),
    ],
  },
];

function isSavedGuide(value: unknown): value is SavedGuide {
  if (typeof value !== 'object' || value === null) return false;
  const guide = value as Partial<SavedGuide>;
  return typeof guide.id === 'string' && typeof guide.title === 'string' && Array.isArray(guide.steps);
}

/** 子女新录的指南排在前面，后面跟着内置示例 */
export function loadGuides(): SavedGuide[] {
  let recorded: SavedGuide[] = [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) recorded = parsed.filter(isSavedGuide);
  } catch {
    recorded = [];
  }
  return [...recorded, ...PRESET_GUIDES];
}

/** 只持久化子女录制的指南；预置示例每次从代码里读 */
export function persistGuides(guides: SavedGuide[]): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(guides.filter((guide) => guide.origin === 'recorded')),
    );
  } catch {
    // 隐私模式或存储已满时放弃持久化，不影响本次演示
  }
}
