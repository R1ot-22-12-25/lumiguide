# 指路灯 · 安卓父母端（android-parent）

父母手机上的原生落地端：把**真实屏幕画面**实时传给 Web 子女端，并在微信、支付宝、手机桌面等所有 App 最顶层画出**可穿透点击**的悬浮红框 + 语音朗读。

- 语言 / 构建：Kotlin + Gradle Kotlin DSL，`minSdk = 26`、`compileSdk = 34`、`targetSdk = 34`
- 联机：隐藏 WebView 里跑 PeerJS（与 Web 端 `src/utils/peerSync.ts` 同一套房间 ID 与 `HELLO` / `WELCOME` 握手协议）
- 依赖：只有 `core-ktx`、`appcompat`、`material`、`okhttp` 四个稳定小库，**不引入任何原生 WebRTC C++ 库**

## 一、编译与安装（Android Studio）

1. 用 **Android Studio（Koala 及以上，JDK 17）** 打开 `android-parent` 目录。
2. 首次同步：工程没有内置 `gradle-wrapper.jar`，Android Studio 会提示选择 Gradle 版本，选 **Gradle 8.7（或 AS 自带的 8.x）** 即可；
   如果命令行更顺手，也可以在本机装好 Gradle 后执行一次 `gradle wrapper --gradle-version 8.7` 生成 wrapper。
3. `settings.gradle.kts` 已把**阿里云镜像**放在 `pluginManagement` 与 `dependencyResolutionManagement` 最前面（`google` / `public` / `gradle-plugin`），`google()`、`mavenCentral()` 兜底，国内网络同步不会卡死。
4. 手机开启「开发者选项 → USB 调试」，用数据线连接电脑，点 **Run 'app'** 安装到真机。
5. 装机后首次打开，按首页提示授予两个权限：
   - **悬浮窗权限**（设置 → 应用 → 指路灯 → 显示在其他应用上层）
   - **屏幕采集权限**（点绿色大按钮后系统弹窗，点「立即开始」）

> 子女端仍是仓库根目录的 Web 项目：`npm run dev`（或 `npm run build` 后部署），用 `?mode=child&room=XXX&pin=XXXX` 打开子女端页面即可接听。

## 二、使用流程

1. 子女端在「真机联机 / NFC」里生成家庭房间号 `room` 与 4 位亲情口令 `pin`。
2. 父母端首页填入同样的 `room` / `pin` 和称呼（如「妈妈」），点 **「一键开启悬浮指路（呼叫孩子）」**。
3. 子女端立刻弹出来电卡片；接通后，子女端镜像区显示的就是父母真机的实时画面（每约 0.9 秒一帧）。
4. 子女在画面上点一下或画框 → 父母真机顶层立刻出现**脉冲红框 + 跳动箭头 + 顶部大字气泡**，并用中文语音朗读；红框**不拦截触摸**，手指直接穿透点到真实的 App 按钮。
5. 屏幕右侧边缘有一个半透明小球，可拖动；点开只有五个选项，**平时绝不打扰**：
   - **帮我看是不是广告**：抓当前最新一帧真实屏幕，OkHttp 直连智谱 `glm-4.6v-flash`（无代理、无跨域），要求返回结构化 JSON `{ isRisk, confidence, summary, targetBox }`；只有高 / 中置信度的 `targetBox` 才会在关闭键上画**可穿透点击**的闪烁红框；
   - **AI 找按钮**：同上，按「想找哪个按钮」定位目标按钮（可不填，默认找下一步）；
   - **发给孩子确认**：把当前真实屏幕帧通过 `ELDER_ASK_HELP` 发给 Web 子女端，请孩子最终拍板；
   - **清除红框**；
   - **停止指路**。
