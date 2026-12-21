# 指路灯 · 项目规范（PROJECT_SPEC）

> 异地子女教父母用手机的实时悬浮指引 + AI 语义化记录与自适应回放指南
> 参赛赛道：AI 创造力大赛 · 社会公益赛道
> 当前进度：第 3 阶段（真机跨设备联机（零后端 WebRTC，1 个子女总机 ↔ 多位长辈分机）/ 亲情白名单配对 / 多长辈 NFC 贴纸 / 真机全屏适配；桌面「同屏双机演示模式」保持零改动可用）

## 1. 技术栈

| 类别 | 选型 | 说明 |
| --- | --- | --- |
| 构建 | Vite 6 | `server.host = true`，便于手机真机在同一局域网内打开「单机全屏模式」演示 |
| 框架 | React 18 + TypeScript 5（strict） | 函数组件 + Hooks |
| 样式 | Tailwind CSS 3 | 颜色与字号通过 `tailwind.config.js` 统一 |
| 图标 | lucide-react | 统一线性图标，不使用 emoji 充当图标 |
| 语音播报 | 浏览器原生 `window.speechSynthesis` | 中文（`zh-CN`）、语速 `0.9`，可随时开关 |
| 通话媒体 | 浏览器原生 `navigator.mediaDevices.getUserMedia` | 拿不到设备或被拒绝时自动降级为演示模拟画面 |
| 跨设备联机 | `peerjs` | 只用公有云 PeerServer 做信令，状态与音视频走浏览器点对点通道，零后端 |
| 配对二维码 | `qrcode` | 纯前端生成子女端扫码链接 |
| 音效 | Web Audio API 合成 | 零外部音频资源依赖 |

第 1、2、2.5、3 阶段都不引入后端、数据库、第三方状态库或 UI 组件库。单机演示时状态同步在本机内存中完成（见 §5）；真机联机时同一份状态通过 WebRTC 数据通道同步（见 §9）。AI 能力由 `src/utils/aiVision.ts` 直接调用兼容 OpenAI Chat Completions 的视觉模型接口；未配置接口时自动使用本地语义规则，零配置也能完整演示、绝不报错。

## 2. 目录与模块划分

