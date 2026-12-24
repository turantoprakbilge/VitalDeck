import React, { useEffect, useState } from 'react';
import {
  Smartphone, Laptop, Upload, Download, RefreshCw, ShieldCheck, ExternalLink,
  AlertTriangle, CheckCircle2, Trash2, Server, Globe
} from 'lucide-react';
import {
  isAndroidNative,
  isElectronDesktop,
  getHealthConnectStatus,
  requestHealthConnectPermissions,
  openHealthConnectSettings,
  openOHealthApp,
  syncFromHealthConnect,
  pushDatasetToDesktop,
  fetchGoogleFitLegacyData,
  checkVitalDeckUpdate
} from '../lib/connectors.js';
import { parseImportedHealthFile, exportDatasetToCsv } from '../lib/importers.js';

const AUDIT_METRICS = [
  { key: 'sleepSessions', tr: 'Uyku Oturumları', en: 'Sleep Sessions' },
  { key: 'sleepStages', tr: 'Uyku Evreleri (Derin/REM)', en: 'Sleep Stages (Deep/REM)' },
  { key: 'hrv', tr: 'HRV (RMSSD)', en: 'HRV (RMSSD)' },
  { key: 'restingHr', tr: 'İstirahat KAH', en: 'Resting HR' },
  { key: 'heartRate', tr: 'Sürekli Nabız Örnekleri', en: 'Continuous HR Samples' },
  { key: 'spo2', tr: 'SpO₂ (Kan Oksijeni)', en: 'SpO₂ (Blood Oxygen)' },
  { key: 'respiratoryRate', tr: 'Solunum Hızı', en: 'Respiratory Rate' },
  { key: 'skinTemp', tr: 'Cilt Sıcaklığı ΔT', en: 'Skin Temp ΔT' },
  { key: 'steps', tr: 'Adım Sayısı', en: 'Steps' },
  { key: 'activeKcal', tr: 'Aktif Kalori', en: 'Active Calories' },
  { key: 'workouts', tr: 'Antrenman Kayıtları', en: 'Workouts' },
  { key: 'vo2Max', tr: 'VO₂max', en: 'VO₂max' },
  { key: 'weight', tr: 'Kilo / Vücut', en: 'Weight / Body' }
];