6. AI 结论只在屏幕最上方弹一条**紧凑轻提示条**（高约 76dp，可手动关闭，10 秒自动淡出）并用大白话语音朗读，**绝不弹占半屏的巨型红卡**。没填 Key、请求失败或 AI 返回 `confidence: "low"` 时**严禁退回颜色猜测**：不画任何红框，只温和提示「拿不准别乱点，点这里直接发给孩子看」并附「发给孩子确认」按钮。
7. 父母点开红框指向的按钮后（画面跳变），安卓端自动清掉红框、轻声提示「点开啦」，并通知子女端同步清空标注；红框一直没人点则 15 秒后自动淡出。

## 三、NFC 一碰直呼

首页已经注册 `lumiguide://call` 协议。用 **NFC Tools**（应用商店可下）写一张贴纸：

1. 打开 NFC Tools → **写** → **添加记录** → **URL / URI**；
2. 写入：`lumiguide://call?room=HOME01&pin=2580&elder=妈妈`（换成自家房间号、口令、称呼）；
3. 点「写」，把空白 NFC 贴纸贴近手机背面完成写入；
4. 父母用手机背面碰一下贴纸 → 指路灯自动打开、回填房间信息并准备呼叫（已授过悬浮窗权限时直接发起呼叫）。

也可以在首页点「扫码 / 粘贴孩子给的链接」，粘贴 Web 端 `?mode=parent&room=...&pin=...&elder=...` 链接或上面的 `lumiguide://` 链接完成回填。

## 四、智谱视觉模型（可选）

首页「AI 找按钮（可选，不填也能用）」卡片里填智谱 API Key 即可（接口地址默认 `https://open.bigmodel.cn/api/paas/v4/chat/completions`，模型默认 `glm-4.6v-flash`，都可改）。不填也能完整使用子女远程指路：悬浮球里的「帮我看是不是广告 / AI 找按钮」会如实提示「还没有配置 AI」并给出「发给孩子确认」，不会瞎猜红框。

## 五、目录结构

```
android-parent/
  settings.gradle.kts / build.gradle.kts / gradle.properties   阿里云镜像 + AGP 8.5.2 + Kotlin 1.9.24
  app/
    build.gradle.kts                                            minSdk 26 / compileSdk 34 / targetSdk 34
    src/main/AndroidManifest.xml                                权限、mediaProjection 前台服务、lumiguide://call 拦截
    src/main/assets/peer_bridge.html                            PeerJS 长辈端：握手、快照、LIVE_FRAME 上行、标注下行
    src/main/assets/peerjs.min.js                               PeerJS 1.5.5 本地包（与 Web 端同版本）
    src/main/java/com/lumiguide/parent/
      MainActivity.kt                                           适老化首页、权限引导、NFC Deep Link、扫码 / 粘贴
      ScreenCaptureService.kt                                   Android 14 录屏前台服务 + VirtualDisplay/ImageReader 抓帧
      PeerBridge.kt                                             隐藏 WebView 桥（@JavascriptInterface 双向回调）
      OverlayManager.kt                                         可穿透红框层 + 边缘控制小球 + 按需 AI 识屏 + 顶部轻提示条 + TTS
      GuideOverlayView.kt                                       脉冲红框 / 跳动箭头 / 大字气泡绘制（自身宽高 × 百分比）
      AiVision.kt                                               OkHttp 直连智谱视觉模型（结构化 JSON 结论 + 诚实兜底 + 真实错误原因）
      Prefs.kt                                                  房间号 / 口令 / 称呼 / API 配置持久化
```

## 六、关键实现说明

