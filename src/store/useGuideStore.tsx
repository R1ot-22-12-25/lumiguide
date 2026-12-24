import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import { initialSceneState } from '../data/scenarios';
import { containsSensitiveWords, loadGuides, persistGuides } from '../data/savedGuides';
import { detectScreenRisk, locateGuideStep, summarizeGuideSteps, type RiskResult } from '../utils/aiVision';
import { containsPoint, defaultTail } from '../utils/geometry';
import { parseLinkParams } from '../utils/urlParams';
import { playGentle, playSuccess } from '../utils/sound';
import type {
  Annotation,
  AnnotationKind,
  CallState,
  ChildAlert,
  Feedback,
  FraudAlert,
  GuideStep,
  ParentScreen,
  PercentRect,
  Playback,
  Point,
  PopupStep,
  SavedGuide,
  SceneId,
  SceneState,
  SyncPatch,
  ViewMode,
  Zone,
} from '../types';

/**
 * 第 1 阶段的「实时同步」是本机内存中的同一份状态：
 * 父母端与子女端渲染同一个屏幕组件、读取同一份 scene / annotations，
 * 所以任何一端的操作都会立刻反映到另一端。后续阶段只需把这里的变更搬到 WebRTC / WebSocket 通道。
 */
export interface GuideState {
  viewMode: ViewMode;
  /** 当前求助的长辈称呼：界面上的称呼、子女端来电提醒都跟着它走 */
  activeElderName: string;
  sceneId: SceneId;
  parentScreen: ParentScreen;
  callState: CallState;
  annotations: Annotation[];
  /** 没有红框时的纯文字提示（子女只发了文字提示） */
  tip: string | null;
  feedback: Feedback | null;
  lastSpoken: string;
  /** 每次需要朗读时 +1，父母端据此触发 speechSynthesis */
  speechTick: number;
  /** 这次朗读是否来自手动「点此朗读 / 重听」：手动朗读不受自动播报开关限制 */
  speechForce: boolean;
  /** 自动语音播报开关：通话开麦时默认关闭，闭麦或独自回放指南时开启 */
  speechOn: boolean;
  scene: SceneState;
  screenshotUrl: string | null;
  /** 当前画面是不是安卓真机推来的实时屏幕共享（子女端据此隐藏模拟人像窗、显示真机状态胶囊） */
  isLiveNativeStream: boolean;
  /** 反诈红灯拦截浮层 */
  fraud: FraudAlert | null;
  /** 子女端收到的紧急提醒 */
  childAlerts: ChildAlert[];
  /** 本次协助已自动记录下来的指路步骤 */
  recorded: GuideStep[];
  /** AI 正在把录制步骤提炼成语义步骤 */
  summarizing: boolean;
  /** 爸妈指南：子女录制的（localStorage）+ 内置示例 */
  guides: SavedGuide[];
  /** 父母端正在回放的指南 */
  playback: Playback | null;
  /** 通话麦克风开关（演示中两端共用同一份状态） */
  micOn: boolean;
  /** 通话摄像头开关 */
  videoOn: boolean;
  /** 本次通话接通的时间戳，用于通话计时 */
  callStartedAt: number | null;
  /** 轻提示：闭麦自动开启播报等 */
  toast: string | null;
  /** 演示开关「模拟 App 改版」：广告弹窗的关闭按钮换到左下角 */
  popupRedesigned: boolean;
}

export interface AnnotationInput {
  kind: AnnotationKind;
  rect: PercentRect;
  tail: Point;
  message: string;
  /** 这一步是否落在已脱敏的敏感画面上：为 true 时不录入爸妈指南 */
  sensitive?: boolean;
  /** 红框吸附到的元素 id 与名称：只用于指南步骤的兜底参考 */
  zoneId?: string | null;
  zoneLabel?: string | null;
  /** 真机实时画面下：新框直接替换屏幕上的旧框，避免残留多个过期红框 */
  replace?: boolean;
}