```
src/
  main.tsx                     应用入口
  App.tsx                      仅负责组装：顶栏 + 双机/单机布局 + 整机等比缩放
  index.css                    Tailwind 指令 + 指引动效（脉冲、跳动、弹入、AI 扫描、麦音声波）+ 脱敏马赛克
  vite-env.d.ts                Vite 客户端类型（import.meta.env）
  types/index.ts               统一的状态与指引标注、AI、指南数据结构
  data/scenarios.ts            场景元数据、快捷语、指南标题建议、场景初始状态
  data/savedGuides.ts          爸妈指南：2 条内置示例（含语义字段）+ localStorage 存取 + 敏感词过滤
  store/useGuideStore.tsx      全局状态（Context + useReducer）与全部业务动作
  hooks/useSpeech.ts           语音朗读封装（中文、语速 0.9、可用性降级）
  hooks/useCallMedia.ts        通话媒体：getUserMedia 真实画面，失败/无设备时降级为演示画面
  hooks/useZoneRects.ts        测量界面元素的百分比矩形（红框吸附、隐私脱敏、回放红框用）
  hooks/useElementSize.ts      测量舞台尺寸，决定手机缩放比例
  utils/geometry.ts            百分比坐标换算、吸附、命中、箭头端点计算
  utils/sound.ts               正向鼓励音效（Web Audio 合成）
  utils/aiVision.ts            AI 语义提炼 / 语义定位 / 反诈判断：真实大模型 + 本地规则兜底 + 接口配置存取
  utils/urlParams.ts           联机 / NFC 链接参数的解析与生成、房间号与口令、长辈列表的本机持久化
  utils/peerSync.ts            PeerJS 数据通道 + 音视频通道 + 亲情口令握手校验 + 多长辈排队 + 截图压缩
  hooks/useRoomSync.ts         把联机状态桥接到 useGuideStore（差异广播、远端快照、防回声、长辈排队切换）
  components/
    TopBar.tsx                 标题栏 + 场景切换 + 上传截图 + 视图模式 + 「模拟 App 改版」开关 + 「真机联机 / NFC」+ AI 设置入口
    PairingModal.tsx           配对与配置弹窗：房间号 / 口令、子女端统一入口、长辈专属 NFC 贴纸列表、模拟碰一碰、安全说明
    FullscreenStage.tsx        真机全屏舞台：只显示链接指定的一端 + 角落的低调设置入口
    RoomSyncLayer.tsx          联机浮层：顶部状态胶囊 + NFC 唤醒提示条 + 拦截未授权访问提示
    AiSettingsDrawer.tsx       AI 视觉模型设置抽屉（只写本机 localStorage）
    PhoneFrame.tsx             手机外壳与屏幕容器（两台手机共用，含逻辑尺寸常量）
    ParentPhone.tsx            父母端手机：屏幕 + 反馈浮层 + 回放「重听 / 下一步」+ 通话圆形控制栏
    ChildPhone.tsx             子女端手机：来电提示 / 画面镜像 / 标注画板 / 小窗预览
    ParentScreen.tsx           父母端屏幕内容（首页、指南、场景 + 各类浮层），两台手机共用
    MockAppScreens.tsx         按当前场景分发到对应场景界面
    AnnotationLayer.tsx        指引浮层：脉冲红框 + 跳动箭头 + 气泡文字（带「点此朗读」）
    PrivacyShield.tsx          隐私区域脱敏蒙版 + 脱敏标签
    call/
      CallMediaProvider.tsx    通话媒体上下文（真实流 / 降级状态 / 通话计时），两台手机共用
      CallControls.tsx         微信风格圆形控制栏：开关麦、开关视频、语音播报、发文字提示、挂断
      VideoFloat.tsx           通话小窗：真实画面 / 演示画面 / 摄像头已关，可折叠成小头像
      SimulatedVideo.tsx       演示模拟画面：人像剪影 + 通话计时 + 麦音声波
      TextTipBubble.tsx        父母端顶部大字文字气泡 + 手动「点此朗读」
    child/
      ChildStandby.tsx         子女端待机页与来电提示
      AnnotationToolbar.tsx    子女端工具栏（通话控制 + 标注工具 + 可收起文字提示 + 存为爸妈指南）
      QuickPhraseList.tsx      快捷语（横向胶囊）
      SaveGuidePanel.tsx       保存指南面板（改标题、预览步骤、AI 提炼中状态）
      ChildAlertCard.tsx       「爸妈遇到疑似诈骗弹窗」紧急提醒卡片
    parent/
      HomeScreen.tsx           父母端首页两个超大按钮
      GuidebookScreen.tsx      已学指南列表（内置示例 + 子女刚录的）
      CallingOverlay.tsx       呼叫中浮层
      FraudShield.tsx          反诈红灯拦截浮层 + 关闭指引红框
      PlaybackOverlay.tsx      指南回放进度条 + 朗读开关 + AI 定位提示 + 「学会啦，真棒！」鼓励卡
    scenes/
      shared.tsx               场景公共部件：标题栏、干扰项详情页、成功页
      HospitalScene.tsx        场景 A：医院挂号缴费页
      PopupScene.tsx           场景 B：疑似诱导弹窗页（含「模拟 App 改版」开关与换位后的关闭入口）
      PaymentScene.tsx         场景 C：密码与验证码敏感输入页
      ScreenshotScene.tsx      上传真实截图场景
```

