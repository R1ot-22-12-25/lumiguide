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
import { analyzeScreen } from '../utils/aiVision';
import { containsPoint, defaultTail } from '../utils/geometry';
import { playGentle, playSuccess } from '../utils/sound';
import type {
  AiResult,
  AiTarget,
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
  SavedGuide,
  SceneId,
  SceneState,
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
  sceneId: SceneId;
  parentScreen: ParentScreen;
  callState: CallState;
  annotations: Annotation[];
  /** 没有红框时的纯文字提示（子女只发了语音提示） */
  tip: string | null;
  feedback: Feedback | null;
  lastSpoken: string;
  /** 每次需要朗读时 +1，父母端据此触发 speechSynthesis */
  speechTick: number;
  scene: SceneState;
  screenshotUrl: string | null;
  /** 父母端「问问 AI 助手」面板是否打开 */
  aiOpen: boolean;
  /** AI 正在识图 */
  aiPending: boolean;
  /** 最近一次 AI 分析结果 */
  aiResult: AiResult | null;
  /** 反诈红灯拦截浮层 */
  fraud: FraudAlert | null;
  /** 子女端收到的紧急提醒 */
  childAlerts: ChildAlert[];
  /** 本次协助已自动记录下来的指路步骤 */
  recorded: GuideStep[];
  /** 爸妈指南：子女录制的（localStorage）+ 内置示例 */
  guides: SavedGuide[];
  /** 父母端正在回放的指南 */
  playback: Playback | null;
}

export interface AnnotationInput {
  kind: AnnotationKind;
  rect: PercentRect;
  tail: Point;
  message: string;
  /** 这一步是否落在已脱敏的敏感画面上：为 true 时不录入爸妈指南 */
  sensitive?: boolean;
}

type Action =
  | { type: 'setViewMode'; viewMode: ViewMode }
  | { type: 'selectScene'; sceneId: SceneId }
  | { type: 'setParentScreen'; parentScreen: ParentScreen }
  | { type: 'setCallState'; callState: CallState }
  | { type: 'addAnnotation'; annotation: Annotation; sensitive: boolean }
  | { type: 'sendVoiceMessage'; message: string }
  | { type: 'removeAnnotation'; id: string }
  | { type: 'clearAnnotations' }
  | { type: 'tapCorrect'; id: string; feedbackId: number }
  | { type: 'tapWrong'; feedbackId: number }
  | { type: 'clearFeedback' }
  | { type: 'replaySpeech' }
  | { type: 'updateScene'; patch: Partial<SceneState> }
  | { type: 'uploadScreenshot'; url: string }
  | { type: 'tick' }
  | { type: 'openAi' }
  | { type: 'closeAi' }
  | { type: 'aiPending' }
  | { type: 'aiAnswered'; result: AiResult; annotation: Annotation | null }
  | { type: 'clearAi' }
  | { type: 'dismissFraud' }
  | { type: 'notifyChild'; alert: ChildAlert }
  | { type: 'dismissChildAlert'; id: string }
  | { type: 'saveGuide'; guide: SavedGuide }
  | { type: 'startPlayback'; guideId: string }
  | { type: 'showPlaybackBox'; rect: PercentRect }
  | { type: 'advancePlayback' }
  | { type: 'exitPlayback' };

/** 切换画面、离开页面时，AI 面板与拦截浮层都要跟着收起 */
const AI_IDLE = { aiOpen: false, aiPending: false, aiResult: null, fraud: null } as const;

const initialState: GuideState = {
  viewMode: 'dual',
  sceneId: 'hospital',
  parentScreen: 'home',
  callState: 'idle',
  annotations: [],
  tip: null,
  feedback: null,
  lastSpoken: '',
  speechTick: 0,
  scene: initialSceneState(),
  screenshotUrl: null,
  ...AI_IDLE,
  childAlerts: [],
  recorded: [],
  guides: loadGuides(),
  playback: null,
};

/** 一条子女标注按顺序沉淀为指南步骤，同时记住当时的画面状态 */
function toGuideStep(annotation: Annotation, state: GuideState): GuideStep {
  return {
    id: `step-${annotation.id}`,
    sceneId: state.sceneId,
    scene: state.scene,
    kind: annotation.kind,
    message: annotation.message,
    rect: { x: annotation.x, y: annotation.y, w: annotation.w, h: annotation.h },
    tail: annotation.tail,
    zoneId: null,
    annotationId: annotation.id,
  };
}

