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

/** 标注来源：子女手动 / 指南回放（AI 自适应定位） */
export type AnnotationSource = 'child' | 'guide';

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
  /** 气泡上方的小角标，例如「AI 已定位」 */
  badge?: string;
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
  /** 演示开关「模拟 App 改版」：只有广告弹窗场景用到 */
  redesigned?: boolean;
  onToggleRedesigned?: () => void;
}

/* ───────────── AI 语义指南与反诈拦截 ───────────── */

/** AI 对当前画面的风险判断：none 普通难题 / scam 疑似诈骗或诱导扣费 */
export type AiRisk = 'none' | 'scam';

/** AI 指出的一个位置：内置场景优先按 zoneId 吸附到真实元素，截图场景直接给百分比矩形 */
export interface AiTarget {
  zoneId?: string;
  rect?: PercentRect;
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

/* ───────────── 爸妈回放指南（AI 语义化记录 + 自适应回放） ───────────── */

/** 指南中的一步：语义描述 + 画面快照 + 兜底坐标 */
export interface GuideStep {
  id: string;
  sceneId: SceneId;
  /** 这一步出现时的画面状态，回放时自动还原 */
  scene: SceneState;
  kind: AnnotationKind;
  /** 子女录制时的原始提示语，只作兜底参考 */
  message: string;
  /** AI 提炼的操作意图，例如「关闭广告弹窗」 */
  intent: string;
  /** AI 提炼的目标特征描述，例如「角落带叉号或『跳过』字样的关闭按钮」 */
  targetHint: string;
  /** AI 改写给父母看的大白话，回放时显示并朗读 */
  instruction: string;
  /** 录制时测得的红框：仅作兜底参考，软件改版后不依赖它 */
  rect: PercentRect | null;
  tail: Point | null;
  /** 录制时红框吸附到的元素 id 与名称，仅作兜底参考 */
  zoneId: string | null;
  zoneLabel: string | null;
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
  /** AI 正在当前界面上定位这一步的目标 */
  locating: boolean;
  /** AI 定位到的元素 id；画面坐标变化时红框实时跟随它 */
  targetZoneId: string | null;
  finished: boolean;
}

/* ───────────── 真机联机（零后端 WebRTC）同步协议 ───────────── */

/**
 * 两台设备通过数据通道保持一致的关键状态。
 * 麦克风、摄像头、视图模式、朗读计数各管各的，不进快照。
 */
export interface SyncSnapshot {
  /** 当前求助的长辈称呼：握手快照里带上，子女端据此显示是谁在求助 */
  activeElderName: string;
  parentScreen: ParentScreen;
  sceneId: SceneId;
  scene: SceneState;
  callState: CallState;
  /** 本次通话接通时间戳：两端计时对齐 */
  callStartedAt: number | null;
  annotations: Annotation[];
  tip: string | null;
  feedback: Feedback | null;
  speechOn: boolean;
  lastSpoken: string;
  speechForce: boolean;
  childAlerts: ChildAlert[];
  recorded: GuideStep[];
  guides: SavedGuide[];
  screenshotUrl: string | null;
  playback: Playback | null;
  fraud: FraudAlert | null;
  popupRedesigned: boolean;
}

/** 只发送发生变化的字段 */
export type SyncPatch = Partial<SyncSnapshot>;