职责边界：
- `App.tsx` 不含业务逻辑，只读取 `viewMode` 决定渲染哪几台手机。
- 所有跨手机的状态变更只允许通过 `useGuideStore` 暴露的 action 完成，组件之间不互相直接传参。
- 场景界面只读取 `scene` 状态并通过 `update(patch)` 上报变更，不感知指引逻辑；`redesigned` / `onToggleRedesigned` 是唯一的演示开关入参。
- 父母端手机与子女端镜像渲染的是同一个 `ParentScreen`、读取同一份状态，因此任何一端的操作都会立刻反映到另一端。
- AI 请求只由 `useGuideStore` 的 `saveGuide` / `locatePlaybackStep` / `guardScreen` 发起，组件不直接调用 `aiVision`；接口配置只由 `AiSettingsDrawer` 与 `.env.local` 提供。
- 通话媒体只由 `useCallMedia` 申请一次，`CallMediaProvider` 把结果分发给两台手机；真机联机时再由它把本机流交给 `useRoomSync`、把对方流分发给小窗。
- 联机逻辑只允许出现在 `utils/urlParams.ts`、`utils/peerSync.ts`、`hooks/useRoomSync.ts` 与 `components/PairingModal.tsx`；`App.tsx` 与 `useGuideStore.tsx` 只保留组装与一个通用的 `applyRemote` 入口。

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
- 正文字号不小于 `18px`，标题 `22px–34px`，首页两个主按钮文字 `28px` 以上；辅助说明可到 `15px–17px`。
- 触控热区不小于 `48px × 48px`，主按钮高度 `88px` 以上，圆角 `rounded-3xl`。场景 B 的关闭入口故意做小，用来还原真实困境。
- 文字对比度不低于 4.5:1；主按钮使用白字 + 实色底。
- 动效以「看得见但不吓人」为原则：红框脉冲 1.1s 循环，箭头跳动 0.8s 循环。
- 所有关键提示同时提供文字 + 图形，不单靠颜色传达信息；文字提示一律配「点此朗读」。

### 3.3 子女端规范
- 清晰工具风格：中性灰底、11–13px 文字、紧凑操作区。
- 工具栏自上而下：微信风格圆形通话控制（麦克风 / 视频 / 语音播报 / 发文字提示 / 挂断）、标注工具（点高亮、画框箭头、撤销、清空、保护盾徽章）、默认收起的文字提示面板（输入框 + 快捷语）、「存为爸妈指南」。
- 父母端已脱敏的区域在子女端显示为马赛克，且不可被标注。

### 3.4 布局尺寸（逻辑像素）
- 两台手机等高：`368 × 796`（含 `14px` 边框），外加 `36px` 标签；外层整体等比缩放适配窗口。
- 父母端：屏幕 `340 × 690`，下方 `78px` 放回放「重听 / 下一步」或通话圆形控制栏。
- 子女端：镜像区 `340 × 428`（父母屏幕 `340 × 690` 缩放 `0.62`），下方 `262px` 为工具栏；镜像两侧的深色留白放小窗预览与通话状态。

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
  source?: 'child' | 'guide';      // 子女手动 / 指南回放
  badge?: string;                  // 气泡角标，例如「AI 已定位」
}

interface Zone extends PercentRect { id: string; label: string }   // 从界面元素测量得到

interface SceneState { hospitalStep; popupStep; infoPage; payStage; password; code; smsCode; smsHidden; countdown; payError }
```

### 4.1 AI 与指南数据结构

```ts
type AiRisk = 'none' | 'scam';

/** AI 指出的一个位置：内置场景优先按 zoneId 吸附到真实元素，截图场景直接给百分比矩形 */
interface AiTarget { zoneId?: string; rect?: PercentRect }

interface FraudAlert {         // 反诈红灯拦截浮层
  id: string; sceneId: SceneId; popupStep: PopupStep;
  reason: string; answer: string; close: AiTarget | null;
  closeHint: string;          // 关闭红框上的文字
  notified: boolean;          // 是否已「一键通知孩子核实」
  createdAt: number;
}

interface ChildAlert { id: string; kind: 'scam'; title: string; detail: string; createdAt: number }

