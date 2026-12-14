# 指路灯 · 项目规范（PROJECT_SPEC）

> 异地子女教父母用手机的实时悬浮指引与 AI 助手
> 参赛赛道：AI 创造力大赛 · 社会公益赛道
> 当前进度：第 1 阶段 MVP（纯前端状态同步，无后端）

## 1. 技术栈

| 类别 | 选型 | 说明 |
| --- | --- | --- |
| 构建 | Vite 6 | `server.host = true`，便于手机真机在同一局域网内打开「单机全屏模式」演示 |
| 框架 | React 18 + TypeScript 5（strict） | 函数组件 + Hooks |
| 样式 | Tailwind CSS 3 | 颜色与字号通过 `tailwind.config.js` 统一 |
| 图标 | lucide-react | 统一线性图标，不使用 emoji 充当图标 |
| 语音 | 浏览器原生 `window.speechSynthesis` | 中文（`zh-CN`）、语速 `0.9` |
| 音效 | Web Audio API 合成 | 零外部音频资源依赖 |

第 1 阶段不引入后端、数据库、第三方状态库或 UI 组件库。状态同步在本机内存中完成（见 §5），后续阶段可将同一份状态迁移到 WebRTC / WebSocket 通道。

## 2. 目录与模块划分

```
src/
  main.tsx                     应用入口
  App.tsx                      仅负责组装：顶栏 + 双机/单机布局 + 整机等比缩放
  index.css                    Tailwind 指令 + 指引动效（脉冲、跳动、弹入）+ 脱敏马赛克
  types/index.ts               统一的状态与指引标注数据结构
  data/scenarios.ts            场景元数据、快捷语、场景初始状态
  store/useGuideStore.tsx      全局状态（Context + useReducer）与全部业务动作
  hooks/useSpeech.ts           语音朗读封装（中文、语速 0.9、可用性降级）
  hooks/useZoneRects.ts        测量界面元素的百分比矩形（红框吸附、隐私脱敏用）
  hooks/useElementSize.ts      测量舞台尺寸，决定手机缩放比例
  utils/geometry.ts            百分比坐标换算、吸附、命中、箭头端点计算
  utils/sound.ts               正向鼓励音效（Web Audio 合成）
  components/
    TopBar.tsx                 标题栏 + 场景切换 + 上传截图 + 视图模式
    PhoneFrame.tsx             手机外壳与屏幕容器（两台手机共用，含逻辑尺寸常量）
    ParentPhone.tsx            父母端手机：屏幕 + 反馈浮层 + 「重听一遍」
    ChildPhone.tsx             子女端手机：来电提示 / 画面镜像 / 标注画板 / 工具栏
    ParentScreen.tsx           父母端屏幕内容（首页、指南、场景），两台手机共用
    MockAppScreens.tsx         按当前场景分发到对应场景界面
    AnnotationLayer.tsx        指引浮层：脉冲红框 + 跳动箭头 + 气泡文字
    PrivacyShield.tsx          隐私区域脱敏蒙版 + 脱敏标签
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
- 触控热区不小于 `48px × 48px`，主按钮高度 `88px` 以上，圆角 `rounded-3xl`。场景 B 的关闭叉号故意做小，用来还原真实困境。
- 文字对比度不低于 4.5:1；主按钮使用白字 + 实色底。
- 动效以「看得见但不吓人」为原则：红框脉冲 1.1s 循环，箭头跳动 0.8s 循环。
- 所有关键提示同时提供文字 + 图形，不单靠颜色传达信息。

### 3.3 子女端规范
- 清晰工具风格：中性灰底、11–13px 文字、紧凑操作区。
- 标注工具固定在镜像下方：点高亮、画框/箭头、撤销、清空、语音提示输入、3 个快捷语。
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
}

interface Zone extends PercentRect { id: string; label: string }   // 从界面元素测量得到

interface SceneState { hospitalStep; popupStep; infoPage; payStage; password; code; smsCode; smsHidden; countdown; payError }
```

## 5. 状态模型（`useGuideStore`）

核心状态：
- `viewMode` 双机 / 仅父母端 / 仅子女端
- `sceneId` 当前场景（A / B / C / 截图场景）
- `parentScreen` 父母端当前屏幕（首页 / 场景 / 指南）
- `callState`：`idle` → `ringing`（子女端来电提示）→ `connected`
- `annotations[]`：子女下发的标注列表
- `tip`：没有红框时的纯文字提示（子女只发了语音提示）
- `feedback`：父母点击后的反馈（`correct` 正向鼓励 / `wrong` 温和提醒）
- `lastSpoken` + `speechTick`：最近一次朗读内容与朗读触发计数，父母端据此调用语音
- `scene`：三个场景的界面状态
- `screenshotUrl`：上传的真实截图

关键动作：`setCallState` → `addAnnotation` / `sendVoiceMessage` / `removeAnnotation` / `clearAnnotations` → `replaySpeech` → `reportTap`（命中红框则清除该标注并给出鼓励）。

## 6. 交互流程（第 1 阶段验收点）

1. 父母端首页两个超大按钮；点击「喊孩子指路」→ 子女端来电提示 → 点击接通 → 子女端实时看到父母端画面。
2. 子女端选择「点一点高亮红框」或「画框/指向箭头」，在画面上点击或拖拽 → 父母端同一相对位置出现脉冲红框 + 跳动箭头 + 气泡文字，并语音朗读；父母端有「重听一遍」大按钮。
3. 场景 A / B / C 可点击切换；父母点中红框区域 → 「点对了！」鼓励（视觉 + 音效）并自动清除指引。
4. 场景 C 自动对子女端密码、验证码、密码键盘和短信横幅做高斯模糊 + 马赛克，并弹出隐私保护盾徽章。

标注规则：
- **红框吸附**：点击落在带 `data-zone` 的可交互元素附近（容差 3%）时，红框吸附到该元素真实边界；多个区域重叠时取面积最小的。场景 B 的小叉号因此能被精确框住。
- **画框工具**：拖拽矩形即红框；拖动距离小于 3% 时按点击处理。
- **脱敏拦截**：标注与任一隐私区域相交时拒绝，并提示「隐私区域已脱敏，无法标注」。
- **命中判定**：父母点击落在红框内（容差 2.5%，照顾手指粗细）即算点对。
- **快捷语**：已有标注时更新最新一条的提示语并重新朗读；没有标注时填入输入框，等子女点目标后一起下发。

## 7. 后续阶段（不在第 1 阶段范围）
- 跨设备真实同步（WebRTC 信令 / WebSocket 房间）
- AI 助手：截图理解、语音指令转标注、风险弹窗识别、已学指南生成

## 8. 代码规范
- 组件单一职责，`App.tsx` 不写业务逻辑；不使用 `any`。
- 注释只在逻辑不自明处书写，不为未变更代码补注释。
- 不创建多余抽象：一次性操作不封装工具函数。
