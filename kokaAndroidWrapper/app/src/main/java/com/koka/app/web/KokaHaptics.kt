package com.koka.app.web

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/**
 * Direct Vibrator haptics with four strength levels. The injected JS classifies every
 * tap into one of these kinds:
 *
 *   tick    -> LIGHT    nav, tabs, cards, pills, toggles, any other clickable
 *   key     -> MEDIUM   regular buttons
 *   confirm -> STRONG   save / add / sync / import / confirm / "+"
 *   reject  -> REJECT   delete / remove / clear / reset / sign out (double pulse)
 *
 * Tuning: remap a level by changing the constants below (TICK < CLICK < HEAVY_CLICK).
 * If everything still feels weak on your phone, set USE_PREDEFINED = false to play plain
 * amplitude pulses instead of the OEM's built-in effects.
 */
object KokaHaptics {
    private const val USE_PREDEFINED = true

    // Predefined effects (Android 10+)
    private const val EFFECT_LIGHT = VibrationEffect.EFFECT_TICK
    private const val EFFECT_MEDIUM = VibrationEffect.EFFECT_CLICK
    private const val EFFECT_STRONG = VibrationEffect.EFFECT_HEAVY_CLICK
    private const val EFFECT_REJECT = VibrationEffect.EFFECT_DOUBLE_CLICK

    // Fallback pulses: (duration ms, amplitude 1..255)
    private const val LIGHT_MS = 14L
    private const val LIGHT_AMP = 150
    private const val MEDIUM_MS = 22L
    private const val MEDIUM_AMP = 220
    private const val STRONG_MS = 34L
    private const val STRONG_AMP = 255

    private val REJECT_TIMINGS = longArrayOf(0, 28, 45, 28)
    private val REJECT_AMPLITUDES = intArrayOf(0, 255, 0, 255)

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
            v.vibrate(
                when (kind) {
                    "tick" -> LIGHT_MS
                    "confirm", "reject" -> STRONG_MS
                    else -> MEDIUM_MS
                },
            )
            return
        }

        if (USE_PREDEFINED && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val id = when (kind) {
                "tick" -> EFFECT_LIGHT
                "confirm" -> EFFECT_STRONG
                "reject" -> EFFECT_REJECT
                else -> EFFECT_MEDIUM
            }
            v.vibrate(VibrationEffect.createPredefined(id))
            return
        }

        val hasAmp = v.hasAmplitudeControl()
        val effect = when (kind) {
            "tick" -> pulse(LIGHT_MS, LIGHT_AMP, hasAmp)
            "confirm" -> pulse(STRONG_MS, STRONG_AMP, hasAmp)
            "reject" -> if (hasAmp) {
                VibrationEffect.createWaveform(REJECT_TIMINGS, REJECT_AMPLITUDES, -1)
            } else {
                VibrationEffect.createWaveform(REJECT_TIMINGS, -1)
            }
            else -> pulse(MEDIUM_MS, MEDIUM_AMP, hasAmp)
        }
        v.vibrate(effect)
    }

    private fun pulse(ms: Long, amplitude: Int, hasAmplitudeControl: Boolean): VibrationEffect =
        VibrationEffect.createOneShot(
            ms,
            if (hasAmplitudeControl) amplitude else VibrationEffect.DEFAULT_AMPLITUDE,
        )
}