/** 指南中的一步：语义描述 + 画面快照 + 兜底坐标 */
interface GuideStep {
  id: string;
  sceneId: SceneId;
  scene: SceneState;          // 这一步出现时的画面快照，回放时自动还原
  kind: AnnotationTool;
  message: string;            // 子女录制时的原始提示语，只作兜底
  intent: string;             // AI 提炼的操作意图，如「关闭广告弹窗」
  targetHint: string;         // AI 提炼的目标特征，如「角落带叉号或『跳过』字样的关闭按钮」
  instruction: string;        // AI 改写给父母看的大白话，回放时显示并朗读
  rect: PercentRect | null;   // 录制时的红框：仅作兜底参考
  tail: Point | null;
  zoneId: string | null;      // 录制时吸附到的元素 id：仅作兜底参考
  zoneLabel: string | null;
  annotationId: string | null;
}

interface SavedGuide { id: string; title: string; origin: 'preset' | 'recorded'; steps: GuideStep[]; createdAt: number }

interface Playback {
  guideId: string;
  stepIndex: number;
  locating: boolean;          // AI 正在当前界面上定位这一步的目标
  targetZoneId: string | null;// AI 定位到的元素 id：坐标变化时红框实时跟随它
  finished: boolean;
}
```

## 5. 状态模型（`useGuideStore`）

核心状态：
- `viewMode` 双机 / 仅父母端 / 仅子女端
- `sceneId` 当前场景（A / B / C / 截图场景）
- `parentScreen` 父母端当前屏幕（首页 / 场景 / 指南）
- `callState`：`idle` → `ringing`（子女端来电提示）→ `connected`
- `annotations[]`：子女下发的标注列表（指南回放的红框也复用这一份）
- `tip`：没有红框时的纯文字提示（子女只发了文字提示），由 `TextTipBubble` 以大字气泡显示
- `feedback`：父母点击后的反馈（`correct` 正向鼓励 / `wrong` 温和提醒）
- `lastSpoken` + `speechTick` + `speechForce`：最近一次朗读内容、朗读触发计数、是否手动触发（手动朗读不受自动播报开关限制）
- `speechOn`：自动语音播报开关（接通且开麦时默认关闭；闭麦或独自回放指南时开启）
- `micOn` / `videoOn` / `callStartedAt`：通话麦克风、摄像头开关与接通时间戳（通话计时用）
- `toast`：轻提示（如「已闭麦，发送文字提示将自动朗读」）
- `scene`：三个场景的界面状态
- `screenshotUrl`：上传的真实截图
- `fraud`：反诈红灯拦截浮层（命中高危特征时非空）
- `childAlerts[]`：子女端紧急提醒卡片
- `recorded[]`：本次协助自动记录下来的指路步骤
- `summarizing`：AI 正在把录制步骤提炼成语义步骤
- `guides[]`：爸妈指南（子女录制的存 localStorage + 2 条内置示例）
- `playback`：父母端正在回放的指南、当前步、AI 定位状态
- `popupRedesigned`：演示开关「模拟 App 改版」

关键动作：`setCallState` → `addAnnotation` / `sendVoiceMessage` / `removeAnnotation` / `clearAnnotations` → `readAloud`（手动朗读）→ `reportTap`（命中红框则清除该标注并给出鼓励）。

第 2.5 阶段动作：
- 指南录制：`saveGuide(title)`（异步：AI 提炼语义 → `guides` 并写入 localStorage）
- 指南回放：`startPlayback(guideId)` → `locatePlaybackStep(zones)`（AI 按语义在当前界面定位 + 反诈判断）→ `syncPlaybackBox(rect)`（布局变化后红框实时跟随）→ `advancePlayback` / `exitPlayback`
- 反诈：`guardScreen(zones)`（实时协助中每下发一步就识别一次）、`dismissFraud`、`notifyChild`、`dismissChildAlert`
- 通话：`toggleMic`（闭麦时自动开启语音播报并给出轻提示）、`toggleVideo`、`setSpeechOn`
- 演示：`setPopupRedesigned`
- `addAnnotation` 带 `sensitive` 标记：落在已脱敏画面上或提示语含敏感词的步骤不进入 `recorded`

## 6. 交互流程（第 1 阶段验收点）

1. 父母端首页两个超大按钮；点击「喊孩子指路」→ 子女端来电提示 → 点击接通 → 子女端实时看到父母端画面。
2. 子女端选择「点一点高亮红框」或「画框/指向箭头」，在画面上点击或拖拽 → 父母端同一相对位置出现脉冲红框 + 跳动箭头 + 气泡文字，并语音朗读（受语音播报开关控制，气泡旁始终有「点此朗读」）。
3. 场景 A / B / C 可点击切换；父母点中红框区域 → 「点对了！」鼓励（视觉 + 音效）并自动清除指引。
4. 场景 C 自动对子女端密码、验证码、密码键盘和短信横幅做高斯模糊 + 马赛克，并弹出隐私保护盾徽章。

标注规则：
- **红框吸附**：点击落在带 `data-zone` 的可交互元素附近（容差 3%）时，红框吸附到该元素真实边界；多个区域重叠时取面积最小的。场景 B 的小叉号因此能被精确框住。
- **画框工具**：拖拽矩形即红框；拖动距离小于 3% 时按点击处理。
- **脱敏拦截**：标注与任一隐私区域相交时拒绝，并提示「隐私区域已脱敏，无法标注」。
- **命中判定**：父母点击落在红框内（容差 2.5%，照顾手指粗细）即算点对。
- **快捷语**：已有标注时更新最新一条的提示语并重新朗读；没有标注时填入输入框，等子女点目标后一起下发。

## 7. 第 2.5 阶段功能与验收点

### 7.1 AI 语义指南录制（不再有独立的「拍屏问 AI」）

- 父母端首页只保留两个超大按钮：「喊孩子指路」「已学指南」；场景页不再有独立的拍屏问 AI 入口与问答弹窗。
- 子女远程指路结束后点「存为爸妈指南」→ `summarizeGuideSteps(...)` 把子女画的红框和提示语提炼成结构化语义步骤：`intent`（操作意图）、`targetHint`（目标特征描述）、`instruction`（给父母的大白话），原有坐标与元素 id 只作兜底参考。
- 双模式：配置了兼容 OpenAI 的接口就调真实大模型；未配置、超时或失败时平滑降级到本地语义规则（关键词意图表 + 提示语整理），零配置打开绝不报错。

### 7.2 AI 自适应回放（不怕软件改版）

- 父母打开任意指南回放时，`locateGuideStep(...)` 结合该步的 `intent` / `targetHint` 分析当前画面（内置场景传当前实时 `zones` 列表，上传的真实截图传图片），动态定位目标按钮的真实位置，再高亮闪烁红框；找不到语义匹配时依次退回录制时的元素 id、录制时的坐标。
- 回放过程中顶部显示「AI 正在当前界面寻找「…」…」的轻量微动效，定位完成后才亮红框并朗读。
- **红框实时跟随**：红框不再「显示一次就锁死」。`useZoneRects` 每次渲染重新测量，弹窗挪位、浏览器窗口缩放导致 `zones` 坐标变化时，`syncPlaybackBox` 立刻把红框重新对齐到真实元素；原来的目标元素消失（软件改版）时自动让 AI 重新定位。
- **演示开关「模拟 App 改版（关闭按钮换位）」**：顶部演示栏与场景 B 弹窗页各有一个醒目开关。开启后广告弹窗的关闭入口从右上角小叉号变成左下角灰色「跳过广告」小字（弹窗排版同步微调）。此时重新打开「如何安全关闭广告弹窗」指南，AI 先显示寻找动效，随后把红框精准定位到左下角的新按钮。

### 7.3 反诈红灯提醒（融入实时协助与指南回放）

- 实时协助中子女每下发一步、指南回放每进入一步，都会调用 `detectScreenRisk(...)` 识别当前页面是否含诱导扣费 / 诈骗元素。
- 命中时盖上高对比度反诈红灯浮层（「先别点！疑似诱导扣费 / 诈骗弹窗」+ 可疑原因 + 关闭指引红框 + 「一键通知孩子核实」），并按当前画面上真实存在的关闭入口给红框（右上角叉号或左下角「跳过广告」）。
- 遮罩不拦截点击：父母照着红框关掉弹窗后浮层自动解除；点「一键通知孩子核实」后子女端立刻弹出紧急提醒卡片。

### 7.4 微信式可选视频通话 + 开关麦 + 可选文字提示 + 可选语音播报

全部做成可选项、互不替代：接通后像微信视频一样自然交流，不再强制打字才能指路。

- **通话控制栏**（微信风格圆形按钮）：
  - 麦克风开 / 关：默认开启；不方便说话时一键闭麦静音。
  - 视频开 / 关：随时在「视频通话小窗」与「纯语音 / 静音指路」之间切换。
  - 语音播报开 / 关：控制 `speechSynthesis` 是否自动朗读文字与标注提示。
    - 实时通话接通且开麦时自动播报默认**关闭**，避免机械音干扰亲子说话；
    - 一键**闭麦**时自动把语音播报切为**开启**，并轻提示「已闭麦，发送文字提示将自动朗读」；用户随时可手动开关；
    - 自动播报关闭时，父母端文字气泡与指引气泡旁依然保留手动「点此朗读」；
    - 父母独自看「已学指南」回放时语音播报默认**开启**，顶部进度条提供「静音 / 开启朗读」切换。
  - 发文字提示（仅子女端）：默认收起保持界面清爽，点击后展开输入框与快捷语；发送后在父母端屏幕顶部以大字气泡显示，并按语音播报开关决定是否自动朗读。
  - 挂断。
- **悬浮小窗与零报错降级**：
  - 视频开启时，父母端屏幕右上角以半透明圆角小浮窗展示子女画面，可一键折叠成小头像避免遮挡按钮；子女端顶部也显示小窗预览与对方通话状态。
  - `src/hooks/useCallMedia.ts` 封装媒体申请：开启视频或麦克风时尝试 `getUserMedia` 拿真实本地画面；用户拒绝权限或电脑没有摄像头 / 麦克风时**绝不报错白屏**，自动无缝降级为「演示模拟视频画面」（人像剪影 + 实时通话计时 + 麦音声波动画）。
  - 麦克风静音、摄像头关闭、语音播报开关都有清晰真实的 UI 状态反馈（按钮配色、图标、浮窗角标）。

## 8. AI 配置与环境变量

| 变量 | 作用 | 示例 |
| --- | --- | --- |
| `VITE_AI_BASE_URL` | 兼容 OpenAI 的接口地址（不含 `/chat/completions`） | `https://api.openai.com/v1` |
| `VITE_AI_API_KEY` | 接口密钥 | `sk-...` |
| `VITE_AI_MODEL` | 视觉模型名称 | `gpt-4o-mini` |

