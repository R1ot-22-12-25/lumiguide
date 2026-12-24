package com.lumiguide.parent

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

/**
 * 极简适老化首页：房间号 / 亲情口令 / 称呼 / 智谱 API Key，
 * 两个超大按钮「一键开启悬浮指路（呼叫孩子）」与「停止指路」，
 * 并支持 NFC 贴纸 lumiguide://call?room=...&pin=...&elder=妈妈 一碰直呼。
 */
class MainActivity : AppCompatActivity() {
    private lateinit var statusView: TextView
    private lateinit var roomInput: EditText
    private lateinit var pinInput: EditText
    private lateinit var elderInput: EditText
    private lateinit var apiKeyInput: EditText
    private lateinit var apiBaseInput: EditText
    private lateinit var modelInput: EditText

    private val projectionLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val data = result.data
            if (result.resultCode == Activity.RESULT_OK && data != null) {
                val intent = Intent(this, ScreenCaptureService::class.java).apply {
                    putExtra(ScreenCaptureService.EXTRA_RESULT_CODE, result.resultCode)
                    putExtra(ScreenCaptureService.EXTRA_RESULT_DATA, data)
                }
                ContextCompat.startForegroundService(this, intent)
                setStatus("已开启，正在呼叫孩子…")
                // 退到后台，让长辈直接看到自己的桌面与微信
                moveTaskToBack(true)
            } else {
                setStatus("没有获得屏幕采集权限，无法开始指路")
            }
        }

    private val overlayLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
            if (Settings.canDrawOverlays(this)) {
                launchProjection()
            } else {
                setStatus(getString(R.string.overlay_permission_hint))
            }
        }

    private val scanLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val text = result.data?.getStringExtra("SCAN_RESULT")
            if (!text.isNullOrBlank()) applyLink(text)
        }

    private val notificationLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { /* 通知权限可选，不阻塞主流程 */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        statusView = findViewById(R.id.tvStatus)
        roomInput = findViewById(R.id.etRoom)
        pinInput = findViewById(R.id.etPin)
        elderInput = findViewById(R.id.etElder)
        apiKeyInput = findViewById(R.id.etApiKey)
        apiBaseInput = findViewById(R.id.etApiBase)
        modelInput = findViewById(R.id.etModel)

        val config = Prefs.load(this)
        roomInput.setText(config.room)
        pinInput.setText(config.pin)
        elderInput.setText(config.elder)
        apiKeyInput.setText(config.apiKey)
        apiBaseInput.setText(config.apiBase)
        modelInput.setText(config.model)

        findViewById<Button>(R.id.btnStart).setOnClickListener { tryStart() }
        findViewById<Button>(R.id.btnStop).setOnClickListener {
            // 先让服务礼貌通知子女端并主动关闭连接，约 200ms 后再停服务、移除悬浮窗、销毁 WebView
            ScreenCaptureService.requestStop()
            setStatus("已停止指路")
        }
        findViewById<Button>(R.id.btnScan).setOnClickListener { startScan() }

        if (savedInstanceState == null) handleDeepLink(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleDeepLink(intent)
    }

    override fun onResume() {
        super.onResume()
        setStatus(if (ScreenCaptureService.isRunning) ScreenCaptureService.statusText else "准备就绪")
    }

    /** NFC 贴纸一碰直呼：自动回填房间信息并准备发起呼叫 */
    private fun handleDeepLink(intent: Intent?) {
        val data = intent?.data ?: return
        if (data.scheme != "lumiguide" || data.host != "call") return
        val room = Prefs.normalizeRoom(data.getQueryParameter("room"))
        val pin = Prefs.normalizePin(data.getQueryParameter("pin"))
        val elder = Prefs.normalizeElder(data.getQueryParameter("elder"))
        if (!Prefs.isValid(room, pin)) {
            setStatus("碰一碰的贴纸信息不完整，请让孩子重新写一张")
            return
        }
        roomInput.setText(room)
        pinInput.setText(pin)
        if (elder.isNotBlank()) elderInput.setText(elder)
        saveConfig()
        if (Settings.canDrawOverlays(this)) {
            setStatus("已通过贴纸唤醒，正在呼叫孩子…")
            launchProjection()
        } else {
            setStatus("已识别贴纸（房间 $room），点下面的绿色大按钮开始指路")
        }
    }

    private fun tryStart() {
        val room = Prefs.normalizeRoom(roomInput.text.toString())
        val pin = Prefs.normalizePin(pinInput.text.toString())
        val elder = Prefs.normalizeElder(elderInput.text.toString()).ifBlank { "妈妈" }
        roomInput.setText(room)
        pinInput.setText(pin)
        elderInput.setText(elder)
        if (!Prefs.isValid(room, pin)) {
            setStatus("请先填好家庭房间号（4–12 位）和 4 位亲情口令")
            return
        }
        saveConfig()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, R.string.overlay_permission_hint, Toast.LENGTH_LONG).show()
            setStatus(getString(R.string.overlay_permission_hint))
            overlayLauncher.launch(
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")),
            )
            return
        }
        launchProjection()
    }

    private fun launchProjection() {
        val manager = getSystemService(MediaProjectionManager::class.java)
        projectionLauncher.launch(manager.createScreenCaptureIntent())
    }

    private fun saveConfig() {
        Prefs.save(
            this,
            Config(
                room = Prefs.normalizeRoom(roomInput.text.toString()),
                pin = Prefs.normalizePin(pinInput.text.toString()),
                elder = Prefs.normalizeElder(elderInput.text.toString()).ifBlank { "妈妈" },
                apiKey = apiKeyInput.text.toString().trim(),
                apiBase = apiBaseInput.text.toString().trim().ifBlank { Prefs.DEFAULT_API_BASE },
                model = modelInput.text.toString().trim().ifBlank { Prefs.DEFAULT_MODEL },
            ),
        )
    }

    /** 扫码：优先调用系统里已装的扫码应用，没有就退回到粘贴链接 */
    private fun startScan() {
        try {
            scanLauncher.launch(Intent("com.google.zxing.client.android.SCAN"))
        } catch (_: ActivityNotFoundException) {
            showPasteDialog()
        }
    }

    private fun showPasteDialog() {
        val input = EditText(this).apply {
            hint = "把链接粘贴到这里"
            setPadding(48, 32, 48, 32)
        }
        AlertDialog.Builder(this)
            .setTitle("粘贴链接")
            .setMessage("把孩子在「真机联机 / NFC」里发来的链接粘贴到下面")
            .setView(input)
            .setPositiveButton("确定") { _, _ -> applyLink(input.text.toString()) }
            .setNegativeButton("取消", null)
            .show()
    }

    /** 同时兼容 lumiguide://call 贴纸链接与 Web 端 ?mode=parent&room=... 链接 */
    private fun applyLink(text: String) {
        val room = Prefs.normalizeRoom(param(text, "room"))
        val pin = Prefs.normalizePin(param(text, "pin"))
        val elder = Prefs.normalizeElder(param(text, "elder"))
        if (!Prefs.isValid(room, pin)) {
            setStatus("链接里没有完整的房间号和 4 位亲情口令")
            return
        }
        roomInput.setText(room)
        pinInput.setText(pin)
        if (elder.isNotBlank()) elderInput.setText(elder)
        saveConfig()
        setStatus("已填好家庭信息，点绿色大按钮开始指路")
    }

    private fun param(text: String, name: String): String {
        val match = Regex("[?&]$name=([^&#]*)").find(text) ?: return ""
        return Uri.decode(match.groupValues[1])
    }

    private fun setStatus(text: String) {
        statusView.text = text
    }
}
