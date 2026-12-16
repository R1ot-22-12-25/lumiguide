/** 统一的状态与指引标注数据结构 */

/** 评委单屏双机体验 / 单机全屏演示 */
export type ViewMode = 'dual' | 'parent' | 'child';

/** 内置场景 + 上传截图场景 */
export type SceneId = 'hospital' | 'popup' | 'payment' | 'screenshot';

/** 父母端当前所在的屏幕 */
export type ParentScreen = 'home' | 'scenario' | 'guidebook';

/** 求助呼叫状态：未呼叫 → 子女端来电提示 → 已接通 */
export type CallState = 'idle' | 'ringing' | 'connected';

/** 子女端标注工具 */
export type AnnotationTool = 'point' | 'arrow';
export type AnnotationKind = AnnotationTool;

/** 相对屏幕容器的百分比坐标（0–100），x/y 为左上角 */
export interface PercentRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

/** 标注来源：子女手动 / AI 助手 / 指南回放 */
export type AnnotationSource = 'child' | 'ai' | 'guide';

/** 子女下发的一条远程指引：红框 + 箭头 + 气泡文字 */
export interface Annotation extends PercentRect {
  id: string;
  kind: AnnotationKind;
  message: string;
  /** 箭头起点。点高亮工具自动放在目标区域上方或下方，画框/箭头工具取拖拽起点 */
  tail: Point;
  createdAt: number;
  /** 缺省为 child（子女手动标注） */
  source?: AnnotationSource;
}

/** 从真实界面元素测量出的可交互区域，用于红框磁吸对齐 */
export interface Zone extends PercentRect {
  id: string;
  label: string;
}

export type FeedbackKind = 'correct' | 'wrong';

export interface Feedback {
  id: number;
  kind: FeedbackKind;
  text: string;
}

export type HospitalStep = 'home' | 'pay' | 'done';
export type PopupStep = 'popup' | 'claim' | 'closed';
export type PayStage = 'password' | 'code' | 'done';

/** 三个内置场景的界面状态，子女端镜像与父母端共享同一份 */
export interface SceneState {
  hospitalStep: HospitalStep;
  popupStep: PopupStep;
  /** 干扰项打开的详情页；null 表示不在详情页 */
  infoPage: { title: string; lines: string[] } | null;
  payStage: PayStage;
  password: string;
  code: string;
  smsCode: string | null;
  /** 短信横幅是否已被父母收起 */
  smsHidden: boolean;
  /** 获取验证码后的倒计时秒数 */
  countdown: number;
  payError: string | null;
}

export interface ScenarioMeta {
  id: SceneId;
  tag: string;
  title: string;
  hint: string;
}

/** 场景界面组件的统一入参：只读取场景状态并上报变更，不感知指引逻辑 */
export interface SceneComponentProps {
  scene: SceneState;
  update: (patch: Partial<SceneState>) => void;
  /** 离开场景，回到父母端首页 */
  onExit: () => void;
}

/* ───────────── 第 2 阶段：AI 识图与反诈拦截 ───────────── */

/** AI 助手对当前画面的风险判断：none 普通难题 / scam 疑似诈骗或诱导扣费 */
export type AiRisk = 'none' | 'scam';

/** AI 指出的一个位置：内置场景优先按 zoneId 吸附到真实元素，截图场景直接给百分比矩形 */
export interface AiTarget {
  zoneId?: string;
  rect?: PercentRect;
}

export interface AiResult {
  id: string;
  question: string;
  /** 不超过 2 句的大白话解答，同时也是气泡文字与朗读内容 */
  answer: string;
  risk: AiRisk;
  /** 普通指引：建议点击的位置 */
  target: AiTarget | null;
  /** 反诈拦截：关闭或返回入口的位置 */
  close: AiTarget | null;
  /** 反诈原因：画面里哪里可疑 */
  reason: string;
  /** api 真实大模型 / demo 本地预设分析（零配置兜底） */
  source: 'api' | 'demo';
  sceneId: SceneId;
  createdAt: number;
}

/** 反诈红灯拦截浮层：命中高危特征时立刻盖在父母端画面上 */
export interface FraudAlert {
  id: string;
  sceneId: SceneId;
  /** 触发时的弹窗状态；弹窗被关掉后拦截自动解除 */
  popupStep: PopupStep;
  reason: string;
  answer: string;
  close: AiTarget | null;
  /** 关闭指引红框上的文字 */
  closeHint: string;
  /** 是否已经一键通知孩子 */
  notified: boolean;
  createdAt: number;
}

/** 子女端收到的紧急提醒卡片 */
export interface ChildAlert {
  id: string;
  kind: 'scam';
  title: string;
  detail: string;
  createdAt: number;
}

/* ───────────── 第 2 阶段：爸妈回放指南 ───────────── */

/** 指南中的一步：对应画面 + 红框 + 提示语 */
export interface GuideStep {
  id: string;
  sceneId: SceneId;
  /** 这一步出现时的画面状态，回放时自动还原，保证红框落在正确的位置 */
  scene: SceneState;
  kind: AnnotationKind;
  message: string;
  /** 录制时已经测量好的红框；预置指南只有 zoneId，回放时现场测量 */
  rect: PercentRect | null;
  tail: Point | null;
  zoneId: string | null;
  /** 录制来源的标注 id：提示语更新、撤销标注时同步维护 */
  annotationId: string | null;
}

export interface SavedGuide {
  id: string;
  title: string;
  /** preset 内置示例 / recorded 子女指路时录下来的 */
  origin: 'preset' | 'recorded';
  steps: GuideStep[];
  createdAt: number;
}

/** 父母端步进式回放状态 */
export interface Playback {
  guideId: string;
  stepIndex: number;
  /** 红框是否已显示：预置步骤要等画面渲染后按 zoneId 现场测量 */
  boxShown: boolean;
  finished: boolean;
}
