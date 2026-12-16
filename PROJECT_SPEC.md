# 指路灯 · 项目规范（PROJECT_SPEC）

> 异地子女教父母用手机的实时悬浮指引与 AI 助手
> 参赛赛道：AI 创造力大赛 · 社会公益赛道
> 当前进度：第 2 阶段（AI 异步识图 + 反诈红灯拦截 + 爸妈回放指南；纯前端，无后端）

## 1. 技术栈

| 类别 | 选型 | 说明 |
| --- | --- | --- |
| 构建 | Vite 6 | `server.host = true`，便于手机真机在同一局域网内打开「单机全屏模式」演示 |
| 框架 | React 18 + TypeScript 5（strict） | 函数组件 + Hooks |
| 样式 | Tailwind CSS 3 | 颜色与字号通过 `tailwind.config.js` 统一 |
| 图标 | lucide-react | 统一线性图标，不使用 emoji 充当图标 |
| 语音 | 浏览器原生 `window.speechSynthesis` | 中文（`zh-CN`）、语速 `0.9` |
| 音效 | Web Audio API 合成 | 零外部音频资源依赖 |

第 1、2 阶段都不引入后端、数据库、第三方状态库或 UI 组件库。状态同步在本机内存中完成（见 §5），后续阶段可将同一份状态迁移到 WebRTC / WebSocket 通道。AI 能力由 `src/utils/aiVision.ts` 直接调用兼容 OpenAI Chat Completions 的视觉模型接口；未配置接口时自动使用本地预设分析，零配置也能完整演示。

## 2. 目录与模块划分

```
src/
  main.tsx                     应用入口
  App.tsx                      仅负责组装：顶栏 + 双机/单机布局 + 整机等比缩放
  index.css                    Tailwind 指令 + 指引动效（脉冲、跳动、弹入、AI 扫描）+ 脱敏马赛克
  vite-env.d.ts                Vite 客户端类型（import.meta.env）
  types/index.ts               统一的状态与指引标注、AI、指南数据结构
  data/scenarios.ts            场景元数据、快捷语、AI 快捷问题、指南标题建议、场景初始状态
  data/savedGuides.ts          爸妈指南：2 条内置示例 + localStorage 存取 + 敏感词过滤
  store/useGuideStore.tsx      全局状态（Context + useReducer）与全部业务动作
  hooks/useSpeech.ts           语音朗读封装（中文、语速 0.9、可用性降级）
  hooks/useZoneRects.ts        测量界面元素的百分比矩形（红框吸附、隐私脱敏、回放红框用）
  hooks/useElementSize.ts      测量舞台尺寸，决定手机缩放比例
  utils/geometry.ts            百分比坐标换算、吸附、命中、箭头端点计算
  utils/sound.ts               正向鼓励音效（Web Audio 合成）
  utils/aiVision.ts            AI 识图与反诈判断：真实大模型接口 + 本地演示兜底 + 接口配置存取
  components/
    TopBar.tsx                 标题栏 + 场景切换 + 上传截图 + 视图模式 + AI 设置入口
    AiSettingsDrawer.tsx       AI 视觉模型设置抽屉（只写本机 localStorage）
    PhoneFrame.tsx             手机外壳与屏幕容器（两台手机共用，含逻辑尺寸常量）
    ParentPhone.tsx            父母端手机：屏幕 + 反馈浮层 + 「重听一遍 / 下一步」
    ChildPhone.tsx             子女端手机：来电提示 / 画面镜像 / 标注画板 / 隐私提示
    ParentScreen.tsx           父母端屏幕内容（首页、指南、场景 + 各类浮层），两台手机共用
    MockAppScreens.tsx         按当前场景分发到对应场景界面
    AnnotationLayer.tsx        指引浮层：脉冲红框 + 跳动箭头 + 气泡文字
    PrivacyShield.tsx          隐私区域脱敏蒙版 + 脱敏标签
    child/
      ChildStandby.tsx         子女端待机页与来电提示
      AnnotationToolbar.tsx    子女端标注工具栏（工具、提示语、快捷语、存为爸妈指南）
      QuickPhraseList.tsx      快捷语列表
      SaveGuidePanel.tsx       保存指南面板（改标题、预览步骤）
      ChildAlertCard.tsx       「爸妈遇到疑似诈骗弹窗」紧急提醒卡片
    parent/
      HomeScreen.tsx           父母端首页三个超大按钮
      GuidebookScreen.tsx      已学指南列表（内置示例 + 子女刚录的）
      CallingOverlay.tsx       呼叫中浮层
      AskAiButton.tsx          场景页悬浮工具栏里的「问问 AI 助手」
      AiAssistantSheet.tsx     拍屏问 AI 面板（快捷问题 + 自定义提问 + 扫描动效）
      AiAnswerBanner.tsx       AI 没有指出具体位置时的解答横幅
      FraudShield.tsx          反诈红灯拦截浮层 + 关闭指引红框
      PlaybackOverlay.tsx      指南回放进度条 + 「学会啦，真棒！」鼓励卡
    scenes/
      shared.tsx               场景公共部件：标题栏、干扰项详情页、成功页
      HospitalScene.tsx        场景 A：医院挂号缴费页
      PopupScene.tsx           场景 B：疑似诱导弹窗页
      PaymentScene.tsx         场景 C：密码与验证码敏感输入页
      ScreenshotScene.tsx      上传真实截图场景
```

