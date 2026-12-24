import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useGuide, type GuideState } from '../store/useGuideStore';
import type { CallState, SavedGuide, SyncPatch, SyncSnapshot } from '../types';
import {
  compressImage,
  createPeerSession,
  type ConnectionStatus,
  type PeerSession,
  type SyncMessage,
} from '../utils/peerSync';
import { buildLink, parseLinkParams, saveLinkConfig, type LinkParams } from '../utils/urlParams';

/**
 * 把联机状态桥接到 useGuideStore：
 * - 本机状态与「两端已一致的快照」有差异时，只把变化的字段发给对方；
 * - 收到远端状态时先记下合并结果再应用（标记为远端来源），因此绝不会反向广播回去。
 * 会话本身是模块级单例，多个组件调用本 Hook 只会建立一条联机通道。
 */

/** NFC 唤醒提示条的播放时长，播完自动发起呼叫 */
const NFC_WAKE_MS = 1200;

/** 「长辈已结束屏幕共享」轻提示的显示时长 */
const SESSION_NOTICE_MS = 3000;

/** 子女端只是长辈屏幕的镜像：这些字段只由长辈端发起，子端不反向广播，避免倒计时等状态来回打架 */
const PARENT_OWNED_KEYS: (keyof SyncSnapshot)[] = [
  'activeElderName',
  'parentScreen',
  'sceneId',
  'scene',
  'feedback',
  'playback',
  'popupRedesigned',
];

/** 安卓父母端发来的「拿不准，请孩子帮忙看看」请求 */
export interface ElderHelp {
  elderName: string;
  summary: string;
  image: string | null;
  at: number;
}

interface SyncState {
  /** 地址栏里的联机参数；桌面双机演示模式为 null */
  link: LinkParams | null;
  status: ConnectionStatus;
  /** 对方传过来的真实音视频流 */
  remoteStream: MediaStream | null;
  /** 子女端：排在当前通话后面的其他长辈 */
  queuedElders: string[];
  /** NFC 唤醒提示条是否正在播放 */
  nfcWake: boolean;
  /** 安全提示：例如拦截了未授权访问 */
  securityNotice: string | null;
  /** 子女端：长辈请孩子帮忙看看当前页面的轻提醒 */
  elderHelp: ElderHelp | null;
  /** 子女端：长辈结束屏幕共享后的 3 秒轻提示 */
  sessionNotice: string | null;
  /** 手机浏览器（视口宽度小于 768px） */
  mobile: boolean;
  /** 用户主动切回了桌面演示模式 */
  desktopForced: boolean;
}

const listeners = new Set<() => void>();

let state: SyncState = {
  link: parseLinkParams(),
  status: 'idle',
  remoteStream: null,
  queuedElders: [],
  nfcWake: false,
  securityNotice: null,
  elderHelp: null,
  sessionNotice: null,
  mobile: window.innerWidth < 768,
  desktopForced: false,
};

