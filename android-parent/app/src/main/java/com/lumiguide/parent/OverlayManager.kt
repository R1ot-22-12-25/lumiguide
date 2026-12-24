package com.lumiguide.parent

import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.annotation.RequiresApi
import org.json.JSONArray
import java.util.Locale
import kotlin.math.abs

/**
 * 全局悬浮层（克制、不挡屏、人机协同）：
 * 1. 指引层（红框 + 箭头 + 气泡）画在微信、支付宝、手机桌面等所有 App 最顶层，整层不拦截触摸；
 * 2. 右侧边缘一个可拖动的半透明小球，点开只有五个选项：
 *    帮我看是不是广告 / AI 找按钮 / 发给孩子确认 / 清除红框 / 停止指路；
 * 3. 屏幕最上方一条紧凑轻提示条（可手动关闭，10 秒自动淡出）：播报 AI 的大白话结论，
 *    拿不准时只温和提示并给出「发给孩子确认」，绝不弹占半屏的巨型红卡，也绝不靠颜色瞎猜画框。
 */
class OverlayManager(
    private val context: Context,
    private val config: Config,
    /** 按需抓一帧高清画面（宽约 720px、JPEG 75%）专供 AI 识图，不影响实时推流 */
    private val aiFrameRequester: ((String?) -> Unit) -> Unit,
    private val onAskHelp: (String) -> Unit,
    private val onStop: () -> Unit,
) {
    private companion object {
        /** 顶部轻提示条自动淡出的时长 */
        const val HINT_VISIBLE_MS = 10_000L
        /** 顶部轻提示条高度（dp），落在 64–84dp 之间 */
        const val HINT_HEIGHT_DP = 76f
        /** 缺省箭头起点离红框的间距（相对整屏高度的百分比） */
        const val TAIL_GAP = 13f
    }

    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private val density = context.resources.displayMetrics.density

    private var guideView: GuideOverlayView? = null
    private var ball: TextView? = null
    private var panel: LinearLayout? = null
    private var hintBar: LinearLayout? = null
    private var tts: TextToSpeech? = null

    private var lastAnnotationJson = ""
    private var tipText = ""
    /** 最近一次 AI 结论：转交子女时作为一句说明一起发过去 */
    private var lastSummary = ""

    /** 红框出现的时刻；0 表示当前没有红框。录屏线程据此判断父母是否已经点开目标 */
    @Volatile
    private var boxesShownAt = 0L

    private val hideHintRunnable = Runnable { hideHint() }

    fun show() {
        if (guideView != null) return
        initTts()
        addGuideLayer()
        addBall()
    }

    fun hide() {
        mainHandler.removeCallbacks(hideHintRunnable)
        panel?.let { runCatching { windowManager.removeView(it) } }
        hintBar?.let { runCatching { windowManager.removeView(it) } }
        ball?.let { runCatching { windowManager.removeView(it) } }
        guideView?.let { runCatching { windowManager.removeView(it) } }
        panel = null
        hintBar = null
        ball = null
        guideView = null
        boxesShownAt = 0L
        tts?.stop()
        tts?.shutdown()
        tts = null
    }

    /** 当前屏幕上是否有悬浮红框（录屏线程轮询用） */
    fun hasBoxes(): Boolean = boxesShownAt != 0L

    /** 红框出现的时刻（毫秒时间戳），没有红框时为 0 */
    fun boxesShownAt(): Long = boxesShownAt

    /** 子女端下发的红框标注（相对整屏的百分比坐标 JSON 数组）；空数组即清空 */
    fun setAnnotations(json: String) {
        if (json == lastAnnotationJson) return
        lastAnnotationJson = json
        val array = runCatching { JSONArray(json) }.getOrNull() ?: return clear()
        if (array.length() == 0) return clear()
        val boxes = mutableListOf<GuideBox>()
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            val x = item.optDouble("x", -1.0)
            val y = item.optDouble("y", -1.0)
            val w = item.optDouble("w", 0.0)
            val h = item.optDouble("h", 0.0)
            if (x < 0 || y < 0 || w <= 0 || h <= 0) continue
            val tail = item.optJSONObject("tail")
            val tailPair = tail
                ?.let { it.optDouble("x", -1.0) to it.optDouble("y", -1.0) }
                ?.takeIf { it.first >= 0 && it.second >= 0 }
            boxes += toGuideBox(x, y, w, h, tailPair).copy(message = item.optString("message"))
        }
        if (boxes.isEmpty()) return clear()
        tipText = ""
        val message = boxes.last().message
        guideView?.setBoxes(boxes, message)
        boxesShownAt = System.currentTimeMillis()
        speak(message)
    }

    /** 子女端只发了文字提示：没有红框，只在顶部显示大字气泡并朗读 */
    fun showTip(text: String) {
        if (text.isBlank()) {
            if (tipText.isNotBlank()) {
                tipText = ""
                boxesShownAt = 0L
                guideView?.clear()
            }
            return
        }
        if (text == tipText) return
        tipText = text
        boxesShownAt = 0L
        guideView?.setBoxes(emptyList(), text)
        speak(text)
    }

    /** 立刻清掉红框与气泡 */
    fun clear() {
        lastAnnotationJson = ""
        tipText = ""
        boxesShownAt = 0L
        guideView?.clear()
    }

    /** 红框一直没人点：先淡出再清掉，画面不会突然跳一下 */
    fun fadeOutBoxes() {
        lastAnnotationJson = ""
        tipText = ""
        boxesShownAt = 0L
        guideView?.fadeOut()
    }

    fun speak(text: String) {
        if (text.isBlank()) return
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "lumiguide")
    }

    private fun initTts() {
        tts = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts?.language = Locale.CHINESE
                tts?.setSpeechRate(0.9f)
            }
        }
    }

    private fun addGuideLayer() {
        val view = GuideOverlayView(context)
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            // 核心标志位：整层不接收触摸、不抢焦点，父母的手指可以直接穿透红框点到下面真实的 App 按钮
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT,
        ).apply {
            // 铺满整块物理屏幕（含状态栏与挖孔区域）：x/y 归零、左上角对齐，红框才不会被系统整体下移
            x = 0
            y = 0
            gravity = Gravity.TOP or Gravity.START
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) applyShortEdgesCutout(this)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) clearFitInsets(this)
        }
        windowManager.addView(view, params)
        guideView = view
    }

    /** API 28+：允许悬浮层延伸进挖孔区域，避免整层被挖孔挤下去 */
    @RequiresApi(Build.VERSION_CODES.P)
    private fun applyShortEdgesCutout(params: WindowManager.LayoutParams) {
        params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }

    /** API 30+：不再按任何系统栏 insets 收缩窗口，状态栏高度不会再把红框层整体下移 */
    @RequiresApi(Build.VERSION_CODES.R)
    private fun clearFitInsets(params: WindowManager.LayoutParams) {
        params.setFitInsetsTypes(0)
    }

    private fun addBall() {
        val size = (58f * density).toInt()
        val view = TextView(context).apply {
            text = "指路"
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            textSize = 15f
            background = rounded(Color.argb(190, 16, 185, 129), size / 2f)
        }
        val (screenWidth, screenHeight) = screenSize()
        val params = WindowManager.LayoutParams(
            size,
            size,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = screenWidth - size - (8f * density).toInt()
            y = screenHeight / 2
        }
        windowManager.addView(view, params)
        attachDrag(view, params)
        ball = view
    }

    private fun attachDrag(view: View, params: WindowManager.LayoutParams) {
        var downX = 0f
        var downY = 0f
        var startX = 0
        var startY = 0
        var moved = false
        view.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    downX = event.rawX
                    downY = event.rawY
                    startX = params.x
                    startY = params.y
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = event.rawX - downX
                    val dy = event.rawY - downY
                    if (abs(dx) > 8f || abs(dy) > 8f) moved = true
                    params.x = startX + dx.toInt()
                    params.y = startY + dy.toInt()
                    runCatching { windowManager.updateViewLayout(view, params) }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!moved) togglePanel()
                    true
                }
                else -> false
            }
        }
    }

    private fun togglePanel() {
        if (panel != null) hidePanel() else showPanel()
    }

    private fun showPanel() {
        val pad = (18f * density).toInt()
        val column = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            background = rounded(Color.parseColor("#FFFDF9"), 28f * density)
        }
        column.addView(
            TextView(context).apply {
                text = "指路灯 · 需要帮忙吗？"
                textSize = 20f
                setTextColor(Color.parseColor("#1C1917"))
                setPadding(0, 0, 0, pad / 2)
            },
        )
        val input = EditText(context).apply {
            hint = "想找哪个按钮？可不填（默认找下一步）"
            textSize = 17f
            setTextColor(Color.parseColor("#1C1917"))
            background = rounded(Color.parseColor("#FFF7ED"), 16f * density)
            setPadding(pad, pad / 2, pad, pad / 2)
        }
        column.addView(input)

        column.addView(
            TextView(context).apply {
                text = "平时不打扰，点下面的按钮才会看屏幕"
                textSize = 15f
                setTextColor(Color.parseColor("#57534E"))
                setPadding(0, pad / 2, 0, pad / 2)
            },
        )

        column.addView(actionButton("帮我看是不是广告", Color.parseColor("#F97316")) {
            askAi(AiVision.Task.AD_CHECK, "")
        })
        column.addView(actionButton("AI 找按钮", Color.parseColor("#10B981")) {
            askAi(AiVision.Task.FIND_BUTTON, input.text.toString())
        })
        column.addView(actionButton("发给孩子确认", Color.parseColor("#2563EB")) { sendToChild() })
        column.addView(actionButton("清除红框", Color.parseColor("#57534E")) {
            clear()
            hidePanel()
        })
        column.addView(actionButton("停止指路", Color.parseColor("#EF4444")) { onStop() })
        column.addView(actionButton("收起", Color.parseColor("#A8A29E")) { hidePanel() })

        val params = WindowManager.LayoutParams(
            (330f * density).toInt(),
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            // 面板不设 NOT_FOCUSABLE：输入框才能调出软键盘
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply { gravity = Gravity.CENTER }
        windowManager.addView(column, params)
        panel = column
    }

    private fun hidePanel() {
        panel?.let { runCatching { windowManager.removeView(it) } }
        panel = null
    }

    /** 按需识屏：先抓一帧高清真实屏幕，再交给视觉模型；请求期间只占顶部一条轻提示条 */
    private fun askAi(task: AiVision.Task, question: String) {
        hidePanel()
        showHint("AI 正在看屏幕，请稍等…", askHelp = false)
        aiFrameRequester { frame ->
            mainHandler.post {
                if (frame.isNullOrBlank()) {
                    applyVerdict(ScreenVerdict(ScreenVerdict.Status.FAILED, reason = "还没有截到屏幕画面"))
                    return@post
                }
                AiVision.analyze(config.apiBase, config.apiKey, config.model, frame, task, question.trim()) { verdict ->
                    mainHandler.post { applyVerdict(verdict) }
                }
            }
        }
    }

    /** AI 结论落地：解析成功就正常展示；出错时如实说明原因并给一键转交子女，绝不瞎猜红框 */
    private fun applyVerdict(verdict: ScreenVerdict) {
        lastAnnotationJson = ""
        tipText = ""
        if (verdict.trusted) {
            lastSummary = verdict.summary
            val box = verdict.targetBox
            if (box != null) {
                guideView?.setBoxes(listOf(toGuideBox(box.x, box.y, box.w, box.h, null)), "")
                boxesShownAt = System.currentTimeMillis()
            } else {
                guideView?.clear()
                boxesShownAt = 0L
            }
            showHint(verdict.summary, askHelp = false, warn = verdict.isRisk)
            speak(verdict.summary)
            return
        }
        // 没配 Key / 请求失败 / 解析失败 / 模型自己说没把握：严禁退回颜色猜测，屏幕上不画任何红框
        lastSummary = ""
        guideView?.clear()
        boxesShownAt = 0L
        val text: String
        val reason: String
        when (verdict.status) {
            // 只有模型真的返回 confidence == "low" 才说「没把握」，不附错误原因
            ScreenVerdict.Status.OK -> {
                text = "AI 暂时看不太准，拿不准别乱点，点这里直接发给孩子看"
                reason = ""
            }
            ScreenVerdict.Status.NOT_CONFIGURED -> {
                text = "还没有配置 AI，拿不准别乱点，点这里直接发给孩子看"
                reason = "原因：${verdict.reason.ifBlank { "还没有填写 API Key" }}"
            }
            else -> {
                text = "这次没看成，拿不准别乱点，点这里直接发给孩子看"
                reason = "原因：${verdict.reason.ifBlank { "未知错误" }}"
            }
        }
        showHint(text, askHelp = true, reason = reason)
        speak(text)
    }

    /** 一键转交子女：把当前真实屏幕帧和一句说明发给 Web 子女端，请他最终拍板 */
    private fun sendToChild() {
        hidePanel()
        onAskHelp(lastSummary.ifBlank { "拿不准这个页面，想请孩子帮忙看看" })
        val text = "已经发给孩子了，等孩子看过再点"
        showHint(text, askHelp = false)
        speak(text)
    }

    /** 屏幕最上方的紧凑轻提示条：可手动关闭，10 秒后自动淡出，绝不占半屏；出错时底部带一行极小灰字说明真实原因 */
    private fun showHint(text: String, askHelp: Boolean, warn: Boolean = false, reason: String = "") {
        hideHint()
        val pad = (14f * density).toInt()
        val padV = (8f * density).toInt()
        val bar = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, padV, pad, padV)
            minimumHeight = (HINT_HEIGHT_DP * density).toInt()
            background = rounded(
                if (warn) Color.parseColor("#DC2626") else Color.parseColor("#1C1917"),
                24f * density,
            )
        }
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        row.addView(
            TextView(context).apply {
                this.text = text
                textSize = 17f
                setTextColor(Color.WHITE)
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            },
        )
        if (askHelp) {
            row.addView(
                Button(context).apply {
                    this.text = "发给孩子确认"
                    textSize = 15f
                    isAllCaps = false
                    setTextColor(Color.WHITE)
                    background = rounded(Color.parseColor("#2563EB"), 20f * density)
                    minHeight = (44f * density).toInt()
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                    ).apply { marginStart = (8f * density).toInt() }
                    setOnClickListener { sendToChild() }
                },
            )
        }
        row.addView(
            TextView(context).apply {
                this.text = "✕"
                textSize = 18f
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
                setPadding(pad, 0, 0, 0)
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                )
                setOnClickListener { hideHint() }
            },
        )
        bar.addView(row)
        if (reason.isNotBlank()) {
            bar.addView(
                TextView(context).apply {
                    this.text = reason
                    textSize = 11f
                    setTextColor(Color.parseColor("#D6D3D1"))
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setPadding(0, (2f * density).toInt(), 0, 0)
                },
            )
        }

        val margin = (10f * density).toInt()
        val params = WindowManager.LayoutParams(
            (screenSize().first - margin * 2).coerceAtLeast(1),
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = margin
            y = margin
        }
        runCatching { windowManager.addView(bar, params) }
        hintBar = bar
        mainHandler.removeCallbacks(hideHintRunnable)
        mainHandler.postDelayed(hideHintRunnable, HINT_VISIBLE_MS)
    }

    private fun hideHint() {
        mainHandler.removeCallbacks(hideHintRunnable)
        val bar = hintBar ?: return
        hintBar = null
        bar.animate().alpha(0f).setDuration(300).withEndAction {
            runCatching { windowManager.removeView(bar) }
        }.start()
    }

    private fun actionButton(label: String, color: Int, onClick: () -> Unit): Button =
        Button(context).apply {
            text = label
            textSize = 19f
            setTextColor(Color.WHITE)
            isAllCaps = false
            background = rounded(color, 22f * density)
            minHeight = (52f * density).toInt()
            val margin = (8f * density).toInt()
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { setMargins(0, margin, 0, 0) }
            setOnClickListener { onClick() }
        }

    private fun rounded(color: Int, radius: Float): GradientDrawable = GradientDrawable().apply {
        setColor(color)
        cornerRadius = radius
    }

    private fun screenSize(): Pair<Int, Int> =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = windowManager.currentWindowMetrics.bounds
            bounds.width() to bounds.height()
        } else {
            val metrics = context.resources.displayMetrics
            metrics.widthPixels to metrics.heightPixels
        }

    /**
     * 子女端与 AI 给的都是「相对整张真机画面」的百分比：直接映射到整块物理屏幕，
     * 不再做 object-contain 反算，红框才与真机像素 1:1 对应。
     */
    private fun toGuideBox(
        x: Double,
        y: Double,
        w: Double,
        h: Double,
        tail: Pair<Double, Double>?,
    ): GuideBox {
        val left = x.coerceIn(0.0, 100.0).toFloat()
        val top = y.coerceIn(0.0, 100.0).toFloat()
        val width = w.coerceAtMost(100.0 - left).toFloat()
        val height = h.coerceAtMost(100.0 - top).toFloat()
        val (tailX, tailY) = tail?.let { it.first.toFloat() to it.second.toFloat() }
            ?: defaultTail(left, top, width, height)
        return GuideBox(left, top, width, height, tailX, tailY, "")
    }

    /** 缺省箭头起点：默认放在红框正上方，红框贴顶时改放正下方 */
    private fun defaultTail(x: Float, y: Float, w: Float, h: Float): Pair<Float, Float> {
        val cx = x + w / 2f
        return if (y - TAIL_GAP > 0f) {
            cx to (y - TAIL_GAP)
        } else {
            cx to (y + h + TAIL_GAP).coerceAtMost(100f)
        }
    }
}
