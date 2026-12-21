import { SCENARIOS } from '../data/scenarios';
import type {
  AiRisk,
  AiTarget,
  AnnotationKind,
  PercentRect,
  SceneId,
  SceneState,
  Zone,
} from '../types';

/**
 * AI 语义指南与反诈判断。
 * 1. 配好接口时调用兼容 OpenAI Chat Completions 的视觉模型；
 * 2. 没配、请求超时或失败时，平滑降级到本地语义规则（零配置兜底），绝不白屏报错。
 */

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

const CONFIG_KEY = 'zhilu-ai-config';
const REQUEST_TIMEOUT = 15000;
/** 本地定位模拟的识别耗时，配合「AI 正在寻找…」微动效 */
const LOCATE_DELAY = 700;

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

/* ───────────── 一、AI 辅助记录：把子女的红框 + 提示语提炼成语义步骤 ───────────── */

export interface RawStep {
  message: string;
  kind: AnnotationKind;
  /** 红框吸附到的元素名称，没有则为 null */
  zoneLabel: string | null;
}

export interface SemanticStep {
  intent: string;
  targetHint: string;
  instruction: string;
}

export interface SummarizeRequest {
  sceneId: SceneId;
  steps: RawStep[];
}

export interface SummarizeResult {
  steps: SemanticStep[];
  /** api 真实大模型 / local 本地语义规则 */
  source: 'api' | 'local';
}

const SUMMARIZE_PROMPT = `你是「指路灯」的指南提炼助手。子女远程教父母用手机时画了红框并留了提示语，请把每一步提炼成结构化的语义描述。
只输出一个 JSON 对象，不要输出任何多余文字：
{
  "steps": [
    {
      "intent": "这一步的操作意图，4–10 个字，例如「关闭广告弹窗」",
      "targetHint": "目标按钮的外观特征描述，不写坐标，例如「角落带叉号或『跳过』字样的关闭按钮」",
      "instruction": "给老人看的大白话，一句话，温和耐心，不用专业词"
    }
  ]
}
steps 的顺序和数量必须与输入一致。`;

export async function summarizeGuideSteps(request: SummarizeRequest): Promise<SummarizeResult> {
  const local = request.steps.map((step) => localSemanticStep(step));
  const config = loadAiConfig();
  if (!isApiConfigured(config)) return { steps: local, source: 'local' };
  try {
    const title = SCENARIOS.find((scenario) => scenario.id === request.sceneId)?.title ?? '手机页面';
    const text = [
      `当前页面：${title}（演示界面）。`,
      `步骤：\n${request.steps
        .map((step, index) => `${index + 1}. 提示语「${step.message}」${step.zoneLabel ? `，红框框住的是「${step.zoneLabel}」` : ''}`)
        .join('\n')}`,
    ].join('\n');
    const raw = await callChatJson(config, [
      { role: 'system', content: SUMMARIZE_PROMPT },
      { role: 'user', content: text },
    ]);
    const parsed = parseSemanticSteps(raw);
    if (!parsed) return { steps: local, source: 'local' };
    return {
      steps: local.map((fallback, index) => parsed[index] ?? fallback),
      source: 'api',
    };
  } catch {
    // 超时、跨域、额度用尽等任何失败都降级到本地语义提炼
    return { steps: local, source: 'local' };
  }
}

function parseSemanticSteps(raw: unknown): SemanticStep[] | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { steps } = raw as { steps?: unknown };
  if (!Array.isArray(steps)) return null;
  const result = steps.map((item) => {
    if (typeof item !== 'object' || item === null) return null;
    const { intent, targetHint, instruction } = item as Record<string, unknown>;
    if (typeof intent !== 'string' || typeof targetHint !== 'string' || typeof instruction !== 'string') return null;
    if (!intent.trim() || !targetHint.trim() || !instruction.trim()) return null;
    return { intent: intent.trim(), targetHint: targetHint.trim(), instruction: instruction.trim() };
  });
  return result.every((item) => item !== null) ? (result as SemanticStep[]) : null;
}