function setState(patch: Partial<SyncState>): void {
  const next = { ...state, ...patch };
  if ((Object.keys(next) as (keyof SyncState)[]).every((key) => next[key] === state[key])) return;
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getState = (): SyncState => state;

/** 当前挂载的 Hook 实例把 store 的读写入口交出来，模块级的联机回调靠它操作状态 */
interface StoreBridge {
  getState: () => GuideState;
  applyRemote: (patch: SyncPatch) => void;
  setCallState: (callState: CallState) => void;
  setActiveElderName: (name: string) => void;
  updateLiveFrame: (url: string) => void;
  clearAnnotations: () => void;
  endRemoteSession: () => void;
}

let bridge: StoreBridge | null = null;
let session: PeerSession | null = null;
let mounts = 0;
/** 两端已经一致的状态快照；本机改动与它的差异就是要广播的内容 */
let synced: SyncSnapshot | null = null;
let lastLocalStream: MediaStream | null = null;
let wakeTimer: number | null = null;
let noticeTimer: number | null = null;
let nfcAutoTriggered = false;

function pickSnapshot(current: GuideState): SyncSnapshot {
  return {
    activeElderName: current.activeElderName,
    parentScreen: current.parentScreen,
    sceneId: current.sceneId,
    scene: current.scene,
    callState: current.callState,
    callStartedAt: current.callStartedAt,
    annotations: current.annotations,
    tip: current.tip,
    feedback: current.feedback,
    speechOn: current.speechOn,
    lastSpoken: current.lastSpoken,
    speechForce: current.speechForce,
    childAlerts: current.childAlerts,
    recorded: current.recorded,
    guides: current.guides,
    screenshotUrl: current.screenshotUrl,
    playback: current.playback,
    fraud: current.fraud,
    popupRedesigned: current.popupRedesigned,
  };
}

function sameValue(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

function diffSnapshot(base: SyncSnapshot, next: SyncSnapshot): SyncPatch {
  const patch: SyncPatch = {};
  (Object.keys(next) as (keyof SyncSnapshot)[]).forEach((key) => {
    if (sameValue(base[key], next[key])) return;
    Object.assign(patch, { [key]: next[key] });
  });
  return patch;
}

function dropParentOwned(patch: SyncPatch): SyncPatch {
  const next = { ...patch };
  PARENT_OWNED_KEYS.forEach((key) => {
    delete next[key];
  });
  return next;
}

/** 子女端本机录制的指南不能被长辈端的快照覆盖 */
function mergeGuides(local: SavedGuide[], remote: SavedGuide[]): SavedGuide[] {
  const ids = new Set(remote.map((guide) => guide.id));
  return [...local.filter((guide) => !ids.has(guide.id)), ...remote];
}

async function sendPatch(patch: SyncPatch): Promise<void> {
  const url = patch.screenshotUrl;
  if (!url || !url.startsWith('data:')) {
    session?.send({ type: 'STATE', patch });
    return;
  }
  // 真实截图同步前先压缩，避免数据通道消息超限断连
  try {
    session?.send({ type: 'STATE', patch: { ...patch, screenshotUrl: await compressImage(url) } });
  } catch {
    session?.send({ type: 'STATE', patch });
  }
}

/** 把本机当前状态整份推给对方（握手成功或对方要求时） */
function pushSnapshot(current: GuideState): void {
  synced = pickSnapshot(current);
  void sendSnapshot(synced);
}

async function sendSnapshot(snapshot: SyncSnapshot): Promise<void> {
  const url = snapshot.screenshotUrl;
  if (!url || !url.startsWith('data:')) {
    session?.send({ type: 'SYNC_SNAPSHOT', snapshot });
    return;
  }
  try {
    session?.send({ type: 'SYNC_SNAPSHOT', snapshot: { ...snapshot, screenshotUrl: await compressImage(url) } });
  } catch {
    session?.send({ type: 'SYNC_SNAPSHOT', snapshot });
  }
}

function handleMessage(message: SyncMessage): void {
  if (!bridge) return;
  if (message.type === 'LIVE_FRAME') {
    // 安卓真机推来的实时画面：先记进已同步快照再应用，避免把画面反向广播回真机
    if (synced) {
      synced = { ...synced, screenshotUrl: message.image, sceneId: 'screenshot', parentScreen: 'scenario' };
    }
    bridge.updateLiveFrame(message.image);
    return;
  }
  if (message.type === 'ELDER_ASK_HELP') {
    // 长辈拿不准当前页面：顶部弹一条不挡画框的轻提醒，并把他发来的那一帧摆到画面上
    const image = typeof message.image === 'string' && message.image ? message.image : null;
    setState({
      elderHelp: {
        elderName: message.elderName?.trim() || '长辈',
        summary: message.summary ?? '',
        image,
        at: Date.now(),
      },
    });
    if (image) {
      if (synced) {
        synced = { ...synced, screenshotUrl: image, sceneId: 'screenshot', parentScreen: 'scenario' };
      }
      bridge.updateLiveFrame(image);
    }
    return;
  }
  if (message.type === 'CLEAR_ANNOTATIONS') {
    // 安卓端检测到父母已经点开目标并清掉了悬浮红框：子女端同步清空标注，不反向广播
    const current = bridge.getState();
    synced = pickSnapshot({ ...current, annotations: [], recorded: [] });
    bridge.clearAnnotations();
    return;
  }
  if (message.type === 'END_CALL') {
    // 父母端点了「停止指路」：立刻清屏回归待机（随后连接关闭还会再触发一次，幂等）
    endRemoteSession();
    return;
  }
  if (message.type !== 'STATE' && message.type !== 'SYNC_SNAPSHOT') return;
  const current = bridge.getState();
  let patch = message.type === 'SYNC_SNAPSHOT' ? { ...message.snapshot } : message.patch;
  if (state.link?.mode === 'child' && patch.guides) {
    const merged = mergeGuides(current.guides, patch.guides);
    if (merged.length !== patch.guides.length) {
      patch = { ...patch, guides: merged };
      void sendPatch({ guides: merged });
    }
  }
  // 先记下合并后的快照再应用：这次变更来自远端，本机不会再把它广播回去
  synced = pickSnapshot({ ...current, ...patch });
  bridge.applyRemote(patch);
}

/**
 * 父母端结束了屏幕共享（收到 END_CALL，或当前通话的连接断开）：隐私清屏回归待机。
 * 绝不把父母的最后一帧真机画面残留在子女屏幕上；只有真的在共享时才给一条 3 秒轻提示。
 */
function endRemoteSession(): void {
  if (!bridge) return;
  const current = bridge.getState();
  const wasSharing = current.callState !== 'idle' || current.isLiveNativeStream || Boolean(current.screenshotUrl);
  const elderName = current.activeElderName;
  synced = null;
  bridge.endRemoteSession();
  setState({ elderHelp: null });
  if (!wasSharing) return;
  setState({ sessionNotice: `${elderName}已结束屏幕共享，画面已自动清除` });
  if (noticeTimer !== null) window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    noticeTimer = null;
    setState({ sessionNotice: null });
  }, SESSION_NOTICE_MS);
}

