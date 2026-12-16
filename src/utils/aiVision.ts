import { SCENARIOS } from '../data/scenarios';
import type {
  AiRisk,
  AiTarget,
  ParentScreen,
  PercentRect,
  SceneId,
  SceneState,
  Zone,
} from '../types';

/**
 * AI 识图与反诈判断。
 * 1. 配好接口时调用兼容 OpenAI Chat Completions 的视觉模型；
 * 2. 没配、请求超时或失败时，平滑降级到本地预设的场景分析（演示兜底），绝不白屏报错。
 */

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface AiRequest {
  question: string;
  parentScreen: ParentScreen;
  sceneId: SceneId;
  scene: SceneState;
  /** 当前画面上的可交互元素（内置场景），模型据此返回 zoneId，红框才能精确吸附 */
  zones: Zone[];
  /** 上传截图的 data URL；内置场景为 null */
  image: string | null;
}

export interface AiAnswer {
  /** 不超过 2 句的大白话解答 */
  answer: string;
  risk: AiRisk;
  /** 普通指引：建议点击的位置 */
  target: AiTarget | null;
  /** 反诈拦截：关闭或返回入口的位置 */
  close: AiTarget | null;
  reason: string;
  source: 'api' | 'demo';
}

const CONFIG_KEY = 'zhilu-ai-config';
const REQUEST_TIMEOUT = 15000;
/** 演示兜底模式模拟的识别耗时，配合父母端的扫描动效 */
const DEMO_DELAY = 800;

const SYSTEM_PROMPT = `你是「指路灯」的 AI 助手，专门帮不会用手机的老人看懂当前屏幕。
只输出一个 JSON 对象，不要输出任何多余文字：
{
  "answer": "不超过 2 句话的大白话，像孩子说话一样耐心，不用专业词",
  "risk": "none 或 scam",
  "zoneId": "建议点击的元素 id（页面给了元素列表时填，没有就填 null）",
  "rect": {"x":0,"y":0,"w":0,"h":0} 或 null,
  "closeZoneId": "risk 为 scam 时关闭/返回入口的元素 id，没有就填 null",
  "closeRect": {"x":0,"y":0,"w":0,"h":0} 或 null,
  "reason": "risk 为 scam 时，用一句话说明画面里哪里可疑"
}
坐标是相对屏幕的百分比（0–100），x/y 为左上角；只有截图场景才需要给 rect。
只要画面出现「百万保障 / 领补贴 / 中奖 / 扣费 / 输入验证码转账 / 银行卡密码」等高危特征，risk 必须为 scam，并优先指出关闭或返回入口。`;

/* ───────────── 配置：.env.local 为主，顶部栏设置抽屉的本地配置优先 ───────────── */

export function loadAiConfig(): AiConfig {
  const env = import.meta.env as Record<string, string | undefined>;
  const fallback: AiConfig = {
    baseUrl: env.VITE_AI_BASE_URL?.trim() ?? '',
    apiKey: env.VITE_AI_API_KEY?.trim() ?? '',
    model: env.VITE_AI_MODEL?.trim() ?? '',
  };
  try {
    const raw = window.localStorage.getItem(CONFIG_KEY);
    if (!raw) return fallback;
    const local = JSON.parse(raw) as Partial<AiConfig>;
    return {
      baseUrl: local.baseUrl?.trim() || fallback.baseUrl,
      apiKey: local.apiKey?.trim() || fallback.apiKey,
      model: local.model?.trim() || fallback.model,
    };
  } catch {
    return fallback;
  }
}

/** 设置抽屉里填的配置只存在本机浏览器，不上传 */
export function saveAiConfig(config: AiConfig): void {
  try {
    window.localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // 存不下就只在本次会话内生效
  }
}

export function clearAiConfig(): void {
  try {
    window.localStorage.removeItem(CONFIG_KEY);
  } catch {
    // 没有可清的本地配置
  }
}

export function isApiConfigured(config: AiConfig): boolean {
  return Boolean(config.baseUrl && config.apiKey && config.model);
}

/* ───────────── 对外入口 ───────────── */

export async function analyzeScreen(request: AiRequest): Promise<AiAnswer> {
  const config = loadAiConfig();
  if (isApiConfigured(config)) {
    try {
      return await callVisionApi(request, config);
    } catch {
      // 超时、跨域、额度用尽等任何失败都降级到演示逻辑
    }
  }
  return demoAnswer(request);
}

/* ───────────── 真实大模型 ───────────── */

async function callVisionApi(request: AiRequest, config: AiConfig): Promise<AiAnswer> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const response = await fetch(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        messages: buildMessages(request),
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`AI 接口返回 ${response.status}`);
    const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('AI 接口没有返回内容');
    return parseAnswer(content);
  } finally {
    window.clearTimeout(timer);
  }
}