/** 本地语义提炼：按关键词判断操作意图，再把提示语收拾成一句大白话 */
const SEMANTIC_RULES: { match: RegExp; intent: string; hint: string }[] = [
  { match: /关闭|关掉|叉号|跳过|弹窗|广告/, intent: '关闭广告弹窗', hint: '角落带叉号或「跳过」字样的关闭按钮' },
  { match: /返回|退回|上一页|退出来/, intent: '返回上一页', hint: '左上角的返回箭头' },
  { match: /验证码/, intent: '获取短信验证码', hint: '写着「获取验证码」的按钮' },
  { match: /缴费|付款|支付|确认支付/, intent: '完成缴费', hint: '绿色或蓝色的「去缴费 / 确认支付」按钮' },
  { match: /挂号|预约/, intent: '进入挂号', hint: '写着「挂号」或「预约」的入口' },
  { match: /完成|知道了|好的/, intent: '完成当前操作', hint: '页面下方或中间的确认按钮' },
];

function localSemanticStep(step: RawStep): SemanticStep {
  const text = `${step.message} ${step.zoneLabel ?? ''}`;
  const rule = SEMANTIC_RULES.find((item) => item.match.test(text));
  const label = step.zoneLabel?.trim() || null;
  return {
    intent: rule?.intent ?? (label ? `点击「${label}」` : '点红框标出的位置'),
    targetHint: rule?.hint ?? (label ? `名称里带「${label}」的按钮` : '红框标注的位置'),
    instruction: toPlainInstruction(step.message, label),
  };
}

/** 把子女随手写的提示语收拾成一句完整的大白话 */
function toPlainInstruction(message: string, label: string | null): string {
  const text = message.trim().replace(/[，,。.!！?？\s]+$/u, '');
  if (!text) return label ? `点「${label}」这个按钮。` : '点这个闪红框的地方。';
  return `${text}。`;
}

/* ───────────── 二、AI 辅助应用：按语义在当前界面重新定位目标 ───────────── */

export interface LocateRequest {
  sceneId: SceneId;
  scene: SceneState;
  /** 当前画面上的可交互元素（内置场景）；上传截图时为空 */
  zones: Zone[];
  /** 上传截图的 data URL；内置场景为 null */
  image: string | null;
  step: {
    intent: string;
    targetHint: string;
    instruction: string;
    message: string;
    zoneId: string | null;
    rect: PercentRect | null;
  };
}

export interface LocateResult {
  /** 目标元素 id：内置场景优先按它吸附到真实元素 */
  zoneId: string | null;
  /** 截图场景或找不到元素时的兜底矩形 */
  rect: PercentRect | null;
  source: 'api' | 'local';
}

const LOCATE_PROMPT = `你是「指路灯」的界面定位助手。老人要按指南完成一步操作，请根据操作意图和目标特征，在当前界面里找出该点哪个元素。
只输出一个 JSON 对象，不要输出任何多余文字：
{
  "zoneId": "目标元素的 id（页面给了元素列表时填，没有就填 null）",
  "rect": {"x":0,"y":0,"w":0,"h":0} 或 null
}
坐标是相对屏幕的百分比（0–100），x/y 为左上角；只有截图场景才需要给 rect。
软件可能改版：按钮换了位置、改了名字，以当前界面里语义最匹配的元素为准，不要依赖旧位置。`;

export async function locateGuideStep(request: LocateRequest): Promise<LocateResult> {
  const config = loadAiConfig();
  if (isApiConfigured(config)) {
    try {
      const raw = await callChatJson(config, buildLocateMessages(request));
      const parsed = parseLocate(raw);
      if (parsed) return { ...parsed, source: 'api' };
    } catch {
      // 任何失败都降级到本地语义匹配
    }
  }
  return localLocate(request);
}

function buildLocateMessages(request: LocateRequest): ChatMessage[] {
  const text = [
    request.image ? '这是一张老人手机上的真实截图，请直接看图定位。' : `当前页面：${sceneTitle(request.sceneId)}（演示界面）。`,
    request.zones.length > 0 ? `当前界面上可点击的元素（id｜名称）：\n${describeZones(request.zones)}` : '',
    `操作意图：${request.step.intent}`,
    `目标特征：${request.step.targetHint}`,
    `给老人的提示：${request.step.instruction || request.step.message}`,
  ]
    .filter(Boolean)
    .join('\n');
  if (!request.image) {
    return [
      { role: 'system', content: LOCATE_PROMPT },
      { role: 'user', content: text },
    ];
  }
  return [
    { role: 'system', content: LOCATE_PROMPT },
    { role: 'user', content: [{ type: 'text', text }, { type: 'image_url', image_url: { url: request.image } }] },
  ];
}

function parseLocate(raw: unknown): { zoneId: string | null; rect: PercentRect | null } | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { zoneId, rect } = raw as Record<string, unknown>;
  const id = typeof zoneId === 'string' && zoneId.trim() ? zoneId.trim() : null;
  const percentRect = toRect(rect);
  return id || percentRect ? { zoneId: id, rect: percentRect } : null;
}