type Action =
  | { type: 'setViewMode'; viewMode: ViewMode }
  | { type: 'selectScene'; sceneId: SceneId }
  | { type: 'setParentScreen'; parentScreen: ParentScreen }
  | { type: 'setCallState'; callState: CallState; at: number }
  | { type: 'addAnnotation'; annotation: Annotation; sensitive: boolean; zoneId: string | null; zoneLabel: string | null; replace: boolean }
  | { type: 'sendVoiceMessage'; message: string }
  | { type: 'removeAnnotation'; id: string }
  | { type: 'clearAnnotations' }
  | { type: 'tapCorrect'; id: string; feedbackId: number }
  | { type: 'tapWrong'; feedbackId: number }
  | { type: 'clearFeedback' }
  | { type: 'speak'; text: string; force: boolean }
  | { type: 'updateScene'; patch: Partial<SceneState> }
  | { type: 'uploadScreenshot'; url: string }
  | { type: 'updateLiveFrame'; url: string }
  | { type: 'endRemoteSession' }
  | { type: 'tick' }
  | { type: 'setFraud'; fraud: FraudAlert | null }
  | { type: 'dismissFraud' }
  | { type: 'notifyChild'; alert: ChildAlert }
  | { type: 'dismissChildAlert'; id: string }
  | { type: 'summarizing'; on: boolean }
  | { type: 'saveGuide'; guide: SavedGuide }
  | { type: 'startPlayback'; guideId: string }
  | { type: 'playbackLocating' }
  | { type: 'playbackLocated'; zoneId: string | null; rect: PercentRect | null }
  | { type: 'syncPlaybackBox'; rect: PercentRect }
  | { type: 'advancePlayback' }
  | { type: 'exitPlayback' }
  | { type: 'toggleMic' }
  | { type: 'toggleVideo' }
  | { type: 'setSpeechOn'; on: boolean }
  | { type: 'toast'; text: string }
  | { type: 'clearToast' }
  | { type: 'setPopupRedesigned'; on: boolean }
  | { type: 'setActiveElderName'; name: string }
  | { type: 'applyRemote'; patch: SyncPatch };

/** 切换画面、离开页面时，反诈浮层都要跟着收起 */
const OVERLAY_IDLE = { fraud: null } as const;

const initialState: GuideState = {
  viewMode: 'dual',
  activeElderName: parseLinkParams()?.elder ?? '妈妈',
  sceneId: 'hospital',
  parentScreen: 'home',
  callState: 'idle',
  annotations: [],
  tip: null,
  feedback: null,
  lastSpoken: '',
  speechTick: 0,
  speechForce: false,
  speechOn: true,
  scene: initialSceneState(),
  screenshotUrl: null,
  isLiveNativeStream: false,
  ...OVERLAY_IDLE,
  childAlerts: [],
  recorded: [],
  summarizing: false,
  guides: loadGuides(),
  playback: null,
  micOn: true,
  videoOn: true,
  callStartedAt: null,
  toast: null,
  popupRedesigned: false,
};

/** 触发一次朗读：force 为 true 时即使自动播报关闭也照读（手动点「点此朗读」） */
function spoken(state: GuideState, text: string, force = false): GuideState {
  return { ...state, lastSpoken: text, speechTick: state.speechTick + 1, speechForce: force };
}

/** 一条子女标注按顺序沉淀为指南步骤，同时记住当时的画面状态与吸附到的元素 */
function toGuideStep(
  annotation: Annotation,
  state: GuideState,
  zoneId: string | null,
  zoneLabel: string | null,
): GuideStep {
  return {
    id: `step-${annotation.id}`,
    sceneId: state.sceneId,
    scene: state.scene,
    kind: annotation.kind,
    message: annotation.message,
    intent: '',
    targetHint: '',
    instruction: annotation.message,
    rect: { x: annotation.x, y: annotation.y, w: annotation.w, h: annotation.h },
    tail: annotation.tail,
    zoneId,
    zoneLabel,
    annotationId: annotation.id,
  };
}

