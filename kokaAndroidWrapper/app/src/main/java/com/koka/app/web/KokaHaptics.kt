package com.koka.app.web

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/**
 * Direct Vibrator haptics. Much stronger than View.performHapticFeedback(), which only
 * plays the system's lightest "tick" constants and obeys the system touch-feedback toggle.
 *
 * Tuning: if clicks still feel weak on your phone, set USE_PREDEFINED = false. That plays
 * plain amplitude pulses (values below) instead of the OEM's built-in click effects.
 */
object KokaHaptics {
    private const val USE_PREDEFINED = true

    // Fallback pulses: (duration ms, amplitude 1..255)
    private const val TICK_MS = 20L
    private const val TICK_AMP = 220
    private const val CONFIRM_MS = 32L
    private const val CONFIRM_AMP = 255

    @Volatile
    private var cached: Vibrator? = null

    private fun vibrator(context: Context): Vibrator? {
        cached?.let { return it }
        val app = context.applicationContext
        val v: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (app.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            app.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
        cached = v
        return v
    }

    /** Returns true if a vibration was played, false if the caller should fall back. */
    fun play(context: Context, kind: String): Boolean {
        val v = vibrator(context)?.takeIf { it.hasVibrator() } ?: return false
        return runCatching { vibrate(v, kind) }.isSuccess
    }

    private fun vibrate(v: Vibrator, kind: String) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            @Suppress("DEPRECATION")
            v.vibrate(if (kind == "confirm" || kind == "reject") CONFIRM_MS else TICK_MS)
            return
        }

        if (USE_PREDEFINED && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val id = when (kind) {
                "confirm" -> VibrationEffect.EFFECT_HEAVY_CLICK
                "reject" -> VibrationEffect.EFFECT_DOUBLE_CLICK
                else -> VibrationEffect.EFFECT_CLICK
            }
            v.vibrate(VibrationEffect.createPredefined(id))
            return
        }

        val hasAmp = v.hasAmplitudeControl()
        val effect = when (kind) {
            "confirm" -> if (hasAmp) {
                VibrationEffect.createOneShot(CONFIRM_MS, CONFIRM_AMP)
            } else {
                VibrationEffect.createOneShot(CONFIRM_MS, VibrationEffect.DEFAULT_AMPLITUDE)
            }
            "reject" -> if (hasAmp) {
                VibrationEffect.createWaveform(
                    longArrayOf(0, 26, 45, 26),
                    intArrayOf(0, 255, 0, 255),
                    -1,
                )
            } else {
                VibrationEffect.createWaveform(longArrayOf(0, 26, 45, 26), -1)
            }
            else -> if (hasAmp) {
                VibrationEffect.createOneShot(TICK_MS, TICK_AMP)
            } else {
                VibrationEffect.createOneShot(TICK_MS, VibrationEffect.DEFAULT_AMPLITUDE)
            }
        }
        v.vibrate(effect)
    }
}
