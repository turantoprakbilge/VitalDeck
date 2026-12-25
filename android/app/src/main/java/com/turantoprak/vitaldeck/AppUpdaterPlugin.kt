package com.turantoprak.vitaldeck

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.zip.ZipInputStream

/**
 * Self-hosted, zero-SaaS Hybrid OTA Updater for VitalDeck (Android):
 *  1) Web Live Update: downloads a SHA-256 verified dist.zip bundle from GitHub
 *     and switches Capacitor's live server base path with automatic crash rollback.
 *  2) In-App APK Updater: downloads a signed APK from GitHub Releases and opens
 *     Android's native package installer via FileProvider.
 */
@CapacitorPlugin(name = "AppUpdater")
class AppUpdaterPlugin : Plugin() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    companion object {
        private const val PREFS_NAME = "vitaldeck_ota"
        private const val KEY_BUNDLE_PATH = "activeBundlePath"
        private const val KEY_WEB_VERSION = "activeWebVersion"
        private const val KEY_NATIVE_CODE = "activeForNativeCode"
        private const val KEY_PENDING_VERIFY = "pendingVerify"
        private const val KEY_LAST_ROLLBACK = "lastRollbackVersion"
        private const val MAX_WEB_ZIP_BYTES = 20L * 1024L * 1024L
        private const val MAX_UNZIP_BYTES = 50L * 1024L * 1024L
        private const val MAX_UNZIP_ENTRIES = 1000
        private const val MAX_APK_BYTES = 120L * 1024L * 1024L
        private const val MAX_REDIRECTS = 5

        private val ALLOWED_HOSTS = setOf(
            "github.com",
            "objects.githubusercontent.com",
            "release-assets.githubusercontent.com",
            "raw.githubusercontent.com",
            "turantoprakbilge.github.io"
        )

        private fun isAllowedHttpsUrl(raw: String): Boolean {
            return try {
                val u = URL(raw)
                u.protocol.equals("https", ignoreCase = true) && ALLOWED_HOSTS.contains(u.host.lowercase())
            } catch (_: Exception) {
                false
            }
        }

