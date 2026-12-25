/**
 * VitalDeck Hybrid OTA Update Manager (Zero SaaS, GitHub-hosted).
 * - Web OTA: downloads SHA-256 verified dist.zip bundle from GitHub Releases/Pages
 *   and switches Capacitor live base path with automatic crash rollback.
 * - APK Updater: downloads signed APK and launches Android's native installer.
 */
import { registerPlugin } from '@capacitor/core';
import { isAndroidNative } from './connectors.js';

export const APP_VERSION = '1.3.0';
export const NATIVE_VERSION_CODE = 10300;
export const DECKAPPS_VERSIONS_URL = 'https://turantoprakbilge.github.io/DeckApps/versions.json';
export const WEB_OTA_MANIFEST_URL = 'https://github.com/turantoprakbilge/VitalDeck/releases/download/ota-web-latest/ota-manifest.json';

export const AppUpdaterNative = registerPlugin('AppUpdater');

export function compareSemver(a, b) {
  const clean = (v) => String(v || '0.0.0').replace(/^v/i, '').split('-')[0].split('.').map((x) => Number(x) || 0);
  const pa = clean(a);
  const pb = clean(b);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

/**
 * Pure decision helper (unit-tested!) choosing between:
 *  - 'apk-required' (native minNativeVersionCode > installed APK)
 *  - 'web-ota'      (newer SHA-256 verified Web OTA bundle available & compatible)
 *  - 'apk-optional' (newer APK available without newer Web OTA)
 *  - 'up-to-date'
 */
export function decideUpdateAction({ currentWebVersion, nativeVersionCode, apkInfo, webOtaInfo }) {
  const apkNewer = Boolean(
    apkInfo?.versionCode
      ? apkInfo.versionCode > nativeVersionCode
      : (apkInfo?.version && compareSemver(apkInfo.version, currentWebVersion) > 0)
  );
  const webVersionCandidate = webOtaInfo?.webVersion || webOtaInfo?.appVersion || '';
  const hasValidWebOta = Boolean(
    webOtaInfo?.webBundleUrl &&
    /^[a-f0-9]{64}$/i.test(String(webOtaInfo?.webBundleSha256 || '')) &&
    compareSemver(webVersionCandidate, currentWebVersion) > 0
  );
  const minNative = Number(webOtaInfo?.minNativeVersionCode || 0);

  if (hasValidWebOta && minNative <= nativeVersionCode) {
    return {
      action: 'web-ota',
      version: webVersionCandidate,
      bundleUrl: webOtaInfo.webBundleUrl,
      sha256: webOtaInfo.webBundleSha256,
      minNativeVersionCode: minNative,
      notes: webOtaInfo.notes || '',
      apkAlsoNewer: apkNewer,
      apkUrl: apkInfo?.apkUrl || null,
      apkVersion: apkInfo?.version || null,
      releaseUrl: apkInfo?.releaseUrl || null
    };
  }
  if (apkNewer) {
    return {
      action: minNative > nativeVersionCode ? 'apk-required' : 'apk-optional',
      version: apkInfo.version,
      apkUrl: apkInfo.apkUrl || null,
      apkSha256: apkInfo.apkSha256 || null,
      releaseUrl: apkInfo.releaseUrl || null,
      notes: apkInfo.notes || ''
    };
  }
  return { action: 'up-to-date', version: currentWebVersion };
}

async function fetchJsonCrossPlatform(url) {
  if (isAndroidNative()) {
    const res = await AppUpdaterNative.fetchJson({ url });
    return JSON.parse(res.body);
  }
  const resp = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

export async function getInstalledAppInfo() {
  if (!isAndroidNative()) {
    return { versionName: APP_VERSION, versionCode: NATIVE_VERSION_CODE, webVersion: APP_VERSION, isOtaActive: false };
  }
  try {
    return await AppUpdaterNative.getAppInfo();
  } catch {
    return { versionName: APP_VERSION, versionCode: NATIVE_VERSION_CODE, webVersion: APP_VERSION, isOtaActive: false };
  }
}

export async function notifyOtaBootHealthy() {
  if (!isAndroidNative()) return;
  try { await AppUpdaterNative.notifyAppReady(); } catch {}
}

export async function checkAllUpdates() {
  const installed = await getInstalledAppInfo();
  const [deckRes, otaRes] = await Promise.allSettled([
    fetchJsonCrossPlatform(DECKAPPS_VERSIONS_URL),
    isAndroidNative() ? fetchJsonCrossPlatform(WEB_OTA_MANIFEST_URL) : Promise.resolve(null)
  ]);

  const deckJson = deckRes.status === 'fulfilled' ? deckRes.value : null;
  const apkInfo = deckJson?.apps?.vitaldeck || null;
  const webFromDeck = apkInfo?.webBundleUrl ? {
    webVersion: apkInfo.webVersion || apkInfo.version,
    webBundleUrl: apkInfo.webBundleUrl,
    webBundleSha256: apkInfo.webBundleSha256,
    minNativeVersionCode: apkInfo.minNativeVersionCode || 0,
    notes: apkInfo.notes || ''
  } : null;

  const webFromRelease = otaRes.status === 'fulfilled' && otaRes.value ? otaRes.value : null;
  let webOtaInfo = webFromRelease;
  if (webFromDeck && (!webOtaInfo || compareSemver(webFromDeck.webVersion, webOtaInfo.webVersion) > 0)) {
    webOtaInfo = webFromDeck;
  }

  const decision = decideUpdateAction({
    currentWebVersion: installed.webVersion || APP_VERSION,
    nativeVersionCode: Number(installed.versionCode) || NATIVE_VERSION_CODE,
    apkInfo,
    webOtaInfo
  });

  return { installed, decision, apkInfo, webOtaInfo };
}

export async function applyWebOtaUpdate(decision, reloadNow = true) {
  if (!isAndroidNative()) throw new Error('Web OTA yalnızca Android uygulamasındadır.');
  return AppUpdaterNative.applyWebUpdate({
    url: decision.bundleUrl,
    sha256: decision.sha256,
    version: decision.version,
    minNativeVersionCode: decision.minNativeVersionCode || 0,
    reloadNow
  });
}

export async function resetOtaBundle() {
  if (!isAndroidNative()) return;
  return AppUpdaterNative.resetToBundled();
}

export async function installApkUpdate(decision) {
  if (!isAndroidNative()) {
    if (decision.apkUrl || decision.releaseUrl) {
      window.open(decision.apkUrl || decision.releaseUrl, '_blank', 'noopener,noreferrer');
    }
    return { status: 'OPENED_BROWSER' };
  }
  return AppUpdaterNative.downloadAndInstallApk({
    url: decision.apkUrl,
    sha256: decision.apkSha256 || '',
    version: decision.version || ''
  });
}