function buildMessages(request: AiRequest) {
  const text = describeScreen(request);
  if (!request.image) {
    return [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: text },
    ];
  }
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: [
        { type: 'text', text },
        { type: 'image_url', image_url: { url: request.image } },
      ],
    },
  ];
}

function describeScreen(request: AiRequest): string {
  const title = SCENARIOS.find((scenario) => scenario.id === request.sceneId)?.title ?? '手机页面';
  const lines = [
    request.image
      ? '这是一张老人手机上的真实截图，请直接看图判断。'
      : `当前页面：${title}（演示界面）。`,
    request.zones.length > 0
      ? `页面上可点击的元素（id｜名称｜x,y,w,h 百分比）：\n${request.zones
          .map((zone) => `${zone.id}｜${zone.label}｜${[zone.x, zone.y, zone.w, zone.h].map(Math.round).join(',')}`)
          .join('\n')}`
      : '',
    `老人问：${request.question}`,
  ];
  return lines.filter(Boolean).join('\n');
}

interface RawAnswer {
  answer?: unknown;
  risk?: unknown;
  zoneId?: unknown;
  rect?: unknown;
  closeZoneId?: unknown;
  closeRect?: unknown;
  reason?: unknown;
}

function parseAnswer(content: string): AiAnswer {
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('AI 返回内容不是 JSON');
  const raw = JSON.parse(content.slice(start, end + 1)) as RawAnswer;
  const answer = typeof raw.answer === 'string' ? raw.answer.trim() : '';
  if (!answer) throw new Error('AI 没有给出解答');
  return {
    answer,
    risk: raw.risk === 'scam' ? 'scam' : 'none',
    target: toTarget(raw.zoneId, raw.rect),
    close: toTarget(raw.closeZoneId, raw.closeRect),
    reason: typeof raw.reason === 'string' ? raw.reason : '',
    source: 'api',
  };
}

function toTarget(zoneId: unknown, rect: unknown): AiTarget | null {
  if (typeof zoneId === 'string' && zoneId) return { zoneId };
  const percentRect = toRect(rect);
  return percentRect ? { rect: percentRect } : null;
}

