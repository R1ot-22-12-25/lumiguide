package com.lumiguide.parent

import android.content.Context

/** 首页填写的家庭配置：持久化到 SharedPreferences，下次打开不用重填 */
data class Config(
    val room: String,
    val pin: String,
    val elder: String,
    val apiKey: String,
    val apiBase: String,
    val model: String,
)

object Prefs {
    const val DEFAULT_API_BASE = "https://open.bigmodel.cn/api/paas/v4/chat/completions"
    const val DEFAULT_MODEL = "glm-4.6v-flash"

    private const val NAME = "lumiguide-parent"
    private const val KEY_ROOM = "room"
    private const val KEY_PIN = "pin"
    private const val KEY_ELDER = "elder"
    private const val KEY_API_KEY = "apiKey"
    private const val KEY_API_BASE = "apiBase"
    private const val KEY_MODEL = "model"

    fun load(context: Context): Config {
        val sp = context.getSharedPreferences(NAME, Context.MODE_PRIVATE)
        return Config(
            room = sp.getString(KEY_ROOM, "").orEmpty(),
            pin = sp.getString(KEY_PIN, "").orEmpty(),
            elder = sp.getString(KEY_ELDER, "妈妈").orEmpty().ifBlank { "妈妈" },
            apiKey = sp.getString(KEY_API_KEY, "").orEmpty(),
            apiBase = sp.getString(KEY_API_BASE, DEFAULT_API_BASE).orEmpty().ifBlank { DEFAULT_API_BASE },
            model = sp.getString(KEY_MODEL, DEFAULT_MODEL).orEmpty().ifBlank { DEFAULT_MODEL },
        )
    }

    fun save(context: Context, config: Config) {
        context.getSharedPreferences(NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_ROOM, config.room)
            .putString(KEY_PIN, config.pin)
            .putString(KEY_ELDER, config.elder)
            .putString(KEY_API_KEY, config.apiKey)
            .putString(KEY_API_BASE, config.apiBase)
            .putString(KEY_MODEL, config.model)
            .apply()
    }

    /** 与 Web 端 urlParams.ts 的规则保持一致：房间号 4–12 位字母数字，口令 4 位数字 */
    fun normalizeRoom(value: String?): String =
        value.orEmpty().uppercase().filter { it.isLetterOrDigit() }.take(12)

    fun normalizePin(value: String?): String = value.orEmpty().filter { it.isDigit() }.take(4)

    fun normalizeElder(value: String?): String = value.orEmpty().replace(Regex("\\s+"), "").take(8)

    fun isValid(room: String, pin: String): Boolean =
        room.length in 4..12 && pin.length == 4
}