function start(): void {
  const link = state.link;
  if (!link || session) return;
  session = createPeerSession({
    room: link.room,
    role: link.mode === 'parent' ? 'elder' : 'child',
    pin: link.pin,
    getElderName: () => bridge?.getState().activeElderName ?? link.elder ?? '妈妈',
    onStatus: (status) => {
      if (status !== 'connected') synced = null;
      setState({ status });
    },
    onAuthorized: (elderName) => {
      bridge?.setActiveElderName(elderName);
      const current = bridge?.getState();
      if (!current) return;
      if (link.mode === 'child') {
        // 子女端先闭嘴，等这位长辈把状态整份推过来再开始差异同步
        synced = null;
        return;
      }
      pushSnapshot(current);
    },
    onMessage: handleMessage,
    onRemoteStream: (stream) => setState({ remoteStream: stream }),
    onRejected: () => setState({ securityNotice: '已拦截未授权访问：亲情口令不匹配' }),
    onQueueChange: (names) => setState({ queuedElders: names }),
    onLinkClosed: () => endRemoteSession(),
    onPull: () => {
      const current = bridge?.getState();
      if (current) pushSnapshot(current);
    },
  });
  session.setLocalStream(lastLocalStream);
}

function stop(): void {
  session?.destroy();
  session = null;
  synced = null;
  if (noticeTimer !== null) {
    window.clearTimeout(noticeTimer);
    noticeTimer = null;
  }
  setState({ status: 'idle', remoteStream: null, queuedElders: [], elderHelp: null, sessionNotice: null });
}

/** 播放 NFC 唤醒提示条，播完自动呼叫孩子 */
function triggerNfcWake(): void {
  if (wakeTimer !== null) window.clearTimeout(wakeTimer);
  setState({ nfcWake: true });
  wakeTimer = window.setTimeout(() => {
    wakeTimer = null;
    setState({ nfcWake: false });
    bridge?.setCallState('ringing');
  }, NFC_WAKE_MS);
}

function maybeAutoWake(): void {
  const link = state.link;
  if (!link || link.mode !== 'parent' || !link.nfc || nfcAutoTriggered) return;
  nfcAutoTriggered = true;
  triggerNfcWake();
}

/** 改房间号 / 口令后重连，并把地址栏同步成新的链接 */
function updateLink(link: LinkParams | null): void {
  stop();
  nfcAutoTriggered = false;
  setState({ link, desktopForced: false, securityNotice: null });
  if (link) {
    if (link.elder) bridge?.setActiveElderName(link.elder);
    saveLinkConfig({ room: link.room, pin: link.pin });
    window.history.replaceState(null, '', buildLink(link));
  } else {
    window.history.replaceState(null, '', window.location.pathname);
  }
  if (mounts > 0) start();
  maybeAutoWake();
}

