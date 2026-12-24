import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type { SyncPatch, SyncSnapshot } from '../types';

/**
 * 零后端跨设备联机：PeerJS 只做信令（PeerServer 公有云），状态与音视频都走浏览器点对点通道。
 * 拓扑是「1 个子女总机 ↔ 多位长辈分机」：子女端注册固定总机 ID 守房间，
 * 每台长辈端用随机后缀 ID 主动连过来，连不上就静默重试。
 */

/** 联机角色：子女端是总机，长辈端是分机 */
export type SyncRole = 'elder' | 'child';

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'waiting'
  | 'connected'
  | 'reconnecting'
  | 'rejected'
  /** 固定总机 ID 已被另一台子女端占用 */
  | 'occupied'
  | 'error';

export type SyncMessage =
  | { type: 'HELLO'; pin: string; elderName: string }
  | { type: 'WELCOME' }
  | { type: 'AUTH_FAIL' }
  /** 握手成功瞬间由长辈端推送的完整状态快照 */
  | { type: 'SYNC_SNAPSHOT'; snapshot: SyncSnapshot }
  | { type: 'STATE'; patch: SyncPatch }
  | { type: 'PULL' }
  /** 安卓真机父母端推来的实时屏幕画面帧（已压缩的 JPEG Data URL） */
  | { type: 'LIVE_FRAME'; image: string }
  /** 安卓父母端拿不准当前页面，请子女帮忙看看（附带当前真实屏幕帧） */
  | { type: 'ELDER_ASK_HELP'; elderName: string; summary: string; image: string | null }
  /** 安卓端发现父母已经点开目标、自动清掉悬浮红框后通知子女端同步清空标注 */
  | { type: 'CLEAR_ANNOTATIONS' }
  /** 安卓父母端点了「停止指路」：主动结束屏幕共享，子女端立刻清屏回归待机 */
  | { type: 'END_CALL' };

export interface PeerSessionOptions {
  room: string;
  role: SyncRole;
  /** 本机亲情口令：子女端用来核对长辈端，长辈端用来发起握手 */
  pin: string;
  /** 长辈端：本机身份称呼，握手时带给子女端 */
  getElderName: () => string;
  onStatus: (status: ConnectionStatus) => void;
  /** 握手通过；子女端拿到的是「哪位长辈上线」 */
  onAuthorized: (elderName: string) => void;
  onMessage: (message: SyncMessage) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  /** 对方口令不匹配：已拒绝并断开 */
  onRejected: () => void;
  /** 子女端：排在当前通话后面的其他长辈 */
  onQueueChange: (names: string[]) => void;
  /** 子女端：当前通话的长辈断开了连接，且没有其他长辈排队接手（需要立刻清屏回归待机） */
  onLinkClosed: (elderName: string) => void;
  /** 长辈端：子女端要求把本机状态整份推过去 */
  onPull: () => void;
}

export interface PeerSession {
  send: (message: SyncMessage) => void;
  /** 把本机摄像头 / 麦克风流交给对方；流变化时重新推一次 */
  setLocalStream: (stream: MediaStream | null) => void;
  /** 子女端：切换到排队中的某位长辈 */
  switchTo: (elderName: string) => void;
  destroy: () => void;
}

/** 长辈端连不上子女端时，每隔这么久静默重试一次 */
const RETRY_INTERVAL = 2500;
/** 连接迟迟没打开（信令抖动）就当失败处理，继续重试 */
const CONNECT_TIMEOUT = 5000;
/** 开发期 StrictMode 双重挂载时固定 ID 可能还没释放，稍等再注册一次 */
const ID_RETRY_DELAY = 600;

interface ElderLink {
  conn: DataConnection;
  elderName: string;
  authorized: boolean;
}