职责边界：
- `App.tsx` 不含业务逻辑，只读取 `viewMode` 决定渲染哪几台手机。
- 所有跨手机的状态变更只允许通过 `useGuideStore` 暴露的 action 完成，组件之间不互相直接传参。
- 场景界面只读取 `scene` 状态并通过 `update(patch)` 上报变更，不感知指引逻辑。
- 父母端手机与子女端镜像渲染的是同一个 `ParentScreen`、读取同一份状态，因此任何一端的操作都会立刻反映到另一端。
- AI 请求只由 `useGuideStore.askAi` 发起，组件不直接调用 `aiVision`；接口配置只由 `AiSettingsDrawer` 与 `.env.local` 提供。

## 3. 设计规范

### 3.1 色彩

| 用途 | 色值 |
| --- | --- |
| 页面背景（温暖清爽浅米色） | `#FFFBF5` |
| 父母端底色（暖白） | `#FFFDF9` |
| 父母端主强调色（暖绿） | `#10B981` |
| 父母端次强调色（暖橙） | `#F97316` |
| 指引红框 / 箭头 / 气泡 | `#EF4444` |
| 子女端工具风格底色 | `#F8FAFC` / `#0F172A` |
| 隐私保护盾 | `#7C3AED` |

### 3.2 父母端适老化规范
- 正文字号不小于 `18px`，标题 `22px–34px`，首页三个主按钮文字 `28px` 以上；辅助说明可到 `15px–17px`。
- 触控热区不小于 `48px × 48px`，主按钮高度 `88px` 以上，圆角 `rounded-3xl`。场景 B 的关闭叉号故意做小，用来还原真实困境。
- 文字对比度不低于 4.5:1；主按钮使用白字 + 实色底。
- 动效以「看得见但不吓人」为原则：红框脉冲 1.1s 循环，箭头跳动 0.8s 循环。
- 所有关键提示同时提供文字 + 图形，不单靠颜色传达信息。

### 3.3 子女端规范
- 清晰工具风格：中性灰底、11–13px 文字、紧凑操作区。
- 标注工具固定在镜像下方：点高亮、画框/箭头、撤销、清空、语音提示输入、3 个快捷语、「存为爸妈指南」。
- 父母端已脱敏的区域在子女端显示为马赛克，且不可被标注。

### 3.4 布局尺寸（逻辑像素）
- 两台手机等高：`368 × 796`（含 `14px` 边框），外加 `36px` 标签；外层整体等比缩放适配窗口。
- 父母端：屏幕 `340 × 690`，下方 `78px` 放「重听一遍」与「结束」。
- 子女端：镜像区 `340 × 428`（父母屏幕 `340 × 690` 缩放 `0.62`），下方 `262px` 为标注工具栏。

