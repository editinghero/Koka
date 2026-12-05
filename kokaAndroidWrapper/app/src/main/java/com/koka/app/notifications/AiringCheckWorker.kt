package com.koka.app.notifications

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import java.util.concurrent.TimeUnit

class AiringCheckWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    // The periodic job and the exact-time job can fire together; run one at a time
    // so the same episode is never notified twice.
    override suspend fun doWork(): Result = runLock.withLock {
        withContext(Dispatchers.IO) { runCheck() }
    }

    private suspend fun runCheck(): Result {
        if (!KokaNotificationHelper.hasPermission(applicationContext)) {
            return Result.success()
        }

        val store = AiringSyncStore(applicationContext)
        val snapshot = store.readSnapshot()

        // Quiet hours (device local time): skip the network work entirely and make
        // sure a job is waiting for when quiet hours end.
        if (isQuietHours(System.currentTimeMillis())) {
            scheduleNextExact(applicationContext, snapshot.pendingJson, snapshot.notifiedJson)
            return Result.success()
        }

        val pendingObj = runCatching { JSONObject(snapshot.pendingJson) }.getOrElse { JSONObject() }
        if (pendingObj.length() == 0) {
            return Result.success()
        }

        val notifiedSet = linkedSetOf<String>()
        runCatching {
            val arr = JSONArray(snapshot.notifiedJson)
            for (i in 0 until arr.length()) {
                val key = arr.optString(i)
                if (key.isNotBlank()) notifiedSet.add(key)
            }
        }

        val bgNotifiedSet = linkedSetOf<String>()
        runCatching {
            val arr = JSONArray(snapshot.bgNotifiedJson)
            for (i in 0 until arr.length()) {
                val key = arr.optString(i)
                if (key.isNotBlank()) bgNotifiedSet.add(key)
            }
        }

        val titleByAnimeId = mutableMapOf<Int, String>()
        val iter = pendingObj.keys()
        while (iter.hasNext()) {
            val k = iter.next()
            val entry = pendingObj.optJSONObject(k) ?: continue
            val id = entry.optInt("id", 0)
            val title = entry.optString("title", "")
            if (id > 0 && title.isNotBlank()) {
                titleByAnimeId[id] = title
            }
        }

        val nowSec = System.currentTimeMillis() / 1000L
        if (titleByAnimeId.isNotEmpty()) {
            val freshEpisodes = fetchFreshAiringEpisodes(titleByAnimeId.keys.toList())
            for ((animeId, epInfo) in freshEpisodes) {
                val key = "$animeId:${epInfo.first}"
                if (key !in notifiedSet && nowSec - epInfo.second <= MAX_AGE_SEC) {
                    val obj = JSONObject().apply {
                        put("id", animeId)
                        put("episode", epInfo.first)
                        put("airingAt", epInfo.second)
                        put("title", titleByAnimeId[animeId] ?: "Koka")
                    }
                    pendingObj.put(key, obj)
                }
            }
        }

        val keysToRemove = mutableListOf<String>()
        val scanKeys = pendingObj.keys()
        while (scanKeys.hasNext()) {
            val key = scanKeys.next()
            val entry = pendingObj.optJSONObject(key) ?: continue
            val id = entry.optInt("id", 0)
            val episode = entry.optInt("episode", 0)
            val airingAt = entry.optLong("airingAt", 0L)
            val title = entry.optString("title", "Koka")

            if (airingAt <= 0L || airingAt > nowSec) continue

            keysToRemove.add(key)
            val age = nowSec - airingAt
            if (age > MAX_AGE_SEC || key in notifiedSet) continue

            notifiedSet.add(key)
            bgNotifiedSet.add(key)

            KokaNotificationHelper.showNotification(
                context = applicationContext,
                title = title,
                body = "Episode $episode ${agoText(age)}",
                tag = "aired:$key",
                targetUrl = "/anime/$id",
            )
        }

        for (k in keysToRemove) {
            pendingObj.remove(k)
        }

        val cappedNotified = notifiedSet.toList().takeLast(MAX_NOTIFIED)
        val notifiedArr = JSONArray().apply { cappedNotified.forEach { put(it) } }
        val bgNotifiedArr = JSONArray().apply { bgNotifiedSet.toList().takeLast(MAX_NOTIFIED).forEach { put(it) } }

        // Notifications are already shown at this point; make sure the "notified" record
        // is always saved even if this job gets replaced/cancelled right now.
        withContext(NonCancellable) {
            store.saveFromWorker(
                pendingJson = pendingObj.toString(),
                notifiedJson = notifiedArr.toString(),
                bgNotifiedJson = bgNotifiedArr.toString(),
            )
        }

        scheduleNextExact(applicationContext, pendingObj.toString(), notifiedArr.toString())

        return Result.success()
    }

    private fun fetchFreshAiringEpisodes(ids: List<Int>): Map<Int, Pair<Int, Long>> {
        val result = mutableMapOf<Int, Pair<Int, Long>>()
        // AniList page size is 50; cover up to MAX_CHUNKS * 50 tracked shows.
        for (chunk in ids.chunked(CHUNK_SIZE).take(MAX_CHUNKS)) {
            fetchChunk(chunk, result)
        }
        return result
    }

    private fun fetchChunk(ids: List<Int>, result: MutableMap<Int, Pair<Int, Long>>) {
        if (ids.isEmpty()) return

        runCatching {
            val conn = (URL(ANILIST_URL).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10_000
                readTimeout = 10_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
            }

            val variables = JSONObject().apply {
                put("ids", JSONArray(ids))
            }
            val payload = JSONObject().apply {
                put(
                    "query",
                    "query (\$ids: [Int]) { Page(page: 1, perPage: 50) { media(id_in: \$ids, type: ANIME) { id nextAiringEpisode { episode airingAt } } } }",
                )
                put("variables", variables)
            }

            OutputStreamWriter(conn.outputStream).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }

            if (conn.responseCode in 200..299) {
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val mediaArr = JSONObject(body)
                    .optJSONObject("data")
                    ?.optJSONObject("Page")
                    ?.optJSONArray("media")

                if (mediaArr != null) {
                    for (i in 0 until mediaArr.length()) {
                        val m = mediaArr.optJSONObject(i) ?: continue
                        val id = m.optInt("id", 0)
                        val next = m.optJSONObject("nextAiringEpisode") ?: continue
                        val ep = next.optInt("episode", 0)
                        val airingAt = next.optLong("airingAt", 0L)
                        if (id > 0 && ep > 0 && airingAt > 0L) {
                            result[id] = ep to airingAt
                        }
                    }
                }
            }
            conn.disconnect()
        }
    }

    private fun agoText(seconds: Long): String {
        if (seconds < 90L) return "just aired"
        val mins = ((seconds + 30L) / 60L).toInt()
        if (mins < 90) return "aired $mins min ago"
        val hrs = ((mins + 30) / 60)
        return "aired ${hrs}h ago"
    }

    companion object {
        private const val WORK_NAME = "koka_airing_check_90m"
        private const val LEGACY_WORK_NAME = "koka_airing_check_3h"
        private const val EXACT_WORK_NAME = "koka_airing_exact"
        private const val ANILIST_URL = "https://graphql.anilist.co"
        private const val MAX_AGE_SEC = 12L * 3600L
        private const val MAX_NOTIFIED = 400
        private const val CHUNK_SIZE = 50
        private const val MAX_CHUNKS = 4

        private const val PERIOD_MINUTES = 90L
        private const val QUIET_START_HOUR = 1 // inclusive, device local time
        private const val QUIET_END_HOUR = 7 // exclusive
        private const val EXACT_BUFFER_MS = 5_000L
        private const val MIN_EXACT_DELAY_MS = 15_000L

        private val runLock = Mutex()

        private fun networkConstraints(): Constraints =
            Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

        fun schedulePeriodic(context: Context) {
            val wm = WorkManager.getInstance(context.applicationContext)

            // Old installs still have the 3h job queued under the old name.
            wm.cancelUniqueWork(LEGACY_WORK_NAME)

            val request = PeriodicWorkRequestBuilder<AiringCheckWorker>(PERIOD_MINUTES, TimeUnit.MINUTES)
                .setConstraints(networkConstraints())
                .build()

            wm.enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }

        /**
         * Queue a one-shot check for the next episode that is due, so alerts land at air
         * time instead of waiting for the next 90 minute poll. Anything that would fire
         * during quiet hours is pushed to the moment quiet hours end.
         * (Android may still delay it a little while the phone is in Doze.)
         */
        fun scheduleNextExact(context: Context, pendingJson: String, notifiedJson: String) {
            val wm = WorkManager.getInstance(context.applicationContext)

            val pending = runCatching { JSONObject(pendingJson) }.getOrElse { JSONObject() }
            val notified = hashSetOf<String>()
            runCatching {
                val arr = JSONArray(notifiedJson)
                for (i in 0 until arr.length()) {
                    val key = arr.optString(i)
                    if (key.isNotBlank()) notified.add(key)
                }
            }

            var earliestSec = Long.MAX_VALUE
            val keys = pending.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                if (key in notified) continue
                val airingAt = pending.optJSONObject(key)?.optLong("airingAt", 0L) ?: 0L
                if (airingAt > 0L && airingAt < earliestSec) earliestSec = airingAt
            }

            if (earliestSec == Long.MAX_VALUE) {
                wm.cancelUniqueWork(EXACT_WORK_NAME)
                return
            }

            val nowMs = System.currentTimeMillis()
            var triggerMs = earliestSec * 1000L + EXACT_BUFFER_MS
            if (isQuietHours(triggerMs)) triggerMs = quietEndMs(triggerMs)
            val delayMs = (triggerMs - nowMs).coerceAtLeast(MIN_EXACT_DELAY_MS)

            val request = OneTimeWorkRequestBuilder<AiringCheckWorker>()
                .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
                .setConstraints(networkConstraints())
                .build()

            wm.enqueueUniqueWork(EXACT_WORK_NAME, ExistingWorkPolicy.REPLACE, request)
        }

        private fun hourOfDay(ms: Long): Int =
            Calendar.getInstance().apply { timeInMillis = ms }.get(Calendar.HOUR_OF_DAY)

        private fun isQuietHours(ms: Long): Boolean {
            val h = hourOfDay(ms)
            return h >= QUIET_START_HOUR && h < QUIET_END_HOUR
        }

        /** Only called for a time inside quiet hours, so QUIET_END_HOUR is later the same day. */
        private fun quietEndMs(ms: Long): Long =
            Calendar.getInstance().apply {
                timeInMillis = ms
                set(Calendar.HOUR_OF_DAY, QUIET_END_HOUR)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }.timeInMillis
    }
}
