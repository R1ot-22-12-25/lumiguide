package com.lumiguide.parent

import android.util.Log
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.SocketTimeoutException
import java.util.concurrent.TimeUnit

/** 屏幕上的一个目标区域：相对整张截图的百分比坐标（0–100），x/y 为左上角 */
data class PercentBox(val x: Double, val y: Double, val w: Double, val h: Double)

/**
 * AI 识屏结论。
 * - 只有模型自己返回 `confidence == "low"` 才算「模型没把握」；
 * - 没配 Key、请求失败、解析失败都带上真实原因（[reason]），界面据此在提示条底部加一行极小灰字，方便排错；
 * - 无论哪种情况都绝不退回颜色面积猜测去画红框挡屏。
 */
data class ScreenVerdict(
    val status: Status,
    val isRisk: Boolean = false,
    val confidence: String = "",
    val summary: String = "",
    val targetBox: PercentBox? = null,
    /** 失败时的简短原因，例如「HTTP 401 Key无效」「请求超时」「JSON解析失败」 */
    val reason: String = "",
) {
    enum class Status { OK, NOT_CONFIGURED, FAILED }

    /** 解析成功且模型没有明说没把握，就正常展示结论（只有 low 才不当结论用） */
    val trusted: Boolean
        get() = status == Status.OK && confidence != "low"
}

/**
 * 智谱视觉模型直连（OkHttp，无代理、无跨域问题）：
 * 真机当前最新一帧 + 一个明确任务 → 结构化 JSON 结论（是否有风险 / 置信度 / 大白话结论 / 目标框）。
 * 平时绝不主动识屏，只有点了悬浮球才抓帧去问。
 */
object AiVision {
    /** Logcat 固定 Tag：排错时直接过滤它就能看到状态码与响应体开头 */
    private const val TAG = "LumiGuideAI"
    /** 智谱思考型模型输出容易被默认上限截断：放宽到 1024 */
    private const val MAX_TOKENS = 1024
    /** 响应体只打印前 500 字，够排错又不刷屏 */
    private const val LOG_BODY_LIMIT = 500

    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(35, TimeUnit.SECONDS)
        .writeTimeout(35, TimeUnit.SECONDS)
        .build()

    /** 思考块：<think>...</think>（可能跨行） */
    private val THINK_BLOCK = Regex("(?s)<think>.*?</think>", RegexOption.IGNORE_CASE)

    /** 按需识屏的两类任务 */
    enum class Task(val instruction: String) {
        AD_CHECK("请判断当前页面是不是广告、诱导扣费或诈骗页面。如果是，请给出关闭入口（叉号、跳过、关闭、返回）的位置。"),
        FIND_BUTTON("请找出老人此刻最该点击的那个按钮（例如关闭广告的叉号、跳过、返回、下一步）。"),
    }