### 3.5 坐标系（关键）
所有标注一律使用**相对屏幕容器的百分比坐标**（`x`、`y`、`w`、`h` 均为 0–100，`x/y` 为左上角），渲染时直接写成 CSS 百分比，SVG 箭头用 `viewBox="0 0 340 690"`。因此子女端镜像缩小到 `0.62`、真机尺寸不同时，红框位置都精确对应。

## 4. 数据结构（`types/index.ts`）

```ts
type ViewMode = 'dual' | 'parent' | 'child';
type SceneId = 'hospital' | 'popup' | 'payment' | 'screenshot';
type ParentScreen = 'home' | 'scenario' | 'guidebook';
type CallState = 'idle' | 'ringing' | 'connected';
type AnnotationTool = 'point' | 'arrow';

/** 相对屏幕容器的百分比矩形，x/y 为左上角 */
interface PercentRect { x: number; y: number; w: number; h: number }

interface Annotation extends PercentRect {
  id: string;
  kind: AnnotationTool;
  message: string;          // 气泡文字 + 朗读内容
  tail: { x: number; y: number };  // 箭头起点
  createdAt: number;
  source?: 'child' | 'ai' | 'guide';   // 子女手动 / AI 助手 / 指南回放
}

interface Zone extends PercentRect { id: string; label: string }   // 从界面元素测量得到

interface SceneState { hospitalStep; popupStep; infoPage; payStage; password; code; smsCode; smsHidden; countdown; payError }
```

### 4.1 第 2 阶段新增数据结构

```ts
/** AI 指出的一个位置：内置场景优先按 zoneId 吸附到真实元素，截图场景直接给百分比矩形 */
interface AiTarget { zoneId?: string; rect?: PercentRect }

interface AiResult {
  id: string;
  question: string;
  answer: string;            // ≤ 2 句大白话解答，也是气泡文字与朗读内容
  risk: 'none' | 'scam';     // scam 触发反诈红灯拦截
  target: AiTarget | null;   // 普通指引：建议点击的位置
  close: AiTarget | null;    // 反诈：关闭 / 返回入口
  reason: string;            // 反诈原因：画面里哪里可疑
  source: 'api' | 'demo';    // 真实大模型 / 本地预设兜底
  sceneId: SceneId;
  createdAt: number;
}

interface FraudAlert {         // 反诈红灯拦截浮层
  id: string; sceneId: SceneId; popupStep: PopupStep;
  reason: string; answer: string; close: AiTarget | null;
  closeHint: string;          // 关闭红框上的文字
  notified: boolean;          // 是否已「一键通知孩子核实」
  createdAt: number;
}

interface ChildAlert { id: string; kind: 'scam'; title: string; detail: string; createdAt: number }

interface GuideStep {          // 指南中的一步
  id: string;
  sceneId: SceneId;
  scene: SceneState;          // 这一步出现时的画面快照，回放时自动还原
  kind: AnnotationTool;
  message: string;
  rect: PercentRect | null;   // 录制时已测量的红框；预置指南只有 zoneId
  tail: Point | null;
  zoneId: string | null;
  annotationId: string | null; // 录制来源的标注 id，用于提示语更新 / 撤销时同步
}

interface SavedGuide { id: string; title: string; origin: 'preset' | 'recorded'; steps: GuideStep[]; createdAt: number }

interface Playback { guideId: string; stepIndex: number; boxShown: boolean; finished: boolean }
```

## 5. 状态模型（`useGuideStore`）

核心状态：
- `viewMode` 双机 / 仅父母端 / 仅子女端
- `sceneId` 当前场景（A / B / C / 截图场景）
- `parentScreen` 父母端当前屏幕（首页 / 场景 / 指南）
- `callState`：`idle` → `ringing`（子女端来电提示）→ `connected`
- `annotations[]`：子女下发的标注列表（AI 指引、指南回放的红框也复用这一份）
- `tip`：没有红框时的纯文字提示（子女只发了语音提示）
- `feedback`：父母点击后的反馈（`correct` 正向鼓励 / `wrong` 温和提醒）
- `lastSpoken` + `speechTick`：最近一次朗读内容与朗读触发计数，父母端据此调用语音
- `scene`：三个场景的界面状态
- `screenshotUrl`：上传的真实截图
- `aiOpen` / `aiPending` / `aiResult`：AI 面板开关、识图中、最近一次分析结果
- `fraud`：反诈红灯拦截浮层（命中高危特征时非空）
- `childAlerts[]`：子女端紧急提醒卡片
- `recorded[]`：本次协助自动记录下来的指路步骤
- `guides[]`：爸妈指南（子女录制的存 localStorage + 2 条内置示例）
- `playback`：父母端正在回放的指南与当前步