        private fun getNativeVersionInfo(ctx: Context): Pair<String, Long> {
            return try {
                val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.PackageInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    ctx.packageManager.getPackageInfo(ctx.packageName, 0)
                }
                val code = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    info.longVersionCode
                } else {
                    @Suppress("DEPRECATION")
                    info.versionCode.toLong()
                }
                Pair(info.versionName ?: "1.0.0", code)
            } catch (_: Exception) {
                Pair("1.0.0", 0L)
            }
        }

        /**
         * Called once from MainActivity.onCreate() after super.onCreate().
         * Returns the safe OTA bundle absolute path to serve, or null to serve built-in assets.
         * Automatically discards stale bundles on APK upgrade and rolls back crashed bundles!
         */
        @JvmStatic
        fun prepareStartupBundlePath(ctx: Context): String? {
            val prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val path = prefs.getString(KEY_BUNDLE_PATH, null) ?: return null
            val webVer = prefs.getString(KEY_WEB_VERSION, "") ?: ""
            val forNative = prefs.getLong(KEY_NATIVE_CODE, -1L)
            val pendingVerify = prefs.getBoolean(KEY_PENDING_VERIFY, false)
            val (_, currentNative) = getNativeVersionInfo(ctx)

            // 1. Newer APK installed -> discard older Web OTA bundle so native dist/ wins!
            if (forNative != currentNative) {
                clearOtaState(ctx)
                return null
            }

            // 2. Previous launch activated this bundle and crashed before notifyAppReady() -> rollback!
            if (pendingVerify) {
                prefs.edit()
                    .remove(KEY_BUNDLE_PATH)
                    .remove(KEY_WEB_VERSION)
                    .remove(KEY_NATIVE_CODE)
                    .putBoolean(KEY_PENDING_VERIFY, false)
                    .putString(KEY_LAST_ROLLBACK, webVer)
                    .apply()
                try { File(path).deleteRecursively() } catch (_: Exception) {}
                return null
            }

            // 3. Validate index.html exists
            val indexFile = File(path, "index.html")
            if (!indexFile.exists() || indexFile.length() == 0L) {
                clearOtaState(ctx)
                return null
            }

            // Arm rollback guard for this boot until JS calls notifyAppReady()
            prefs.edit().putBoolean(KEY_PENDING_VERIFY, true).apply()
            return path
        }

        private fun clearOtaState(ctx: Context) {
            val prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val oldPath = prefs.getString(KEY_BUNDLE_PATH, null)
            prefs.edit()
                .remove(KEY_BUNDLE_PATH)
                .remove(KEY_WEB_VERSION)
                .remove(KEY_NATIVE_CODE)
                .putBoolean(KEY_PENDING_VERIFY, false)
                .apply()
            if (oldPath != null) {
                try { File(oldPath).deleteRecursively() } catch (_: Exception) {}
            }
        }
    }

    private fun openSafeConnection(rawUrl: String): HttpURLConnection {
        var curUrl = rawUrl
        var redirects = 0
        while (true) {
            if (!isAllowedHttpsUrl(curUrl)) {
                throw SecurityException("Disallowed update URL host: $curUrl")
            }
            val conn = (URL(curUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15000
                readTimeout = 30000
                instanceFollowRedirects = false
                setRequestProperty("User-Agent", "VitalDeck-Android-Updater")
                useCaches = false
            }
            val code = conn.responseCode
            if (code in 301..308 && code != 304) {
                val loc = conn.getHeaderField("Location") ?: throw IllegalStateException("Redirect missing Location")
                conn.disconnect()
                if (++redirects > MAX_REDIRECTS) throw IllegalStateException("Too many redirects")
                curUrl = URL(URL(curUrl), loc).toString()
                continue
            }
            if (code !in 200..299) {
                conn.disconnect()
                throw IllegalStateException("HTTP $code")
            }
            return conn
        }
    }

    private fun downloadWithHash(url: String, destFile: File, maxBytes: Long, onProgress: ((Int) -> Unit)? = null): String {
        val conn = openSafeConnection(url)
        val total = conn.contentLengthLong
        val digest = MessageDigest.getInstance("SHA-256")
        var downloaded = 0L
        var lastPct = -1

        destFile.parentFile?.mkdirs()
        conn.inputStream.use { input ->
            FileOutputStream(destFile).use { output ->
                val buf = ByteArray(16 * 1024)
                while (true) {
                    val read = input.read(buf)
                    if (read <= 0) break
                    downloaded += read
                    if (downloaded > maxBytes) {
                        destFile.delete()
                        throw IllegalStateException("Download exceeds safety cap")
                    }
                    digest.update(buf, 0, read)
                    output.write(buf, 0, read)
                    if (onProgress != null && total > 0) {
                        val pct = ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                        if (pct != lastPct && (pct == 100 || pct - lastPct >= 4)) {
                            lastPct = pct
                            onProgress(pct)
                        }
                    }
                }
            }
        }
        conn.disconnect()
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun safeUnzip(zipFile: File, targetDir: File): File {
        if (targetDir.exists()) targetDir.deleteRecursively()
        targetDir.mkdirs()
        val canonicalTarget = targetDir.canonicalPath + File.separator
        var totalUnzipped = 0L
        var entries = 0

        ZipInputStream(BufferedInputStream(zipFile.inputStream())).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                if (++entries > MAX_UNZIP_ENTRIES) {
                    throw SecurityException("Too many archive entries")
                }
                val outFile = File(targetDir, entry.name)
                val canonicalOut = outFile.canonicalPath
                if (!canonicalOut.startsWith(canonicalTarget) && canonicalOut != targetDir.canonicalPath) {
                    throw SecurityException("Zip path traversal blocked")
                }
                if (entry.isDirectory) {
                    outFile.mkdirs()
                } else {
                    outFile.parentFile?.mkdirs()
                    FileOutputStream(outFile).use { fos ->
                        val buf = ByteArray(8192)
                        while (true) {
                            val r = zis.read(buf)
                            if (r <= 0) break
                            totalUnzipped += r
                            if (totalUnzipped > MAX_UNZIP_BYTES) {
                                throw SecurityException("Extracted archive too large")
                            }
                            fos.write(buf, 0, r)
                        }
                    }
                }
                zis.closeEntry()
                entry = zis.nextEntry
            }
        }

        // Support either root index.html or single top-level directory containing index.html
        if (File(targetDir, "index.html").exists()) return targetDir
        val subDirs = targetDir.listFiles()?.filter { it.isDirectory } ?: emptyList()
        if (subDirs.size == 1 && File(subDirs[0], "index.html").exists()) return subDirs[0]
        throw IllegalStateException("OTA bundle missing index.html")
    }

    @PluginMethod
    fun getAppInfo(call: PluginCall) {
        val (verName, verCode) = getNativeVersionInfo(context)
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val activePath = prefs.getString(KEY_BUNDLE_PATH, null)
        val webVer = prefs.getString(KEY_WEB_VERSION, null)
        val rolledBack = prefs.getString(KEY_LAST_ROLLBACK, null)
        val out = JSObject()
            .put("versionName", verName)
            .put("versionCode", verCode)
            .put("webVersion", webVer ?: verName)
            .put("isOtaActive", activePath != null && File(activePath, "index.html").exists())
        if (rolledBack != null) out.put("lastRollbackVersion", rolledBack)
        call.resolve(out)
    }

    @PluginMethod
    fun notifyAppReady(call: PluginCall) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putBoolean(KEY_PENDING_VERIFY, false).apply()
        call.resolve(JSObject().put("ok", true))
    }

    @PluginMethod
    fun fetchJson(call: PluginCall) {
        val url = call.getString("url", "") ?: ""
        if (!isAllowedHttpsUrl(url)) {
            call.reject("Disallowed URL")
            return
        }
        scope.launch {
            try {
                val conn = openSafeConnection(url)
                val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                conn.disconnect()
                call.resolve(JSObject().put("body", body))
            } catch (e: Exception) {
                call.reject("Fetch failed: ${e.message}")
            }
        }
    }

    @PluginMethod
    fun applyWebUpdate(call: PluginCall) {
        val url = call.getString("url", "") ?: ""
        val expectedSha = (call.getString("sha256", "") ?: "").trim().lowercase()
        val version = (call.getString("version", "") ?: "").trim()
        val minNative = call.getLong("minNativeVersionCode", 0L) ?: 0L
        val reloadNow = call.getBoolean("reloadNow", true) ?: true

        if (!isAllowedHttpsUrl(url)) {
            call.reject("Invalid or disallowed bundle URL")
            return
        }
        if (!Regex("^[a-f0-9]{64}$").matches(expectedSha)) {
            call.reject("Missing or invalid SHA-256 checksum for OTA bundle")
            return
        }
        val (_, currentNative) = getNativeVersionInfo(context)
        if (minNative > currentNative) {
            call.reject("NATIVE_UPDATE_REQUIRED")
            return
        }
        val safeFolder = version.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "latest" }

        scope.launch {
            val otaRoot = File(context.filesDir, "ota")
            val tmpZip = File(otaRoot, "tmp-$safeFolder.zip")
            try {
                val actualSha = downloadWithHash(url, tmpZip, MAX_WEB_ZIP_BYTES) { pct ->
                    notifyListeners("otaProgress", JSObject().put("kind", "web").put("percent", pct))
                }
                if (actualSha != expectedSha) {
                    tmpZip.delete()
                    call.reject("SHA-256 mismatch (expected ${expectedSha.take(10)}, got ${actualSha.take(10)})")
                    return@launch
                }

                val bundlesDir = File(otaRoot, "bundles")
                val extractTarget = File(bundlesDir, safeFolder)
                val servedDir = safeUnzip(tmpZip, extractTarget)
                tmpZip.delete()

                // Persist active OTA bundle with pendingVerify guard for rollback
                val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                val prevPath = prefs.getString(KEY_BUNDLE_PATH, null)
                prefs.edit()
                    .putString(KEY_BUNDLE_PATH, servedDir.absolutePath)
                    .putString(KEY_WEB_VERSION, version)
                    .putLong(KEY_NATIVE_CODE, currentNative)
                    .putBoolean(KEY_PENDING_VERIFY, true)
                    .remove(KEY_LAST_ROLLBACK)
                    .apply()

                // Prune older sibling bundle folders
                bundlesDir.listFiles()?.forEach { f ->
                    if (f.canonicalPath != extractTarget.canonicalPath && (prevPath == null || !prevPath.startsWith(f.canonicalPath))) {
                        try { f.deleteRecursively() } catch (_: Exception) {}
                    }
                }

                if (reloadNow && bridge != null) {
                    activity.runOnUiThread {
                        bridge.setServerBasePath(servedDir.absolutePath)
                    }
                }
                call.resolve(JSObject().put("ok", true).put("version", version).put("path", servedDir.absolutePath))
            } catch (e: Exception) {
                tmpZip.delete()
                call.reject("Web OTA failed: ${e.message}")
            }
        }
    }

    @PluginMethod
    fun resetToBundled(call: PluginCall) {
        clearOtaState(context)
        if (bridge != null) {
            activity.runOnUiThread {
                bridge.setServerAssetPath("public")
            }
        }
        call.resolve(JSObject().put("ok", true))
    }

    @PluginMethod
    fun downloadAndInstallApk(call: PluginCall) {
        val url = call.getString("url", "") ?: ""
        val expectedSha = (call.getString("sha256", "") ?: "").trim().lowercase()
        if (!isAllowedHttpsUrl(url)) {
            call.reject("Invalid or disallowed APK URL")
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            try {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${context.packageName}")
                ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
                context.startActivity(intent)
            } catch (_: Exception) {}
            call.resolve(JSObject().put("status", "NEEDS_PERMISSION"))
            return
        }

        scope.launch {
            val outApk = File(File(context.cacheDir, "updates"), "vitaldeck-update.apk")
            try {
                val actualSha = downloadWithHash(url, outApk, MAX_APK_BYTES) { pct ->
                    notifyListeners("otaProgress", JSObject().put("kind", "apk").put("percent", pct))
                }
                if (expectedSha.isNotEmpty() && Regex("^[a-f0-9]{64}$").matches(expectedSha) && actualSha != expectedSha) {
                    outApk.delete()
                    call.reject("APK SHA-256 mismatch")
                    return@launch
                }
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", outApk)
                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(uri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(installIntent)
                call.resolve(JSObject().put("status", "INSTALLER_OPENED").put("sha256", actualSha))
            } catch (e: Exception) {
                call.reject("APK update failed: ${e.message}")
            }
        }
    }
}