function exitToDesktop(): void {
  stop();
  setState({ link: null, desktopForced: true });
  window.history.replaceState(null, '', window.location.pathname);
}

function publishLocalStream(stream: MediaStream | null): void {
  lastLocalStream = stream;
  session?.setLocalStream(stream);
}

function switchToElder(name: string): void {
  session?.switchTo(name);
}

function dismissSecurityNotice(): void {
  setState({ securityNotice: null });
}

/** 子女端：关掉「长辈请你帮忙看看」的轻提醒横幅 */
function dismissElderHelp(): void {
  setState({ elderHelp: null });
}

/** 顶部状态胶囊文案 */
function labelFor(link: LinkParams | null, status: ConnectionStatus): string {
  if (!link) return '';
  const elder = link.mode === 'parent';
  switch (status) {
    case 'connected':
      return '已安全连接至亲属设备';
    case 'waiting':
      return elder ? '等待孩子上线接听…' : '等待长辈碰一碰上线…';
    case 'connecting':
      return elder ? '正在连接子女端…' : '正在注册家庭总机…';
    case 'reconnecting':
      return '重连中…';
    case 'rejected':
      return '已拦截未授权访问';
    case 'occupied':
      return '家庭总机已被另一台子女端占用';
    case 'error':
      return '联机服务暂不可用，请检查网络';
    default:
      return '';
  }
}

export interface RoomSync extends SyncState {
  /** 顶部状态胶囊文案；桌面演示模式为空 */
  label: string;
  /** 模拟 NFC 碰一碰：播放唤醒提示后自动呼叫 */
  triggerNfcWake: () => void;
  publishLocalStream: (stream: MediaStream | null) => void;
  updateLink: (link: LinkParams | null) => void;
  /** 子女端：把排队中的某位长辈切到当前通话 */
  switchToElder: (name: string) => void;
  exitToDesktop: () => void;
  dismissSecurityNotice: () => void;
  /** 子女端：关掉长辈求帮忙的轻提醒横幅 */
  dismissElderHelp: () => void;
}

export function useRoomSync(): RoomSync {
  const guide = useGuide();
  const snapshot = useSyncExternalStore(subscribe, getState);
  const latest = useRef(guide);
  latest.current = guide;

  useEffect(() => {
    bridge = {
      getState: () => latest.current.state,
      applyRemote: (patch) => latest.current.applyRemote(patch),
      setCallState: (callState) => latest.current.setCallState(callState),
      setActiveElderName: (name) => latest.current.setActiveElderName(name),
      updateLiveFrame: (url) => latest.current.updateLiveFrame(url),
      clearAnnotations: () => latest.current.clearAnnotations(),
      endRemoteSession: () => latest.current.endRemoteSession(),
    };
  });

  // 首个实例负责建立联机通道，最后一个实例卸载时干净销毁（StrictMode 双重挂载也只留一条通道）
  useEffect(() => {
    mounts += 1;
    if (mounts === 1) {
      start();
      maybeAutoWake();
    }
    return () => {
      mounts -= 1;
      if (mounts === 0) stop();
    };
  }, []);

  useEffect(() => {
    const update = () => setState({ mobile: window.innerWidth < 768 });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // 本机状态与两端已一致的快照有差异时，只把变化的字段发给对方
  useEffect(() => {
    if (state.status !== 'connected' || !synced) return;
    const next = pickSnapshot(guide.state);
    let patch = diffSnapshot(synced, next);
    synced = next;
    if (state.link?.mode === 'child') patch = dropParentOwned(patch);
    if (Object.keys(patch).length === 0) return;
    void sendPatch(patch);
  }, [guide.state]);

  return {
    ...snapshot,
    label: labelFor(snapshot.link, snapshot.status),
    triggerNfcWake,
    publishLocalStream,
    updateLink,
    switchToElder,
    exitToDesktop,
    dismissSecurityNotice,
    dismissElderHelp,
  };
}
