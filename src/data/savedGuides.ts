import type { GuideStep, SavedGuide, SceneId, SceneState } from '../types';
import { initialSceneState } from './scenarios';

const STORAGE_KEY = 'zhilu-saved-guides-v1';

/** 提示语里出现这些词时，这一步不录入指南，确保教程里不留敏感信息 */
const SENSITIVE_WORDS = ['密码', '验证码', '银行卡', '身份证', '取款'];

export function containsSensitiveWords(text: string): boolean {
  return SENSITIVE_WORDS.some((word) => text.includes(word));
}

interface StepSemantics {
  intent: string;
  targetHint: string;
  instruction: string;
}

/**
 * 预置步骤只记元素 id 和语义描述：回放时由 AI 按语义在当前界面上现场定位，
 * 按钮换了位置、改了名字也能找对，红框永远贴合真实按钮。
 */
function presetStep(
  id: string,
  sceneId: SceneId,
  scene: SceneState,
  zoneId: string,
  zoneLabel: string,
  semantics: StepSemantics,
): GuideStep {
  return {
    id,
    sceneId,
    scene,
    kind: 'point',
    message: semantics.instruction,
    zoneId,
    zoneLabel,
    rect: null,
    tail: null,
    annotationId: null,
    ...semantics,
  };
}

/** 开箱即用的 2 条示例指南 */
export const PRESET_GUIDES: SavedGuide[] = [
  {
    id: 'preset-popup',
    title: '如何安全关闭广告弹窗',
    origin: 'preset',
    createdAt: 0,
    steps: [
      presetStep('preset-popup-1', 'popup', initialSceneState(), 'popup-close', '关闭弹窗的小叉号', {
        intent: '关闭广告弹窗',
        targetHint: '角落里带叉号或「跳过」字样的关闭按钮，不是「立即领取」',
        instruction: '这是广告弹窗，千万别点“立即领取”。点角落里那个小小的关闭按钮，把它关掉。',
      }),
      presetStep('preset-popup-2', 'popup', { ...initialSceneState(), popupStep: 'closed' }, 'popup-row-0', '医保余额查询', {
        intent: '回到正常页面',
        targetHint: '弹窗消失后，列表里的功能入口',
        instruction: '弹窗关掉了，页面恢复正常。以后再看到这种弹窗，都点角落里的关闭按钮。',
      }),
    ],
  },
  {
    id: 'preset-hospital',
    title: '医院挂号去哪缴费',
    origin: 'preset',
    createdAt: 0,
    steps: [
      presetStep('preset-hospital-1', 'hospital', initialSceneState(), 'hospital-pay', '去缴费', {
        intent: '进入缴费',
        targetHint: '写着「去缴费」的按钮，周围那些广告横幅别点',
        instruction: '周围那些都是广告，别点。点写着“去缴费”的按钮。',
      }),
      presetStep('preset-hospital-2', 'hospital', { ...initialSceneState(), hospitalStep: 'pay' }, 'hospital-confirm', '确认支付', {
        intent: '确认支付',
        targetHint: '绿色的「确认支付」大按钮',
        instruction: '核对一下金额，没问题就点绿色的“确认支付”。',
      }),
      presetStep('preset-hospital-3', 'hospital', { ...initialSceneState(), hospitalStep: 'done' }, 'hospital-done', '返回挂号页', {
        intent: '完成缴费',
        targetHint: '缴费成功页上的绿色按钮',
        instruction: '缴费成功！点下面的按钮，回到挂号页。',
      }),
    ],
  },
];

function isSavedGuide(value: unknown): value is SavedGuide {
  if (typeof value !== 'object' || value === null) return false;
  const guide = value as Partial<SavedGuide>;
  return typeof guide.id === 'string' && typeof guide.title === 'string' && Array.isArray(guide.steps);
}

/** 旧版本存下的指南没有语义字段：回放时退回原始提示语，AI 仍可按提示语语义定位 */
function normalizeStep(step: GuideStep): GuideStep {
  const message = typeof step.message === 'string' ? step.message : '';
  return {
    ...step,
    message,
    intent: typeof step.intent === 'string' ? step.intent : '',
    targetHint: typeof step.targetHint === 'string' ? step.targetHint : '',
    instruction: typeof step.instruction === 'string' && step.instruction ? step.instruction : message,
    zoneLabel: typeof step.zoneLabel === 'string' ? step.zoneLabel : null,
    rect: step.rect ?? null,
    tail: step.tail ?? null,
    zoneId: step.zoneId ?? null,
    annotationId: step.annotationId ?? null,
  };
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
  return [...recorded.map((guide) => ({ ...guide, steps: guide.steps.map(normalizeStep) })), ...PRESET_GUIDES];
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
