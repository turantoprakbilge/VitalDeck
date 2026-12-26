import React, { useEffect, useState } from 'react';
import {
  Smartphone, Laptop, Upload, Download, RefreshCw, ShieldCheck, ExternalLink,
  AlertTriangle, CheckCircle2, Trash2, Server, Globe, ShieldAlert, CalendarHeart, Check, X
} from 'lucide-react';
import {
  isAndroidNative, isElectronDesktop, getHealthConnectStatus,
  requestHealthConnectPermissions, openHealthConnectSettings, openOHealthApp,
  syncFromHealthConnect, pushDatasetToDesktop, fetchGoogleFitLegacyData
} from '../lib/connectors.js';
import {
  APP_VERSION, checkAllUpdates, applyWebOtaUpdate, installApkUpdate, resetOtaBundle
} from '../lib/otaUpdater.js';
import { parseImportedHealthFile, exportDatasetToCsv } from '../lib/importers.js';
import { localDateKey } from '../lib/schema.js';
import { isHardwareVault, readVaultSecret, writeVaultSecret } from '../lib/secureVault.js';
import { AnimatedCollapse, CustomSelect } from './MotionPrimitives.jsx';

const AUDIT_METRICS = [
  { key: 'sleepSessions', tr: 'Uyku Oturumları', en: 'Sleep Sessions' },
  { key: 'sleepStages', tr: 'Uyku Evreleri', en: 'Sleep Stages' },
  { key: 'hrv', tr: 'HRV (RMSSD)', en: 'HRV (RMSSD)' },
  { key: 'restingHr', tr: 'Dinlenme Nabzı', en: 'Resting HR' },
  { key: 'heartRate', tr: 'Gün İçi Nabız', en: 'Continuous HR' },
  { key: 'spo2', tr: 'Kan Oksijeni (SpO₂)', en: 'SpO₂' },
  { key: 'respiratoryRate', tr: 'Solunum Hızı', en: 'Respiratory Rate' },
  { key: 'skinTemp', tr: 'Cilt Sıcaklığı', en: 'Skin Temp' },
  { key: 'bodyTemp', tr: 'Vücut Sıcaklığı', en: 'Body Temp' },
  { key: 'steps', tr: 'Adım Sayısı', en: 'Steps' },
  { key: 'activeKcal', tr: 'Aktif Kalori', en: 'Active kcal' },
  { key: 'totalKcal', tr: 'Toplam Kalori', en: 'Total kcal' },
  { key: 'distance', tr: 'Mesafe', en: 'Distance' },
  { key: 'elevation', tr: 'Yükseklik Kazancı', en: 'Elevation' },
  { key: 'floors', tr: 'Çıkılan Kat', en: 'Floors' },
  { key: 'hydration', tr: 'Su Tüketimi', en: 'Hydration' },
  { key: 'workouts', tr: 'Antrenmanlar', en: 'Workouts' },
  { key: 'vo2Max', tr: 'VO₂max', en: 'VO₂max' },
  { key: 'bloodPressure', tr: 'Tansiyon', en: 'Blood Pressure' },
  { key: 'weight', tr: 'Kilo / Yağ %', en: 'Weight / Body Fat' }
];

