package com.turantoprak.vitaldeck

import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.*
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDateTime
import java.time.Period
import java.time.ZoneId
import java.time.temporal.ChronoUnit

@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    companion object {
        private const val PROVIDER_PKG = "com.google.android.apps.healthdata"
        private var launcher: ActivityResultLauncher<Set<String>>? = null
        private var pendingCall: PluginCall? = null

        val CORE_PERMISSIONS: Set<String> = setOf(
            HealthPermission.getReadPermission(SleepSessionRecord::class),
            HealthPermission.getReadPermission(HeartRateRecord::class),
            HealthPermission.getReadPermission(RestingHeartRateRecord::class),
            HealthPermission.getReadPermission(HeartRateVariabilityRmssdRecord::class),
            HealthPermission.getReadPermission(OxygenSaturationRecord::class),
            HealthPermission.getReadPermission(RespiratoryRateRecord::class),
            HealthPermission.getReadPermission(SkinTemperatureRecord::class),
            HealthPermission.getReadPermission(StepsRecord::class),
            HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(DistanceRecord::class),
            HealthPermission.getReadPermission(ElevationGainedRecord::class),
            HealthPermission.getReadPermission(ExerciseSessionRecord::class),
            HealthPermission.getReadPermission(Vo2MaxRecord::class),
            HealthPermission.getReadPermission(WeightRecord::class),
            HealthPermission.getReadPermission(BodyFatRecord::class)
        )

        @JvmStatic
        fun attachLauncher(l: ActivityResultLauncher<Set<String>>) {
            launcher = l
        }

        @JvmStatic
        fun detachLauncher() {
            launcher = null
            pendingCall = null
        }

        @JvmStatic
        fun onPermissionsResult(granted: Set<String>) {
            val call = pendingCall ?: return
            pendingCall = null
            val res = JSObject()
            res.put("grantedCount", granted.size)
            val arr = JSArray()
            granted.forEach { arr.put(it) }
            res.put("granted", arr)
            call.resolve(res)
        }
    }

    private fun buildRequestedPermissionSet(client: HealthConnectClient): Set<String> {
        val perms = CORE_PERMISSIONS.toMutableSet()
        try {
            if (client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY)
                == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
            ) {
                perms.add("android.permission.health.READ_HEALTH_DATA_HISTORY")
            }
            if (client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND)
                == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
            ) {
                perms.add("android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND")
            }
        } catch (_: Exception) {
        }
        return perms
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val status = HealthConnectClient.getSdkStatus(context, PROVIDER_PKG)
        val out = JSObject()
        val sdkLabel = when (status) {
            HealthConnectClient.SDK_AVAILABLE -> "AVAILABLE"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "UPDATE_REQUIRED"
            else -> "UNAVAILABLE"
        }
        out.put("sdkStatus", sdkLabel)
        out.put("available", status == HealthConnectClient.SDK_AVAILABLE)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            out.put("permissionsGranted", 0)
            out.put("permissionsTotal", CORE_PERMISSIONS.size)
            call.resolve(out)
            return
        }
        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val requested = buildRequestedPermissionSet(client)
                val granted = client.permissionController.getGrantedPermissions()
                val historyAvail = client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
                val bgAvail = client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
                val tempAvail = client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_SKIN_TEMPERATURE) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
                out.put("permissionsGranted", granted.intersect(requested).size)
                out.put("permissionsTotal", requested.size)
                out.put("historyAvailable", historyAvail)
                out.put("backgroundAvailable", bgAvail)
                out.put("skinTempAvailable", tempAvail)
                call.resolve(out)
            } catch (e: Exception) {
                call.reject("Health Connect status error: ${e.message}")
            }
        }
    }

    @PluginMethod
    fun requestHealthPermissions(call: PluginCall) {
        val status = HealthConnectClient.getSdkStatus(context, PROVIDER_PKG)
        if (status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
            val uri = Uri.parse("market://details?id=$PROVIDER_PKG&url=healthconnect%3A%2F%2Fonboarding")
            val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                setPackage("com.android.vending")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try {
                context.startActivity(intent)
            } catch (_: Exception) {
            }
            call.reject("Health Connect update required. Opening Play Store.")
            return
        }
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is unavailable on this device.")
            return
        }
        val activeLauncher = launcher
        if (activeLauncher == null) {
            call.reject("Permission launcher not attached.")
            return
        }
        val client = HealthConnectClient.getOrCreate(context)
        val perms = buildRequestedPermissionSet(client)
        pendingCall = call
        activity.runOnUiThread {
            try {
                activeLauncher.launch(perms)
            } catch (e: Exception) {
                pendingCall = null
                call.reject("Failed to launch permission prompt: ${e.message}")
            }
        }
    }

    @PluginMethod
    fun openSettings(call: PluginCall) {
        val intent = if (Build.VERSION.SDK_INT >= 34) {
            Intent("android.health.connect.action.MANAGE_HEALTH_PERMISSIONS").apply {
                putExtra(Intent.EXTRA_PACKAGE_NAME, context.packageName)
            }
        } else {
            Intent("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS")
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            context.startActivity(intent)
            call.resolve(JSObject().put("opened", true))
        } catch (e: Exception) {
            call.resolve(JSObject().put("opened", false).put("error", e.message ?: ""))
        }
    }

    @PluginMethod
    fun openOHealth(call: PluginCall) {
        val candidates = listOf("com.heytap.health", "com.oppo.health", "com.oneplus.health")
        for (pkg in candidates) {
            val launch = context.packageManager.getLaunchIntentForPackage(pkg)
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(launch)
                call.resolve(JSObject().put("opened", true).put("package", pkg))
                return
            }
        }
        call.resolve(JSObject().put("opened", false).put("error", "OHealth not installed"))
    }

    private suspend fun <T : Record> safeReadAll(
        client: HealthConnectClient,
        cls: kotlin.reflect.KClass<T>,
        filter: TimeRangeFilter,
        maxPages: Int = 6
    ): List<T> {
        val out = mutableListOf<T>()
        var token: String? = null
        var page = 0
        try {
            do {
                val req = ReadRecordsRequest(
                    recordType = cls,
                    timeRangeFilter = filter,
                    pageSize = 1000,
                    pageToken = token
                )
                val resp = client.readRecords(req)
                out.addAll(resp.records)
                token = resp.pageToken
                page++
            } while (token != null && page < maxPages)
        } catch (_: Exception) {
            // Skip ungranted or unsupported OEM record type without failing full sync
        }
        return out
    }

    private fun sleepStageName(stage: Int): String = when (stage) {
        SleepSessionRecord.STAGE_TYPE_DEEP -> "deep"
        SleepSessionRecord.STAGE_TYPE_REM -> "rem"
        SleepSessionRecord.STAGE_TYPE_LIGHT -> "light"
        SleepSessionRecord.STAGE_TYPE_AWAKE -> "awake"
        SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED -> "awake_in_bed"
        SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> "out_of_bed"
        SleepSessionRecord.STAGE_TYPE_SLEEPING -> "sleeping"
        else -> "unknown"
    }

    private fun exerciseName(type: Int): String = when (type) {
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "running"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "running"
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walking"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> "cycling"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "cycling"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "swimming"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "swimming"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> "strength"
        ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "strength"
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "hiit"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "hiking"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "yoga"
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING -> "rowing"
        else -> "workout"
    }

    @PluginMethod
    fun syncAll(call: PluginCall) {
        val days = call.getInt("days", 45)?.coerceIn(7, 365) ?: 45
        val status = HealthConnectClient.getSdkStatus(context, PROVIDER_PKG)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect unavailable")
            return
        }

        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val now = Instant.now()
                val start = now.minus(days.toLong(), ChronoUnit.DAYS)
                val zone = ZoneId.systemDefault()
                val filter = TimeRangeFilter.between(start, now)

                val dailyMap = mutableMapOf<String, JSObject>()
                fun ensureDay(date: String, origin: String?): JSObject {
                    val obj = dailyMap.getOrPut(date) {
                        JSObject().put("date", date).put("origins", JSArray())
                    }
                    if (!origin.isNullOrBlank()) {
                        val arr = obj.getJSONArray("origins") ?: JSArray()
                        var exists = false
                        for (i in 0 until arr.length()) {
                            if (arr.getString(i) == origin) { exists = true; break }
                        }
                        if (!exists) arr.put(origin)
                        obj.put("origins", arr)
                    }
                    return obj
                }
                fun dateOf(instant: Instant): String = instant.atZone(zone).toLocalDate().toString()

                // 1) Aggregated Steps per local day (avoids double-counting across OHealth + Android sensor)
                try {
                    val startLocal = LocalDateTime.ofInstant(start, zone).toLocalDate().atStartOfDay()
                    val endLocal = LocalDateTime.ofInstant(now, zone)
                    val buckets = client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(
                            metrics = setOf(StepsRecord.COUNT_TOTAL, ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL, TotalCaloriesBurnedRecord.ENERGY_TOTAL, DistanceRecord.DISTANCE_TOTAL, ElevationGainedRecord.ELEVATION_GAINED_TOTAL),
                            timeRangeFilter = TimeRangeFilter.between(startLocal, endLocal),
                            timeRangeSlicer = Period.ofDays(1)
                        )
                    )
                    for (b in buckets) {
                        val dStr = b.startTime.toLocalDate().toString()
                        val origins = b.result.dataOrigins.map { it.packageName }.firstOrNull() ?: "health-connect"
                        val day = ensureDay(dStr, origins)
                        b.result[StepsRecord.COUNT_TOTAL]?.let { day.put("steps", it) }
                        b.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.let { day.put("activeKcal", it.inKilocalories.toInt()) }
                        b.result[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.let { day.put("totalKcal", it.inKilocalories.toInt()) }
                        b.result[DistanceRecord.DISTANCE_TOTAL]?.let { day.put("distanceMeters", it.inMeters.toInt()) }
                        b.result[ElevationGainedRecord.ELEVATION_GAINED_TOTAL]?.let { day.put("elevationMeters", it.inMeters.toInt()) }
                    }
                } catch (_: Exception) {
                }

                // 2) Resting Heart Rate (latest per day)
                safeReadAll(client, RestingHeartRateRecord::class, filter).forEach { r ->
                    ensureDay(dateOf(r.time), r.metadata.dataOrigin.packageName).put("restingHr", r.beatsPerMinute.toDouble())
                }

                // 3) SpO2 (average per day)
                val spo2Groups = safeReadAll(client, OxygenSaturationRecord::class, filter).groupBy { dateOf(it.time) }
                spo2Groups.forEach { (d, list) ->
                    val avg = list.map { it.percentage.value }.average()
                    ensureDay(d, list.first().metadata.dataOrigin.packageName).put("spo2Pct", Math.round(avg * 10.0) / 10.0)
                }

                // 4) Respiratory Rate (average per day)
                val respGroups = safeReadAll(client, RespiratoryRateRecord::class, filter).groupBy { dateOf(it.time) }
                respGroups.forEach { (d, list) ->
                    val avg = list.map { it.rate }.average()
                    ensureDay(d, list.first().metadata.dataOrigin.packageName).put("respiratoryRate", Math.round(avg * 10.0) / 10.0)
                }

                // 5) VO2 Max, Weight, Body Fat
                safeReadAll(client, Vo2MaxRecord::class, filter).forEach { r ->
                    ensureDay(dateOf(r.time), r.metadata.dataOrigin.packageName).put("vo2Max", Math.round(r.vo2MillilitersPerMinuteKilogram * 10.0) / 10.0)
                }
                safeReadAll(client, WeightRecord::class, filter).forEach { r ->
                    ensureDay(dateOf(r.time), r.metadata.dataOrigin.packageName).put("weightKg", Math.round(r.weight.inKilograms * 10.0) / 10.0)
                }
                safeReadAll(client, BodyFatRecord::class, filter).forEach { r ->
                    ensureDay(dateOf(r.time), r.metadata.dataOrigin.packageName).put("bodyFatPct", Math.round(r.percentage.value * 10.0) / 10.0)
                }

                // 6) HRV (RMSSD) samples
                val hrvArr = JSArray()
                safeReadAll(client, HeartRateVariabilityRmssdRecord::class, filter).forEach { r ->
                    val o = JSObject()
                    o.put("time", r.time.toString())
                    o.put("rmssdMs", r.heartRateVariabilityMillis)
                    o.put("source", r.metadata.dataOrigin.packageName)
                    hrvArr.put(o)
                }

                // 7) Skin Temperature Deltas
                val tempArr = JSArray()
                safeReadAll(client, SkinTemperatureRecord::class, filter).forEach { r ->
                    val origin = r.metadata.dataOrigin.packageName
                    val baseC = r.baseline?.inCelsius
                    for (delta in r.deltas) {
                        val o = JSObject()
                        o.put("time", delta.time.toString())
                        o.put("deltaC", delta.delta.inCelsius)
                        if (baseC != null) o.put("baselineC", baseC)
                        o.put("source", origin)
                        tempArr.put(o)
                    }
                }

                // 8) Heart Rate samples (last 14 days bounded for fast JSON serialization)
                val hrStart = now.minus(14, ChronoUnit.DAYS)
                val hrRecords = safeReadAll(client, HeartRateRecord::class, TimeRangeFilter.between(hrStart, now), maxPages = 4)
                val allHr = mutableListOf<Triple<Instant, Long, String>>()
                for (rec in hrRecords) {
                    val origin = rec.metadata.dataOrigin.packageName
                    for (s in rec.samples) {
                        allHr.add(Triple(s.time, s.beatsPerMinute, origin))
                    }
                }
                allHr.sortBy { it.first }
                val hrArr = JSArray()
                // Downsample gently if > 6000 points
                val step = if (allHr.size > 6000) allHr.size / 6000 else 1
                var i = 0
                while (i < allHr.size) {
                    val item = allHr[i]
                    hrArr.put(JSObject().put("time", item.first.toString()).put("bpm", item.second).put("source", item.third))
                    i += step
                }

                // 9) Sleep Sessions + Stages + matched nocturnal HR curve
                val sleepArr = JSArray()
                safeReadAll(client, SleepSessionRecord::class, filter).forEach { s ->
                    val o = JSObject()
                    o.put("startTime", s.startTime.toString())
                    o.put("endTime", s.endTime.toString())
                    o.put("source", s.metadata.dataOrigin.packageName)
                    val stagesArr = JSArray()
                    s.stages.forEach { st ->
                        stagesArr.put(
                            JSObject()
                                .put("startTime", st.startTime.toString())
                                .put("endTime", st.endTime.toString())
                                .put("stage", sleepStageName(st.stage))
                        )
                    }
                    o.put("stages", stagesArr)
                    val sleepHr = allHr.filter { !it.first.isBefore(s.startTime) && !it.first.isAfter(s.endTime) }
                    if (sleepHr.isNotEmpty()) {
                        val sHrArr = JSArray()
                        val sStep = if (sleepHr.size > 48) sleepHr.size / 48 else 1
                        var k = 0
                        while (k < sleepHr.size) {
                            val pt = sleepHr[k]
                            sHrArr.put(JSObject().put("time", pt.first.toString()).put("bpm", pt.second))
                            k += sStep
                        }
                        o.put("hrSamples", sHrArr)
                    }
                    sleepArr.put(o)
                }

                // 10) Exercise Sessions + matched average/max HR
                val workoutArr = JSArray()
                safeReadAll(client, ExerciseSessionRecord::class, filter).forEach { w ->
                    val durMin = ChronoUnit.MINUTES.between(w.startTime, w.endTime).coerceAtLeast(1)
                    val o = JSObject()
                    o.put("startTime", w.startTime.toString())
                    o.put("endTime", w.endTime.toString())
                    o.put("durationMin", durMin)
                    o.put("type", exerciseName(w.exerciseType))
                    o.put("title", w.title ?: exerciseName(w.exerciseType).replaceFirstChar { it.uppercase() })
                    o.put("source", w.metadata.dataOrigin.packageName)
                    val wkHr = allHr.filter { !it.first.isBefore(w.startTime) && !it.first.isAfter(w.endTime) }
                    if (wkHr.isNotEmpty()) {
                        o.put("avgHr", Math.round(wkHr.map { it.second }.average()))
                        o.put("maxHr", wkHr.maxOf { it.second })
                    }
                    workoutArr.put(o)
                }

                val dailyArr = JSArray()
                dailyMap.keys.sorted().forEach { dailyArr.put(dailyMap[it]) }

                val result = JSObject()
                result.put("dailyMetrics", dailyArr)
                result.put("sleepSessions", sleepArr)
                result.put("workouts", workoutArr)
                result.put("hrvSamples", hrvArr)
                result.put("skinTempDeltas", tempArr)
                result.put("heartRateSamples", hrArr)
                call.resolve(result)
            } catch (e: Exception) {
                call.reject("Health Connect sync failed: ${e.message}")
            }
        }
    }
}