- 在项目根目录新建 `.env.local`（已被 `.gitignore` 忽略）填写后重启开发服务器即可生效。
- 也可以点顶部栏右侧不显眼的齿轮图标，在「AI 视觉模型设置」抽屉里临时填写；抽屉里的值只写入本机 `localStorage`（键 `zhilu-ai-config`），优先级高于环境变量，「清除本机配置」即退回环境变量。
- 三项都为空时为演示模式；抽屉底部会显示当前是「演示模式」还是「已接入某模型」。
- 三个 AI 入口共用同一份配置：`summarizeGuideSteps`（语义提炼）、`locateGuideStep`（语义定位）、`detectScreenRisk`（反诈判断）。

## 9. 第 3 阶段：真机双机联机（零后端 WebRTC）+ 亲情白名单 + NFC 一碰直呼

桌面端默认的「同屏双机演示模式」完全不变：不带参数打开时仍是两台仿真手机 + 顶栏。
本阶段只在其之上增加「带参数打开的真机模式」。

### 9.1 URL 参数

| 链接 | 作用 |
| --- | --- |
| `?mode=parent&room=HOME01&pin=2580&nfc=1&elder=大姨` | 长辈端专属链接，可写入该长辈的 NFC 贴纸：进入后先播放约 1.2 秒的温暖脉冲提示条「已通过 NFC 贴纸唤醒指路灯，正在呼叫孩子…」，随后自动 `callState = 'ringing'` 并连接对应房间；`elder` 决定这台设备的身份称呼 |
| `?mode=child&room=HOME01&pin=2580` | 子女端统一接听入口：一个链接接听全家所有长辈的求助 |
| 不带参数 | 桌面「同屏双机演示模式」，行为与第 2.5 阶段一致 |