function stepAnnotation(step: GuideStep, rect: PercentRect): Annotation {
  return {
    id: `guide-${step.id}`,
    kind: step.kind,
    message: step.instruction || step.message,
    tail: step.tail ?? defaultTail(rect),
    createdAt: Date.now(),
    source: 'guide',
    badge: 'AI 已定位',
    ...rect,
  };
}

function sameRect(a: PercentRect, b: PercentRect): boolean {
  return (
    Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.w - b.w) < 0.01 && Math.abs(a.h - b.h) < 0.01
  );
}

function currentStep(state: GuideState): GuideStep | undefined {
  const { playback } = state;
  if (!playback) return undefined;
  return state.guides.find((guide) => guide.id === playback.guideId)?.steps[playback.stepIndex];
}

/** 回放某一步：自动切到对应画面，交给 AI 在当前界面上定位目标后再亮红框 */
function enterStep(state: GuideState, guide: SavedGuide, stepIndex: number): GuideState {
  const step = guide.steps[stepIndex];
  return {
    ...state,
    parentScreen: 'scenario',
    sceneId: step.sceneId,
    scene: step.scene,
    annotations: [],
    tip: null,
    feedback: null,
    ...OVERLAY_IDLE,
    isLiveNativeStream: false,
    playback: { guideId: guide.id, stepIndex, locating: true, targetZoneId: null, finished: false },
  };
}

