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
            HealthPermission.getReadPermission(BodyTemperatureRecord::class),
            HealthPermission.getReadPermission(StepsRecord::class),
            HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(DistanceRecord::class),
            HealthPermission.getReadPermission(ElevationGainedRecord::class),
            HealthPermission.getReadPermission(FloorsClimbedRecord::class),
            HealthPermission.getReadPermission(ExerciseSessionRecord::class),
            HealthPermission.getReadPermission(Vo2MaxRecord::class),
            HealthPermission.getReadPermission(WeightRecord::class),
            HealthPermission.getReadPermission(BodyFatRecord::class),
            HealthPermission.getReadPermission(BloodPressureRecord::class),
            HealthPermission.getReadPermission(HydrationRecord::class),
            HealthPermission.getReadPermission(BasalMetabolicRateRecord::class)
        )

        @JvmStatic
        fun attachLauncher(l: ActivityResultLauncher<Set<String>>) { launcher = l }

        @JvmStatic
        fun detachLauncher() { launcher = null; pendingCall = null }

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
            ) perms.add("android.permission.health.READ_HEALTH_DATA_HISTORY")
            if (client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND)
                == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
            ) perms.add("android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND")
        } catch (_: Exception) {}
        return perms
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val status = HealthConnectClient.getSdkStatus(context, PROVIDER_PKG)
        val out = JSObject()
        out.put("sdkStatus", when (status) {
            HealthConnectClient.SDK_AVAILABLE -> "AVAILABLE"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "UPDATE_REQUIRED"
            else -> "UNAVAILABLE"
        })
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
            try {
                context.startActivity(Intent(Intent.ACTION_VIEW, uri).apply {
                    setPackage("com.android.vending")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                })
            } catch (_: Exception) {}
            call.reject("Health Connect update required.")
            return
        }
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect unavailable.")
            return
        }
        val activeLauncher = launcher ?: run { call.reject("Launcher not attached."); return }
        val client = HealthConnectClient.getOrCreate(context)
        val perms = buildRequestedPermissionSet(client)
        pendingCall = call
        activity.runOnUiThread {
            try {
                activeLauncher.launch(perms)
            } catch (e: Exception) {
                pendingCall = null
                call.reject("Permission prompt error: ${e.message}")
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
        // Fixed: include com.heytap.health.international for global Oppo Watch X3!
        val candidates = listOf(
            "com.heytap.health.international",
            "com.heytap.health",
            "com.oppo.health",
            "com.oneplus.health"
        )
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

    private suspend fun <T : Record> safeReadWithDiag(
        client: HealthConnectClient,
        cls: kotlin.reflect.KClass<T>,
        perm: String,
        granted: Set<String>,
        diag: JSObject,
        diagKey: String,
        filter: TimeRangeFilter,
        maxPages: Int = 8
    ): List<T> {
        if (!granted.contains(perm)) {
            diag.put(diagKey, JSObject().put("status", "DENIED").put("count", 0))
            return emptyList()
        }
        val out = mutableListOf<T>()
        var token: String? = null
        var page = 0
        try {
            do {
                val resp = client.readRecords(ReadRecordsRequest(cls, timeRangeFilter = filter, pageSize = 1000, pageToken = token))
                out.addAll(resp.records)
                token = resp.pageToken
                page++
            } while (token != null && page < maxPages)
            diag.put(diagKey, JSObject().put("status", if (out.isNotEmpty()) "OK" else "EMPTY_SOURCE").put("count", out.size))
        } catch (e: Exception) {
            diag.put(diagKey, JSObject().put("status", "ERROR").put("count", 0).put("error", e.message ?: ""))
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
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING,
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "running"
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walking"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING,
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "cycling"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL,
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "swimming"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
        ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "strength"
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "hiit"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "hiking"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "yoga"
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING -> "rowing"
        else -> "workout"
    }

    @PluginMethod
    fun syncAll(call: PluginCall) {
        val days = call.getInt("days", 90)?.coerceIn(7, 365) ?: 90
        val status = HealthConnectClient.getSdkStatus(context, PROVIDER_PKG)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect unavailable")
            return
        }

        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                val now = Instant.now()
                val start = now.minus(days.toLong(), ChronoUnit.DAYS)
                val zone = ZoneId.systemDefault()
                val filter = TimeRangeFilter.between(start, now)
                val diag = JSObject()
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

                val startLocal = LocalDateTime.ofInstant(start, zone).toLocalDate().atStartOfDay()
                val endLocal = LocalDateTime.ofInstant(now, zone)
                val localFilter = TimeRangeFilter.between(startLocal, endLocal)

                // Separate aggregate calls so one denied permission NEVER cancels the other metrics!
                suspend fun aggDaily(metricName: String, perm: String, apply: suspend () -> Unit) {
                    if (!granted.contains(perm)) {
                        diag.put(metricName, JSObject().put("status", "DENIED").put("count", 0))
                        return
                    }
                    try { apply() } catch (e: Exception) {
                        diag.put(metricName, JSObject().put("status", "ERROR").put("count", 0).put("error", e.message ?: ""))
                    }
                }

                aggDaily("steps", HealthPermission.getReadPermission(StepsRecord::class)) {
                    var cnt = 0
                    val buckets = client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(setOf(StepsRecord.COUNT_TOTAL), localFilter, Period.ofDays(1))
                    )
                    for (b in buckets) {
                        val v = b.result[StepsRecord.COUNT_TOTAL] ?: continue
                        val orig = b.result.dataOrigins.firstOrNull()?.packageName ?: "health-connect"
                        ensureDay(b.startTime.toLocalDate().toString(), orig).put("steps", v)
                        cnt++
                    }
                    diag.put("steps", JSObject().put("status", if (cnt > 0) "OK" else "EMPTY_SOURCE").put("count", cnt))
                }

                aggDaily("activeKcal", HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class)) {
                    var cnt = 0
                    val buckets = client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(setOf(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL), localFilter, Period.ofDays(1))
                    )
                    for (b in buckets) {
                        val v = b.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories ?: continue
                        val orig = b.result.dataOrigins.firstOrNull()?.packageName ?: "health-connect"
                        ensureDay(b.startTime.toLocalDate().toString(), orig).put("activeKcal", v.toInt())
                        cnt++
                    }
                    diag.put("activeKcal", JSObject().put("status", if (cnt > 0) "OK" else "EMPTY_SOURCE").put("count", cnt))
                }

                aggDaily("totalKcal", HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class)) {
                    var cnt = 0
                    val buckets = client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(setOf(TotalCaloriesBurnedRecord.ENERGY_TOTAL), localFilter, Period.ofDays(1))
                    )
                    for (b in buckets) {
                        val v = b.result[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories ?: continue
                        val orig = b.result.dataOrigins.firstOrNull()?.packageName ?: "health-connect"
                        ensureDay(b.startTime.toLocalDate().toString(), orig).put("totalKcal", v.toInt())
                        cnt++
                    }
                    diag.put("totalKcal", JSObject().put("status", if (cnt > 0) "OK" else "EMPTY_SOURCE").put("count", cnt))
                }

                aggDaily("distance", HealthPermission.getReadPermission(DistanceRecord::class)) {
                    var cnt = 0
                    val buckets = client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(setOf(DistanceRecord.DISTANCE_TOTAL), localFilter, Period.ofDays(1))
                    )
                    for (b in buckets) {
                        val v = b.result[DistanceRecord.DISTANCE_TOTAL]?.inMeters ?: continue
                        val orig = b.result.dataOrigins.firstOrNull()?.packageName ?: "health-connect"
                        ensureDay(b.startTime.toLocalDate().toString(), orig).put("distanceMeters", v.toInt())
                        cnt++
                    }
                    diag.put("distance", JSObject().put("status", if (cnt > 0) "OK" else "EMPTY_SOURCE").put("count", cnt))
                }

                aggDaily("elevation", HealthPermission.getReadPermission(ElevationGainedRecord::class)) {
                    var cnt = 0
                    val buckets = client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(setOf(ElevationGainedRecord.ELEVATION_GAINED_TOTAL), localFilter, Period.ofDays(1))
                    )
                    for (b in buckets) {
                        val v = b.result[ElevationGainedRecord.ELEVATION_GAINED_TOTAL]?.inMeters ?: continue
                        val orig = b.result.dataOrigins.firstOrNull()?.packageName ?: "health-connect"
                        ensureDay(b.startTime.toLocalDate().toString(), orig).put("elevationMeters", v.toInt())
                        cnt++
                    }
                    diag.put("elevation", JSObject().put("status", if (cnt > 0) "OK" else "EMPTY_SOURCE").put("count", cnt))
                }

                aggDaily("floors", HealthPermission.getReadPermission(FloorsClimbedRecord::class)) {
                    var cnt = 0
                    val buckets = client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(setOf(FloorsClimbedRecord.FLOORS_CLIMBED_TOTAL), localFilter, Period.ofDays(1))
                    )
                    for (b in buckets) {
                        val v = b.result[FloorsClimbedRecord.FLOORS_CLIMBED_TOTAL] ?: continue
                        val orig = b.result.dataOrigins.firstOrNull()?.packageName ?: "health-connect"
                        ensureDay(b.startTime.toLocalDate().toString(), orig).put("floors", v.toInt())
                        cnt++
                    }
                    diag.put("floors", JSObject().put("status", if (cnt > 0) "OK" else "EMPTY_SOURCE").put("count", cnt))
                }

                aggDaily("hydration", HealthPermission.getReadPermission(HydrationRecord::class)) {
                    var cnt = 0
                    val buckets = client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(setOf(HydrationRecord.VOLUME_TOTAL), localFilter, Period.ofDays(1))
                    )
                    for (b in buckets) {
                        val v = b.result[HydrationRecord.VOLUME_TOTAL]?.inMilliliters ?: continue
                        val orig = b.result.dataOrigins.firstOrNull()?.packageName ?: "health-connect"
                        ensureDay(b.startTime.toLocalDate().toString(), orig).put("hydrationMl", v.toInt())
                        cnt++
                    }
                    diag.put("hydration", JSObject().put("status", if (cnt > 0) "OK" else "EMPTY_SOURCE").put("count", cnt))
                }

                // Instant & Interval Records with explicit per-metric diagnostics
                safeReadWithDiag(client, RestingHeartRateRecord::class, HealthPermission.getReadPermission(RestingHeartRateRecord::class), granted, diag, "restingHr", filter)
                    .forEach { r -> ensureDay(dateOf(r.time), r.metadata.dataOrigin.packageName).put("restingHr", r.beatsPerMinute.toDouble()) }

                val spo2List = safeReadWithDiag(client, OxygenSaturationRecord::class, HealthPermission.getReadPermission(OxygenSaturationRecord::class), granted, diag, "spo2", filter)
                spo2List.groupBy { dateOf(it.time) }.forEach { (d, list) ->
                    val avg = list.map { it.percentage.value }.average()
                    ensureDay(d, list.first().metadata.dataOrigin.packageName).put("spo2Pct", Math.round(avg * 10.0) / 10.0)
                }

                val respList = safeReadWithDiag(client, RespiratoryRateRecord::class, HealthPermission.getReadPermission(RespiratoryRateRecord::class), granted, diag, "respiratoryRate", filter)
                respList.groupBy { dateOf(it.time) }.forEach { (d, list) ->
                    val avg = list.map { it.rate }.average()
                    ensureDay(d, list.first().metadata.dataOrigin.packageName).put("respiratoryRate", Math.round(avg * 10.0) / 10.0)
                }

                safeReadWithDiag(client, Vo2MaxRecord::class, HealthPermission.getReadPermission(Vo2MaxRecord::class), granted, diag, "vo2Max", filter)
                    .forEach { r -> ensureDay(dateOf(r.time), r.metadata.dataOrigin.packageName).put("vo2Max", Math.round(r.vo2MillilitersPerMinuteKilogram * 10.0) / 10.0) }

                safeReadWithDiag(client, WeightRecord::class, HealthPermission.getReadPermission(WeightRecord::class), granted, diag, "weight", filter)
                    .forEach { r -> ensureDay(dateOf(r.time), r.metadata.dataOrigin.packageName).put("weightKg", Math.round(r.weight.inKilograms * 10.0) / 10.0) }

                safeReadWithDiag(client, BodyFatRecord::class, HealthPermission.getReadPermission(BodyFatRecord::class), granted, diag, "bodyFat", filter)
                    .forEach { r -> ensureDay(dateOf(r.time), r.metadata.dataOrigin.packageName).put("bodyFatPct", Math.round(r.percentage.value * 10.0) / 10.0) }

                safeReadWithDiag(client, BloodPressureRecord::class, HealthPermission.getReadPermission(BloodPressureRecord::class), granted, diag, "bloodPressure", filter)
                    .forEach { r ->
                        val day = ensureDay(dateOf(r.time), r.metadata.dataOrigin.packageName)
                        day.put("systolicMmHg", r.systolic.inMillimetersOfMercury.toInt())
                        day.put("diastolicMmHg", r.diastolic.inMillimetersOfMercury.toInt())
                    }

                // HRV (RMSSD)
                val hrvArr = JSArray()
                safeReadWithDiag(client, HeartRateVariabilityRmssdRecord::class, HealthPermission.getReadPermission(HeartRateVariabilityRmssdRecord::class), granted, diag, "hrv", filter)
                    .forEach { r ->
                        hrvArr.put(JSObject().put("time", r.time.toString()).put("rmssdMs", r.heartRateVariabilityMillis).put("source", r.metadata.dataOrigin.packageName))
                    }

                // Skin Temperature + Body Temperature fallback check
                val tempArr = JSArray()
                val skinList = safeReadWithDiag(client, SkinTemperatureRecord::class, HealthPermission.getReadPermission(SkinTemperatureRecord::class), granted, diag, "skinTemp", filter)
                skinList.forEach { r ->
                    val orig = r.metadata.dataOrigin.packageName
                    val baseC = r.baseline?.inCelsius
                    for (delta in r.deltas) {
                        val o = JSObject().put("time", delta.time.toString()).put("deltaC", delta.delta.inCelsius).put("source", orig)
                        if (baseC != null) o.put("baselineC", baseC)
                        tempArr.put(o)
                    }
                }
                val bodyTempList = safeReadWithDiag(client, BodyTemperatureRecord::class, HealthPermission.getReadPermission(BodyTemperatureRecord::class), granted, diag, "bodyTemp", filter)
                if (tempArr.length() == 0 && bodyTempList.isNotEmpty()) {
                    val avg = bodyTempList.map { it.temperature.inCelsius }.average()
                    bodyTempList.forEach { r ->
                        tempArr.put(JSObject().put("time", r.time.toString()).put("deltaC", Math.round((r.temperature.inCelsius - avg) * 100.0) / 100.0).put("baselineC", Math.round(avg * 10.0) / 10.0).put("source", r.metadata.dataOrigin.packageName))
                    }
                }

                // Heart Rate samples (last 21 days, up to 12,000 points stored safely in IndexedDB)
                val hrStart = now.minus(21, ChronoUnit.DAYS)
                val hrRecords = safeReadWithDiag(client, HeartRateRecord::class, HealthPermission.getReadPermission(HeartRateRecord::class), granted, diag, "heartRate", TimeRangeFilter.between(hrStart, now), maxPages = 6)
                val allHr = mutableListOf<Triple<Instant, Long, String>>()
                for (rec in hrRecords) {
                    val origin = rec.metadata.dataOrigin.packageName
                    for (s in rec.samples) allHr.add(Triple(s.time, s.beatsPerMinute, origin))
                }
                allHr.sortBy { it.first }
                val hrArr = JSArray()
                val step = if (allHr.size > 12000) allHr.size / 12000 else 1
                var i = 0
                while (i < allHr.size) {
                    val item = allHr[i]
                    hrArr.put(JSObject().put("time", item.first.toString()).put("bpm", item.second).put("source", item.third))
                    i += step
                }

                // Sleep Sessions + Stages + matched nocturnal HR curve
                val sleepArr = JSArray()
                var totalStages = 0
                safeReadWithDiag(client, SleepSessionRecord::class, HealthPermission.getReadPermission(SleepSessionRecord::class), granted, diag, "sleepSessions", filter)
                    .forEach { s ->
                        val o = JSObject().put("startTime", s.startTime.toString()).put("endTime", s.endTime.toString()).put("source", s.metadata.dataOrigin.packageName)
                        val stagesArr = JSArray()
                        s.stages.forEach { st ->
                            stagesArr.put(JSObject().put("startTime", st.startTime.toString()).put("endTime", st.endTime.toString()).put("stage", sleepStageName(st.stage)))
                            totalStages++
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
                diag.put("sleepStages", JSObject().put("status", if (totalStages > 0) "OK" else "EMPTY_SOURCE").put("count", totalStages))

                // Exercise Sessions + matched HR
                val workoutArr = JSArray()
                safeReadWithDiag(client, ExerciseSessionRecord::class, HealthPermission.getReadPermission(ExerciseSessionRecord::class), granted, diag, "workouts", filter)
                    .forEach { w ->
                        val durMin = ChronoUnit.MINUTES.between(w.startTime, w.endTime).coerceAtLeast(1)
                        val o = JSObject()
                            .put("startTime", w.startTime.toString())
                            .put("endTime", w.endTime.toString())
                            .put("durationMin", durMin)
                            .put("type", exerciseName(w.exerciseType))
                            .put("title", w.title ?: exerciseName(w.exerciseType).replaceFirstChar { it.uppercase() })
                            .put("source", w.metadata.dataOrigin.packageName)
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
                    .put("dailyMetrics", dailyArr)
                    .put("sleepSessions", sleepArr)
                    .put("workouts", workoutArr)
                    .put("hrvSamples", hrvArr)
                    .put("skinTempDeltas", tempArr)
                    .put("heartRateSamples", hrArr)
                    .put("diagnostics", diag)
                call.resolve(result)
            } catch (e: Exception) {
                call.reject("Health Connect sync failed: ${e.message}")
            }
        }
    }
}