`room` 为 4–12 位字母数字（自动生成时 6 位），`pin` 为 4 位数字，`elder` 最多 8 个字（缺省为「妈妈」）；参数缺失或不合法时按桌面模式打开。
房间号与口令由 `utils/urlParams.ts` 生成并记在本机 `localStorage`（键 `zhilu-link-config-v1`），长辈列表记在键 `zhilu-elders-v1`（预置妈妈 / 爸爸 / 爷爷 / 奶奶 / 外公 / 外婆，可自定义增删）。

### 9.2 联机协议（`utils/peerSync.ts`）

拓扑是「1 个子女总机 ↔ 多位长辈分机」。

- **角色与防冲突**：子女端注册固定总机 ID `lumiguide-${room}-child`（组件卸载时 `peer.destroy()`；开发期 StrictMode 偶发 `unavailable-id` 时延迟 600ms 重试一次，仍被占用则提示「家庭总机已被另一台子女端占用」）；每台长辈端用 `lumiguide-${room}-elder-${随机后缀}` 主动连接总机。**长辈端先于子女端打开也无所谓**：连不上时每 2.5 秒持续静默重试（连接 5 秒没打开同样按失败重试，永不放弃），顶部显示「等待孩子上线接听…」，直到子女端上线并握手成功。
- **亲情强白名单**：连接建立后长辈端发送 `{ type: 'HELLO', pin, elderName }`，子女端核对口令。校验通过才回 `WELCOME`、把 `activeElderName` 更新为发来呼叫的 `elderName` 并允许远程指引；不匹配则回 `AUTH_FAIL` 并立即断开，界面弹出「已拦截未授权访问：亲情口令不匹配」。未通过校验的设备不会收到任何状态，也不会接通音视频。
- **握手瞬间强制快照**：收到 `WELCOME` 的瞬间，长辈端立即发一条 `SYNC_SNAPSHOT`（完整状态，含 `activeElderName`）；子女端收到后立刻应用并弹出来电卡片与提示音。**防反向覆盖**：子女端在收到这条快照之前不广播本机状态，绝不会用本地初始的 `callState: 'idle'` 覆盖掉长辈端的 `ringing`。
- **多长辈排队与切换**：子女端同时接受多台长辈接入，但只有当前通话的那台驱动状态；其他长辈排队，子女端顶部给出柔和提示条（如「外婆也打来了，正在排队」+「先接外婆」）。切换时子女端向对方发 `{ type: 'PULL' }`，由对方把当前画面状态整份推过来，避免状态错乱；当前长辈断开时自动切到队首。
- **状态同步**：通过 DataConnection 同步 `parentScreen`、`sceneId`、`scene`、`callState`、`callStartedAt`、`annotations`、`tip`、`feedback`、`speechOn`、`lastSpoken` / `speechForce`、`childAlerts`、`recorded`、`guides`、`screenshotUrl`、`playback`、`fraud`、`popupRedesigned`。麦克风、摄像头、视图模式、朗读计数、当前长辈称呼各管各的，不进快照。
- **防回声**：`useRoomSync` 维护「两端已一致的快照」，本机只广播与它的差异字段；收到远端状态时先记下合并结果再 `applyRemote`（来源标记为远端），因此绝不会反向广播回去。子女端作为镜像不反向广播长辈屏幕字段（`scene` / `parentScreen` / `sceneId` / `feedback` / `playback` / `popupRedesigned`），避免倒计时等状态来回打架。
- **截图压缩**：上传的真实截图在同步前用 `<canvas>` 压到最大宽 `640px`、JPEG 质量 `0.7`，仍超过 80KB 时继续降质量；所有消息分片发送，避免数据通道 `message-too-big` 断连。
- **真实音视频**：通话接通且开启视频或麦克风时，用 `peer.call` 与当前通话的那台设备互传真实流并渲染到对方的 `VideoFloat` 小窗；权限被拒或媒体通道失败时自动降级为已有的演示模拟画面，红框指引与文字/语音提示不受影响。
- **连接状态胶囊**：顶部显示「已安全连接至亲属设备」「等待长辈碰一碰上线…」「等待子女端上线…」「重连中…」等。