function stepAnnotation(step: GuideStep, rect: PercentRect): Annotation {
  return {
    id: `guide-${step.id}`,
    kind: step.kind,
    message: step.message,
    tail: step.tail ?? defaultTail(rect),
    createdAt: Date.now(),
    source: 'guide',
    ...rect,
  };
}

/** 回放某一步：自动切到对应画面、亮起红框并朗读 */
function enterStep(state: GuideState, guide: SavedGuide, stepIndex: number): GuideState {
  const step = guide.steps[stepIndex];
  return {
    ...state,
    parentScreen: 'scenario',
    sceneId: step.sceneId,
    scene: step.scene,
    annotations: step.rect ? [stepAnnotation(step, step.rect)] : [],
    tip: null,
    feedback: null,
    ...AI_IDLE,
    playback: { guideId: guide.id, stepIndex, boxShown: Boolean(step.rect), finished: false },
    lastSpoken: step.message,
    speechTick: state.speechTick + 1,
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
        ...AI_IDLE,
        playback: null,
      };
    case 'setParentScreen':
      return {
        ...state,
        parentScreen: action.parentScreen,
        annotations: [],
        tip: null,
        feedback: null,
        ...AI_IDLE,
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
          ...AI_IDLE,
          recorded: [],
        };
      }
      return { ...state, callState: action.callState };
    case 'addAnnotation': {
      const { annotation, sensitive } = action;
      // 密码、验证码这类敏感步骤不进指南，教程里不留敏感信息
      const record = !sensitive && !containsSensitiveWords(annotation.message);
      return {
        ...state,
        annotations: [...state.annotations, annotation],
        recorded: record ? [...state.recorded, toGuideStep(annotation, state)] : state.recorded,
        tip: null,
        lastSpoken: annotation.message,
        speechTick: state.speechTick + 1,
      };
    }
    case 'sendVoiceMessage': {
      const { annotations } = state;
      const last = annotations[annotations.length - 1];
      if (!last) {
        return { ...state, tip: action.message, lastSpoken: action.message, speechTick: state.speechTick + 1 };
      }
      const leaked = containsSensitiveWords(action.message);
      return {
        ...state,
        annotations: annotations.map((a) => (a.id === last.id ? { ...a, message: action.message } : a)),
        recorded: leaked
          ? state.recorded.filter((step) => step.annotationId !== last.id)
          : state.recorded.map((step) =>
              step.annotationId === last.id ? { ...step, message: action.message } : step,
            ),
        tip: null,
        lastSpoken: action.message,
        speechTick: state.speechTick + 1,
      };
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
    case 'replaySpeech':
      return { ...state, speechTick: state.speechTick + 1 };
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
        ...AI_IDLE,
        playback: null,
      };
    case 'tick':
      return { ...state, scene: { ...state.scene, countdown: Math.max(0, state.scene.countdown - 1) } };
    case 'openAi':
      return { ...state, aiOpen: true };
    case 'closeAi':
      return { ...state, aiOpen: false };
    case 'aiPending':
      return { ...state, aiOpen: true, aiPending: true };
    case 'aiAnswered': {
      const { result, annotation } = action;
      return {
        ...state,
        aiOpen: false,
        aiPending: false,
        aiResult: result,
        // AI 接手当前画面：清掉子女旧标注，避免两个红框互相打架
        annotations: annotation ? [annotation] : [],
        tip: null,
        fraud:
          result.risk === 'scam'
            ? {
                id: result.id,
                sceneId: result.sceneId,
                popupStep: state.scene.popupStep,
                reason: result.reason,
                answer: result.answer,
                close: result.close,
                closeHint: result.source === 'demo' && result.sceneId === 'screenshot' ? '叉号可能在这里' : '点这里关闭',
                notified: false,
                createdAt: result.createdAt,
              }
            : null,
        lastSpoken: result.answer,
        speechTick: state.speechTick + 1,
      };
    }
    case 'clearAi':
      return {
        ...state,
        aiResult: null,
        annotations: state.annotations.filter((a) => a.source !== 'ai'),
      };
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
    case 'saveGuide':
      return { ...state, guides: [action.guide, ...state.guides], recorded: [] };
    case 'startPlayback': {
      const guide = state.guides.find((item) => item.id === action.guideId);
      if (!guide || guide.steps.length === 0) return state;
      return enterStep(state, guide, 0);
    }
    case 'showPlaybackBox': {
      const { playback } = state;
      if (!playback || playback.boxShown || playback.finished) return state;
      const step = state.guides.find((guide) => guide.id === playback.guideId)?.steps[playback.stepIndex];
      if (!step) return state;
      return {
        ...state,
        annotations: [stepAnnotation(step, action.rect)],
        playback: { ...playback, boxShown: true },
      };
    }
    case 'advancePlayback': {
      const { playback } = state;
      const guide = state.guides.find((item) => item.id === playback?.guideId);
      if (!playback || playback.finished || !guide) return state;
      const next = playback.stepIndex + 1;
      if (next < guide.steps.length) return enterStep(state, guide, next);
      return {
        ...state,
        annotations: [],
        tip: null,
        feedback: null,
        playback: { ...playback, boxShown: true, finished: true },
        lastSpoken: '学会啦，真棒！',
        speechTick: state.speechTick + 1,
      };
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
  }
}