/** 语义匹配规则：意图里出现这些词，就去找名称里带对应字样的元素 */
const LOCATE_RULES: { intent: RegExp; zone: RegExp; weight: number }[] = [
  { intent: /关闭|关掉|叉号|跳过|弹窗|广告/, zone: /关闭|叉|跳过|close|skip/i, weight: 4 },
  { intent: /返回|退回|上一页|退出来/, zone: /返回|back|exit/i, weight: 4 },
  { intent: /验证码/, zone: /验证码|sms/i, weight: 4 },
  { intent: /确认支付|支付|付款/, zone: /确认支付|支付|付款|pay/i, weight: 3 },
  { intent: /缴费/, zone: /缴费|pay/i, weight: 4 },
  { intent: /挂号|预约/, zone: /挂号|预约/, weight: 3 },
  { intent: /完成|确认|知道了/, zone: /完成|确认|好的|done/i, weight: 2 },
];

async function localLocate(request: LocateRequest): Promise<LocateResult> {
  await delay(LOCATE_DELAY);
  const zone = matchZone(request);
  if (zone) return { zoneId: zone.id, rect: null, source: 'local' };
  // 找不到语义匹配的元素：退回录制时的元素 id，再退回录制时的坐标
  const recorded = request.step.zoneId ? request.zones.find((item) => item.id === request.step.zoneId) : null;
  if (recorded) return { zoneId: recorded.id, rect: null, source: 'local' };
  return { zoneId: null, rect: request.step.rect, source: 'local' };
}

function matchZone(request: LocateRequest): Zone | null {
  const text = `${request.step.intent} ${request.step.targetHint} ${request.step.instruction} ${request.step.message}`;
  let best: { zone: Zone; score: number } | null = null;
  for (const zone of request.zones) {
    const target = `${zone.label} ${zone.id}`;
    let ruleScore = 0;
    for (const rule of LOCATE_RULES) {
      if (rule.intent.test(text) && rule.zone.test(target)) ruleScore += rule.weight;
    }
    // 提示语或目标特征里直接出现了按钮名称
    const mentioned = Boolean(zone.label) && (text.includes(zone.label) || zone.label.includes(request.step.intent));
    // 语义规则命中优先于「名字被提到」：提示语里否定提到的按钮（千万别点「立即领取」）不能盖过真正的目标
    const score = ruleScore * 10 + (mentioned ? 5 : 0);
    if (score > 0 && (!best || score > best.score)) best = { zone, score };
  }
  return best?.zone ?? null;
}

/* ───────────── 三、反诈：识别当前画面里的诱导扣费 / 诈骗元素 ───────────── */

export interface RiskRequest {
  sceneId: SceneId;
  scene: SceneState;
  zones: Zone[];
  image: string | null;
}

export interface RiskResult {
  risk: AiRisk;
  /** 可疑原因：画面里哪里不对劲 */
  reason: string;
  /** 给父母看的大白话提醒 */
  answer: string;
  /** 关闭或返回入口 */
  close: AiTarget | null;
  source: 'api' | 'local';
}

const RISK_PROMPT = `你是「指路灯」的反诈助手。请判断老人当前画面里有没有诱导扣费或诈骗元素。
只输出一个 JSON 对象，不要输出任何多余文字：
{
  "risk": "none 或 scam",
  "reason": "risk 为 scam 时，用一句话说明画面里哪里可疑",
  "answer": "risk 为 scam 时给老人的提醒，一句话，先说「先别点」，再告诉他点哪里关闭",
  "closeZoneId": "关闭或返回入口的元素 id，没有就填 null",
  "closeRect": {"x":0,"y":0,"w":0,"h":0} 或 null
}
坐标是相对屏幕的百分比（0–100），x/y 为左上角；只有截图场景才需要给 closeRect。
只要画面出现「百万保障 / 领补贴 / 中奖 / 扣费 / 输入验证码转账 / 银行卡密码」等高危特征，risk 必须为 scam，并优先指出关闭或返回入口。`;

export async function detectScreenRisk(request: RiskRequest): Promise<RiskResult> {
  const config = loadAiConfig();
  if (isApiConfigured(config)) {
    try {
      const raw = await callChatJson(config, buildRiskMessages(request));
      const parsed = parseRisk(raw);
      if (parsed) return { ...parsed, source: 'api' };
    } catch {
      // 任何失败都降级到本地判断
    }
  }
  return localRisk(request);
}