function reducer(state: GuideState, action: Action): GuideState {
  switch (action.type) {
    case 'setViewMode':
      return { ...state, viewMode: action.viewMode };
    case 'selectScene':
      return {
        ...state,
        sceneId: action.sceneId,
        parentScreen: 'scenario',
        annotations: [],
        tip: null,
        feedback: null,
        scene: initialSceneState(),
        ...OVERLAY_IDLE,
        isLiveNativeStream: false,
        playback: null,
      };
    case 'setParentScreen':
      return {
        ...state,
        parentScreen: action.parentScreen,
        annotations: [],
        tip: null,
        feedback: null,
        ...OVERLAY_IDLE,
        isLiveNativeStream: false,
        playback: null,
      };
    case 'setCallState':
      if (action.callState === 'idle') {
        return {
          ...state,
          callState: 'idle',
          annotations: [],
          tip: null,
          feedback: null,
          ...OVERLAY_IDLE,
          isLiveNativeStream: false,
          recorded: [],
          micOn: true,
          videoOn: true,
          speechOn: true,
          callStartedAt: null,
        };
      }
      if (action.callState === 'connected') {
        // 接通后默认开麦、开摄像头；开麦时自动播报默认关闭，不让机械音打断亲子聊天
        return { ...state, callState: 'connected', micOn: true, videoOn: true, speechOn: false, callStartedAt: action.at };
      }
      return { ...state, callState: action.callState };
    case 'addAnnotation': {
      const { annotation, sensitive, zoneId, zoneLabel, replace } = action;
      // 密码、验证码这类敏感步骤不进指南，教程里不留敏感信息
      const record = !sensitive && !containsSensitiveWords(annotation.message);
      return spoken({
        ...state,
        // 真机实时画面下只保留最新一条红框：屏幕上不留过期的旧框
        annotations: replace ? [annotation] : [...state.annotations, annotation],
        recorded: record ? [...state.recorded, toGuideStep(annotation, state, zoneId, zoneLabel)] : state.recorded,
        tip: null,
      }, annotation.message);
    }
    case 'sendVoiceMessage': {
      const { annotations } = state;
      const last = annotations[annotations.length - 1];
      if (!last) {
        return spoken({ ...state, tip: action.message }, action.message);
      }
      const leaked = containsSensitiveWords(action.message);
      return spoken({
        ...state,
        annotations: annotations.map((a) => (a.id === last.id ? { ...a, message: action.message } : a)),
        recorded: leaked
          ? state.recorded.filter((step) => step.annotationId !== last.id)
          : state.recorded.map((step) =>
              step.annotationId === last.id ? { ...step, message: action.message, instruction: action.message } : step,
            ),
        tip: null,
      }, action.message);
    }
    case 'removeAnnotation':
      return {
        ...state,
        annotations: state.annotations.filter((a) => a.id !== action.id),
        recorded: state.recorded.filter((step) => step.annotationId !== action.id),
      };
    case 'clearAnnotations':
      return { ...state, annotations: [], recorded: [] };
    case 'tapCorrect':
      return {
        ...state,
        annotations: state.annotations.filter((a) => a.id !== action.id),
        tip: null,
        feedback: { id: action.feedbackId, kind: 'correct', text: '点对了！' },
      };
    case 'tapWrong':
      return { ...state, feedback: { id: action.feedbackId, kind: 'wrong', text: '还不是这里，看看闪红框的位置' } };
    case 'clearFeedback':
      return { ...state, feedback: null };
    case 'speak':
      return spoken(state, action.text, action.force);
    case 'updateScene':
      return { ...state, scene: { ...state.scene, ...action.patch } };
    case 'uploadScreenshot':
      return {
        ...state,
        screenshotUrl: action.url,
        sceneId: 'screenshot',
        parentScreen: 'scenario',
        annotations: [],
        tip: null,
        feedback: null,
        ...OVERLAY_IDLE,
        isLiveNativeStream: false,
        playback: null,
      };
    case 'updateLiveFrame':
      // 安卓真机持续推来的实时画面帧：只换画面本身，子女刚画好的红框、通话状态与文字提示一律保留
      return {
        ...state,
        screenshotUrl: action.url,
        sceneId: 'screenshot',
        parentScreen: 'scenario',
        isLiveNativeStream: true,
      };
    case 'endRemoteSession':
      // 父母端结束了屏幕共享（或连接断开）：隐私清屏，子女端立刻回到干净的待机界面，
      // 绝不把父母的最后一帧真机画面与红框残留在屏幕上
      return {
        ...state,
        callState: 'idle',
        screenshotUrl: null,
        annotations: [],
        tip: null,
        feedback: null,
        ...OVERLAY_IDLE,
        isLiveNativeStream: false,
        recorded: [],
        playback: null,
        micOn: true,
        videoOn: true,
        speechOn: true,
        callStartedAt: null,
      };
    case 'tick':
      return { ...state, scene: { ...state.scene, countdown: Math.max(0, state.scene.countdown - 1) } };
    case 'setFraud':
      return { ...state, fraud: action.fraud };
    case 'dismissFraud':
      return { ...state, fraud: null };
    case 'notifyChild':
      return {
        ...state,
        childAlerts: [action.alert, ...state.childAlerts].slice(0, 3),
        fraud: state.fraud ? { ...state.fraud, notified: true } : null,
      };
    case 'dismissChildAlert':
      return { ...state, childAlerts: state.childAlerts.filter((alert) => alert.id !== action.id) };
    case 'summarizing':
      return { ...state, summarizing: action.on };
    case 'saveGuide':
      return { ...state, guides: [action.guide, ...state.guides], recorded: [], summarizing: false };
    case 'startPlayback': {
      const guide = state.guides.find((item) => item.id === action.guideId);
      if (!guide || guide.steps.length === 0) return state;
      return enterStep(state, guide, 0);
    }
    case 'playbackLocating': {
      const { playback } = state;
      if (!playback || playback.finished || playback.locating) return state;
      return { ...state, annotations: [], playback: { ...playback, locating: true } };
    }
    case 'playbackLocated': {
      const { playback } = state;
      const step = currentStep(state);
      if (!playback || playback.finished || !step) return state;
      const rect = action.rect ?? step.rect;
      return spoken({
        ...state,
        annotations: rect ? [stepAnnotation(step, rect)] : [],
        playback: { ...playback, locating: false, targetZoneId: action.zoneId },
      }, step.instruction || step.message);
    }
    case 'syncPlaybackBox': {
      // 画面布局变化（弹窗挪位、窗口缩放）后，红框实时跟回真实元素
      const { playback } = state;
      const step = currentStep(state);
      const current = state.annotations.find((annotation) => annotation.source === 'guide');
      if (!playback || playback.finished || !step || !current || sameRect(current, action.rect)) return state;
      return { ...state, annotations: [stepAnnotation(step, action.rect)] };
    }
    case 'advancePlayback': {
      const { playback } = state;
      const guide = state.guides.find((item) => item.id === playback?.guideId);
      if (!playback || playback.finished || !guide) return state;
      const next = playback.stepIndex + 1;
      if (next < guide.steps.length) return enterStep(state, guide, next);
      return spoken({
        ...state,
        annotations: [],
        tip: null,
        feedback: null,
        playback: { ...playback, locating: false, finished: true },
      }, '学会啦，真棒！');
    }
    case 'exitPlayback':
      return {
        ...state,
        parentScreen: 'guidebook',
        annotations: [],
        tip: null,
        feedback: null,
        playback: null,
      };
    case 'toggleMic': {
      const micOn = !state.micOn;
      // 闭麦后没法说话，文字提示改由语音播报读出来
      return micOn
        ? { ...state, micOn }
        : { ...state, micOn, speechOn: true, toast: '已闭麦，发送文字提示将自动朗读' };
    }
    case 'toggleVideo':
      return { ...state, videoOn: !state.videoOn };
    case 'setSpeechOn':
      return { ...state, speechOn: action.on };
    case 'toast':
      return { ...state, toast: action.text };
    case 'clearToast':
      return { ...state, toast: null };
    case 'setActiveElderName':
      return { ...state, activeElderName: action.name };
    case 'setPopupRedesigned':
      return { ...state, popupRedesigned: action.on };
    case 'applyRemote': {
      // 真机联机：远端设备同步过来的状态快照，整份覆盖对应字段
      const next = { ...state, ...action.patch };
      // 远端发来的提示语要在本机重新触发一次朗读：两端朗读计数各自累加，不能直接沿用远端的值
      if (action.patch.lastSpoken !== undefined && action.patch.lastSpoken !== state.lastSpoken) {
        next.speechTick = state.speechTick + 1;
      }
      return next;
    }
  }
}

