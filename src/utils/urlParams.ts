/** 联机 / NFC 链接参数：解析与生成。不带参数打开时保持桌面「同屏双机演示模式」 */

export type LinkMode = 'parent' | 'child';

export interface LinkParams {
  mode: LinkMode;
  /** 家庭房间号：4–12 位字母数字，自动生成时为 6 位 */
  room: string;
  /** 4 位亲情口令：只有知道口令的亲属设备才能接入 */
  pin: string;
  /** 长辈端专属：打开页面后先播放 NFC 唤醒提示，再自动发起呼叫 */
  nfc: boolean;
  /** 这台长辈设备的身份称呼（大姨、爷爷…）：子女端据此显示是谁在求助 */
  elder: string | null;
}

export interface LinkConfig {
  room: string;
  pin: string;
}

const STORAGE_KEY = 'zhilu-link-config-v1';
const ELDER_STORAGE_KEY = 'zhilu-elders-v1';
const ROOM_PATTERN = /^[A-Z0-9]{4,12}$/;
const PIN_PATTERN = /^\d{4}$/;
/** 去掉 0/O、1/I 这些容易看错的字符 */
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** 预置的常用亲属称呼 */
export const DEFAULT_ELDERS = ['妈妈', '爸爸', '爷爷', '奶奶', '外公', '外婆'];

export function normalizeRoom(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export function normalizePin(value: string): string {
  return value.replace(/\D/g, '').slice(0, 4);
}

export function normalizeElder(value: string): string {
  return value.trim().replace(/\s+/g, '').slice(0, 8);
}

export function isValidConfig(config: LinkConfig): boolean {
  return ROOM_PATTERN.test(config.room) && PIN_PATTERN.test(config.pin);
}

/** 解析地址栏参数；不带参数或参数不完整时返回 null（桌面双机演示模式） */
export function parseLinkParams(search: string = window.location.search): LinkParams | null {
  const params = new URLSearchParams(search);
  const mode = params.get('mode');
  if (mode !== 'parent' && mode !== 'child') return null;
  const room = normalizeRoom(params.get('room') ?? '');
  const pin = normalizePin(params.get('pin') ?? '');
  if (!isValidConfig({ room, pin })) return null;
  return { mode, room, pin, nfc: params.get('nfc') === '1', elder: normalizeElder(params.get('elder') ?? '') || null };
}

export function buildLink(
  link: LinkParams,
  base: string = `${window.location.origin}${window.location.pathname}`,
): string {
  const params = new URLSearchParams({ mode: link.mode, room: link.room, pin: link.pin });
  if (link.nfc) params.set('nfc', '1');
  if (link.elder) params.set('elder', link.elder);
  return `${base}?${params.toString()}`;
}

export function randomRoom(): string {
  return Array.from({ length: 6 }, () => ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)]).join('');
}

export function randomPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/** 家庭房间号与口令记在本机，重新打开页面不用重新生成 */
export function loadLinkConfig(): LinkConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed === 'object' && parsed !== null) {
      const { room, pin } = parsed as Partial<LinkConfig>;
      const config = { room: normalizeRoom(room ?? ''), pin: normalizePin(pin ?? '') };
      if (isValidConfig(config)) return config;
    }
  } catch {
    // 存储不可用时重新生成一份
  }
  return { room: randomRoom(), pin: randomPin() };
}

export function saveLinkConfig(config: LinkConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // 隐私模式下不持久化，不影响本次演示
  }
}

/** 家庭长辈列表：每人都有一张专属 NFC 贴纸，记在本机 */
export function loadElders(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(ELDER_STORAGE_KEY) ?? 'null');
    if (Array.isArray(parsed)) {
      const names = parsed.map((item) => (typeof item === 'string' ? normalizeElder(item) : '')).filter(Boolean);
      if (names.length > 0) return [...new Set(names)];
    }
  } catch {
    // 存储不可用时用预置名单
  }
  return [...DEFAULT_ELDERS];
}

export function saveElders(names: string[]): void {
  try {
    window.localStorage.setItem(ELDER_STORAGE_KEY, JSON.stringify(names));
  } catch {
    // 隐私模式下不持久化，不影响本次演示
  }
}
