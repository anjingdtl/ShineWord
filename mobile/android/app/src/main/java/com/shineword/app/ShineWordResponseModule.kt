package com.shineword.app

import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import android.os.Build
import android.view.HapticFeedbackConstants
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Preloaded per-theme short cues (SoundPool) and API 24+ haptic constants. */
class ShineWordResponseModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "ShineWordResponse"

    private val audio get() = ctx.getSystemService(AudioManager::class.java)
    private val soundPool: SoundPool by lazy {
        SoundPool.Builder()
            .setMaxStreams(8)
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build(),
            )
            .build()
    }
    private val sounds = HashMap<String, Int>()
    private var loaded = false

    override fun getConstants(): MutableMap<String, Any> =
        hashMapOf("v2UiMode" to BuildConfig.SHINE_V2_UI_MODE)

    override fun initialize() {
        super.initialize()
        preloadCues()
    }

    private fun preloadCues() {
        if (loaded) return
        loaded = true
        val entries = mapOf(
            "ink_tap" to R.raw.cue_ink_tap,
            "ink_roll_tick" to R.raw.cue_ink_roll_tick,
            "ink_success" to R.raw.cue_ink_success,
            "ink_crit" to R.raw.cue_ink_crit,
            "ink_fail" to R.raw.cue_ink_fail,
            "ink_gain" to R.raw.cue_ink_gain,
            "ink_hit" to R.raw.cue_ink_hit,
            "ink_charge_tick" to R.raw.cue_ink_charge_tick,
            "fantasy_tap" to R.raw.cue_fantasy_tap,
            "fantasy_roll_tick" to R.raw.cue_fantasy_roll_tick,
            "fantasy_success" to R.raw.cue_fantasy_success,
            "fantasy_crit" to R.raw.cue_fantasy_crit,
            "fantasy_fail" to R.raw.cue_fantasy_fail,
            "fantasy_gain" to R.raw.cue_fantasy_gain,
            "fantasy_hit" to R.raw.cue_fantasy_hit,
            "fantasy_charge_tick" to R.raw.cue_fantasy_charge_tick,
            "manga_tap" to R.raw.cue_manga_tap,
            "manga_roll_tick" to R.raw.cue_manga_roll_tick,
            "manga_success" to R.raw.cue_manga_success,
            "manga_crit" to R.raw.cue_manga_crit,
            "manga_fail" to R.raw.cue_manga_fail,
            "manga_gain" to R.raw.cue_manga_gain,
            "manga_hit" to R.raw.cue_manga_hit,
            "manga_charge_tick" to R.raw.cue_manga_charge_tick,
            "scifi_tap" to R.raw.cue_scifi_tap,
            "scifi_roll_tick" to R.raw.cue_scifi_roll_tick,
            "scifi_success" to R.raw.cue_scifi_success,
            "scifi_crit" to R.raw.cue_scifi_crit,
            "scifi_fail" to R.raw.cue_scifi_fail,
            "scifi_gain" to R.raw.cue_scifi_gain,
            "scifi_hit" to R.raw.cue_scifi_hit,
            "scifi_charge_tick" to R.raw.cue_scifi_charge_tick,
        )
        for ((key, resId) in entries) {
            try {
                sounds[key] = soundPool.load(ctx, resId, 1)
            } catch (_: RuntimeException) {
                // A missing/failed clip never blocks UI interaction.
            }
        }
    }

    private fun audible(): Boolean = audio?.let {
        it.ringerMode == AudioManager.RINGER_MODE_NORMAL &&
            it.getStreamVolume(AudioManager.STREAM_MUSIC) > 0
    } == true

    private fun hapticAllowed(): Boolean = audio?.let {
        it.ringerMode != AudioManager.RINGER_MODE_SILENT
    } == true

    @ReactMethod
    fun haptic(kind: String, weight: Double) {
        ctx.runOnUiQueueThread {
            val view = ctx.currentActivity?.window?.decorView ?: return@runOnUiQueueThread
            if (!view.hasWindowFocus() || !hapticAllowed()) return@runOnUiQueueThread
            val feedback = when {
                Build.VERSION.SDK_INT >= 30 && kind == "error" -> HapticFeedbackConstants.REJECT
                Build.VERSION.SDK_INT >= 30 && kind == "success" -> HapticFeedbackConstants.CONFIRM
                kind == "heavy" || kind == "error" -> HapticFeedbackConstants.LONG_PRESS
                weight < 0.95 || kind == "light" -> HapticFeedbackConstants.CLOCK_TICK
                weight > 1.1 -> HapticFeedbackConstants.CONTEXT_CLICK
                else -> HapticFeedbackConstants.KEYBOARD_TAP
            }
            view.performHapticFeedback(feedback)
        }
    }

    @ReactMethod
    fun playCue(themeId: String, cueKind: String) {
        if (!audible() || ctx.currentActivity?.hasWindowFocus() != true) return
        preloadCues()
        val id = sounds["${themeId}_${cueKind}"] ?: return
        val volume = when (cueKind) {
            "hit", "crit" -> 0.95f
            "charge_tick", "tap" -> 0.65f
            else -> 0.85f
        }
        try {
            soundPool.play(id, volume, volume, 1, 0, 1f)
        } catch (_: RuntimeException) {
            // Sound is optional feedback.
        }
    }

    override fun invalidate() {
        try { soundPool.release() } catch (_: RuntimeException) {}
        super.invalidate()
    }
}