function isSyncMessage(value: unknown): value is SyncMessage {
  if (typeof value !== 'object' || value === null) return false;
  const type = (value as { type?: unknown }).type;
  return (
    type === 'HELLO' ||
    type === 'WELCOME' ||
    type === 'AUTH_FAIL' ||
    type === 'SYNC_SNAPSHOT' ||
    type === 'STATE' ||
    type === 'LIVE_FRAME' ||
    type === 'ELDER_ASK_HELP' ||
    type === 'CLEAR_ANNOTATIONS' ||
    type === 'END_CALL' ||
    type === 'PULL'
  );
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

function readElderName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 8) : '';
}

export function createPeerSession(options: PeerSessionOptions): PeerSession {
  const { room, role, pin } = options;
  const switchboardId = `lumiguide-${room}-child`;

  let peer: Peer | null = null;
  let localStream: MediaStream | null = null;
  let authorized = false;
  let rejected = false;
  let destroyed = false;
  let idRetried = false;
  let retryTimer: number | null = null;
  let connectTimer: number | null = null;
  // 长辈端只有一条通道；子女端同时接多台长辈分机，只有当前通话的那台驱动状态
  let elderData: DataConnection | null = null;
  const links = new Map<string, ElderLink>();
  let activeId: string | null = null;
  let outgoing: MediaConnection | null = null;
  let incoming: MediaConnection | null = null;

  const setStatus = (status: ConnectionStatus) => {
    if (!destroyed) options.onStatus(status);
  };

  const clearRetry = () => {
    if (retryTimer === null) return;
    window.clearTimeout(retryTimer);
    retryTimer = null;
  };

  const clearConnectTimer = () => {
    if (connectTimer === null) return;
    window.clearTimeout(connectTimer);
    connectTimer = null;
  };

  const scheduleRetry = () => {
    if (destroyed || authorized || rejected || retryTimer !== null) return;
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      connect();
    }, RETRY_INTERVAL);
  };

  const activeLink = (): ElderLink | null => (activeId ? (links.get(activeId) ?? null) : null);

  const queuedLinks = (): ElderLink[] =>
    [...links.values()].filter((link) => link.authorized && link.conn.connectionId !== activeId);

  const emitQueue = () => options.onQueueChange(queuedLinks().map((link) => link.elderName));

  /** 当前可以收发消息的那条通道 */
  const sendTarget = (): DataConnection | null => {
    if (destroyed) return null;
    if (role === 'elder') return authorized && elderData?.open ? elderData : null;
    const link = activeLink();
    return link && link.authorized && link.conn.open ? link.conn : null;
  };

  // 先清空引用再关闭：close 可能同步触发对端的回调，避免重入
  const resetMedia = () => {
    const currentOutgoing = outgoing;
    const currentIncoming = incoming;
    outgoing = null;
    incoming = null;
    currentOutgoing?.close();
    currentIncoming?.close();
    options.onRemoteStream(null);
  };

  const resetAll = () => {
    authorized = false;
    const currentData = elderData;
    const stale = [...links.values()];
    elderData = null;
    links.clear();
    activeId = null;
    currentData?.close();
    stale.forEach((link) => link.conn.close());
    resetMedia();
  };

  /** 把本机最新的音视频流推给当前通话的对方；只有通过口令校验的亲属设备才会收到 */
  const pushLocalStream = () => {
    const previous = outgoing;
    outgoing = null;
    previous?.close();
    const target = sendTarget();
    if (!localStream || !peer || !target) return;
    const call = peer.call(target.peer, localStream);
    outgoing = call;
    call.on('close', () => {
      if (outgoing === call) outgoing = null;
    });
  };

  const answerCall = (call: MediaConnection) => {
    const previous = incoming;
    incoming = call;
    previous?.close();
    call.answer(localStream ?? undefined);
    call.on('stream', (stream) => {
      if (!destroyed) options.onRemoteStream(stream);
    });
    call.on('close', () => {
      if (incoming !== call) return;
      incoming = null;
      options.onRemoteStream(null);
    });
  };

  /** 子女端：把某位长辈切到当前通话；排队的长辈需要先让它把画面状态整份推过来 */
  const activate = (link: ElderLink, pull: boolean) => {
    activeId = link.conn.connectionId;
    resetMedia();
    setStatus('connected');
    options.onAuthorized(link.elderName);
    pushLocalStream();
    if (pull) link.conn.send({ type: 'PULL' });
  };

  /** 子女端：核对长辈分机发来的亲情口令，通过才回传状态并允许远程指引 */
  const handleIncoming = (connection: DataConnection) => {
    const link: ElderLink = { conn: connection, elderName: '', authorized: false };
    links.set(connection.connectionId, link);
    connection.on('data', (raw) => {
      if (!isSyncMessage(raw)) return;
      if (raw.type === 'HELLO') {
        if (raw.pin !== pin) {
          connection.send({ type: 'AUTH_FAIL' });
          connection.close();
          options.onRejected();
          return;
        }
        link.elderName = readElderName(raw.elderName) || '长辈';
        link.authorized = true;
        connection.send({ type: 'WELCOME' });
        // 已经有长辈在通话时，新来的长辈先排队，不打断当前状态
        if (activeId === null) activate(link, false);
        else emitQueue();
        return;
      }
      if (
        (raw.type === 'STATE' ||
          raw.type === 'SYNC_SNAPSHOT' ||
          raw.type === 'LIVE_FRAME' ||
          raw.type === 'ELDER_ASK_HELP' ||
          raw.type === 'CLEAR_ANNOTATIONS' ||
          raw.type === 'END_CALL') &&
        link.authorized &&
        activeId === connection.connectionId
      ) {
        options.onMessage(raw);
      }
    });
    connection.on('close', () => {
      links.delete(connection.connectionId);
      if (activeId === connection.connectionId) {
        const closedName = link.elderName;
        activeId = null;
        resetMedia();
        const next = queuedLinks()[0];
        if (next) activate(next, true);
        else {
          setStatus('waiting');
          // 当前通话的长辈断开了：子女端立刻清屏回归待机，绝不把最后一帧真机画面留在屏幕上
          options.onLinkClosed(closedName);
        }
      }
      emitQueue();
    });
  };

  /** 长辈端：主动连子女总机，握手成功后立刻推送完整状态快照；连不上就每 2.5 秒继续试，永不放弃 */
  const connect = () => {
    if (role !== 'elder' || destroyed || authorized || rejected || !peer || peer.destroyed) return;
    // 上一次没连上的通道先关掉，避免子女端看到同一位长辈排两次队
    const stale = elderData;
    elderData = null;
    stale?.close();
    const connection = peer.connect(switchboardId, { reliable: true, serialization: 'binary' });
    elderData = connection;
    clearConnectTimer();
    connectTimer = window.setTimeout(() => {
      connectTimer = null;
      if (elderData !== connection || authorized || destroyed) return;
      // 通道迟迟没打开（信令抖动）：当作失败继续重试
      resetAll();
      setStatus('waiting');
      scheduleRetry();
    }, CONNECT_TIMEOUT);
    connection.on('open', () => {
      clearConnectTimer();
      clearRetry();
      connection.send({ type: 'HELLO', pin, elderName: options.getElderName() });
    });
    connection.on('data', (raw) => {
      if (!isSyncMessage(raw)) return;
      if (raw.type === 'AUTH_FAIL') {
        rejected = true;
        clearRetry();
        clearConnectTimer();
        resetAll();
        setStatus('rejected');
        options.onRejected();
        return;
      }
      if (raw.type === 'WELCOME') {
        clearRetry();
        clearConnectTimer();
        authorized = true;
        setStatus('connected');
        // 握手通过的瞬间由长辈端推送完整状态快照，子女端据此立刻弹出来电
        options.onAuthorized(options.getElderName());
        pushLocalStream();
        return;
      }
      if (raw.type === 'PULL') {
        options.onPull();
        return;
      }
      if ((raw.type === 'STATE' || raw.type === 'SYNC_SNAPSHOT') && authorized) options.onMessage(raw);
    });
    connection.on('close', () => {
      if (elderData !== connection) return;
      clearConnectTimer();
      const dropped = authorized;
      resetAll();
      if (destroyed || rejected) return;
      setStatus(dropped ? 'reconnecting' : 'waiting');
      scheduleRetry();
    });
    connection.on('error', () => {
      if (elderData !== connection) return;
      clearConnectTimer();
      resetAll();
      scheduleRetry();
    });
  };

  const createPeer = (): Peer => {
    const id = role === 'child' ? switchboardId : `lumiguide-${room}-elder-${randomSuffix()}`;
    const instance = new Peer(id, { debug: 0 });
    instance.on('open', () => {
      if (role === 'child') {
        setStatus('waiting');
        return;
      }
      connect();
    });
    instance.on('connection', (connection) => {
      if (role === 'child') handleIncoming(connection);
      else connection.close();
    });
    instance.on('call', (call) => {
      // 只和当前通话中的那台设备互通音视频
      const target = sendTarget();
      if (!target || call.peer !== target.peer) {
        call.close();
        return;
      }
      answerCall(call);
    });
    instance.on('disconnected', () => {
      if (!destroyed) instance.reconnect();
    });
    instance.on('error', (error) => {
      if (destroyed) return;
      if (error.type === 'unavailable-id' && role === 'child') {
        if (idRetried) {
          setStatus('occupied');
          return;
        }
        idRetried = true;
        window.setTimeout(() => {
          if (destroyed) return;
          instance.destroy();
          peer = createPeer();
        }, ID_RETRY_DELAY);
        return;
      }
      if (error.type === 'peer-unavailable') {
        // 子女总机还没上线：保持等待并定时重试
        setStatus('waiting');
        scheduleRetry();
        return;
      }
      setStatus('error');
    });
    return instance;
  };

  peer = createPeer();
  setStatus('connecting');

  return {
    send(message) {
      const target = sendTarget();
      if (!target) return;
      // 分片发送：截图这类大消息不会触发数据通道的 message-too-big
      target.send(message, true);
    },
    setLocalStream(stream) {
      localStream = stream;
      pushLocalStream();
    },
    switchTo(elderName) {
      if (role !== 'child') return;
      const link = queuedLinks().find((item) => item.elderName === elderName);
      if (!link) return;
      activate(link, true);
      emitQueue();
    },
    destroy() {
      destroyed = true;
      clearRetry();
      clearConnectTimer();
      resetAll();
      peer?.destroy();
      peer = null;
    },
  };
}

/** 截图同步前的体积上限：压缩后控制在 80KB 以内，避免数据通道消息超限 */
export const MAX_SYNC_IMAGE_BYTES = 80 * 1024;

export function dataUrlByteLength(url: string): number {
  const comma = url.indexOf(',');
  return Math.round(((comma < 0 ? url.length : url.length - comma - 1) * 3) / 4);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片读取失败'));
    image.src = url;
  });
}

/** 同步前用 canvas 把截图压到最大宽 640px、JPEG 质量 0.7；仍然超限时继续降质量 */
export async function compressImage(url: string, maxWidth = 640, quality = 0.7): Promise<string> {
  const image = await loadImage(url);
  const ratio = Math.min(1, maxWidth / Math.max(1, image.width));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * ratio));
  canvas.height = Math.max(1, Math.round(image.height * ratio));
  const context = canvas.getContext('2d');
  if (!context) return url;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let result = canvas.toDataURL('image/jpeg', quality);
  for (let step = 1; step <= 3 && dataUrlByteLength(result) > MAX_SYNC_IMAGE_BYTES; step += 1) {
    result = canvas.toDataURL('image/jpeg', quality - 0.15 * step);
  }
  return result;
}