关键动作：`setCallState` → `addAnnotation` / `sendVoiceMessage` / `removeAnnotation` / `clearAnnotations` → `replaySpeech` → `reportTap`（命中红框则清除该标注并给出鼓励）。

第 2 阶段新增动作：
- AI：`openAi` / `closeAi` → `askAi(question, zones)`（内部调用 `analyzeScreen`，结果过期的请求会被丢弃）→ `aiAnswered` → `clearAi`
- 反诈：`dismissFraud`（父母点「知道了」或关掉弹窗后自动解除）、`notifyChild`（「一键通知孩子核实」）、`dismissChildAlert`
- 指南：`saveGuide(title)`（`recorded` → `guides` 并写入 localStorage）、`startPlayback(guideId)` / `showPlaybackBox(rect)` / `advancePlayback` / `exitPlayback`
- `addAnnotation` 带 `sensitive` 标记：落在已脱敏画面上或提示语含敏感词的步骤不进入 `recorded`

## 6. 交互流程（第 1 阶段验收点）

1. 父母端首页三个超大按钮；点击「喊孩子指路」→ 子女端来电提示 → 点击接通 → 子女端实时看到父母端画面。
2. 子女端选择「点一点高亮红框」或「画框/指向箭头」，在画面上点击或拖拽 → 父母端同一相对位置出现脉冲红框 + 跳动箭头 + 气泡文字，并语音朗读；父母端有「重听一遍」大按钮。
3. 场景 A / B / C 可点击切换；父母点中红框区域 → 「点对了！」鼓励（视觉 + 音效）并自动清除指引。
4. 场景 C 自动对子女端密码、验证码、密码键盘和短信横幅做高斯模糊 + 马赛克，并弹出隐私保护盾徽章。

标注规则：
- **红框吸附**：点击落在带 `data-zone` 的可交互元素附近（容差 3%）时，红框吸附到该元素真实边界；多个区域重叠时取面积最小的。场景 B 的小叉号因此能被精确框住。
- **画框工具**：拖拽矩形即红框；拖动距离小于 3% 时按点击处理。
- **脱敏拦截**：标注与任一隐私区域相交时拒绝，并提示「隐私区域已脱敏，无法标注」。
- **命中判定**：父母点击落在红框内（容差 2.5%，照顾手指粗细）即算点对。
- **快捷语**：已有标注时更新最新一条的提示语并重新朗读；没有标注时填入输入框，等子女点目标后一起下发。

## 7. 第 2 阶段功能与验收点

### 7.1 AI 异步识图 + 反诈红灯拦截

入口：父母端首页第三个大按钮「问问 AI 助手」，以及各场景页右上角悬浮工具栏里的暖色大按钮（孩子上课、开会接不了电话时使用）。

流程：
1. 面板里点 3 个适老化快捷问题（「这个弹窗能点吗？」「下一步该点哪里？」「这是不是诈骗？」）或自己打字提问。
2. AI 分析当前画面：内置场景把可点击元素的 id / 名称 / 百分比坐标一起发给模型，上传的真实截图以 data URL 形式作为图片传入。
3. **普通难题**：给出不超过 2 句的大白话解答，在目标位置标出闪烁红框 + 提示气泡（复用 `AnnotationLayer`，气泡带「AI 助手」角标），并用 `useSpeech` 大声朗读；AI 没有指出具体位置时（密码页、看不清的截图）改为屏幕横幅。
4. **反诈拦截**：识别到场景 B 的诱导弹窗或截图里有「百万保障 / 领补贴 / 中奖 / 扣费 / 输入验证码转账」等高危特征时，立刻盖上高对比度反诈红灯浮层——「先别点！疑似诱导扣费 / 诈骗弹窗」+ 可疑原因 + 关闭指引红框 + 「一键通知孩子核实」。
   - 遮罩不拦截点击：父母照着红框点右上角叉号即可关掉弹窗，弹窗关闭后浮层自动解除。
   - 父母若已点进骗人的领奖页，浮层改为「千万别填银行卡、密码和验证码」并把红框移到左上角返回。
   - 点「一键通知孩子核实」后，子女端立刻弹出「爸妈遇到疑似诈骗弹窗」紧急提醒卡片（未接通时可直接「马上接通」）。

