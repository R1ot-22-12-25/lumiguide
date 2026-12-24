package com.lumiguide.parent

import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.Base64
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.content.IntentCompat
import java.io.ByteArrayOutputStream
import kotlin.math.abs

/**
 * Android 14（API 34）兼容的真实录屏服务：
 * 先 startForeground（mediaProjection 类型）→ 再拿 MediaProjection 并注册 Callback →
 * VirtualDisplay + ImageReader 每约 900ms 抓一帧（采集源 720 宽），推流帧缩到 480px、JPEG 质量 50% 转 Base64；
 * 只有按需点 AI 时才顺手多压一张 720 宽、JPEG 75% 的高清帧，不影响推流帧率。
 * 同时负责红框生命周期：父母点开目标（画面跳变）就自动清框，一直没点 15 秒后淡出。
 */
class ScreenCaptureService : Service() {
    companion object {
        const val EXTRA_RESULT_CODE = "resultCode"
        const val EXTRA_RESULT_DATA = "resultData"

        private const val CHANNEL_ID = "lumiguide-capture"
        private const val NOTIFICATION_ID = 1001
        private const val FRAME_INTERVAL_MS = 900L
        /** 实时推流帧：宽 480px、JPEG 质量 50% */
        private const val FRAME_WIDTH = 480
        private const val JPEG_QUALITY = 50
        /** 采集源分辨率：宽 720px。只有按需点 AI 时才压一帧 720 宽 / 质量 75 的高清图，推流帧率不受影响 */
        private const val AI_FRAME_WIDTH = 720
        private const val AI_JPEG_QUALITY = 75
        /** 画面比对用的缩略图边长：两帧都缩成 16×16 灰度再比 */
        private const val GRAY_SIZE = 16
        /** 红框出现后先等这么久再开始比对，避开刚画上去的那一帧 */
        private const val SETTLE_MS = 1_200L
        /** 16×16 灰度图的平均绝对差超过这个值，就认为父母已经点开目标、页面跳变了 */
        private const val JUMP_THRESHOLD = 18.0
        /** 红框一直没人点：这么久之后自动淡出清除 */
        private const val MAX_BOX_MS = 15_000L
        /** 停止指路：通知子女端后延迟这么久再收尾，确保结束消息已经发出 */
        private const val STOP_NOTICE_DELAY_MS = 200L

        @Volatile
        private var lastFrame: String? = null

        /** 正在运行的服务实例：首页「停止指路」按钮靠它触发礼貌收尾 */
        @Volatile
        private var instance: ScreenCaptureService? = null

        /** 首页「停止指路」：先礼貌通知子女端并关闭连接，再停服务、移除悬浮窗、销毁 WebView */
        fun requestStop() {
            instance?.stopGracefully()
        }

        /** 按需抓高清帧的回调：下一帧抓下来时兑现一次 */
        @Volatile
        private var aiFrameCallback: ((String?) -> Unit)? = null

        /** 最近一帧真机画面（Base64 JPEG Data URL），转交子女时直接取用 */
        fun latestFrame(): String? = lastFrame

        /**
         * 按需抓一帧高清画面给 AI 识图：宽约 720px、JPEG 75%。
         * 只在点「帮我看是不是广告 / AI 找按钮」时调用一次，不改变实时推流的节奏。
         */
        fun requestAiFrame(onReady: (String?) -> Unit) {
            aiFrameCallback = onReady
        }

        /** 当前联机状态文案，首页顶部显示 */
        @Volatile
        var statusText: String = "准备就绪"
            private set

        @Volatile
        var isRunning: Boolean = false
            private set
    }

    /** 一帧真机画面：给子女端看的 480 宽 JPEG Data URL + 跳变检测用的 16×16 灰度缩略图 + 按需才压的高清 AI 帧 */
    private class Frame(val dataUrl: String, val gray: IntArray, val aiDataUrl: String? = null)

    private val mainHandler = Handler(Looper.getMainLooper())
    private var captureThread: HandlerThread? = null
    private var captureHandler: Handler? = null
    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var peerBridge: PeerBridge? = null

    @Volatile
    private var overlay: OverlayManager? = null

    /** 红框出现那一刻的基准帧（16×16 灰度），以及它对应的红框出现时刻 */
    private var baselineGray: IntArray? = null
    private var baselineShownAt = 0L

    /** 正在走「停止指路」的礼貌收尾流程，避免重复触发 */
    private var stopping = false

