package com.shineword.app

import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Handler
import android.os.Looper
import android.view.HapticFeedbackConstants
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Opt-in, one-shot feedback. No permission, background work, or volume changes. */
class ShineWordResponseModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "ShineWordResponse"

    @ReactMethod
    fun afterDecision(rolled: Boolean, sealed: Boolean) {
        if (!rolled && !sealed) return
        ctx.runOnUiQueueThread {
            val window = ctx.currentActivity?.window ?: return@runOnUiQueueThread
            if (!window.decorView.hasWindowFocus()) return@runOnUiQueueThread
            if (rolled) window.decorView.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
            if (sealed) {
                val tone = runCatching { ToneGenerator(AudioManager.STREAM_MUSIC, 18) }.getOrNull()
                    ?: return@runOnUiQueueThread
                Handler(Looper.getMainLooper()).postDelayed({ tone.release() }, 370)
                tone.startTone(ToneGenerator.TONE_PROP_ACK, 170)
            }
        }
    }
}