function toRect(value: unknown): PercentRect | null {
  if (typeof value !== 'object' || value === null) return null;
  const { x, y, w, h } = value as Record<string, unknown>;
  if (![x, y, w, h].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const rect = { x: x as number, y: y as number, w: w as number, h: h as number };
  if (rect.w <= 0 || rect.h <= 0) return null;
  return {
    x: Math.min(Math.max(rect.x, 0), 100),
    y: Math.min(Math.max(rect.y, 0), 100),
    w: Math.min(rect.w, 100 - rect.x),
    h: Math.min(rect.h, 100 - rect.y),
  };
}

/* ───────────── 零配置演示兜底 ───────────── */

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

async function demoAnswer(request: AiRequest): Promise<AiAnswer> {
  await delay(DEMO_DELAY);
  if (request.parentScreen === 'home') {
    return guide('这是指路灯首页。想让孩子手把手教你，就点绿色的大按钮“喊孩子指路”。', 'home-call');
  }
  if (request.parentScreen === 'guidebook') {
    return guide('这里是你学过的指南。点任意一条，就能一步一步跟着做。', null);
  }
  if (request.sceneId === 'screenshot') return analyzeScreenshot(request.image);
  return analyzeBuiltInScene(request);
}

function guide(answer: string, zoneId: string | null): AiAnswer {
  return { answer, risk: 'none', target: zoneId ? { zoneId } : null, close: null, reason: '', source: 'demo' };
}

function scam(answer: string, zoneId: string, reason: string): AiAnswer {
  return { answer, risk: 'scam', target: null, close: { zoneId }, reason, source: 'demo' };
}

function analyzeBuiltInScene({ sceneId, scene, question }: AiRequest): AiAnswer {
  const asksScam = /诈骗|骗人|真假|安全/.test(question);
  if (scene.infoPage) {
    return guide('这是广告介绍页，不是你要找的功能。点左上角返回，回到上一页。', 'info-back');
  }
  if (sceneId === 'popup') {
    if (scene.popupStep === 'claim') {
      return scam(
        '你点进了骗人的页面！千万别填银行卡、密码和验证码，点左上角返回退出来。',
        'claim-back',
        '页面要求填写银行卡号、取款密码和短信验证码，这是典型的诈骗套路',
      );
    }
    if (scene.popupStep === 'closed') {
      return guide('弹窗已经关掉了，页面恢复正常，可以正常使用了。', null);
    }
    return scam(
      '先别点！这是骗人的弹窗，点右上角这个小小的叉号把它关掉。',
      'popup-close',
      '弹窗写着“恭喜获得 2000 元补贴”“自动扣费 800 元/月”，是典型的诱导扣费套路',
    );
  }
  if (sceneId === 'payment') {
    if (scene.payStage === 'done') return guide('支付成功！点下面的按钮完成。', 'pay-done');
    if (scene.payStage === 'code') return guide('点绿色的“获取验证码”，收到短信后把 6 位数字输进去。', 'pay-sms');
    return guide(
      asksScam
        ? '这是正规支付页，密码和验证码谁都不能告诉别人。在下面的键盘上输入 6 位支付密码。'
        : '这是输密码的页面，孩子和 AI 都看不到你的密码。在下面的键盘上输入 6 位支付密码。',
      null,
    );
  }
  if (scene.hospitalStep === 'pay') {
    return guide(
      asksScam
        ? '这是正规缴费页，没有诈骗。核对金额没问题，就点绿色的“确认支付”。'
        : '核对一下金额，没问题就点绿色的“确认支付”。',
      'hospital-confirm',
    );
  }
  if (scene.hospitalStep === 'done') return guide('缴费成功啦！点下面的按钮，回到挂号页。', 'hospital-done');
  return guide(
    asksScam
      ? '这是正规挂号页，没看到诈骗信息。要缴费就点中间绿色的“去缴费”按钮。'
      : '要缴费就点中间绿色的“去缴费”按钮，周围那些都是广告，别点。',
    'hospital-pay',
  );
}

/* 上传截图没有文字可读，演示模式用像素特征粗筛：画面中央出现大块红橙色按钮，多半是“中奖/领取”类诱导弹窗 */
async function analyzeScreenshot(image: string | null): Promise<AiAnswer> {
  const region = image ? await scanHotRegion(image) : null;
  if (region && isPopupLike(region)) {
    return {
      answer: '先别点！画面中央有红橙色的“领取/中奖”样式按钮，很像诈骗弹窗，找右上角的叉号关掉，找不到就按手机返回键。',
      risk: 'scam',
      target: null,
      close: { rect: { x: 84, y: 12, w: 11, h: 7 } },
      reason: '演示模式粗筛：画面中央有大面积红橙色诱导按钮',
      source: 'demo',
    };
  }
  return {
    answer: '这张截图里没看到明显的诈骗按钮。如果页面让你填银行卡或验证码，先别填。',
    risk: 'none',
    target: null,
    close: null,
    reason: '',
    source: 'demo',
  };
}

interface HotRegion {
  rect: PercentRect;
  /** 红橙色像素占比 */
  ratio: number;
}

/** 把截图缩到 96 像素宽后统计红橙色像素，得到主要色块的包围盒 */
function scanHotRegion(dataUrl: string): Promise<HotRegion | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onerror = () => resolve(null);
    image.onload = () => {
      const width = 96;
      const height = Math.max(1, Math.round((image.height / image.width) * width));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(image, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      const rows = new Array<number>(height).fill(0);
      const cols = new Array<number>(width).fill(0);
      let count = 0;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = (y * width + x) * 4;
          if (!isHot(data[i], data[i + 1], data[i + 2])) continue;
          count += 1;
          rows[y] += 1;
          cols[x] += 1;
        }
      }
      if (count === 0) {
        resolve(null);
        return;
      }
      // 忽略零散的红色文字：只认成片出现的行和列
      const hotRows = rows.flatMap((n, y) => (n >= width * 0.15 ? [y] : []));
      const hotCols = cols.flatMap((n, x) => (n >= 2 ? [x] : []));
      if (hotRows.length === 0 || hotCols.length === 0) {
        resolve(null);
        return;
      }
      const top = hotRows[0];
      const left = hotCols[0];
      resolve({
        ratio: count / (width * height),
        rect: {
          x: (left / width) * 100,
          y: (top / height) * 100,
          w: ((hotCols[hotCols.length - 1] - left + 1) / width) * 100,
          h: ((hotRows[hotRows.length - 1] - top + 1) / height) * 100,
        },
      });
    };
    image.src = dataUrl;
  });
}

function isHot(r: number, g: number, b: number): boolean {
  return r >= 200 && b <= 120 && r - b >= 100 && g <= 175;
}

/** 居中、成片、又不是整屏铺满的色块才当成诱导弹窗，避开顶部导航条和底部购买栏 */
function isPopupLike({ rect, ratio }: HotRegion): boolean {
  const centerY = rect.y + rect.h / 2;
  return ratio >= 0.02 && rect.w <= 92 && centerY >= 25 && centerY <= 80 && (rect.w * rect.h) / 10000 <= 0.45;
}