/** 手指比红框略粗时也算点中：容差为屏幕宽高的 2.5% */
const HIT_TOLERANCE = 2.5;

/** AI 给的 zoneId 优先吸附到真实元素；截图场景直接用模型给的矩形 */
function resolveRect(target: AiTarget | null, zones: Zone[]): PercentRect | null {
  if (!target) return null;
  if (target.zoneId) {
    const zone = zones.find((item) => item.id === target.zoneId);
    if (zone) return { x: zone.x, y: zone.y, w: zone.w, h: zone.h };
  }
  return target.rect ?? null;
}

interface GuideContextValue {
  state: GuideState;
  setViewMode: (viewMode: ViewMode) => void;
  selectScene: (sceneId: SceneId) => void;
  setParentScreen: (parentScreen: ParentScreen) => void;
  setCallState: (callState: CallState) => void;
  addAnnotation: (input: AnnotationInput) => void;
  /** 子女发语音提示：有红框时更新最新一条的提示语，没有红框时作为纯文字提示显示在父母端顶部 */
  sendVoiceMessage: (message: string) => void;
  removeAnnotation: (id: string) => void;
  clearAnnotations: () => void;
  replaySpeech: () => void;
  /** 父母端每次点击屏幕时上报百分比坐标 */
  reportTap: (point: Point) => void;
  updateScene: (patch: Partial<SceneState>) => void;
  uploadScreenshot: (url: string) => void;
  openAi: () => void;
  closeAi: () => void;
  /** 父母端发起「拍屏问 AI」；zones 为当前画面上测得的可交互元素 */
  askAi: (question: string, zones: Zone[]) => Promise<void>;
  clearAi: () => void;
  dismissFraud: () => void;
  /** 反诈浮层上的「一键通知孩子核实」 */
  notifyChild: () => void;
  dismissChildAlert: (id: string) => void;
  /** 把本次协助录下的步骤存成爸妈指南 */
  saveGuide: (title: string) => void;
  startPlayback: (guideId: string) => void;
  showPlaybackBox: (rect: PercentRect) => void;
  advancePlayback: () => void;
  exitPlayback: () => void;
}

const GuideContext = createContext<GuideContextValue | null>(null);