- **红框可穿透**：`OverlayManager` 的指引层使用 `TYPE_APPLICATION_OVERLAY` + `FLAG_NOT_TOUCHABLE or FLAG_NOT_FOCUSABLE or FLAG_LAYOUT_IN_SCREEN or FLAG_LAYOUT_NO_LIMITS`，整层不接收触摸；尺寸 `MATCH_PARENT × MATCH_PARENT`、`x = 0`、`y = 0`、`gravity = TOP or START`，API 28+ 设 `LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES`，API 30+ 设 `fitInsetsTypes = 0`，铺满整块物理屏幕，挖孔与状态栏不会把整层挤下去。
- **Android 14 录屏规范**：Manifest 声明 `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_MEDIA_PROJECTION`，服务配置 `android:foregroundServiceType="mediaProjection"`；运行时先 `startForeground(...)` 再 `getMediaProjection(...)` 并注册 `MediaProjection.Callback`。
- **抓帧**：`VirtualDisplay` 按 720 宽创建，`ImageReader` 每约 900ms `acquireLatestImage()` 抓一帧 → 推流帧缩到 480 宽、JPEG 质量 50 → Base64 Data URL（`NO_WRAP`），`finally` 里 `image.close()` 防止内存泄漏；只有按需点 AI 时才顺手多压一张 720 宽、JPEG 质量 75 的高清帧（同样 `NO_WRAP` + `data:image/jpeg;base64,` 前缀），推流帧率不受影响。
- **坐标 1:1 对齐**：子女端在 `sceneId === 'screenshot'` 时以 `<img>` 实际绘制的内容矩形换算百分比（扣掉 `object-contain` 的黑边留白）；安卓端 `GuideOverlayView` 直接用自身 `width / height` 乘百分比，不再加减状态栏高度。
- **红框自动消失（无需无障碍权限）**：红框显示超过 1.2 秒后，把当前帧与「红框出现时的基准帧」各缩成 16×16 灰度算平均绝对差（MAD），超过 18 即判定父母已点开目标 → 立刻清框 + TTS「点开啦」+ 发 `CLEAR_ANNOTATIONS`；一直没变化则 15 秒后淡出。
- **Web 端改动（极小）**：`useGuideStore` 新增 `updateLiveFrame`（只换画面，不清空标注 / 通话状态 / 文字提示）与 `isLiveNativeStream`；`peerSync` + `useRoomSync` 支持 `LIVE_FRAME`（实时帧）、`ELDER_ASK_HELP`（长辈求帮忙，顶部轻提醒横幅）、`CLEAR_ANNOTATIONS`（同步清空标注）、`END_CALL`（父母端停止指路：子女端立刻隐私清屏回归待机并给出 3 秒轻提示），并防止把画面反向广播回真机；真机实时画面下子女端新画的红框自动替换旧框。
- **停止指路**：悬浮球菜单或首页按钮都会先经 `PeerBridge` 发 `END_CALL` 并主动 `conn.close()`，约 200ms 后再停服务、移除悬浮窗、销毁 WebView；子女端收到通知或连接断开后立刻清空画面与红框，不会残留最后一帧真机画面。

## 七、常见问题

- **同步卡在下载依赖**：确认 `settings.gradle.kts` 里的阿里云镜像没被改掉；必要时在 `gradle.properties` 追加 `org.gradle.java.home=<本机 JDK 17 路径>`。
- **子女端一直显示「等待长辈碰一碰上线」**：父母端必须先点绿色大按钮启动服务；手机与电脑都要能访问公网（PeerJS 公有云信令）。
- **真机看不到红框**：检查是否授予了「显示在其他应用上层」；部分国产 ROM 还需在电池优化里给指路灯开「后台弹出界面 / 自启动」。
- **红框位置有偏差**：确认装的是最新包（指引层已按挖孔屏 + 状态栏铺满整屏、百分比直接乘自身宽高）；子女端坐标以图片真实内容矩形为准，不要再按 340×690 容器去反算。
- **AI 总是提示看不太准**：提示条底部那行小灰字就是真实原因（`原因：HTTP 401 Key无效` / `原因：HTTP 404 地址错误` / `原因：请求超时` / `原因：JSON解析失败`）；同时在 Logcat 里过滤 `LumiGuideAI` 可看到完整 HTTP 状态码与响应体前 500 字。只有模型自己返回 `confidence: "low"` 才是真的没把握。
