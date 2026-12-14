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

/** 子女下发的一条远程指引：红框 + 箭头 + 气泡文字 */
export interface Annotation extends PercentRect {
  id: string;
  kind: AnnotationKind;
  message: string;
  /** 箭头起点。点高亮工具自动放在目标区域上方或下方，画框/箭头工具取拖拽起点 */
  tail: Point;
  createdAt: number;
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
