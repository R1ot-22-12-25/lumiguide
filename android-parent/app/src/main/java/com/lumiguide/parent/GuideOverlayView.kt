package com.lumiguide.parent

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PointF
import android.graphics.RectF
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.view.View
import kotlin.math.hypot
import kotlin.math.sin

/**
 * 一条待绘制的指引：相对整屏的百分比坐标（0–100，x/y 为左上角）+ 箭头起点 + 提示语。
 * 百分比来自子女端在真机画面内容矩形上量的框，也来自 AI 识屏返回的 targetBox，都与整屏像素 1:1 对应。
 */
data class GuideBox(
    val x: Float,
    val y: Float,
    val w: Float,
    val h: Float,
    val tailX: Float,
    val tailY: Float,
    val message: String,
)

/**
 * 画在所有 App 最顶层的不拦截触摸指引层：
 * 脉冲闪烁红框（1.1s）+ 跳动箭头（0.8s）+ 顶部紧凑大字气泡。
 * 整层是 NOT_TOUCHABLE 的，父母的手指可以直接穿透红框点到下面真实的 App 按钮。
 */
class GuideOverlayView(context: Context) : View(context) {
    private val density = context.resources.displayMetrics.density
    private val red = Color.parseColor("#EF4444")
    private val strokeWidth = 5f * density
    private val corner = 12f * density

    private val boxPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = this@GuideOverlayView.strokeWidth
        color = red
    }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = Color.argb(28, 239, 68, 68)
    }
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = this@GuideOverlayView.strokeWidth
    }
    private val arrowHalo = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 12f * density
        color = Color.WHITE
        strokeCap = Paint.Cap.ROUND
    }
    private val arrowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 6f * density
        color = red
        strokeCap = Paint.Cap.ROUND
    }
    private val headPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = red }
    private val bubblePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = red }
    private val textPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = 22f * density
        isFakeBoldText = true
    }

    private var boxes: List<GuideBox> = emptyList()
    private var bubbleText: String = ""
    private var startedAt = System.currentTimeMillis()

    fun setBoxes(next: List<GuideBox>, text: String) {
        animate().cancel()
        alpha = 1f
        boxes = next
        bubbleText = text
        startedAt = System.currentTimeMillis()
        invalidate()
    }

    fun clear() {
        boxes = emptyList()
        bubbleText = ""
        invalidate()
    }

    /** 红框自动消失：先淡出再清空，画面不会突然跳一下 */
    fun fadeOut() {
        animate().alpha(0f).setDuration(320).withEndAction {
            clear()
            alpha = 1f
        }.start()
    }

    /**
     * 百分比 → 像素：直接用本视图自身的 width / height 换算。
     * 悬浮层是铺满整屏（挖孔屏、状态栏都算在内）的窗口，所以不需要再额外加减状态栏高度。
     */
    private fun rectOf(box: GuideBox): RectF = RectF(
        box.x / 100f * width,
        box.y / 100f * height,
        (box.x + box.w) / 100f * width,
        (box.y + box.h) / 100f * height,
    )

    private fun tailOf(box: GuideBox): PointF = PointF(
        box.tailX / 100f * width,
        box.tailY / 100f * height,
    )

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (boxes.isEmpty() && bubbleText.isBlank()) return
        val elapsed = System.currentTimeMillis() - startedAt
        val pulse = 0.5f + 0.5f * sin(elapsed % 1100L / 1100f * 2f * Math.PI.toFloat())
        val ringPhase = elapsed % 1100L / 1100f
        val bounce = sin(elapsed % 800L / 800f * 2f * Math.PI.toFloat()) * 10f * density
        boxes.forEach { drawBox(canvas, it, pulse, ringPhase, bounce) }
        drawBubble(canvas)
        postInvalidateOnAnimation()
    }

    private fun drawBox(canvas: Canvas, box: GuideBox, pulse: Float, ringPhase: Float, bounce: Float) {
        val rect = rectOf(box)
        boxPaint.alpha = (120 + 135 * pulse).toInt()
        canvas.drawRoundRect(rect, corner, corner, fillPaint)
        canvas.drawRoundRect(rect, corner, corner, boxPaint)

        // 向外扩散的脉冲环
        val grow = ringPhase * 18f * density
        ringPaint.alpha = ((1f - ringPhase) * 150).toInt()
        canvas.drawRoundRect(
            RectF(rect.left - grow, rect.top - grow, rect.right + grow, rect.bottom + grow),
            corner + grow,
            corner + grow,
            ringPaint,
        )

        drawArrow(canvas, rect, tailOf(box), bounce)
    }

    /** 箭头从 tail 指向红框最近的边，并沿着指向来回跳动 */
    private fun drawArrow(canvas: Canvas, rect: RectF, tail: PointF, bounce: Float) {
        val targetX = tail.x.coerceIn(rect.left, rect.right)
        val targetY = tail.y.coerceIn(rect.top, rect.bottom)
        val dx = targetX - tail.x
        val dy = targetY - tail.y
        val length = hypot(dx, dy)
        if (length < 2f * density) return
        val ux = dx / length
        val uy = dy / length
        val startX = tail.x + ux * bounce
        val startY = tail.y + uy * bounce
        val endX = targetX + ux * bounce
        val endY = targetY + uy * bounce

        canvas.drawLine(startX, startY, endX, endY, arrowHalo)
        canvas.drawLine(startX, startY, endX, endY, arrowPaint)

        val head = 22f * density
        val px = -uy
        val py = ux
        val path = Path().apply {
            moveTo(endX + ux * head * 0.4f, endY + uy * head * 0.4f)
            lineTo(endX - ux * head + px * head * 0.55f, endY - uy * head + py * head * 0.55f)
            lineTo(endX - ux * head - px * head * 0.55f, endY - uy * head - py * head * 0.55f)
            close()
        }
        canvas.drawPath(path, headPaint)
    }

    /** 顶部紧凑大字气泡；红框落在顶部区域时改停靠底部，避免遮住要点的按钮 */
    private fun drawBubble(canvas: Canvas) {
        val text = bubbleText.ifBlank { boxes.lastOrNull()?.message.orEmpty() }
        if (text.isBlank()) return
        val maxWidth = (width - 40f * density).toInt().coerceAtLeast(1)
        val measured = buildLayout(text, maxWidth, Layout.Alignment.ALIGN_NORMAL)
        var maxLine = 0f
        for (i in 0 until measured.lineCount) maxLine = maxOf(maxLine, measured.getLineWidth(i))
        val textLayout = buildLayout(text, maxLine.toInt().coerceAtLeast(1), Layout.Alignment.ALIGN_CENTER)

        val padH = 22f * density
        val padV = 16f * density
        val boxWidth = maxLine + padH * 2
        val boxHeight = textLayout.height + padV * 2
        val nearTop = boxes.any { it.y < 25f }
        val top = if (nearTop) height - boxHeight - 56f * density else 56f * density
        val left = ((width - boxWidth) / 2f).coerceAtLeast(8f * density)

        canvas.drawRoundRect(RectF(left, top, left + boxWidth, top + boxHeight), 26f * density, 26f * density, bubblePaint)
        canvas.save()
        canvas.translate(left + padH, top + padV)
        textLayout.draw(canvas)
        canvas.restore()
    }

    private fun buildLayout(text: String, width: Int, alignment: Layout.Alignment): StaticLayout =
        StaticLayout.Builder.obtain(text, 0, text.length, textPaint, width)
            .setAlignment(alignment)
            .setLineSpacing(0f, 1.15f)
            .build()
}
