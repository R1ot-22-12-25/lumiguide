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
import { containsPoint } from '../utils/geometry';
import { playGentle, playSuccess } from '../utils/sound';
import type {
  Annotation,
  AnnotationKind,
  CallState,
  Feedback,
  ParentScreen,
  PercentRect,
  Point,
  SceneId,
  SceneState,
  ViewMode,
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
}

export interface AnnotationInput {
  kind: AnnotationKind;
  rect: PercentRect;
  tail: Point;
  message: string;
}

type Action =
  | { type: 'setViewMode'; viewMode: ViewMode }
  | { type: 'selectScene'; sceneId: SceneId }
  | { type: 'setParentScreen'; parentScreen: ParentScreen }
  | { type: 'setCallState'; callState: CallState }
  | { type: 'addAnnotation'; annotation: Annotation }
  | { type: 'sendVoiceMessage'; message: string }
  | { type: 'removeAnnotation'; id: string }
  | { type: 'clearAnnotations' }
  | { type: 'tapCorrect'; id: string; feedbackId: number }
  | { type: 'tapWrong'; feedbackId: number }
  | { type: 'clearFeedback' }
  | { type: 'replaySpeech' }
  | { type: 'updateScene'; patch: Partial<SceneState> }
  | { type: 'uploadScreenshot'; url: string }
  | { type: 'tick' };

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
};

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
      };
    case 'setParentScreen':
      return { ...state, parentScreen: action.parentScreen, annotations: [], tip: null, feedback: null };
    case 'setCallState':
      if (action.callState === 'idle') {
        return { ...state, callState: 'idle', annotations: [], tip: null, feedback: null };
      }
      return { ...state, callState: action.callState };
    case 'addAnnotation':
      return {
        ...state,
        annotations: [...state.annotations, action.annotation],
        tip: null,
        lastSpoken: action.annotation.message,
        speechTick: state.speechTick + 1,
      };
    case 'sendVoiceMessage': {
      const { annotations } = state;
      const last = annotations[annotations.length - 1];
      return {
        ...state,
        annotations: last ? annotations.map((a) => (a.id === last.id ? { ...a, message: action.message } : a)) : annotations,
        tip: last ? null : action.message,
        lastSpoken: action.message,
        speechTick: state.speechTick + 1,
      };
    }
    case 'removeAnnotation':
      return { ...state, annotations: state.annotations.filter((a) => a.id !== action.id) };
    case 'clearAnnotations':
      return { ...state, annotations: [] };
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
      };
    case 'tick':
      return { ...state, scene: { ...state.scene, countdown: Math.max(0, state.scene.countdown - 1) } };
  }
}

/** 手指比红框略粗时也算点中：容差为屏幕宽高的 2.5% */
const HIT_TOLERANCE = 2.5;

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
}

const GuideContext = createContext<GuideContextValue | null>(null);

export function GuideProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const feedbackSeq = useRef(0);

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
    });
  }, []);
  const sendVoiceMessage = useCallback((message: string) => dispatch({ type: 'sendVoiceMessage', message }), []);
  const removeAnnotation = useCallback((id: string) => dispatch({ type: 'removeAnnotation', id }), []);
  const clearAnnotations = useCallback(() => dispatch({ type: 'clearAnnotations' }), []);
  const replaySpeech = useCallback(() => dispatch({ type: 'replaySpeech' }), []);
  const updateScene = useCallback((patch: Partial<SceneState>) => dispatch({ type: 'updateScene', patch }), []);
  const uploadScreenshot = useCallback((url: string) => dispatch({ type: 'uploadScreenshot', url }), []);

  const reportTap = useCallback(
    (point: Point) => {
      const hit = state.annotations.find((annotation) => containsPoint(annotation, point, HIT_TOLERANCE));
      if (hit) {
        playSuccess();
        dispatch({ type: 'tapCorrect', id: hit.id, feedbackId: ++feedbackSeq.current });
        return;
      }
      if (state.annotations.length > 0) {
        playGentle();
        dispatch({ type: 'tapWrong', feedbackId: ++feedbackSeq.current });
      }
    },
    [state.annotations],
  );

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
    ],
  );

  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}

export function useGuide(): GuideContextValue {
  const context = useContext(GuideContext);
  if (!context) throw new Error('useGuide 必须在 GuideProvider 内使用');
  return context;
}