function safeNumChange(raw, fallback, { min = 0, max = 99999, allowNull = false } = {}) {
  if (raw === '') return allowNull ? null : fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function ConnectView({
  lang, dataset, dailySeries, settings, profile,
  onUpdateSettings, onUpdateProfile, onMergeDataset, onClearData, onToggleDemo
}) {
  const tr = lang === 'tr';
  const android = isAndroidNative();
  const desktop = isElectronDesktop();
  const [hcStatus, setHcStatus] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [syncServer, setSyncServer] = useState(null);
  const [googleToken, setGoogleToken] = useState('');
  const [otaState, setOtaState] = useState(null);

  useEffect(() => {
    if (android) getHealthConnectStatus().then(setHcStatus).catch(() => {});
    if (desktop) window.vitalDeckDesktop.getSyncInfo().then(setSyncServer).catch(() => {});
    checkAllUpdates().then(setOtaState).catch(() => {});
  }, [android, desktop]);

  const runAction = async (fn, okText) => {
    setErrorMsg(''); setStatusMsg(''); setBusy(true);
    try {
      const res = await fn();
      if (okText) setStatusMsg(typeof okText === 'function' ? okText(res) : okText);
    } catch (e) { setErrorMsg(e.message || String(e)); }
    finally { setBusy(false); }
  };

  const sourcesAudit = dataset?.sources || {};
  const diags = dataset?.diagnostics || {};
  const activeCount = AUDIT_METRICS.filter((m) => sourcesAudit[m.key]?.count > 0 || (m.key === 'bodyTemp' && diags.bodyTemp?.count > 0)).length;

  const downloadBlob = (name, text, mime) => {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const todayKey = localDateKey(new Date());

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr ? 'Bağlantılar & Ayarlar' : 'Connections & Settings'}</h1>
        <p className="text-xs text-[var(--vd-ink-muted)] mt-0.5">{tr ? 'Tüm verilerin cihazında yerel olarak tutulur; reklam veya izleyici yoktur.' : 'All data stays locally on your device — zero ads or trackers.'}</p>
      </div>

      <div>
        <AnimatedCollapse show={Boolean(statusMsg || errorMsg)} exitMs={210}>
          <div role={errorMsg ? 'alert' : 'status'} className={`mb-4 rounded-2xl border p-3.5 text-xs flex items-center gap-2.5 ${errorMsg ? 'vd-bad' : 'vd-ok'}`}>
            {errorMsg ? <AlertTriangle size={16} className="shrink-0" /> : <CheckCircle2 size={16} className="shrink-0" />}
            <span className="font-medium">{errorMsg || statusMsg}</span>
          </div>
        </AnimatedCollapse>

        {/* Health Connect Bridge */}
        <section className="vd-card-hero p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[var(--vd-accent-soft)] flex items-center justify-center">
              <Smartphone size={20} className="text-[var(--vd-accent)]" />
            </div>
            <div>
              <h2 className="text-base font-semibold">OHealth → Android Health Connect</h2>
              <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Oppo Watch X3 / Health Connect destekli tüm cihazlar' : 'Oppo Watch X3 & all Health Connect wearables'}</p>
            </div>
          </div>
          <span className={`vd-pill tabular-nums ${activeCount === 0 ? 'vd-muted' : activeCount < 6 ? 'vd-warn' : 'vd-ok'}`}>
            {activeCount}/{AUDIT_METRICS.length} {tr ? 'Aktif' : 'Active'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="text-xs text-[var(--vd-ink-muted)] flex items-center gap-1.5">
            <label htmlFor="sync-days">{tr ? 'Aralık:' : 'Window:'}</label>
            <CustomSelect
              id="sync-days"
              name="syncDays"
              ariaLabel={tr ? 'Eşitleme aralığı' : 'Sync window'}
              value={String(settings.syncDays || 90)}
              onChange={(val) => onUpdateSettings({ syncDays: Number(val) })}
              className="w-auto min-h-[34px] py-1 text-xs"
              options={[
                { value: '30', label: tr ? '30 gün' : '30d' },
                { value: '90', label: tr ? '90 gün' : '90d' },
                { value: '180', label: tr ? '180 gün' : '180d' },
                { value: '365', label: tr ? '365 gün' : '365d' }
              ]}
            />
          </div>
          {android ? (
            <>
              <button type="button" disabled={busy} onClick={() => runAction(async () => { await requestHealthConnectPermissions(); const s = await getHealthConnectStatus(); setHcStatus(s); return s; }, (s) => `${tr ? 'İzinler:' : 'Permissions:'} ${s.permissionsGranted}/${s.permissionsTotal}`)} className="vd-btn-primary text-xs">
                <ShieldCheck size={14} /> {tr ? 'İzinleri Yönet' : 'Permissions'}
              </button>
              <button type="button" disabled={busy} onClick={() => runAction(async () => { const inc = await syncFromHealthConnect(settings.syncDays || 90); onMergeDataset(inc); return inc; }, (inc) => `${inc.sleepSessions?.length || 0} ${tr ? 'uyku' : 'sleep'}, ${inc.heartRateSamples?.length || 0} ${tr ? 'nabız' : 'HR'}, ${inc.dailyMetrics?.length || 0} ${tr ? 'gün eşitlendi.' : 'days synced.'}`)} className="vd-btn text-xs">
                <RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> {tr ? 'Şimdi Eşitle' : 'Sync Now'}
              </button>
              <button type="button" onClick={() => runAction(async () => { const r = await openOHealthApp(); if (!r.opened) throw new Error(tr ? 'OHealth bulunamadı' : 'OHealth not found'); return r; })} className="vd-btn text-xs">
                <ExternalLink size={14} /> {tr ? 'OHealth Aç' : 'Open OHealth'}
              </button>
              <button type="button" onClick={() => openHealthConnectSettings()} className="vd-btn text-xs">{tr ? 'HC Ayarları' : 'HC Settings'}</button>
            </>
          ) : (
            <span className="vd-pill vd-warn">{tr ? 'Canlı Health Connect okuma Android uygulamasındadır.' : 'Live Health Connect runs inside the Android APK.'}</span>
          )}
        </div>
        {android && hcStatus && (
          <p className="text-xs text-[var(--vd-ink-muted)] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>SDK: {hcStatus.sdkStatus}</span>
            <span>·</span>
            <span>{tr ? 'İzin:' : 'Perms:'} {hcStatus.permissionsGranted}/{hcStatus.permissionsTotal}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              {tr ? 'Geçmiş (>30g):' : 'History (>30d):'}
              {hcStatus.historyAvailable ? <Check size={12} className="text-[var(--vd-green-text)]" aria-label="Yes" /> : <X size={12} className="text-[var(--vd-ink-muted)]" aria-label="No" />}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              {tr ? 'Cilt ΔT:' : 'Skin ΔT:'}
              {hcStatus.skinTempAvailable ? <Check size={12} className="text-[var(--vd-green-text)]" aria-label="Yes" /> : <X size={12} className="text-[var(--vd-ink-muted)]" aria-label="No" />}
            </span>
          </p>
        )}
        </section>
      </div>

      {/* Sensor Audit Matrix */}
      <section className="vd-card p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold">{tr ? 'Sensör Veri Durumu' : 'Sensor Data Status'}</h2>
          <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Aktif = veri alındı · İzin Yok = izin verilmedi · Boş = saat/uygulama yazmadı.' : 'OK = synced · Denied = permission missing · Empty = source wrote no records.'}</p>
        </div>
        <div className="grid gap-2 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {AUDIT_METRICS.map((m) => {
            const info = sourcesAudit[m.key];
            const dg = diags[m.key];
            const active = (info && info.count > 0) || (m.key === 'bodyTemp' && dg?.count > 0);
            const denied = dg?.status === 'DENIED';
            const cnt = info?.count || dg?.count || 0;
            return (
              <div key={m.key} className="vd-well p-2.5 sm:p-3 flex items-start sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold leading-snug">{tr ? m.tr : m.en}</div>
                  {active && (
                    <div className="text-[11px] text-[var(--vd-ink-muted)] truncate tabular-nums mt-0.5">
                      {cnt} {tr ? 'kayıt' : 'pts'}
                    </div>
                  )}
                  {!active && denied && (
                    <div className="text-[11px] text-[var(--vd-amber-text)] truncate mt-0.5">
                      {tr ? 'İzin gerekli' : 'Needs perm'}
                    </div>
                  )}
                </div>
                <span className={`vd-pill shrink-0 text-[10px] ${active ? 'vd-ok' : denied ? 'vd-warn' : 'vd-muted'}`}>
                  {active ? (tr ? 'Aktif' : 'OK') : denied ? (tr ? 'İzin' : 'Denied') : (tr ? 'Boş' : 'Empty')}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Phone ↔ Desktop Paired Sync */}
      <section className="vd-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          {desktop ? <Server size={18} className="text-[var(--vd-accent)]" /> : <Laptop size={18} className="text-[var(--vd-accent)]" />}
          <h2 className="text-base font-semibold">{desktop ? (tr ? 'Masaüstü Eşitleme Sunucusu' : 'Desktop Sync Server') : (tr ? 'Masaüstüne Gönder (Wi-Fi / Tailscale)' : 'Push to Desktop')}</h2>
        </div>
        {desktop ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" disabled={busy} onClick={() => runAction(async () => { const n = await window.vitalDeckDesktop.toggleSyncServer(!syncServer?.running); setSyncServer(n); return n; })} className="vd-btn-primary text-xs">
              {syncServer?.running ? (tr ? 'Sunucuyu Durdur' : 'Stop Server') : (tr ? 'Sunucuyu Başlat' : 'Start Server')}
            </button>
            <AnimatedCollapse show={Boolean(syncServer?.running)} exitMs={210}>
              {syncServer && (
                <span className="vd-well inline-block px-3 py-2 text-xs font-mono select-all break-all">
                  {(syncServer.urls || []).join(' | ')} · TOKEN: <strong>{syncServer.token}</strong>
                </span>
              )}
            </AnimatedCollapse>
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-3 items-end">
            <div className="sm:col-span-2">
              <label htmlFor="sync-url" className="block text-xs text-[var(--vd-ink-muted)] mb-1">{tr ? 'Masaüstü Adresi' : 'Desktop URL'}</label>
              <input id="sync-url" type="url" autoComplete="off" spellCheck={false} value={settings.syncDesktopUrl} onChange={(e) => onUpdateSettings({ syncDesktopUrl: e.target.value })} placeholder="http://100.x.y.z:18421" className="vd-input" />
            </div>
            <div>
              <label htmlFor="sync-token" className="block text-xs text-[var(--vd-ink-muted)] mb-1">{tr ? 'Eşleştirme Kodu' : 'Pairing Token'}</label>
              <input id="sync-token" type="text" autoComplete="off" spellCheck={false} value={settings.syncToken} onChange={(e) => onUpdateSettings({ syncToken: e.target.value })} placeholder={tr ? '6 haneli kod…' : '6-digit code…'} className="vd-input tabular-nums" />
            </div>
            <button type="button" disabled={busy} onClick={() => runAction(() => pushDatasetToDesktop({ desktopUrl: settings.syncDesktopUrl, token: settings.syncToken, dataset }), (r) => `${r.receivedDays || 0} ${tr ? 'gün masaüstüne gönderildi!' : 'days pushed to desktop!'}`)} className="vd-btn-primary text-xs sm:col-span-3 w-fit">
              <Laptop size={14} /> {tr ? 'Tüm Veriyi Gönder' : 'Push Dataset'}
            </button>
          </div>
        )}
      </section>

      {/* Profile & Goals */}
      <section className="vd-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{tr ? 'Profil & Hedefler' : 'Profile & Goals'}</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={Boolean(profile.restMode)}
              onClick={() => onUpdateProfile({ restMode: !profile.restMode })}
              className={`vd-btn text-xs ${profile.restMode ? 'border-[var(--vd-accent)] bg-[var(--vd-accent-soft)] text-[var(--vd-accent)]' : ''}`}
            >
              <ShieldAlert size={14} /> {tr ? 'Dinlenme Modu:' : 'Rest Mode:'} {profile.restMode ? (tr ? 'Açık' : 'On') : (tr ? 'Kapalı' : 'Off')}
            </button>
            <button
              type="button"
              aria-pressed={Boolean(profile.cycleTrackingEnabled)}
              onClick={() => onUpdateProfile({ cycleTrackingEnabled: !profile.cycleTrackingEnabled })}
              className={`vd-btn text-xs ${profile.cycleTrackingEnabled ? 'border-rose-500/50 bg-[var(--vd-rose-soft)] text-[var(--vd-rose-text)]' : ''}`}
            >
              <CalendarHeart size={14} /> {tr ? 'Döngü Takibi:' : 'Cycle Log:'} {profile.cycleTrackingEnabled ? (tr ? 'Açık' : 'On') : (tr ? 'Kapalı' : 'Off')}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div><label htmlFor="pf-age" className="block text-[var(--vd-ink-muted)] mb-1">{tr ? 'Yaş' : 'Age'}</label><input id="pf-age" type="number" min={14} max={100} value={profile.age} onChange={(e) => onUpdateProfile({ age: safeNumChange(e.target.value, profile.age, { min: 14, max: 100 }) })} className="vd-input tabular-nums" /></div>
          <div>
            <label htmlFor="pf-sex" className="block text-[var(--vd-ink-muted)] mb-1">{tr ? 'Cinsiyet' : 'Sex'}</label>
            <CustomSelect
              id="pf-sex"
              name="sex"
              ariaLabel={tr ? 'Cinsiyet' : 'Sex'}
              value={profile.sex}
              onChange={(val) => onUpdateProfile({ sex: val })}
              options={[
                { value: 'male', label: tr ? 'Erkek' : 'Male' },
                { value: 'female', label: tr ? 'Kadın' : 'Female' }
              ]}
            />
          </div>
          <div><label htmlFor="pf-ht" className="block text-[var(--vd-ink-muted)] mb-1">{tr ? 'Boy (cm)' : 'Height (cm)'}</label><input id="pf-ht" type="number" value={profile.heightCm ?? ''} placeholder="180" onChange={(e) => onUpdateProfile({ heightCm: safeNumChange(e.target.value, null, { min: 120, max: 230, allowNull: true }) })} className="vd-input tabular-nums" /></div>
          <div><label htmlFor="pf-wt" className="block text-[var(--vd-ink-muted)] mb-1">{tr ? 'Kilo (kg)' : 'Weight (kg)'}</label><input id="pf-wt" type="number" step="0.1" value={profile.weightKg ?? ''} placeholder="76" onChange={(e) => onUpdateProfile({ weightKg: safeNumChange(e.target.value, null, { min: 30, max: 250, allowNull: true }) })} className="vd-input tabular-nums" /></div>
          <div><label htmlFor="pf-slp" className="block text-[var(--vd-ink-muted)] mb-1">{tr ? 'Uyku Hedefi (sa)' : 'Sleep Target (h)'}</label><input id="pf-slp" type="number" step="0.5" min={6} max={10} value={profile.targetSleepHours} onChange={(e) => onUpdateProfile({ targetSleepHours: safeNumChange(e.target.value, 7.5, { min: 6, max: 10 }) })} className="vd-input tabular-nums" /></div>
          <div><label htmlFor="pf-wake" className="block text-[var(--vd-ink-muted)] mb-1">{tr ? 'Hedef Uyanış' : 'Target Wake'}</label><input id="pf-wake" type="time" value={profile.targetWakeTime || '07:00'} onChange={(e) => onUpdateProfile({ targetWakeTime: e.target.value })} className="vd-input tabular-nums" /></div>
          <div><label htmlFor="pf-stp" className="block text-[var(--vd-ink-muted)] mb-1">{tr ? 'Adım Hedefi' : 'Steps Goal'}</label><input id="pf-stp" type="number" step="500" value={profile.stepsGoal || 8500} onChange={(e) => onUpdateProfile({ stepsGoal: safeNumChange(e.target.value, 8500, { min: 1000, max: 50000 }) })} className="vd-input tabular-nums" /></div>
          <div><label htmlFor="pf-hrmax" className="block text-[var(--vd-ink-muted)] mb-1">{tr ? 'Ölçülen Maks. Nabız' : 'Measured Max HR'}</label><input id="pf-hrmax" type="number" value={profile.measuredHrMax ?? ''} placeholder={tr ? 'Otomatik' : 'Auto'} onChange={(e) => onUpdateProfile({ measuredHrMax: safeNumChange(e.target.value, null, { min: 120, max: 230, allowNull: true }) })} className="vd-input tabular-nums" /></div>
        </div>
      </section>

      {/* Import / Export & AI Settings */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Globe size={17} className="text-[var(--vd-accent)]" />
            <h2 className="text-base font-semibold">{tr ? 'Dosya İçe / Dışa Aktarma' : 'Import & Export Files'}</h2>
          </div>
          <p className="text-xs text-[var(--vd-ink-muted)]">
            {tr
              ? 'Oura Ring JSON/CSV, WHOOP CSV, OHealth CSV/JSON, Google Takeout Fit CSV, Health Connect JSON ve VitalDeck yedekleri desteklenir.'
              : 'Supports Oura Ring JSON/CSV, WHOOP CSV, OHealth CSV/JSON, Google Takeout Fit CSV, Health Connect JSON & VitalDeck backups.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <label className="vd-btn-primary text-xs cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-[var(--vd-accent)] focus-within:outline-offset-2">
              <Upload size={14} /> {tr ? 'Dosya Seç (CSV / JSON)' : 'Import CSV / JSON'}
              <input
                type="file"
                accept=".json,.csv"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  await runAction(
                    async () => { const p = parseImportedHealthFile(f.name, await f.text()); onMergeDataset(p.dataset); return p; },
                    (p) => `${p.format}: ${p.summary.daily} ${tr ? 'gün' : 'd'}, ${p.summary.sleep} ${tr ? 'uyku' : 'sleep'}, ${p.summary.workouts} ${tr ? 'egzersiz' : 'workouts'}`
                  );
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>
            <button type="button" onClick={() => downloadBlob(`vitaldeck-${todayKey}.json`, JSON.stringify(dataset, null, 2), 'application/json')} className="vd-btn text-xs"><Download size={14} /> JSON</button>
            <button type="button" onClick={() => downloadBlob(`vitaldeck-${todayKey}.csv`, exportDatasetToCsv(dailySeries), 'text/csv')} className="vd-btn text-xs"><Download size={14} /> CSV</button>
          </div>
          <div className="pt-2 border-t border-[var(--vd-border-faint)] space-y-2">
            <div className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Google Fit REST (Eski API — 2026 sonunda kapanıyor)' : 'Google Fit REST (Legacy)'}</div>
            <div className="flex flex-wrap gap-2">
              {desktop ? (
                <>
                  <input type="text" autoComplete="off" spellCheck={false} value={settings.googleClientId} onChange={(e) => onUpdateSettings({ googleClientId: e.target.value })} placeholder="Google OAuth Client ID…" aria-label="Google Client ID" className="vd-input flex-1 min-w-[180px] text-xs" />
                  <button type="button" disabled={busy || !settings.googleClientId.trim()} onClick={() => runAction(async () => { const r = await window.vitalDeckDesktop.startGoogleOAuth(settings.googleClientId.trim()); const d = await fetchGoogleFitLegacyData(r.accessToken, 30); onMergeDataset(d); return d; }, (d) => `${d.dailyMetrics.length} ${tr ? 'gün alındı.' : 'days pulled.'}`)} className="vd-btn text-xs">OAuth</button>
                </>
              ) : (
                <>
                  <input type="password" autoComplete="off" spellCheck={false} value={googleToken} onChange={(e) => setGoogleToken(e.target.value)} placeholder="OAuth Access Token…" aria-label="Google OAuth Token" className="vd-input flex-1 min-w-[160px] text-xs" />
                  <button type="button" disabled={busy || !googleToken.trim()} onClick={() => runAction(async () => { const d = await fetchGoogleFitLegacyData(googleToken.trim(), 30); onMergeDataset(d); return d; }, (d) => `${d.dailyMetrics.length} ${tr ? 'gün alındı.' : 'days pulled.'}`)} className="vd-btn text-xs">{tr ? 'Çek' : 'Fetch'}</button>
                </>
              )}
            </div>
          </div>
        </section>

        <section className="vd-card p-5 space-y-3">
          <h2 className="text-base font-semibold">{tr ? 'AI Koç Sağlayıcı & Veri Kontrolü' : 'AI Provider & Data Controls'}</h2>
          <div>
            <label htmlFor="ai-prov" className="block text-xs text-[var(--vd-ink-muted)] mb-1">{tr ? 'Sağlayıcı' : 'Provider'}</label>
            <CustomSelect
              id="ai-prov"
              name="aiProvider"
              ariaLabel={tr ? 'AI Koç Sağlayıcı' : 'AI Provider'}
              value={settings.aiProvider}
              onChange={(val) => onUpdateSettings({ aiProvider: val })}
              className="text-xs"
              options={[
                { value: 'local', label: tr ? 'Yerel Özet Motoru (Anahtar Gerekmez)' : 'Local Summary Engine (No Key)' },
                { value: 'toprak-ai', label: 'Toprak AI Server (Tailscale HTTPS)' },
                { value: 'gemini', label: 'Google Gemini API' },
                { value: 'openai', label: tr ? 'OpenAI-Uyumlu Adres' : 'OpenAI-Compatible Endpoint' }
              ]}
            />
          </div>
          <AnimatedCollapse show={settings.aiProvider !== 'local'} exitMs={210}>
            <div className="pt-0.5">
              <AnimatedCollapse show={settings.aiProvider === 'toprak-ai' || settings.aiProvider === 'openai'} exitMs={210}>
                <div className="pb-2.5">
                  <label htmlFor="ai-url" className="block text-xs text-[var(--vd-ink-muted)] mb-1">API URL</label>
                  <input id="ai-url" type="url" autoComplete="off" spellCheck={false} value={settings.aiBaseUrl} onChange={(e) => onUpdateSettings({ aiBaseUrl: e.target.value })} placeholder="https://…/v1" className="vd-input text-xs" />
                </div>
              </AnimatedCollapse>
              <div className="pb-2.5">
                <label htmlFor="ai-model" className="block text-xs text-[var(--vd-ink-muted)] mb-1">Model</label>
                <input
                  id="ai-model"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={settings.aiProvider === 'gemini' ? (settings.geminiModel || 'gemini-4-hydrogen') : settings.aiModel}
                  onChange={(e) => onUpdateSettings(settings.aiProvider === 'gemini' ? { geminiModel: e.target.value } : { aiModel: e.target.value })}
                  className="vd-input text-xs"
                />
              </div>
              <div>
                <label htmlFor="ai-key" className="block text-xs text-[var(--vd-ink-muted)] mb-1">{settings.aiProvider === 'gemini' ? 'Gemini API Key' : 'Bearer Token'}</label>
                <input
                  id="ai-key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={readVaultSecret('vd_ai_api_key', settings.aiApiKey)}
                  onChange={(e) => {
                    const val = e.target.value;
                    const savedInVault = writeVaultSecret('vd_ai_api_key', val);
                    onUpdateSettings({ aiApiKey: savedInVault ? '' : val });
                  }}
                  placeholder="••••••••"
                  className="vd-input text-xs"
                />
                {isHardwareVault() && (
                  <p className="mt-1 text-[11px] text-[var(--vd-ink-muted)]">{tr ? 'Android Keystore ile şifreli saklanır.' : 'Encrypted via Android Keystore.'}</p>
                )}
              </div>
            </div>
          </AnimatedCollapse>
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--vd-border-faint)]">
            <button type="button" onClick={onToggleDemo} className="vd-btn text-xs">
              {settings.demoMode ? (tr ? 'Demoyu Kapat' : 'Close Demo') : (tr ? 'Örnek Demo Aç' : 'Demo Mode')}
            </button>
            <button type="button" onClick={onClearData} className="vd-btn text-xs text-[var(--vd-rose-text)] border-rose-500/35 hover:!bg-[var(--vd-rose-soft)] hover:!border-rose-500/60">
              <Trash2 size={14} /> {tr ? 'Tüm Veriyi Sil' : 'Clear Data'}
            </button>
          </div>
        </section>
      </div>

      {/* Hybrid OTA Updates Card */}
      <section className="vd-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{tr ? 'Güncellemeler & Canlı OTA' : 'Updates & Live OTA'}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)] tabular-nums">
              {tr ? 'Kurulu APK:' : 'Installed APK:'} <strong>v{otaState?.installed?.versionName || APP_VERSION}</strong>
              {' · '}
              {tr ? 'Web paketi:' : 'Web bundle:'} <strong>v{otaState?.installed?.webVersion || APP_VERSION}</strong>
              {otaState?.installed?.isOtaActive ? (tr ? ' (Canlı OTA)' : ' (Live OTA)') : ''}
            </p>
          </div>
          <span className={`vd-pill ${otaState?.decision?.action && otaState.decision.action !== 'up-to-date' ? 'bg-[var(--vd-accent-soft)] text-[var(--vd-accent)]' : 'vd-ok'}`}>
            {otaState?.decision?.action === 'web-ota'
              ? (tr ? `OTA v${otaState.decision.version} Hazır` : `OTA v${otaState.decision.version}`)
              : otaState?.decision?.action === 'apk-required' || otaState?.decision?.action === 'apk-optional'
                ? (tr ? `APK v${otaState.decision.version} Hazır` : `APK v${otaState.decision.version}`)
                : (tr ? 'Güncel' : 'Up to date')}
          </span>
        </div>
        <p className="text-xs text-[var(--vd-ink-muted)]">
          {tr
            ? 'Arayüz/analiz güncellemeleri APK kurmadan SHA-256 doğrulamalı canlı OTA ile iner; native eklenti değişiklikleri tek tık APK kurulumu olarak sunulur.'
            : 'UI/logic updates deliver via SHA-256 verified live OTA without reinstalling APK; native changes offer one-tap APK install.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(async () => { const s = await checkAllUpdates(); setOtaState(s); return s; }, (s) => (s.decision.action === 'up-to-date' ? (tr ? 'Uygulama güncel.' : 'Already up to date.') : `${tr ? 'Yeni sürüm bulundu:' : 'Update found:'} v${s.decision.version}`))}
            className="vd-btn text-xs"
          >
            <RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> {tr ? 'Güncelleme Kontrol Et' : 'Check Updates'}
          </button>
          {otaState?.decision?.action === 'web-ota' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction(() => applyWebOtaUpdate(otaState.decision, true), tr ? 'Canlı OTA uygulandı.' : 'Live OTA applied.')}
              className="vd-btn-primary text-xs"
            >
              {tr ? `OTA v${otaState.decision.version} Uygula` : `Apply OTA v${otaState.decision.version}`}
            </button>
          )}
          {(otaState?.decision?.action === 'apk-required' || otaState?.decision?.action === 'apk-optional' || otaState?.decision?.apkAlsoNewer) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction(() => installApkUpdate({ apkUrl: otaState.decision.apkUrl, apkSha256: otaState.decision.apkSha256, releaseUrl: otaState.decision.releaseUrl, version: otaState.decision.apkVersion || otaState.decision.version }), tr ? 'APK indiriliyor / açılıyor.' : 'APK installer opened.')}
              className="vd-btn-primary text-xs"
            >
              <Download size={14} /> {tr ? `APK v${otaState.decision.apkVersion || otaState.decision.version} İndir` : `Download APK`}
            </button>
          )}
          {android && otaState?.installed?.isOtaActive && (
            <button type="button" disabled={busy} onClick={() => runAction(() => resetOtaBundle(), tr ? 'Varsayılan pakete dönüldü.' : 'Reverted to bundled web assets.')} className="vd-btn text-xs">
              {tr ? 'Varsayılan Pakete Dön' : 'Reset OTA Bundle'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
