package com.lumiguide.parent

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * 隐藏 WebView 里的 PeerJS 联机桥：房间 ID 规则（lumiguide-${room}-child）与 HELLO / WELCOME 口令握手
 * 严格对齐 Web 端 src/utils/peerSync.ts。
 * 上行：真机实时画面 LIVE_FRAME；下行：子女端画的红框标注与清空指令。
 */
class PeerBridge(context: Context, private val listener: Listener) {
    interface Listener {
        /** connecting / waiting / connected / reconnecting / rejected / error */
        fun onStatus(status: String)
        /** 子女端下发的标注数组（百分比坐标 JSON） */
        fun onAnnotations(json: String)
        /** 子女端只发的文字提示 */
        fun onTip(text: String)
        /** 通话状态：idle / ringing / connected */
        fun onCallState(state: String)
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var pageReady = false
    private var pending: Triple<String, String, String>? = null

    private val webView: WebView = WebView(context.applicationContext).apply {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        WebView.setWebContentsDebuggingEnabled(true)
        addJavascriptInterface(JsApi(), "AndroidBridge")
        webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                pageReady = true
                pending?.let { (room, pin, elder) -> start(room, pin, elder) }
            }
        }
        loadUrl("file:///android_asset/peer_bridge.html")
    }

    /** 以长辈端身份连接子女总机；页面还没加载完时先记下来，加载完自动发起 */
    fun start(room: String, pin: String, elder: String) {
        pending = Triple(room, pin, elder)
        if (!pageReady) return
        val args = JSONObject()
            .put("room", room)
            .put("pin", pin)
            .put("elder", elder)
            .toString()
        webView.evaluateJavascript("window.LumiBridge && window.LumiBridge.start($args)", null)
    }

    /** 把一帧真机画面推给子女端（Base64 JPEG Data URL） */
    fun pushFrame(dataUrl: String) {
        if (!pageReady) return
        webView.evaluateJavascript(
            "window.LumiBridge && window.LumiBridge.sendFrame(${JSONObject.quote(dataUrl)})",
            null,
        )
    }

    /** 长辈拿不准当前页面：把当前真实屏幕帧转给子女端，请他帮忙看看 */
    fun sendAskHelp(elderName: String, summary: String, image: String?) {
        if (!pageReady) return
        val args = JSONObject()
            .put("elderName", elderName)
            .put("summary", summary)
            .put("image", image ?: JSONObject.NULL)
            .toString()
        webView.evaluateJavascript("window.LumiBridge && window.LumiBridge.askHelp($args)", null)
    }

    /** 父母已经点开目标、安卓端自动清掉了悬浮红框：通知子女端同步清空标注 */
    fun sendClearAnnotations() {
        if (!pageReady) return
        webView.evaluateJavascript("window.LumiBridge && window.LumiBridge.clearAnnotations()", null)
    }

    /** 父母点了「停止指路」：先礼貌通知子女端并主动关闭数据通道（之后由调用方延迟收尾） */
    fun sendEndCall() {
        if (!pageReady) return
        webView.evaluateJavascript("window.LumiBridge && window.LumiBridge.endCall()", null)
    }

    fun stop() {
        if (pageReady) webView.evaluateJavascript("window.LumiBridge && window.LumiBridge.stop()", null)
        webView.stopLoading()
        webView.destroy()
    }

    private inner class JsApi {
        @JavascriptInterface
        fun onStatus(status: String) {
            mainHandler.post { listener.onStatus(status) }
        }

        @JavascriptInterface
        fun onAnnotations(json: String) {
            mainHandler.post { listener.onAnnotations(json) }
        }

        @JavascriptInterface
        fun onTip(text: String) {
            mainHandler.post { listener.onTip(text) }
        }

        @JavascriptInterface
        fun onCallState(state: String) {
            mainHandler.post { listener.onCallState(state) }
        }
    }
}
