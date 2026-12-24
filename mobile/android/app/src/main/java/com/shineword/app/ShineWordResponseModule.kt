package com.shineword.app

import android.media.*
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.HapticFeedbackConstants
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import kotlin.math.*

/** One-shot UI impacts, no service, permissions or system volume changes. */
class ShineWordResponseModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "ShineWordResponse"
    private val audio get() = ctx.getSystemService(AudioManager::class.java)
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

    // Damped transients. The resonator, decay and noise floor define each material.
    @ReactMethod
    fun playCue(themeId: String, cueKind: String) {
        if (!audible() || ctx.currentActivity?.hasWindowFocus() != true) return
        val pack = listOf("ink", "fantasy", "manga", "scifi").indexOf(themeId)
        val kind = listOf("tap","roll_tick","success","crit","fail","gain","hit","charge_tick").indexOf(cueKind)
        if (pack < 0 || kind < 0) return
        val ms = intArrayOf(35,90,145,210,120,115,95,23)[kind]
        val frequency = doubleArrayOf(630.0,410.0,1310.0,1630.0,245.0,1120.0,135.0,820.0)[kind] *
            doubleArrayOf(1.0,0.79,1.28,1.58)[pack]
        val samples = ShortArray(ms * 16) { i ->
            val u = i / (ms * 16.0)
            val phase = 2 * PI * frequency * i / 16000
            val noise = sin(i * 117.31 + i * i * 0.037)
            val impact = when (pack) {
                0 -> sin(phase) + .32 * sin(phase * 2.71) + .15 * noise
                1 -> sin(phase) + .48 * sin(phase * 4.13) + .26 * sin(phase * 1.47)
                2 -> .67 * sign(sin(phase * (1 - .43 * u))) + .43 * noise
                else -> sin(phase * (1 + .16 * u)) * cos(phase * .09)
            }
            (4800 * impact * exp(-u * 6) * min(1.0, i / 12.0)).toInt().toShort()
        }
        var track: AudioTrack? = null
        try {
            val player = AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(AudioFormat.Builder().setSampleRate(16000).setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(samples.size * 2).build()
            track = player
            player.write(samples, 0, samples.size)
            player.play()
            Handler(Looper.getMainLooper()).postDelayed({ player.release() }, ms + 120L)
        } catch (_: RuntimeException) { track?.release() }
    }
}