export function GuideProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const feedbackSeq = useRef(0);
  const aiSeq = useRef(0);

  useEffect(() => {
    if (!state.feedback) return;
    const timer = window.setTimeout(
      () => dispatch({ type: 'clearFeedback' }),
      state.feedback.kind === 'correct' ? 1900 : 2200,
    );
    return () => window.clearTimeout(timer);
  }, [state.feedback]);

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
  const setCallState = useCallback((callState: CallState) => dispatch({ type: 'setCallState', callState }), []);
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
    });
  }, []);
  const sendVoiceMessage = useCallback((message: string) => dispatch({ type: 'sendVoiceMessage', message }), []);
  const removeAnnotation = useCallback((id: string) => dispatch({ type: 'removeAnnotation', id }), []);
  const clearAnnotations = useCallback(() => dispatch({ type: 'clearAnnotations' }), []);
  const replaySpeech = useCallback(() => dispatch({ type: 'replaySpeech' }), []);
  const updateScene = useCallback((patch: Partial<SceneState>) => dispatch({ type: 'updateScene', patch }), []);
  const uploadScreenshot = useCallback((url: string) => dispatch({ type: 'uploadScreenshot', url }), []);
  const openAi = useCallback(() => dispatch({ type: 'openAi' }), []);
  const closeAi = useCallback(() => dispatch({ type: 'closeAi' }), []);
  const clearAi = useCallback(() => dispatch({ type: 'clearAi' }), []);
  const dismissFraud = useCallback(() => dispatch({ type: 'dismissFraud' }), []);
  const dismissChildAlert = useCallback((id: string) => dispatch({ type: 'dismissChildAlert', id }), []);
  const showPlaybackBox = useCallback((rect: PercentRect) => dispatch({ type: 'showPlaybackBox', rect }), []);
  const advancePlayback = useCallback(() => dispatch({ type: 'advancePlayback' }), []);
  const exitPlayback = useCallback(() => dispatch({ type: 'exitPlayback' }), []);
  const startPlayback = useCallback((guideId: string) => dispatch({ type: 'startPlayback', guideId }), []);

  const notifyChild = useCallback(() => {
    const now = Date.now();
    dispatch({
      type: 'notifyChild',
      alert: {
        id: `alert-${now}`,
        kind: 'scam',
        title: '爸妈遇到疑似诈骗弹窗',
        detail: '妈妈的手机上出现了疑似诱导扣费的页面，请尽快核实。',
        createdAt: now,
      },
    });
  }, []);

  const saveGuide = useCallback((title: string) => {
    const now = Date.now();
    dispatch({
      type: 'saveGuide',
      guide: { id: `guide-${now}`, title, origin: 'recorded', steps: stateRef.current.recorded, createdAt: now },
    });
  }, []);

  const askAi = useCallback(async (question: string, zones: Zone[]) => {
    const { parentScreen, sceneId, scene, screenshotUrl } = stateRef.current;
    const seq = ++aiSeq.current;
    dispatch({ type: 'aiPending' });
    const answer = await analyzeScreen({
      question,
      parentScreen,
      sceneId,
      scene,
      zones,
      image: sceneId === 'screenshot' ? screenshotUrl : null,
    });
    const current = stateRef.current;
    // 识图期间父母已经切走画面或又问了一次：丢弃这次过期的结果
    if (
      seq !== aiSeq.current ||
      !current.aiPending ||
      current.sceneId !== sceneId ||
      current.parentScreen !== parentScreen
    ) {
      return;
    }
    const now = Date.now();
    const rect = resolveRect(answer.target, zones);
    dispatch({
      type: 'aiAnswered',
      result: { id: `ai-${now}`, question, sceneId, createdAt: now, ...answer },
      annotation: rect
        ? {
            id: `ai-box-${now}`,
            kind: 'point',
            message: answer.answer,
            tail: defaultTail(rect),
            createdAt: now,
            source: 'ai',
            ...rect,
          }
        : null,
    });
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
      replaySpeech,
      reportTap,
      updateScene,
      uploadScreenshot,
      openAi,
      closeAi,
      askAi,
      clearAi,
      dismissFraud,
      notifyChild,
      dismissChildAlert,
      saveGuide,
      startPlayback,
      showPlaybackBox,
      advancePlayback,
      exitPlayback,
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
      replaySpeech,
      reportTap,
      updateScene,
      uploadScreenshot,
      openAi,
      closeAi,
      askAi,
      clearAi,
      dismissFraud,
      notifyChild,
      dismissChildAlert,
      saveGuide,
      startPlayback,
      showPlaybackBox,
      advancePlayback,
      exitPlayback,
    ],
  );

  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}

export function useGuide(): GuideContextValue {
  const context = useContext(GuideContext);
  if (!context) throw new Error('useGuide 必须在 GuideProvider 内使用');
  return context;
}