### 7.2 真实大模型接入 + 零配置兜底

`src/utils/aiVision.ts`：
- `analyzeScreen(request)`：已配置接口时调用 `POST {baseUrl}/chat/completions`（15 秒超时），要求模型只返回 JSON（`answer` / `risk` / `zoneId` / `rect` / `closeZoneId` / `closeRect` / `reason`），坐标为屏幕百分比。
- **默认演示兜底**：未配置、超时或任何失败时，平滑降级到本地预设的场景分析（模拟约 0.8 秒识别动效后返回精确红框、白话指引或反诈拦截），保证零配置打开就能完整体验、绝不白屏报错。
- 内置场景的兜底答案直接指向真实 `data-zone` 元素，因此红框与子女标注一样精确；上传截图的兜底用像素特征粗筛画面中央的大块红橙色诱导按钮。

### 7.3 高频流程沉淀为「爸妈回放指南」

- **自动录制**：子女每发一条红框 / 箭头 + 提示语，就按顺序记进 `recorded`，同时记住当时的场景与画面状态快照。画面上存在隐私脱敏区域、或提示语含「密码 / 验证码 / 银行卡 / 身份证 / 取款」的步骤一律不录；撤销、清空、挂断会同步清理。
- **保存**：子女端工具栏底部「存为爸妈指南（已记录 N 步）」→ 改标题（按当前场景给出建议）→ 存入 `localStorage`（键 `zhilu-saved-guides-v1`）。
- **回放**：父母端「先看已学指南」内置 2 条示例（如何安全关闭广告弹窗、医院挂号去哪缴费）并实时显示子女新保存的卡片。点开后进入步进式回放：顶部显示「第 N 步 / 共 M 步」进度，自动切到对应画面、亮起该步红框并朗读；父母点中红框或点底部超大「下一步」前进，全部走完弹出「学会啦，真棒！」鼓励卡片（可「再学一遍」）。
- 预置步骤只记录元素 id，回放时由父母端画面现场测量红框位置，布局变化也不会错位。

## 8. AI 配置与环境变量

| 变量 | 作用 | 示例 |
| --- | --- | --- |
| `VITE_AI_BASE_URL` | 兼容 OpenAI 的接口地址（不含 `/chat/completions`） | `https://api.openai.com/v1` |
| `VITE_AI_API_KEY` | 接口密钥 | `sk-...` |
| `VITE_AI_MODEL` | 视觉模型名称 | `gpt-4o-mini` |

- 在项目根目录新建 `.env.local`（已被 `.gitignore` 忽略）填写后重启开发服务器即可生效。
- 也可以点顶部栏右侧不显眼的齿轮图标，在「AI 视觉模型设置」抽屉里临时填写；抽屉里的值只写入本机 `localStorage`（键 `zhilu-ai-config`），优先级高于环境变量，「清除本机配置」即退回环境变量。
- 三项都为空时为演示模式；抽屉底部会显示当前是「演示模式」还是「已接入某模型」。

## 9. 后续阶段（不在第 1、2 阶段范围）
- 跨设备真实同步（WebRTC 信令 / WebSocket 房间）
- 语音指令转标注、指南云端同步与分享、诈骗号码库联动

## 10. 代码规范
- 组件单一职责，`App.tsx` 不写业务逻辑；不使用 `any`。
- 注释只在逻辑不自明处书写，不为未变更代码补注释。
- 不创建多余抽象：一次性操作不封装工具函数。