### 9.3 配对与配置弹窗（`components/PairingModal.tsx`）

顶部栏「真机联机 / NFC」按钮打开（弹窗与 AI 设置弹窗都用 `createPortal` 渲染到 `document.body`，居中显示、内部滚动、点遮罩或右上角关闭）：

- 1 个家庭房间号 + 1 个 4 位亲情口令（自动生成或自定义）；
- 子女端统一接听入口：二维码 + 一键复制；
- **长辈专属 NFC 贴纸列表**：预置 6 位常用亲属，可增删任意称呼；选中某位长辈即生成其专属链接（含 `nfc=1&elder=称呼`）、专属二维码、「模拟 [称呼] 碰一碰」演示按钮（关闭弹窗并以该长辈身份触发唤醒呼叫）与 3 步 NFC 写入说明；
- 亲情白名单安全说明。

### 9.4 来电身份与全界面动态称呼

`useGuideStore` 的 `activeElderName`（默认「妈妈」，URL 带 `elder` 时自动读取，子女端在握手时更新）驱动全界面称呼：左侧手机标签「长辈端 · {称呼}的手机」、子女端来电提醒「{称呼} 正在呼叫你指路」（带头像徽章）、子女端视频浮窗名称、长辈端反诈一键通知的「{称呼}遇到疑似诈骗弹窗」以及子女端快捷语称呼。