export function ConnectView({
  lang,
  dataset,
  dailySeries,
  settings,
  profile,
  onUpdateSettings,
  onUpdateProfile,
  onMergeDataset,
  onClearData,
  onToggleDemo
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
    if (android) {
      getHealthConnectStatus().then(setHcStatus).catch(() => {});
    }
    if (desktop) {
      window.vitalDeckDesktop.getSyncInfo().then(setSyncServer).catch(() => {});
    }
    checkVitalDeckUpdate('1.0.0').then(setUpdateInfo).catch(() => {});
  }, [android, desktop]);

  const runAction = async (fn, okText) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await fn();
      if (okText) setStatusMsg(typeof okText === 'function' ? okText(res) : okText);
    } catch (e) {
      setErrorMsg(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleHealthConnectGrant = () =>
    runAction(async () => {
      await requestHealthConnectPermissions();
      const s = await getHealthConnectStatus();
      setHcStatus(s);
      return s;
    }, (s) => `${tr ? 'İzinler güncellendi:' : 'Permissions updated:'} ${s.permissionsGranted}/${s.permissionsTotal}`);

  const handleHealthConnectSync = () =>
    runAction(async () => {
      const incoming = await syncFromHealthConnect(45);
      onMergeDataset(incoming);
      return incoming;
    }, (inc) =>
      tr
        ? `Health Connect eşitlendi: ${inc.sleepSessions?.length || 0} uyku, ${inc.hrvSamples?.length || 0} HRV, ${inc.dailyMetrics?.length || 0} gün.`
        : `Health Connect synced: ${inc.sleepSessions?.length || 0} sleep, ${inc.hrvSamples?.length || 0} HRV, ${inc.dailyMetrics?.length || 0} days.`
    );

  const handlePushToDesktop = () =>
    runAction(
      () => pushDatasetToDesktop({ desktopUrl: settings.syncDesktopUrl, token: settings.syncToken, dataset }),
      (r) => `${tr ? 'Masaüstüne gönderildi!' : 'Pushed to Desktop!'} (${r.receivedDays || 0} gün)`
    );

  const handleToggleDesktopServer = () =>
    runAction(async () => {
      const next = await window.vitalDeckDesktop.toggleSyncServer(!syncServer?.running);
      setSyncServer(next);
      return next;
    }, (s) => (s.running ? `${tr ? 'Sync sunucusu aktif:' : 'Sync server active:'} ${s.urls?.[0] || s.port}` : (tr ? 'Sync sunucusu durduruldu.' : 'Sync server stopped.')));

  const handleGoogleLoginDesktop = () =>
    runAction(async () => {
      if (!settings.googleClientId?.trim()) {
        throw new Error(tr ? 'Önce kendi Google Cloud OAuth Client ID’ni gir.' : 'Enter your own Google Cloud OAuth Client ID first.');
      }
      const res = await window.vitalDeckDesktop.startGoogleOAuth(settings.googleClientId.trim());
      setGoogleToken(res.accessToken);
      const data = await fetchGoogleFitLegacyData(res.accessToken, 30);
      onMergeDataset(data);
      return data;
    }, (d) => `${tr ? 'Google Fit verisi çekildi:' : 'Google Fit pulled:'} ${d.dailyMetrics.length} gün`);

  const handleGooglePullWithToken = () =>
    runAction(async () => {
      const data = await fetchGoogleFitLegacyData(googleToken.trim(), 30);
      onMergeDataset(data);
      return data;
    }, (d) => `${tr ? 'Google Fit verisi çekildi:' : 'Google Fit pulled:'} ${d.dailyMetrics.length} gün`);

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await runAction(async () => {
      const text = await file.text();
      const parsed = parseImportedHealthFile(file.name, text);
      onMergeDataset(parsed.dataset);
      return parsed;
    }, (p) => `${p.format}: ${p.summary.daily} gün, ${p.summary.sleep} uyku, ${p.summary.hrv} HRV`);
    e.target.value = '';
  };

  const downloadBlob = (name, text, mime) => {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const sourcesAudit = dataset?.sources || {};

  return (
    <div className="space-y-5">
      {(statusMsg || errorMsg) && (
        <div className={`rounded border p-3 font-mono text-xs flex items-center gap-2 ${errorMsg ? 'border-rose-500/40 bg-rose-500/10 text-rose-500' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'}`}>
          {errorMsg ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
          <span>{errorMsg || statusMsg}</span>
        </div>
      )}

      {/* Oppo Watch X3 / OHealth → Health Connect Card */}
      <section className="hw-deck p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#2a2825]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#ff5722]">
              {tr ? 'BİRİNCİL KAYNAK // ANDROID YEREL KÖPRÜ' : 'PRIMARY SOURCE // ANDROID NATIVE BRIDGE'}
            </p>
            <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#f4f1ea] flex items-center gap-2">
              <Smartphone size={20} className="text-[#ff5722]" /> Oppo Watch X3 · OHealth → Health Connect
            </h2>
          </div>
          <span className="font-mono text-[10px] rounded bg-[#1d1c1a] border border-[#35322e] px-2.5 py-1 text-[#cfcac0]">
            {android
              ? (hcStatus?.available ? `SDK OK · ${hcStatus.permissionsGranted}/${hcStatus.permissionsTotal}` : 'HC UNAVAILABLE')
              : (desktop ? 'DESKTOP MODU' : 'WEB MODU')}
          </span>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#cfcac0]">
          {tr
            ? 'Oppo’nun OHealth uygulaması için açık bir bulut REST API’si yoktur. Resmi ve güvenli tek yol: OHealth → Profil → Veri Paylaşımı → Health Connect / Google Fit. VitalDeck Android APK, Health Connect’teki 18 kayıt türünün tamamını doğrudan cihazında (bulutsuz) okur.'
            : 'Oppo does not publish a public cloud REST API for OHealth. The official path is OHealth → Profile → Data Sharing → Health Connect / Google Fit. VitalDeck Android reads all 18 Health Connect record types directly on-device.'}
        </p>

        <ol className="mt-3 space-y-1.5 font-mono text-[11px] text-[#b5b0a5] list-decimal pl-5">
          <li>{tr ? 'OHealth uygulamasını aç → Profil → Veri Paylaşımı → Health Connect / Google Fit izinlerini aç.' : 'Open OHealth → Profile → Data Sharing → enable Health Connect / Google Fit.'}</li>
          <li>{tr ? 'Aşağıdan "Health Connect İzinlerini Ver"e dokun ve tüm sensörleri onayla.' : 'Tap "Grant Health Connect Permissions" below and allow all metrics.'}</li>
          <li>{tr ? 'OHealth bazı modellerde HRV / cilt sıcaklığını Health Connect’e aktarmayabilir; aşağıdaki Denetim Matrisi neyin gerçekten aktarıldığını şeffafça gösterir.' : 'OHealth may omit HRV/skin temp on some builds; the Audit Matrix below shows exactly what was exported.'}</li>
        </ol>

        <div className="mt-4 flex flex-wrap gap-2">
          {android ? (
            <>
              <button type="button" disabled={busy} onClick={handleHealthConnectGrant} className="keycap-orange px-3.5 py-2 text-xs font-semibold">
                <ShieldCheck size={14} /> {tr ? 'Health Connect İzinlerini Ver' : 'Grant Permissions'}
              </button>
              <button type="button" disabled={busy} onClick={handleHealthConnectSync} className="hw-key px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5">
                <RefreshCw size={14} /> {tr ? 'Şimdi Eşitle (45 Gün)' : 'Sync Now (45 Days)'}
              </button>
              <button type="button" onClick={() => openOHealthApp()} className="hw-key px-3 py-2 text-xs flex items-center gap-1.5">
                <ExternalLink size={13} /> {tr ? 'OHealth Aç' : 'Open OHealth'}
              </button>
              <button type="button" onClick={() => openHealthConnectSettings()} className="hw-key px-3 py-2 text-xs">
                {tr ? 'HC Ayarları' : 'HC Settings'}
              </button>
            </>
          ) : (
            <span className="font-mono text-[11px] text-amber-400">
              {tr
                ? 'Canlı Health Connect okuma Android APK’da çalışır. Masaüstü uygulaması aşağıdaki Yerel Sync Sunucusu ile telefondan veriyi canlı alır.'
                : 'Direct Health Connect reads run inside the Android APK. Desktop receives live data from your phone via the Local Sync Server below.'}
            </span>
          )}
        </div>
      </section>

      {/* Real-time Sensor Data Audit Matrix */}
      <section className="vd-card p-5">
        <h3 className="font-display text-lg font-semibold mb-1">
          {tr ? 'Veri Kaynağı & OHealth Aktarım Denetim Matrisi' : 'Data Provenance & Export Audit Matrix'}
        </h3>
        <p className="text-xs text-[var(--vd-ink-muted)] mb-3">
          {tr
            ? 'Hangi metriklerin cihazından gerçekten geldiğini ve hangi uygulamanın yazdığını (örn. com.heytap.health) kontrol et.'
            : 'Verify which metrics actually arrived and which package wrote them (e.g. com.heytap.health).'}
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {AUDIT_METRICS.map((m) => {
            const info = sourcesAudit[m.key];
            const active = info && info.count > 0;
            return (
              <div key={m.key} className={`rounded border p-2.5 flex items-center justify-between gap-2 ${active ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)]'}`}>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{tr ? m.tr : m.en}</div>
                  <div className="font-mono text-[10px] text-[var(--vd-ink-muted)] truncate">
                    {active ? `${info.origins.join(', ')} · n=${info.count}` : (tr ? 'Aktarılmadı / yok' : 'Missing / not exported')}
                  </div>
                </div>
                <span className={`font-mono text-[10px] font-bold shrink-0 ${active ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--vd-ink-muted)]'}`}>
                  {active ? 'AKTİF' : 'BOŞ'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Phone ↔ Desktop Paired Sync Bridge */}
      <section className="vd-card p-5">
        <div className="flex items-center gap-2 mb-2">
          {desktop ? <Server size={18} className="text-[var(--vd-accent)]" /> : <Laptop size={18} className="text-[var(--vd-accent)]" />}
          <h3 className="font-display text-lg font-semibold">
            {desktop
              ? (tr ? 'Masaüstü Sync Sunucusu (Telefondan Canlı Al)' : 'Desktop Sync Server (Receive from Phone)')
              : (tr ? 'Masaüstüne Gönder (Wi-Fi / Tailscale)' : 'Push to Desktop (LAN / Tailscale)')}
          </h3>
        </div>
        {desktop ? (
          <div className="space-y-3">
            <p className="text-xs text-[var(--vd-ink-muted)]">
              {tr
                ? 'Bu sunucuyu aç, ardından VitalDeck Android uygulamasında aşağıdaki adres ve tek seferlik eşleştirme kodunu gir.'
                : 'Enable this receiver, then enter the URL and pairing token inside the VitalDeck Android app.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={busy} onClick={handleToggleDesktopServer} className="keycap-orange px-3.5 py-2 text-xs font-semibold">
                {syncServer?.running ? (tr ? 'Sunucuyu Durdur' : 'Stop Server') : (tr ? 'Sync Sunucusunu Başlat' : 'Start Sync Server')}
              </button>
              {syncServer?.running && (
                <span className="font-mono text-xs bg-[var(--vd-surface-alt)] border border-[var(--vd-rule-soft)] rounded px-3 py-1.5 select-all">
                  {(syncServer.urls || []).join('  |  ')} · TOKEN: <strong>{syncServer.token}</strong>
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3 items-end">
            <label className="text-xs block sm:col-span-2">
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Desktop URL (LAN / Tailscale)' : 'Desktop URL'}</span>
              <input
                type="url"
                value={settings.syncDesktopUrl}
                onChange={(e) => onUpdateSettings({ syncDesktopUrl: e.target.value })}
                placeholder="http://100.x.y.z:18421"
                className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-3 py-2 font-mono text-xs"
              />
            </label>
            <label className="text-xs block">
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Eşleştirme Token' : 'Pairing Token'}</span>
              <input
                type="text"
                value={settings.syncToken}
                onChange={(e) => onUpdateSettings({ syncToken: e.target.value })}
                placeholder="123456"
                className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-3 py-2 font-mono text-xs"
              />
            </label>
            <button type="button" disabled={busy} onClick={handlePushToDesktop} className="keycap-orange px-4 py-2 text-xs font-semibold sm:col-span-3 w-fit">
              <Laptop size={14} /> {tr ? 'Tüm Veriyi Masaüstüne Gönder' : 'Push Dataset to Desktop'}
            </button>
          </div>
        )}
      </section>

      {/* Google Account / Fit Legacy + Universal File Import/Export */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5">
          <div className="flex items-center gap-2 mb-1">
            <Globe size={16} className="text-[var(--vd-accent)]" />
            <h3 className="font-display text-lg font-semibold">{tr ? 'Google Hesabı / Fit REST (Eski)' : 'Google Account / Fit REST (Legacy)'}</h3>
          </div>
          <div className="my-2 rounded border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-[var(--vd-ink-secondary)]">
            {tr
              ? 'Önemli: Google Fit REST API 2026 sonunda kapatılma takvimindedir (yeni kayıtlar Mayıs 2024’te kapandı). Eski hesabın varsa kendi Google Cloud OAuth Client ID’n ile çekebilir veya Google Takeout CSV yükleyebilirsin.'
              : 'Notice: Google Fit REST API is sunsetting end of 2026 (new signups closed May 2024). Use your own Google Cloud OAuth Client ID if eligible, or import Google Takeout CSV.'}
          </div>
          <div className="space-y-2 mt-3">
            <input
              type="text"
              value={settings.googleClientId}
              onChange={(e) => onUpdateSettings({ googleClientId: e.target.value })}
              placeholder="Google OAuth Client ID (*.apps.googleusercontent.com)"
              className="w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-3 py-2 font-mono text-xs"
            />
            {desktop ? (
              <button type="button" disabled={busy} onClick={handleGoogleLoginDesktop} className="keycap-btn px-3 py-2 text-xs font-semibold">
                {tr ? 'Tarayıcıda Google ile Giriş & Çek' : 'Sign in with Google & Pull'}
              </button>
            ) : (
              <div className="flex gap-2">
                <input
                  type="password"
                  value={googleToken}
                  onChange={(e) => setGoogleToken(e.target.value)}
                  placeholder="OAuth Access Token (ya29...)"
                  className="flex-1 rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-3 py-2 font-mono text-xs"
                />
                <button type="button" disabled={busy} onClick={handleGooglePullWithToken} className="keycap-btn px-3 py-2 text-xs font-semibold">
                  {tr ? 'Çek' : 'Pull'}
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="vd-card p-5">
          <h3 className="font-display text-lg font-semibold mb-1">{tr ? 'Dosya İçe / Dışa Aktarma (Takeout, OHealth, JSON)' : 'Import / Export (Takeout, OHealth, JSON)'}</h3>
          <p className="text-xs text-[var(--vd-ink-muted)] mb-3">
            {tr
              ? 'Google Takeout Fit CSV, Health Connect JSON, OHealth CSV veya VitalDeck yedek dosyasını seç.'
              : 'Import Google Takeout Fit CSV, Health Connect JSON, OHealth CSV, or VitalDeck backup.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <label className="keycap-orange px-3.5 py-2 text-xs font-semibold cursor-pointer">
              <Upload size={14} /> {tr ? 'CSV / JSON İçe Aktar' : 'Import CSV / JSON'}
              <input type="file" accept=".json,.csv,application/json,text/csv" onChange={handleFileImport} className="sr-only" />
            </label>
            <button type="button" onClick={() => downloadBlob(`vitaldeck-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(dataset, null, 2), 'application/json')} className="keycap-btn px-3 py-2 text-xs">
              <Download size={14} /> JSON Yedek
            </button>
            <button type="button" onClick={() => downloadBlob(`vitaldeck-daily-${new Date().toISOString().slice(0, 10)}.csv`, exportDatasetToCsv(dailySeries), 'text/csv')} className="keycap-btn px-3 py-2 text-xs">
              <Download size={14} /> CSV Analiz
            </button>
          </div>
        </section>
      </div>

      {/* Profile & AI Provider Settings */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5 space-y-3">
          <h3 className="font-display text-lg font-semibold">{tr ? 'Fizyolojik Profil' : 'Physiology Profile'}</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Yaş' : 'Age'}</span>
              <input type="number" min={14} max={100} value={profile.age} onChange={(e) => onUpdateProfile({ age: Number(e.target.value) })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" />
            </label>
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Cinsiyet (Banister TRIMP)' : 'Sex (Banister TRIMP)'}</span>
              <select value={profile.sex} onChange={(e) => onUpdateProfile({ sex: e.target.value })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono">
                <option value="male">{tr ? 'Erkek (a=0.64)' : 'Male (a=0.64)'}</option>
                <option value="female">{tr ? 'Kadın (a=0.86)' : 'Female (a=0.86)'}</option>
              </select>
            </label>
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Hedef Uyku (sa)' : 'Target Sleep (h)'}</span>
              <input type="number" step="0.5" min={6} max={10} value={profile.targetSleepHours} onChange={(e) => onUpdateProfile({ targetSleepHours: Number(e.target.value) })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" />
            </label>
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Ölçülen HRmax (ops.)' : 'Measured HRmax (opt.)'}</span>
              <input type="number" min={120} max={230} value={profile.measuredHrMax ?? ''} placeholder="Tanaka 2001" onChange={(e) => onUpdateProfile({ measuredHrMax: e.target.value ? Number(e.target.value) : null })} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" />
            </label>
          </div>
        </section>

        <section className="vd-card p-5 space-y-3">
          <h3 className="font-display text-lg font-semibold">{tr ? 'AI Motoru Ayarları' : 'AI Coach Provider'}</h3>
          <div className="space-y-2 text-xs">
            <select value={settings.aiProvider} onChange={(e) => onUpdateSettings({ aiProvider: e.target.value })} className="w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-2 font-mono">
              <option value="local">{tr ? 'Sıfır-Anahtar Yerel Kanıt Motoru (Önerilen)' : 'Zero-Key Local Evidence Engine'}</option>
              <option value="toprak-ai">Toprak AI Server (Ollama / Antigravity ACP · :8787)</option>
              <option value="gemini">Google Gemini API (Kendi Anahtarın)</option>
              <option value="openai">OpenAI-Uyumlu Özel Endpoint</option>
            </select>
            {(settings.aiProvider === 'toprak-ai' || settings.aiProvider === 'openai') && (
              <input type="url" value={settings.aiBaseUrl} onChange={(e) => onUpdateSettings({ aiBaseUrl: e.target.value })} placeholder="http://127.0.0.1:8787/v1" className="w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" />
            )}
            {settings.aiProvider !== 'local' && (
              <>
                <input type="text" value={settings.aiModel} onChange={(e) => onUpdateSettings({ aiModel: e.target.value })} placeholder="agy/gemini-helium-low / gemini-2.5-flash" className="w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" />
                <input type="password" value={settings.aiApiKey} onChange={(e) => onUpdateSettings({ aiApiKey: e.target.value })} placeholder="API Key (yerel saklanır)" className="w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" />
              </>
            )}
          </div>
        </section>
      </div>

      {/* Demo Toggle, Updates & Danger Zone */}
      <section className="vd-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onToggleDemo} className="keycap-btn px-3 py-2 text-xs font-semibold">
            {settings.demoMode ? (tr ? 'Akademik Demoyu Kapat' : 'Disable Academic Demo') : (tr ? 'Akademik Demo Verisi Göster' : 'Show Academic Demo')}
          </button>
          <button type="button" onClick={onClearData} className="keycap-btn px-3 py-2 text-xs text-rose-500 border-rose-500/40">
            <Trash2 size={14} /> {tr ? 'Yerel Veriyi Temizle' : 'Clear Local Data'}
          </button>
        </div>
        {updateInfo?.hasUpdate && (
          <a href={updateInfo.apkUrl || updateInfo.releaseUrl} target="_blank" rel="noreferrer" className="font-mono text-xs text-[var(--vd-accent)] underline">
            {tr ? `Yeni sürüm v${updateInfo.latestVersion} mevcut!` : `Update v${updateInfo.latestVersion} available!`}
          </a>
        )}
      </section>
    </div>
  );
}