    private val projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
            // 用户在系统弹窗里撤回了录屏授权
            stopSelf()
        }
    }

    private val captureRunnable = object : Runnable {
        override fun run() {
            captureFrame()
            captureHandler?.postDelayed(this, FRAME_INTERVAL_MS)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        instance = this
        stopping = false
        // Android 14 规范：必须先启动前台通知，再获取 MediaProjection
        startForegroundNotification()

        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
        val resultData = intent?.let { IntentCompat.getParcelableExtra(it, EXTRA_RESULT_DATA, Intent::class.java) }
        if (resultCode == Activity.RESULT_CANCELED || resultData == null) {
            stopSelf()
            return START_NOT_STICKY
        }
        startCapture(resultCode, resultData)
        return START_NOT_STICKY
    }

    /**
     * 停止指路（悬浮球菜单或首页按钮）：先通过 PeerBridge 通知子女端并主动关闭连接，
     * 延迟约 200ms 确保消息发出后，再停服务、移除悬浮窗并销毁 WebView（都在 onDestroy 里收尾）。
     */
    private fun stopGracefully() {
        if (stopping) return
        stopping = true
        peerBridge?.sendEndCall()
        mainHandler.postDelayed({ stopSelf() }, STOP_NOTICE_DELAY_MS)
    }

    private fun startForegroundNotification() {
        val manager = getSystemService(NotificationManager::class.java)
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.capture_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        )
        channel.description = getString(R.string.capture_channel_desc)
        manager.createNotificationChannel(channel)

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle(getString(R.string.capture_notification_title))
            .setContentText(getString(R.string.capture_notification_text))
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun startCapture(resultCode: Int, resultData: Intent) {
        val projectionManager = getSystemService(MediaProjectionManager::class.java)
        val projection = projectionManager.getMediaProjection(resultCode, resultData)
        if (projection == null) {
            stopSelf()
            return
        }
        mediaProjection = projection
        projection.registerCallback(projectionCallback, mainHandler)

        val (screenWidth, screenHeight) = screenSize()
        // 采集源按 720 宽创建：推流帧仍然缩到 480 宽，只有按需点 AI 时才压一帧 720 宽 / 质量 75 的高清图
        val width = AI_FRAME_WIDTH
        val height = (AI_FRAME_WIDTH * screenHeight.toFloat() / screenWidth).toInt().coerceAtLeast(1)

        captureThread = HandlerThread("lumiguide-capture").apply { start() }
        captureHandler = Handler(captureThread!!.looper)

        val reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        imageReader = reader
        virtualDisplay = projection.createVirtualDisplay(
            "lumiguide",
            width,
            height,
            resources.displayMetrics.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            reader.surface,
            null,
            captureHandler,
        )
        captureHandler?.post(captureRunnable)

        val config = Prefs.load(this)
        peerBridge = PeerBridge(applicationContext, object : PeerBridge.Listener {
            override fun onStatus(status: String) {
                statusText = when (status) {
                    "connecting" -> "正在连接孩子…"
                    "waiting" -> "等待孩子上线接听…"
                    "connected" -> "已接通，孩子正在看您的屏幕"
                    "reconnecting" -> "重连中…"
                    "rejected" -> "已拦截未授权访问：亲情口令不匹配"
                    else -> "联机服务暂不可用，请检查网络"
                }
            }

            override fun onAnnotations(json: String) {
                overlay?.setAnnotations(json)
            }

            override fun onTip(text: String) {
                overlay?.showTip(text)
            }

            override fun onCallState(state: String) {
                if (state == "idle") stopSelf()
            }
        })
        peerBridge?.start(config.room, config.pin, config.elder)

        if (Settings.canDrawOverlays(this)) {
            overlay = OverlayManager(
                applicationContext,
                config,
                // 按需抓一帧高清画面给 AI 识图（宽约 720px、JPEG 75%），不影响实时推流
                { onReady -> requestAiFrame(onReady) },
                // 一键转交子女：把当前真实屏幕帧发给 Web 子女端，请他最终拍板
                { summary -> peerBridge?.sendAskHelp(config.elder, summary, latestFrame()) },
                // 悬浮球菜单里的「停止指路」：先礼貌通知子女端并关闭连接，再收尾
                { stopGracefully() },
            )
            overlay?.show()
        }
        isRunning = true
        statusText = "正在连接孩子…"
    }

    private fun captureFrame() {
        val reader = imageReader ?: return
        val image = reader.acquireLatestImage() ?: return
        try {
            // 有人点了「帮我看是不是广告 / AI 找按钮」：顺手给这一帧多压一张高清图
            val pending = aiFrameCallback
            val frame = toFrame(image, reader.width, reader.height, pending != null) ?: return
            lastFrame = frame.dataUrl
            mainHandler.post { peerBridge?.pushFrame(frame.dataUrl) }
            val aiDataUrl = frame.aiDataUrl
            if (pending != null && aiDataUrl != null) {
                aiFrameCallback = null
                mainHandler.post { pending(aiDataUrl) }
            }
            watchBoxes(frame.gray)
        } catch (_: Exception) {
            // 单帧失败不影响下一帧
        } finally {
            // 必须及时关闭，否则 ImageReader 的缓冲区会被耗尽导致崩溃
            image.close()
        }
    }

    private fun toFrame(image: Image, width: Int, height: Int, wantAiFrame: Boolean): Frame? {
        val plane = image.planes[0]
        val pixelStride = plane.pixelStride
        val rowStride = plane.rowStride
        val rowPadding = rowStride - pixelStride * width
        val paddedWidth = width + rowPadding / pixelStride

        val bitmap = Bitmap.createBitmap(paddedWidth, height, Bitmap.Config.ARGB_8888)
        bitmap.copyPixelsFromBuffer(plane.buffer)
        val cropped = if (paddedWidth == width) bitmap else Bitmap.createBitmap(bitmap, 0, 0, width, height)
        val gray = gray16(cropped)
        // 按需才压：给 AI 的高清帧直接用 720 宽的采集源，不走 480 宽的推流缩放
        val aiDataUrl = if (wantAiFrame) toJpegDataUrl(cropped, AI_JPEG_QUALITY) else null
        val scaled = if (cropped.width == FRAME_WIDTH) {
            cropped
        } else {
            Bitmap.createScaledBitmap(
                cropped,
                FRAME_WIDTH,
                (FRAME_WIDTH * cropped.height / cropped.width).coerceAtLeast(1),
                true,
            )
        }
        val dataUrl = toJpegDataUrl(scaled, JPEG_QUALITY)
        if (scaled !== cropped) scaled.recycle()
        if (cropped !== bitmap) cropped.recycle()
        bitmap.recycle()
        return Frame(dataUrl, gray, aiDataUrl)
    }

    /**
     * 统一编码成带标准前缀的 JPEG Data URL。
     * 必须用 NO_WRAP：DEFAULT 会在 Base64 里插换行符，视觉模型会直接拒收这张图。
     */
    private fun toJpegDataUrl(bitmap: Bitmap, quality: Int): String {
        val output = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, quality, output)
        return "data:image/jpeg;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
    }

    /** 把一帧缩成 16×16 灰度图：只保留整体亮度分布，用来做「画面有没有跳变」的粗比对 */
    private fun gray16(source: Bitmap): IntArray {
        val small = Bitmap.createScaledBitmap(source, GRAY_SIZE, GRAY_SIZE, true)
        val pixels = IntArray(GRAY_SIZE * GRAY_SIZE)
        small.getPixels(pixels, 0, GRAY_SIZE, 0, 0, GRAY_SIZE, GRAY_SIZE)
        if (small !== source) small.recycle()
        return IntArray(pixels.size) { index ->
            val color = pixels[index]
            val r = (color shr 16) and 0xFF
            val g = (color shr 8) and 0xFF
            val b = color and 0xFF
            (r * 299 + g * 587 + b * 114) / 1000
        }
    }

    /** 两张 16×16 灰度图的平均绝对差（MAD） */
    private fun meanAbsDiff(a: IntArray, b: IntArray): Double {
        if (a.size != b.size || a.isEmpty()) return 0.0
        var sum = 0L
        for (index in a.indices) sum += abs(a[index] - b[index])
        return sum.toDouble() / a.size
    }

    /**
     * 红框生命周期（纯画面比对，不引入无障碍权限）：
     * - 红框出现时记下基准帧，持续超过 1.2 秒后才开始比对；
     * - 平均绝对差超过阈值 = 父母已经点开目标、页面跳变 → 立刻清框 + 轻声提示「点开啦」+ 通知子女端清空标注；
     * - 画面一直没变化 → 15 秒后淡出清除。
     */
    private fun watchBoxes(gray: IntArray) {
        val manager = overlay
        if (manager == null || !manager.hasBoxes()) {
            baselineGray = null
            return
        }
        val shownAt = manager.boxesShownAt()
        val base = baselineGray
        if (base == null || baselineShownAt != shownAt) {
            // 红框刚出现（或子女端换了新框）：记下这一刻的基准帧
            baselineGray = gray
            baselineShownAt = shownAt
            return
        }
        val shownFor = System.currentTimeMillis() - shownAt
        if (shownFor >= MAX_BOX_MS) {
            baselineGray = null
            mainHandler.post { manager.fadeOutBoxes() }
            return
        }
        if (shownFor < SETTLE_MS) return
        if (meanAbsDiff(base, gray) > JUMP_THRESHOLD) {
            baselineGray = null
            mainHandler.post {
                manager.clear()
                manager.speak("点开啦")
                peerBridge?.sendClearAnnotations()
            }
        }
    }

    private fun screenSize(): Pair<Int, Int> {
        val windowManager = getSystemService(WindowManager::class.java)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = windowManager.currentWindowMetrics.bounds
            bounds.width() to bounds.height()
        } else {
            val metrics = resources.displayMetrics
            metrics.widthPixels to metrics.heightPixels
        }
    }

    override fun onDestroy() {
        instance = null
        isRunning = false
        statusText = "准备就绪"
        baselineGray = null
        captureHandler?.removeCallbacks(captureRunnable)
        overlay?.hide()
        overlay = null
        peerBridge?.stop()
        peerBridge = null
        virtualDisplay?.release()
        virtualDisplay = null
        imageReader?.close()
        imageReader = null
        mediaProjection?.unregisterCallback(projectionCallback)
        mediaProjection?.stop()
        mediaProjection = null
        captureThread?.quitSafely()
        captureThread = null
        captureHandler = null
        super.onDestroy()
    }
}