### 9.5 真机全屏自适应

URL 指定了 `mode=parent` / `mode=child`，或在真实手机浏览器（视口宽度 `< 768px`）打开时，隐藏仿真手机外壳与桌面顶栏，并且**不按屏幕宽度无限放大手机界面**：

- 宽屏（`>= 768px`）打开单机链接：在 `#FFFBF5` 背景里水平居中渲染一个标准手机尺寸容器（`max-w-[420px] w-full`、`h-[100dvh] max-h-[860px]`、圆角 + 阴影），字体、图标、按钮比例正常；
- 真机（`< 768px`）：无边框铺满 `w-full h-[100dvh]`，内部 `flex flex-col`：顶部状态胶囊 + 中间 `flex-1 min-h-0 overflow-y-auto` 可滚动内容区 + 底部固定控制栏，按钮和来电卡片不会被裁在屏幕外；
- 内部确需等比缩放的只有子女端镜像，倍率同时受宽高约束并封顶：`Math.min(宽比例, 高比例, 1.15)`；
- 屏幕左上角保留一个极低调的设置入口：查看连接状态、打开「真机联机 / NFC」配置、切换父母端 / 子女端、切回桌面演示模式。

## 10. 后续阶段（不在当前范围）
- 语音指令转标注、指南云端同步与分享、诈骗号码库联动
- 自建 PeerServer / TURN 中继，提升弱网与跨运营商的连通率

## 11. 代码规范
- 组件单一职责，`App.tsx` 不写业务逻辑；不使用 `any`。
- 注释只在逻辑不自明处书写，不为未变更代码补注释。
- 不创建多余抽象：一次性操作不封装工具函数；新增视频浮窗等组件放入 `src/components/call/`，控制单文件体积。
