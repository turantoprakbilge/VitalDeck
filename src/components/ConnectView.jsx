import React, { useEffect, useState } from 'react';
import {
  Smartphone, Laptop, Upload, Download, RefreshCw, ShieldCheck, ExternalLink,
  AlertTriangle, CheckCircle2, Trash2, Server, Globe, ShieldAlert
} from 'lucide-react';
import {
  isAndroidNative, isElectronDesktop, getHealthConnectStatus,
  requestHealthConnectPermissions, openHealthConnectSettings, openOHealthApp,
  syncFromHealthConnect, pushDatasetToDesktop, fetchGoogleFitLegacyData, checkVitalDeckUpdate
} from '../lib/connectors.js';
import { parseImportedHealthFile, exportDatasetToCsv } from '../lib/importers.js';
import { isHardwareVault, readVaultSecret, writeVaultSecret } from '../lib/secureVault.js';

const AUDIT_METRICS = [
  { key: 'sleepSessions', tr: 'Uyku Oturumları', en: 'Sleep Sessions' },
  { key: 'sleepStages', tr: 'Uyku Evreleri (Derin/REM)', en: 'Sleep Stages' },
  { key: 'hrv', tr: 'HRV (RMSSD)', en: 'HRV (RMSSD)' },
  { key: 'restingHr', tr: 'İstirahat KAH', en: 'Resting HR' },
  { key: 'heartRate', tr: 'Sürekli Nabız Örnekleri', en: 'Continuous HR' },
  { key: 'spo2', tr: 'SpO₂ (Kan Oksijeni)', en: 'SpO₂' },
  { key: 'respiratoryRate', tr: 'Solunum Hızı', en: 'Respiratory Rate' },
  { key: 'skinTemp', tr: 'Cilt / Vücut Sıcaklığı', en: 'Skin / Body Temp' },
  { key: 'steps', tr: 'Adım Sayısı', en: 'Steps' },
  { key: 'activeKcal', tr: 'Aktif Kalori', en: 'Active kcal' },
  { key: 'totalKcal', tr: 'Toplam Kalori', en: 'Total kcal' },
  { key: 'distance', tr: 'Mesafe', en: 'Distance' },
  { key: 'floors', tr: 'Kat / Yükseklik', en: 'Floors / Elev.' },
  { key: 'hydration', tr: 'Su Tüketimi', en: 'Hydration' },
  { key: 'workouts', tr: 'Antrenman Kayıtları', en: 'Workouts' },
  { key: 'vo2Max', tr: 'VO₂max', en: 'VO₂max' },
  { key: 'bloodPressure', tr: 'Tansiyon', en: 'Blood Pressure' },
  { key: 'weight', tr: 'Kilo / Yağ %', en: 'Weight / Body Fat' }
];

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
  const [updateInfo, setUpdateInfo] = useState(null);

  useEffect(() => {
    if (android) getHealthConnectStatus().then(setHcStatus).catch(() => {});
    if (desktop) window.vitalDeckDesktop.getSyncInfo().then(setSyncServer).catch(() => {});
    checkVitalDeckUpdate('1.1.0').then(setUpdateInfo).catch(() => {});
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
  const activeCount = AUDIT_METRICS.filter((m) => sourcesAudit[m.key]?.count > 0).length;

  const downloadBlob = (name, text, mime) => {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      {(statusMsg || errorMsg) && (
        <div className={`rounded-lg border p-3 font-mono text-xs flex items-center gap-2 ${errorMsg ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'}`}>
          {errorMsg ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
          <span>{errorMsg || statusMsg}</span>
        </div>
      )}

      {/* Oppo Watch X3 Health Connect Panel */}
      <section className="hw-deck p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#2a2825]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#ff5722]">{tr ? 'OPPOWATCH X3 // HEALTH CONNECT KÖPRÜSÜ' : 'OPPOWATCH X3 // HEALTH CONNECT'}</p>
            <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#f4f1ea] flex items-center gap-2"><Smartphone size={20} className="text-[#ff5722]" /> OHealth → Health Connect</h2>
          </div>
          <div className="font-mono text-[11px] rounded bg-[#1d1c1a] border border-[#35322e] px-2.5 py-1 text-[#f4f1ea]">
            {activeCount}/{AUDIT_METRICS.length} {tr ? 'SENSÖR AKTİF' : 'ACTIVE'}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="font-mono text-[10px] text-[#b7b2a8] flex items-center gap-1.5">
            {tr ? 'Aralık:' : 'Window:'}
            <select value={settings.syncDays || 90} onChange={(e) => onUpdateSettings({ syncDays: Number(e.target.value) })} className="rounded border border-[#3a3630] bg-[#141412] px-2 py-1 text-xs text-[#f4f1ea]">
              <option value={30}>{tr ? '30g' : '30d'}</option>
              <option value={90}>{tr ? '90g' : '90d'}</option>
              <option value={180}>{tr ? '180g' : '180d'}</option>
              <option value={365}>{tr ? '365g' : '365d'}</option>
            </select>
          </label>
          {android ? (
            <>
              <button type="button" disabled={busy} onClick={() => runAction(async () => { await requestHealthConnectPermissions(); const s = await getHealthConnectStatus(); setHcStatus(s); return s; }, (s) => `İzinler: ${s.permissionsGranted}/${s.permissionsTotal}`)} className="keycap-orange px-3 py-2 text-xs font-semibold">
                <ShieldCheck size={14} /> {tr ? 'İzin Ver' : 'Permissions'}
              </button>
              <button type="button" disabled={busy} onClick={() => runAction(async () => { const inc = await syncFromHealthConnect(settings.syncDays || 90); onMergeDataset(inc); return inc; }, (inc) => `${inc.sleepSessions?.length || 0} uyku, ${inc.heartRateSamples?.length || 0} nabız, ${inc.dailyMetrics?.length || 0} gün eşitlendi.`)} className="hw-key px-3 py-2 text-xs font-semibold flex items-center gap-1.5">
                <RefreshCw size={13} /> {tr ? 'Şimdi Eşitle' : 'Sync Now'}
              </button>
              <button type="button" onClick={() => runAction(async () => { const r = await openOHealthApp(); if (!r.opened) throw new Error('OHealth bulunamadı'); return r; })} className="hw-key px-3 py-2 text-xs flex items-center gap-1.5">
                <ExternalLink size={13} /> {tr ? 'OHealth Aç' : 'Open OHealth'}
              </button>
              <button type="button" onClick={() => openHealthConnectSettings()} className="hw-key px-3 py-2 text-xs">{tr ? 'HC Ayarları' : 'HC Settings'}</button>
            </>
          ) : (
            <span className="font-mono text-[11px] text-amber-400">{tr ? 'Canlı Health Connect okuma Android APK’dadır.' : 'Live Health Connect runs inside Android APK.'}</span>
          )}
        </div>
        {android && hcStatus && (
          <p className="mt-2.5 font-mono text-[10px] text-[#9b958a]">
            SDK: {hcStatus.sdkStatus} · İzinler: {hcStatus.permissionsGranted}/{hcStatus.permissionsTotal} · Geçmiş(&gt;30g): {hcStatus.historyAvailable ? '✓' : '×'} · Cilt ΔT API: {hcStatus.skinTempAvailable ? '✓' : '×'}
          </p>
        )}
      </section>

      {/* Diagnostic Sensor Audit Matrix */}
      <section className="vd-card p-5">
        <h3 className="font-display text-lg font-semibold mb-1">{tr ? 'Sensör & OHealth Aktarım Denetim Matrisi' : 'Sensor Diagnostic Matrix'}</h3>
        <p className="text-xs text-[var(--vd-ink-muted)] mb-3">
          {tr ? 'İZİN = verilmedi · BOŞ = izin açık ama OHealth yazmadı · AKTİF = gerçek veri alındı.' : 'DENIED = not granted · EMPTY = OHealth did not export · OK = real data synced.'}
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {AUDIT_METRICS.map((m) => {
            const info = sourcesAudit[m.key];
            const dg = diags[m.key];
            const active = info && info.count > 0;
            const denied = dg?.status === 'DENIED';
            return (
              <div key={m.key} className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 ${active ? 'border-emerald-500/40 bg-emerald-500/5' : denied ? 'border-amber-500/40 bg-amber-500/5' : 'border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)]'}`}>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{tr ? m.tr : m.en}</div>
                  <div className="font-mono text-[10px] text-[var(--vd-ink-muted)] truncate">
                    {active ? `${info.origins.join(', ')} · n=${info.count}` : (denied ? (tr ? 'Health Connect izni yok' : 'Permission denied') : (tr ? 'OHealth aktarmadı' : 'Empty source'))}
                  </div>
                </div>
                <span className={`font-mono text-[10px] font-bold shrink-0 ${active ? 'text-emerald-600 dark:text-emerald-400' : denied ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--vd-ink-muted)]'}`}>
                  {active ? (tr ? 'AKTİF' : 'OK') : denied ? (tr ? 'İZİN' : 'DENIED') : (tr ? 'BOŞ' : 'EMPTY')}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Phone ↔ Desktop Paired Sync */}
      <section className="vd-card p-5">
        <div className="flex items-center gap-2 mb-2">{desktop ? <Server size={18} className="text-[var(--vd-accent)]" /> : <Laptop size={18} className="text-[var(--vd-accent)]" />}<h3 className="font-display text-lg font-semibold">{desktop ? (tr ? 'Masaüstü Sync Sunucusu' : 'Desktop Sync Server') : (tr ? 'Masaüstüne Gönder (Wi-Fi / Tailscale)' : 'Push to Desktop')}</h3></div>
        {desktop ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy} onClick={() => runAction(async () => { const n = await window.vitalDeckDesktop.toggleSyncServer(!syncServer?.running); setSyncServer(n); return n; })} className="keycap-orange px-3.5 py-2 text-xs font-semibold">
              {syncServer?.running ? (tr ? 'Sunucuyu Durdur' : 'Stop Server') : (tr ? 'Sync Sunucusunu Başlat' : 'Start Sync Server')}
            </button>
            {syncServer?.running && (
              <span className="font-mono text-xs bg-[var(--vd-surface-alt)] border border-[var(--vd-rule-soft)] rounded px-3 py-1.5 select-all break-all">
                {(syncServer.urls || []).join(' | ')} · TOKEN: <strong>{syncServer.token}</strong>
              </span>
            )}
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-3 items-end">
            <input type="url" value={settings.syncDesktopUrl} onChange={(e) => onUpdateSettings({ syncDesktopUrl: e.target.value })} placeholder="http://100.110.143.6:18421" className="sm:col-span-2 rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-3 py-2 font-mono text-xs" />
            <input type="text" value={settings.syncToken} onChange={(e) => onUpdateSettings({ syncToken: e.target.value })} placeholder="TOKEN" className="rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-3 py-2 font-mono text-xs" />
            <button type="button" disabled={busy} onClick={() => runAction(() => pushDatasetToDesktop({ desktopUrl: settings.syncDesktopUrl, token: settings.syncToken, dataset }), (r) => `${r.receivedDays || 0} gün masaüstüne gönderildi!`)} className="keycap-orange px-4 py-2 text-xs font-semibold sm:col-span-3 w-fit">
              <Laptop size={14} /> {tr ? 'Tüm Veriyi Masaüstüne Gönder' : 'Push to Desktop'}
            </button>
          </div>
        )}
      </section>

      {/* Profile, Goals & Rest Mode */}
      <section className="vd-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold">{tr ? 'Profil, Hedefler & Dinlenme Modu' : 'Profile, Goals & Rest Mode'}</h3>
          <button
            type="button"
            onClick={() => onUpdateProfile({ restMode: !profile.restMode })}
            className={`rounded border px-3 py-1 font-mono text-[11px] font-semibold inline-flex items-center gap-1.5 ${profile.restMode ? 'border-sky-500 bg-sky-500 text-white' : 'border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)]'}`}
          >
            <ShieldAlert size={13} /> {tr ? 'Dinlenme Modu' : 'Rest Mode'}: {profile.restMode ? 'ON' : 'OFF'}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Yaş' : 'Age'}</span><input type="number" min={14} max={100} value={profile.age} onChange={(e) => onUpdateProfile({ age: Number(e.target.value) })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
          <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Cinsiyet' : 'Sex'}</span><select value={profile.sex} onChange={(e) => onUpdateProfile({ sex: e.target.value })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono"><option value="male">{tr ? 'Erkek' : 'Male'}</option><option value="female">{tr ? 'Kadın' : 'Female'}</option></select></label>
          <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Boy (cm)' : 'Height (cm)'}</span><input type="number" value={profile.heightCm ?? ''} placeholder="180" onChange={(e) => onUpdateProfile({ heightCm: e.target.value ? Number(e.target.value) : null })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
          <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Kilo (kg)' : 'Weight (kg)'}</span><input type="number" step="0.1" value={profile.weightKg ?? ''} placeholder="76" onChange={(e) => onUpdateProfile({ weightKg: e.target.value ? Number(e.target.value) : null })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
          <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Hedef Uyku (sa)' : 'Sleep Target'}</span><input type="number" step="0.5" min={6} max={10} value={profile.targetSleepHours} onChange={(e) => onUpdateProfile({ targetSleepHours: Number(e.target.value) })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
          <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Hedef Uyanış' : 'Wake Time'}</span><input type="time" value={profile.targetWakeTime || '07:00'} onChange={(e) => onUpdateProfile({ targetWakeTime: e.target.value })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
          <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Adım Hedefi' : 'Steps Goal'}</span><input type="number" step="500" value={profile.stepsGoal || 8500} onChange={(e) => onUpdateProfile({ stepsGoal: Number(e.target.value) })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
          <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Ölçülen HRmax' : 'HRmax'}</span><input type="number" value={profile.measuredHrMax ?? ''} placeholder="Tanaka" onChange={(e) => onUpdateProfile({ measuredHrMax: e.target.value ? Number(e.target.value) : null })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
        </div>
      </section>

      {/* Google Legacy + Import/Export + AI */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5 space-y-2.5">
          <div className="flex items-center gap-2"><Globe size={16} className="text-[var(--vd-accent)]" /><h3 className="font-display text-lg font-semibold">{tr ? 'Google Fit REST (Eski) & Dosya Aktarımı' : 'Google Fit Legacy & Files'}</h3></div>
          <p className="text-[11px] text-[var(--vd-ink-muted)]">{tr ? 'Google Fit REST API 2026 sonunda kapanıyor; Takeout CSV veya Health Connect JSON önerilir.' : 'Google Fit REST sunsets end of 2026; Takeout CSV or Health Connect JSON recommended.'}</p>
          <div className="flex flex-wrap gap-2">
            <label className="keycap-orange px-3 py-2 text-xs font-semibold cursor-pointer"><Upload size={14} /> {tr ? 'CSV / JSON İçe Aktar' : 'Import CSV / JSON'}<input type="file" accept=".json,.csv" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; await runAction(async () => { const p = parseImportedHealthFile(f.name, await f.text()); onMergeDataset(p.dataset); return p; }, (p) => `${p.format}: ${p.summary.daily}${tr ? 'g' : 'd'}`); e.target.value = ''; }} className="sr-only" /></label>
            <button type="button" onClick={() => downloadBlob(`vitaldeck-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(dataset, null, 2), 'application/json')} className="keycap-btn px-3 py-2 text-xs"><Download size={14} /> JSON</button>
            <button type="button" onClick={() => downloadBlob(`vitaldeck-${new Date().toISOString().slice(0, 10)}.csv`, exportDatasetToCsv(dailySeries), 'text/csv')} className="keycap-btn px-3 py-2 text-xs"><Download size={14} /> CSV</button>
          </div>
          <div className="pt-2 flex gap-2">
            <input type="text" value={settings.googleClientId} onChange={(e) => onUpdateSettings({ googleClientId: e.target.value })} placeholder={tr ? 'Google OAuth Client ID (ops.)' : 'Google OAuth Client ID (opt.)'} className="flex-1 rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono text-xs" />
            {desktop ? (
              <button type="button" onClick={() => runAction(async () => { const r = await window.vitalDeckDesktop.startGoogleOAuth(settings.googleClientId.trim()); const d = await fetchGoogleFitLegacyData(r.accessToken, 30); onMergeDataset(d); return d; })} className="keycap-btn px-3 py-1.5 text-xs">OAuth</button>
            ) : (
              <input type="password" value={googleToken} onChange={(e) => setGoogleToken(e.target.value)} placeholder="Token" className="w-24 rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2 py-1.5 font-mono text-xs" />
            )}
          </div>
        </section>

        <section className="vd-card p-5 space-y-2.5">
          <h3 className="font-display text-lg font-semibold">{tr ? 'AI Sağlayıcı & Demo Kontrolü' : 'AI Provider & Demo'}</h3>
          <select value={settings.aiProvider} onChange={(e) => onUpdateSettings({ aiProvider: e.target.value })} className="w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-2 font-mono text-xs">
            <option value="local">{tr ? 'Sıfır-Anahtar Yerel Kanıt Motoru' : 'Zero-Key Local Engine'}</option>
            <option value="toprak-ai">Toprak AI Server (Tailscale HTTPS :8443)</option>
            <option value="gemini">Google Gemini API (Interactions v1)</option>
            <option value="openai">{tr ? 'OpenAI-Uyumlu Endpoint' : 'OpenAI-Compatible Endpoint'}</option>
          </select>
          {settings.aiProvider !== 'local' && (
            <div className="grid grid-cols-2 gap-2">
              <input type="url" value={settings.aiBaseUrl} onChange={(e) => onUpdateSettings({ aiBaseUrl: e.target.value })} placeholder="https://toprak.tail4c4803.ts.net:8443/v1" className="rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono text-xs" />
              <input type="text" value={settings.aiModel} onChange={(e) => onUpdateSettings({ aiModel: e.target.value })} placeholder="gemini/gemini-helium" className="rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono text-xs" />
              <input
                type="password"
                value={readVaultSecret('vd_ai_api_key', settings.aiApiKey)}
                onChange={(e) => {
                  const val = e.target.value;
                  const savedInVault = writeVaultSecret('vd_ai_api_key', val);
                  onUpdateSettings({ aiApiKey: savedInVault ? '' : val });
                }}
                placeholder={settings.aiProvider === 'gemini' ? 'Gemini API Key (BYOK)' : 'Bearer Token (AI_SERVER_API_KEY)'}
                className="col-span-2 rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono text-xs"
              />
              {isHardwareVault() && (
                <div className="col-span-2 font-mono text-[10px] text-[var(--vd-ink-muted)]">
                  {tr ? 'Android Keystore (AES-256-GCM) ile yedekleme dışında saklanır.' : 'Encrypted via Android Keystore (excluded from backups).'}
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={onToggleDemo} className="keycap-btn px-3 py-1.5 text-xs font-semibold">{settings.demoMode ? (tr ? 'Demoyu Kapat' : 'Close Demo') : (tr ? 'Akademik Demo' : 'Demo Mode')}</button>
            <button type="button" onClick={onClearData} className="keycap-btn px-3 py-1.5 text-xs text-rose-500 border-rose-500/40"><Trash2 size={13} /> {tr ? 'Veriyi Sil' : 'Clear'}</button>
            {updateInfo?.hasUpdate && <a href={updateInfo.apkUrl || updateInfo.releaseUrl} target="_blank" rel="noreferrer" className="font-mono text-xs text-[var(--vd-accent)] underline self-center">v{updateInfo.latestVersion} →</a>}
          </div>
        </section>
      </div>
    </div>
  );
}