/** 手指比红框略粗时也算点中：容差为屏幕宽高的 2.5% */
const HIT_TOLERANCE = 2.5;

const zoneRect = (zone: Zone): PercentRect => ({ x: zone.x, y: zone.y, w: zone.w, h: zone.h });

function buildFraud(risk: RiskResult, sceneId: SceneId, popupStep: PopupStep, now: number): FraudAlert {
  return {
    id: `fraud-${now}`,
    sceneId,
    popupStep,
    reason: risk.reason,
    answer: risk.answer,
    close: risk.close,
    // 只在 AI 明确给出关闭入口时才有红框；拿不准时不给长辈画一个「可能在这里」的假圈
    closeHint: '点这里关闭',
    notified: false,
    createdAt: now,
  };
}

interface GuideContextValue {
  state: GuideState;
  setViewMode: (viewMode: ViewMode) => void;
  selectScene: (sceneId: SceneId) => void;
  setParentScreen: (parentScreen: ParentScreen) => void;
  setCallState: (callState: CallState) => void;
  addAnnotation: (input: AnnotationInput) => void;
  /** 子女发文字提示：有红框时更新最新一条的提示语，没有红框时作为纯文字提示显示在父母端顶部 */
  sendVoiceMessage: (message: string) => void;
  removeAnnotation: (id: string) => void;
  clearAnnotations: () => void;
  /** 手动朗读一段文字：不受自动播报开关限制 */
  readAloud: (text: string) => void;
  /** 父母端每次点击屏幕时上报百分比坐标 */
  reportTap: (point: Point) => void;
  updateScene: (patch: Partial<SceneState>) => void;
  uploadScreenshot: (url: string) => void;
  /** 安卓真机推来的实时画面帧：只更新画面，保留已有的标注、通话状态与提示 */
  updateLiveFrame: (url: string) => void;
  /** 父母端结束了屏幕共享：隐私清屏并回到待机界面 */
  endRemoteSession: () => void;
  /** 实时协助中识别当前画面的诈骗风险，命中时盖上反诈红灯提醒 */
  guardScreen: (zones: Zone[]) => Promise<void>;
  dismissFraud: () => void;
  /** 反诈浮层上的「一键通知孩子核实」 */
  notifyChild: () => void;
  dismissChildAlert: (id: string) => void;
  /** 把本次协助录下的步骤交给 AI 提炼成语义步骤，再存成爸妈指南 */
  saveGuide: (title: string) => Promise<void>;
  startPlayback: (guideId: string) => void;
  /** 回放时让 AI 按语义在当前界面上定位这一步的目标 */
  locatePlaybackStep: (zones: Zone[]) => Promise<void>;
  /** 画面坐标变化后，把回放红框重新对齐到真实元素 */
  syncPlaybackBox: (rect: PercentRect) => void;
  advancePlayback: () => void;
  exitPlayback: () => void;
  toggleMic: () => void;
  toggleVideo: () => void;
  setSpeechOn: (on: boolean) => void;
  setPopupRedesigned: (on: boolean) => void;
  /** 切换当前求助的长辈身份（子女端在握手时自动更新） */
  setActiveElderName: (name: string) => void;
  /** 真机联机：应用远端设备同步过来的状态快照（来源标记为远端，不会再反向广播） */
  applyRemote: (patch: SyncPatch) => void;
}