    fun analyze(
        apiBase: String,
        apiKey: String,
        model: String,
        image: String,
        task: Task,
        question: String,
        onDone: (ScreenVerdict) -> Unit,
    ) {
        if (apiKey.isBlank()) {
            onDone(ScreenVerdict(ScreenVerdict.Status.NOT_CONFIGURED, reason = "还没有填写 API Key"))
            return
        }
        val url = normalizeBaseUrl(apiBase)
        val prompt = buildString {
            append("你是「指路灯」的识屏助手，服务对象是不太会用手机的老人。\n")
            append("任务：").append(task.instruction).append("\n")
            if (question.isNotBlank()) append("老人的问题：").append(question).append("\n")
            append("只输出一个 JSON 对象，不要输出任何多余文字：\n")
            append("{\n")
            append("  \"isRisk\": true 或 false,\n")
            append("  \"confidence\": \"high\" 或 \"medium\" 或 \"low\",\n")
            append("  \"summary\": \"一句大白话结论，直接说给老人听\",\n")
            append("  \"targetBox\": {\"x\":0,\"y\":0,\"w\":0,\"h\":0} 或 null\n")
            append("}\n")
            append("坐标是相对整张截图的百分比（0–100），x/y 为左上角。")
            append("看不清或拿不准时，confidence 填 \"low\"、targetBox 填 null，不要猜。")
        }
        val content = JSONArray()
            .put(JSONObject().put("type", "image_url").put("image_url", JSONObject().put("url", image)))
            .put(JSONObject().put("type", "text").put("text", prompt))
        val body = JSONObject()
            .put("model", model)
            .put("temperature", 0.1)
            .put("messages", JSONArray().put(JSONObject().put("role", "user").put("content", content)))
        // 智谱思考型模型：放宽 max_tokens，避免结论被截断成半截 JSON
        if (isZhipu(url)) body.put("max_tokens", MAX_TOKENS)

        val request = Request.Builder()
            .url(url)
            .addHeader("Authorization", "Bearer $apiKey")
            .post(body.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()

        Log.i(TAG, "识屏请求 ${task.name}：$url，模型 $model")

        client.newCall(request).enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) {
                val reason = if (e is SocketTimeoutException) "请求超时" else "网络不通"
                Log.w(TAG, "请求失败：${e.javaClass.simpleName} ${e.message}")
                onDone(ScreenVerdict(ScreenVerdict.Status.FAILED, reason = reason))
            }

            override fun onResponse(call: Call, response: Response) {
                response.use {
                    val text = it.body?.string().orEmpty()
                    Log.i(TAG, "HTTP ${it.code}，响应前 $LOG_BODY_LIMIT 字：${text.take(LOG_BODY_LIMIT)}")
                    if (!it.isSuccessful) {
                        onDone(ScreenVerdict(ScreenVerdict.Status.FAILED, reason = httpReason(it.code)))
                        return
                    }
                    onDone(parse(text))
                }
            }
        })
    }

    /** 去掉末尾多余空格和斜杠；已以 /chat/completions 结尾就直接用，否则自动补上 */
    private fun normalizeBaseUrl(raw: String): String {
        var url = raw.trim()
        if (url.isBlank()) url = Prefs.DEFAULT_API_BASE
        while (url.endsWith("/")) url = url.dropLast(1)
        return if (url.endsWith("/chat/completions")) url else "$url/chat/completions"
    }

    private fun isZhipu(url: String): Boolean =
        url.contains("bigmodel.cn", ignoreCase = true) || url.contains("zhipu", ignoreCase = true)

    /** HTTP 状态码 → 一句极短的大白话原因 */
    private fun httpReason(code: Int): String = when (code) {
        401, 403 -> "HTTP $code Key无效"
        404 -> "HTTP 404 地址错误"
        408 -> "HTTP 408 请求超时"
        429 -> "HTTP 429 请求太频繁"
        else -> "HTTP $code 接口报错"
    }

    private fun parse(text: String): ScreenVerdict {
        val content = try {
            JSONObject(text)
                .optJSONArray("choices")
                ?.optJSONObject(0)
                ?.optJSONObject("message")
                ?.optString("content")
                .orEmpty()
        } catch (_: Exception) {
            return ScreenVerdict(ScreenVerdict.Status.FAILED, reason = "JSON解析失败")
        }
        val json = extractJson(content)
            ?: return ScreenVerdict(ScreenVerdict.Status.FAILED, reason = "JSON解析失败")
        return try {
            val obj = JSONObject(json)
            val summary = obj.optString("summary", "").trim()
            if (summary.isBlank() || summary == "null") {
                ScreenVerdict(ScreenVerdict.Status.FAILED, reason = "AI 没有给出结论")
            } else {
                // 解析成功且 summary 非空就正常展示：不要因为缺字段就轻易判成兜底
                ScreenVerdict(
                    status = ScreenVerdict.Status.OK,
                    isRisk = obj.optBoolean("isRisk", false),
                    confidence = obj.optString("confidence", "").trim().lowercase(),
                    summary = summary,
                    targetBox = toBox(obj.optJSONObject("targetBox")),
                )
            }
        } catch (_: Exception) {
            ScreenVerdict(ScreenVerdict.Status.FAILED, reason = "JSON解析失败")
        }
    }

    /**
     * 模型输出常常夹带 <think>...</think> 思考块或 ```json 代码块标记：
     * 先把它们剥掉，再截取第一个 { 到最后一个 } 之间的子串交给 JSONObject。
     */
    private fun extractJson(content: String): String? {
        if (content.isBlank()) return null
        var text = THINK_BLOCK.replace(content, " ")
        // 只剩收尾标签（思考块没成对）时，从它之后开始取
        val close = text.lastIndexOf("</think>", ignoreCase = true)
        if (close >= 0) text = text.substring(close + "</think>".length)
        text = text.replace("```json", " ").replace("```JSON", " ").replace("```", " ")
        val start = text.indexOf('{')
        val end = text.lastIndexOf('}')
        if (start < 0 || end <= start) return null
        return text.substring(start, end + 1)
    }

    private fun toBox(value: JSONObject?): PercentBox? {
        if (value == null) return null
        if (!value.has("x") || !value.has("y") || !value.has("w") || !value.has("h")) return null
        val x = value.optDouble("x", -1.0)
        val y = value.optDouble("y", -1.0)
        val w = value.optDouble("w", -1.0)
        val h = value.optDouble("h", -1.0)
        if (x < 0 || y < 0 || w <= 0 || h <= 0) return null
        val left = x.coerceIn(0.0, 100.0)
        val top = y.coerceIn(0.0, 100.0)
        return PercentBox(left, top, w.coerceAtMost(100.0 - left), h.coerceAtMost(100.0 - top))
    }
}