function buildRiskMessages(request: RiskRequest): ChatMessage[] {
  const text = [
    request.image ? '这是一张老人手机上的真实截图，请直接看图判断。' : `当前页面：${sceneTitle(request.sceneId)}（演示界面）。`,
    request.zones.length > 0 ? `当前界面上可点击的元素（id｜名称）：\n${describeZones(request.zones)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  if (!request.image) {
    return [
      { role: 'system', content: RISK_PROMPT },
      { role: 'user', content: text },
    ];
  }
  return [
    { role: 'system', content: RISK_PROMPT },
    { role: 'user', content: [{ type: 'text', text }, { type: 'image_url', image_url: { url: request.image } }] },
  ];
}

function parseRisk(raw: unknown): Omit<RiskResult, 'source'> | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { risk, reason, answer, closeZoneId, closeRect } = raw as Record<string, unknown>;
  if (risk !== 'scam') return { risk: 'none', reason: '', answer: '', close: null };
  if (typeof answer !== 'string' || !answer.trim()) return null;
  const closeZone = typeof closeZoneId === 'string' && closeZoneId.trim() ? closeZoneId.trim() : null;
  const rect = toRect(closeRect);
  return {
    risk: 'scam',
    reason: typeof reason === 'string' ? reason : '',
    answer: answer.trim(),
    close: closeZone ? { zoneId: closeZone } : rect ? { rect } : null,
  };
}

async function localRisk(request: RiskRequest): Promise<RiskResult> {
  const { sceneId, scene, zones } = request;
  if (sceneId === 'popup') {
    if (scene.popupStep === 'claim') {
      return scam(
        '你点进了骗人的页面！千万别填银行卡、密码和验证码，点左上角返回退出来。',
        { zoneId: 'claim-back' },
        '页面要求填写银行卡号、取款密码和短信验证码，这是典型的诈骗套路',
      );
    }
    if (scene.popupStep === 'popup') {
      // 软件改版后关闭入口可能换了位置，按当前界面上真实存在的元素给
      const closeZone = zones.find((zone) => zone.id === 'popup-skip') ?? zones.find((zone) => zone.id === 'popup-close');
      return scam(
        '先别点！这是骗人的弹窗，点角落里那个小小的关闭按钮把它关掉。',
        closeZone ? { zoneId: closeZone.id } : null,
        '弹窗写着“恭喜获得 2000 元补贴”“自动扣费 800 元/月”，是典型的诱导扣费套路',
      );
    }
  }
  if (sceneId === 'screenshot') return analyzeScreenshot(request.image);
  return { risk: 'none', reason: '', answer: '', close: null, source: 'local' };
}

function scam(answer: string, close: AiTarget | null, reason: string): RiskResult {
  return { risk: 'scam', reason, answer, close, source: 'local' };
}

/* 上传截图没有文字可读，本地模式用像素特征粗筛：画面中央出现大块红橙色按钮，多半是“中奖/领取”类诱导弹窗 */
async function analyzeScreenshot(image: string | null): Promise<RiskResult> {
  const region = image ? await scanHotRegion(image) : null;
  if (region && isPopupLike(region)) {
    return scam(
      '先别点！画面中央有红橙色的“领取/中奖”样式按钮，很像诈骗弹窗，找右上角的叉号关掉，找不到就按手机返回键。',
      { rect: { x: 84, y: 12, w: 11, h: 7 } },
      '演示模式粗筛：画面中央有大面积红橙色诱导按钮',
    );
  }
  return { risk: 'none', reason: '', answer: '', close: null, source: 'local' };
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

/* ───────────── 大模型调用与公共工具 ───────────── */

type ChatMessage = { role: 'system' | 'user'; content: unknown };

async function callChatJson(config: AiConfig, messages: ChatMessage[]): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const response = await fetch(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ model: config.model, temperature: 0.2, messages }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`AI 接口返回 ${response.status}`);
    const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('AI 接口没有返回内容');
    const start = content.indexOf('{');
    const end = content.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('AI 返回内容不是 JSON');
    return JSON.parse(content.slice(start, end + 1)) as unknown;
  } finally {
    window.clearTimeout(timer);
  }
}

function sceneTitle(sceneId: SceneId): string {
  return SCENARIOS.find((scenario) => scenario.id === sceneId)?.title ?? '手机页面';
}

function describeZones(zones: Zone[]): string {
  return zones.map((zone) => `${zone.id}｜${zone.label}`).join('\n');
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

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