const GuideContext = createContext<GuideContextValue | null>(null);

export function GuideProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const feedbackSeq = useRef(0);
  const locateSeq = useRef(0);
  const summarizeSeq = useRef(0);

  useEffect(() => {
    if (!state.feedback) return;
    const timer = window.setTimeout(
      () => dispatch({ type: 'clearFeedback' }),
      state.feedback.kind === 'correct' ? 1900 : 2200,
    );
    return () => window.clearTimeout(timer);
  }, [state.feedback]);

  useEffect(() => {
    if (!state.toast) return;
    const timer = window.setTimeout(() => dispatch({ type: 'clearToast' }), 2600);
    return () => window.clearTimeout(timer);
  }, [state.toast]);

  const counting = state.scene.countdown > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => dispatch({ type: 'tick' }), 1000);
    return () => window.clearInterval(timer);
  }, [counting]);

  useEffect(() => {
    persistGuides(state.guides);
  }, [state.guides]);

  // 父母照着指引关掉弹窗后，反诈拦截自动解除
  useEffect(() => {
    if (state.fraud?.sceneId === 'popup' && state.scene.popupStep === 'closed') {
      dispatch({ type: 'dismissFraud' });
    }
  }, [state.fraud, state.scene.popupStep]);

  const setViewMode = useCallback((viewMode: ViewMode) => dispatch({ type: 'setViewMode', viewMode }), []);
  const selectScene = useCallback((sceneId: SceneId) => dispatch({ type: 'selectScene', sceneId }), []);
  const setParentScreen = useCallback(
    (parentScreen: ParentScreen) => dispatch({ type: 'setParentScreen', parentScreen }),
    [],
  );
  const setCallState = useCallback(
    (callState: CallState) => dispatch({ type: 'setCallState', callState, at: Date.now() }),
    [],
  );
  const addAnnotation = useCallback((input: AnnotationInput) => {
    const now = Date.now();
    dispatch({
      type: 'addAnnotation',
      annotation: {
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        kind: input.kind,
        message: input.message,
        tail: input.tail,
        ...input.rect,
      },
      sensitive: Boolean(input.sensitive),
      zoneId: input.zoneId ?? null,
      zoneLabel: input.zoneLabel ?? null,
      replace: Boolean(input.replace),
    });
  }, []);
  const sendVoiceMessage = useCallback((message: string) => dispatch({ type: 'sendVoiceMessage', message }), []);
  const removeAnnotation = useCallback((id: string) => dispatch({ type: 'removeAnnotation', id }), []);
  const clearAnnotations = useCallback(() => dispatch({ type: 'clearAnnotations' }), []);
  const readAloud = useCallback((text: string) => dispatch({ type: 'speak', text, force: true }), []);
  const updateScene = useCallback((patch: Partial<SceneState>) => dispatch({ type: 'updateScene', patch }), []);
  const uploadScreenshot = useCallback((url: string) => dispatch({ type: 'uploadScreenshot', url }), []);
  const updateLiveFrame = useCallback((url: string) => dispatch({ type: 'updateLiveFrame', url }), []);
  const endRemoteSession = useCallback(() => dispatch({ type: 'endRemoteSession' }), []);
  const dismissFraud = useCallback(() => dispatch({ type: 'dismissFraud' }), []);
  const dismissChildAlert = useCallback((id: string) => dispatch({ type: 'dismissChildAlert', id }), []);
  const syncPlaybackBox = useCallback((rect: PercentRect) => dispatch({ type: 'syncPlaybackBox', rect }), []);
  const advancePlayback = useCallback(() => dispatch({ type: 'advancePlayback' }), []);
  const exitPlayback = useCallback(() => dispatch({ type: 'exitPlayback' }), []);
  const startPlayback = useCallback((guideId: string) => dispatch({ type: 'startPlayback', guideId }), []);
  const toggleMic = useCallback(() => dispatch({ type: 'toggleMic' }), []);
  const toggleVideo = useCallback(() => dispatch({ type: 'toggleVideo' }), []);
  const setSpeechOn = useCallback((on: boolean) => dispatch({ type: 'setSpeechOn', on }), []);
  const setPopupRedesigned = useCallback((on: boolean) => dispatch({ type: 'setPopupRedesigned', on }), []);
  const setActiveElderName = useCallback((name: string) => dispatch({ type: 'setActiveElderName', name }), []);
  const applyRemote = useCallback((patch: SyncPatch) => dispatch({ type: 'applyRemote', patch }), []);

  const notifyChild = useCallback(() => {
    const now = Date.now();
    const elderName = stateRef.current.activeElderName;
    dispatch({
      type: 'notifyChild',
      alert: {
        id: `alert-${now}`,
        kind: 'scam',
        title: `${elderName}遇到疑似诈骗弹窗`,
        detail: `${elderName}的手机上出现了疑似诱导扣费的页面，请尽快核实。`,
        createdAt: now,
      },
    });
  }, []);

  const saveGuide = useCallback(async (title: string) => {
    const { recorded, sceneId } = stateRef.current;
    if (recorded.length === 0) return;
    const seq = ++summarizeSeq.current;
    dispatch({ type: 'summarizing', on: true });
    const result = await summarizeGuideSteps({
      sceneId,
      steps: recorded.map((step) => ({ message: step.message, kind: step.kind, zoneLabel: step.zoneLabel })),
    });
    if (seq !== summarizeSeq.current) return;
    const now = Date.now();
    dispatch({
      type: 'saveGuide',
      guide: {
        id: `guide-${now}`,
        title,
        origin: 'recorded',
        createdAt: now,
        steps: recorded.map((step, index) => ({ ...step, ...result.steps[index] })),
      },
    });
  }, []);

  const locatePlaybackStep = useCallback(async (zones: Zone[]) => {
    const { playback, sceneId, scene, screenshotUrl } = stateRef.current;
    const step = currentStep(stateRef.current);
    if (!playback || playback.finished || !step) return;
    const seq = ++locateSeq.current;
    const image = sceneId === 'screenshot' ? screenshotUrl : null;
    dispatch({ type: 'playbackLocating' });
    const [located, risk] = await Promise.all([
      locateGuideStep({
        sceneId,
        scene,
        zones,
        image,
        step: {
          intent: step.intent,
          targetHint: step.targetHint,
          instruction: step.instruction,
          message: step.message,
          zoneId: step.zoneId,
          rect: step.rect,
        },
      }),
      detectScreenRisk({ sceneId, scene, zones, image }),
    ]);
    const current = stateRef.current;
    // 定位期间父母已经翻到下一步或退出了：丢弃这次过期的结果
    if (
      seq !== locateSeq.current ||
      !current.playback ||
      current.playback.guideId !== playback.guideId ||
      current.playback.stepIndex !== playback.stepIndex
    ) {
      return;
    }
    // 只认当前画面上真实存在的元素，避免红框落在已经改版消失的按钮上
    const zone = located.zoneId ? zones.find((item) => item.id === located.zoneId) : null;
    dispatch({ type: 'playbackLocated', zoneId: zone?.id ?? null, rect: zone ? zoneRect(zone) : located.rect });
    if (risk.risk === 'scam') {
      dispatch({ type: 'setFraud', fraud: buildFraud(risk, sceneId, current.scene.popupStep, Date.now()) });
    }
  }, []);

  const guardScreen = useCallback(async (zones: Zone[]) => {
    const { callState, playback, sceneId, scene, screenshotUrl } = stateRef.current;
    if (callState !== 'connected' && !playback) return;
    const risk = await detectScreenRisk({
      sceneId,
      scene,
      zones,
      image: sceneId === 'screenshot' ? screenshotUrl : null,
    });
    const current = stateRef.current;
    // 已有提醒时不覆盖，保留「已通知孩子」的状态；画面已切走时丢弃过期结果
    if (risk.risk !== 'scam' || current.fraud || current.sceneId !== sceneId) return;
    dispatch({ type: 'setFraud', fraud: buildFraud(risk, sceneId, current.scene.popupStep, Date.now()) });
  }, []);

  const reportTap = useCallback((point: Point) => {
    const current = stateRef.current;
    const hit = current.annotations.find((annotation) => containsPoint(annotation, point, HIT_TOLERANCE));
    if (hit) {
      playSuccess();
      if (current.playback && hit.source === 'guide') {
        // 先让场景按钮自己的点击生效，再切到下一步的画面快照
        window.setTimeout(() => dispatch({ type: 'advancePlayback' }), 0);
        return;
      }
      dispatch({ type: 'tapCorrect', id: hit.id, feedbackId: ++feedbackSeq.current });
      return;
    }
    if (current.annotations.length > 0) {
      playGentle();
      dispatch({ type: 'tapWrong', feedbackId: ++feedbackSeq.current });
    }
  }, []);

  const value = useMemo<GuideContextValue>(
    () => ({
      state,
      setViewMode,
      selectScene,
      setParentScreen,
      setCallState,
      addAnnotation,
      sendVoiceMessage,
      removeAnnotation,
      clearAnnotations,
      readAloud,
      reportTap,
      updateScene,
      uploadScreenshot,
      updateLiveFrame,
      endRemoteSession,
      guardScreen,
      dismissFraud,
      notifyChild,
      dismissChildAlert,
      saveGuide,
      startPlayback,
      locatePlaybackStep,
      syncPlaybackBox,
      advancePlayback,
      exitPlayback,
      toggleMic,
      toggleVideo,
      setSpeechOn,
      setPopupRedesigned,
      setActiveElderName,
      applyRemote,
    }),
    [
      state,
      setViewMode,
      selectScene,
      setParentScreen,
      setCallState,
      addAnnotation,
      sendVoiceMessage,
      removeAnnotation,
      clearAnnotations,
      readAloud,
      reportTap,
      updateScene,
      uploadScreenshot,
      updateLiveFrame,
      endRemoteSession,
      guardScreen,
      dismissFraud,
      notifyChild,
      dismissChildAlert,
      saveGuide,
      startPlayback,
      locatePlaybackStep,
      syncPlaybackBox,
      advancePlayback,
      exitPlayback,
      toggleMic,
      toggleVideo,
      setSpeechOn,
      setPopupRedesigned,
      setActiveElderName,
      applyRemote,
    ],
  );

  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}

export function useGuide(): GuideContextValue {
  const context = useContext(GuideContext);
  if (!context) throw new Error('useGuide 必须在 GuideProvider 内使用');
  return context;
}
