/**
 * Platform & Data Connectors:
 *  - Android Native Health Connect (Capacitor plugin `HealthConnect`)
 *  - Phone → Desktop paired LAN/Tailscale sync bridge
 *  - Google Account OAuth 2.0 PKCE + Google Fit REST legacy read-only sync
 *  - DeckApps GitHub Pages versions.json update checker
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { isoDateKey } from './schema.js';

export const HealthConnectNative = registerPlugin('HealthConnect');

export function isAndroidNative() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isElectronDesktop() {
  return typeof window !== 'undefined' && Boolean(window.vitalDeckDesktop?.isDesktop);
}

export async function getHealthConnectStatus() {
  if (!isAndroidNative()) {
    return {
      available: false,
      sdkStatus: 'NOT_ANDROID',
      permissionsGranted: 0,
      permissionsTotal: 0,
      historyAvailable: false,
      backgroundAvailable: false,
      skinTempAvailable: false
    };
  }
  return HealthConnectNative.getStatus();
}

export async function requestHealthConnectPermissions() {
  if (!isAndroidNative()) throw new Error('Health Connect yalnızca Android cihazda çalışır.');
  return HealthConnectNative.requestHealthPermissions();
}

export async function openHealthConnectSettings() {
  if (!isAndroidNative()) return;
  return HealthConnectNative.openSettings();
}

export async function openOHealthApp() {
  if (!isAndroidNative()) return { opened: false };
  return HealthConnectNative.openOHealth();
}

export async function syncFromHealthConnect(days = 90) {
  if (!isAndroidNative()) throw new Error('Health Connect yalnızca Android uygulamasında aktiftir.');
  return HealthConnectNative.syncAll({ days });
}

/** Push full local dataset from Android/Web to Desktop VitalDeck sync server */
export async function pushDatasetToDesktop({ desktopUrl, token, dataset }) {
  const cleanUrl = String(desktopUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/.+/.test(cleanUrl)) {
    throw new Error('Geçerli bir Desktop adresi gir (örn: http://100.x.y.z:18421)');
  }
  if (!token || token.trim().length < 4) {
    throw new Error('Desktop eşleştirme kodu (token) gerekli.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const resp = await fetch(`${cleanUrl}/api/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VitalDeck-Token': token.trim()
      },
      signal: controller.signal,
      body: JSON.stringify(dataset)
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(`Sync HTTP ${resp.status}: ${txt.slice(0, 140)}`);
    }
    return resp.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Legacy Google Fit REST API Read-Only Pull (deprecated end-of-2026 by Google).
 * Requires user-supplied OAuth access token from Google OAuth 2.0 PKCE flow.
 */
export async function fetchGoogleFitLegacyData(accessToken, days = 30) {
  if (!accessToken) throw new Error('Google OAuth token eksik.');
  const nowMs = Date.now();
  const startMs = nowMs - days * 86400000;

  const body = {
    aggregateBy: [
      { dataTypeName: 'com.google.step_count.delta' },
      { dataTypeName: 'com.google.calories.expended' },
      { dataTypeName: 'com.google.distance.delta' },
      { dataTypeName: 'com.google.heart_rate.bpm' }
    ],
    bucketByTime: { durationMillis: 86400000 },
    startTimeMillis: startMs,
    endTimeMillis: nowMs
  };

  const resp = await fetch('https://www.googleapis.com/fitness/v1/users/me/dataset:aggregate', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    const err = await resp.text().catch(() => '');
    throw new Error(`Google Fit API HTTP ${resp.status}: ${err.slice(0, 180)}`);
  }
  const json = await resp.json();
  const dailyMetrics = [];
  for (const bucket of json.bucket || []) {
    const date = isoDateKey(Number(bucket.startTimeMillis));
    if (!date) continue;
    const row = { date, source: 'google-fit-rest' };
    for (const ds of bucket.dataset || []) {
      const id = ds.dataSourceId || '';
      const pts = ds.point || [];
      if (!pts.length) continue;
      if (id.includes('step_count')) {
        row.steps = pts.reduce((a, p) => a + (p.value?.[0]?.intVal || 0), 0);
      } else if (id.includes('calories.expended')) {
        row.totalKcal = Math.round(pts.reduce((a, p) => a + (p.value?.[0]?.fpVal || 0), 0));
      } else if (id.includes('distance.delta')) {
        row.distanceMeters = Math.round(pts.reduce((a, p) => a + (p.value?.[0]?.fpVal || 0), 0));
      } else if (id.includes('heart_rate.bpm')) {
        const avg = pts[0]?.value?.[0]?.fpVal;
        if (Number.isFinite(avg)) row.restingHr = Number(avg.toFixed(1));
      }
    }
    if (Object.keys(row).length > 2) dailyMetrics.push(row);
  }

  // Fetch sleep sessions
  const sleepUrl = `https://www.googleapis.com/fitness/v1/users/me/sessions?startTime=${new Date(startMs).toISOString()}&endTime=${new Date(nowMs).toISOString()}&activityType=72`;
  const sleepResp = await fetch(sleepUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
  const sleepSessions = [];
  if (sleepResp.ok) {
    const sj = await sleepResp.json();
    for (const s of sj.session || []) {
      sleepSessions.push({
        startTime: new Date(Number(s.startTimeMillis)).toISOString(),
        endTime: new Date(Number(s.endTimeMillis)).toISOString(),
        stages: [],
        source: 'google-fit-rest'
      });
    }
  }
  return { dailyMetrics, sleepSessions, workouts: [], hrvSamples: [], skinTempDeltas: [] };
}

/** Check DeckApps Hub versions.json for APK updates */
export async function checkVitalDeckUpdate(currentVersion = '1.3.0') {
  try {
    const resp = await fetch('https://turantoprakbilge.github.io/DeckApps/versions.json', { cache: 'no-store' });
    if (!resp.ok) return null;
    const json = await resp.json();
    const info = json?.apps?.vitaldeck;
    if (!info?.version) return null;
    const cmp = (a, b) => {
      const pa = a.split('.').map(Number);
      const pb = b.split('.').map(Number);
      for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
      }
      return 0;
    };
    return {
      hasUpdate: cmp(info.version, currentVersion) > 0,
      latestVersion: info.version,
      apkUrl: info.apkUrl,
      releaseUrl: info.releaseUrl,
      notes: info.notes
    };
  } catch {
    return null;
  }
}
