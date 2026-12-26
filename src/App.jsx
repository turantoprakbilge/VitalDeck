import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  Activity, Moon, HeartPulse, Flame, BarChart3, Cable, Sun, MoonStar,
  AlertTriangle, Languages, Minus, Square, X, Plus, ChevronLeft, ChevronRight, RefreshCw, Download, Trash2
} from 'lucide-react';
import { StatusBar, Style } from '@capacitor/status-bar';
import { App as CapApp } from '@capacitor/app';
import {
  DEFAULT_PROFILE, DEFAULT_SETTINGS, createEmptyDataset, mergeDatasets,
  normalizeTheme, hasAnyRecords
} from './lib/schema.js';
import { idbLoadDataset, idbSaveDataset, idbClearDataset } from './lib/idb.js';
import {
  buildDailySeries, computeHrMax, computeSleepRegularityIndex, computeSocialJetlag,
  computeSleepDebt14d, computeSleepPlanner, computeOptimalStrainTarget, computeChronotype,
  computeActiveZoneMinutes, computePeriodComparison, computeStreaksAndRecords,
  computeResilienceQuadrant, computeIntradayArousal, computeCycleSummary, mean
} from './lib/science.js';
import { computeCorrelationInsights, computeJournalImpacts } from './lib/insights.js';
import { buildTelemetryContext, generateLocalScientificBriefing } from './lib/aiCoach.js';
import { buildAcademicDemoDataset } from './lib/demoData.js';
import { isAndroidNative, isElectronDesktop, syncFromHealthConnect } from './lib/connectors.js';
import {
  APP_VERSION, notifyOtaBootHealthy, checkAllUpdates, applyWebOtaUpdate,
  installApkUpdate, AppUpdaterNative
} from './lib/otaUpdater.js';
import { isHardwareVault, readVaultSecret } from './lib/secureVault.js';
import { STRINGS } from './lib/i18n.js';
import { fmtShortDayLabel } from './lib/format.js';

import { TodayView } from './components/TodayView.jsx';
import { SleepView } from './components/SleepView.jsx';
import { RecoveryView } from './components/RecoveryView.jsx';
import { StrainView } from './components/StrainView.jsx';
import { InsightsView } from './components/InsightsView.jsx';
import { ConnectView } from './components/ConnectView.jsx';
import { ManualEntryModal } from './components/ManualEntryModal.jsx';
import { AnimatedCollapse, ToastHost, useAnimatedDialog, useSlidingIndicator } from './components/MotionPrimitives.jsx';

const STORAGE_KEY_SETTINGS = 'vitaldeck:settings:v1';
const STORAGE_KEY_PROFILE = 'vitaldeck:profile:v1';

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const merged = { ...fallback, ...parsed };
    if (key === STORAGE_KEY_SETTINGS) merged.theme = normalizeTheme(merged.theme);
    return merged;
  } catch { return fallback; }
}

export default function App() {
  const [tab, setTab] = useState('today');
  const [settings, setSettings] = useState(() => loadJson(STORAGE_KEY_SETTINGS, DEFAULT_SETTINGS));
  const [profile, setProfile] = useState(() => loadJson(STORAGE_KEY_PROFILE, DEFAULT_PROFILE));
  const [realDataset, setRealDataset] = useState(() => createEmptyDataset());
  const [demoDataset, setDemoDataset] = useState(null);
  const [dataReady, setDataReady] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [breathOpen, setBreathOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState(null); // { id, type: 'ok'|'err', msg: string }
  const [aiChat, setAiChat] = useState([]);
  const [updateBanner, setUpdateBanner] = useState(null); // { decision, state: 'available'|'downloading'|'ready', pct }
  const clearedExplicitlyRef = useRef(false);
  const clearDialogRef = useRef(null);
  const toastSeqRef = useRef(0);
  const desktopNavRef = useRef(null);
  const mobileNavRef = useRef(null);
  const desktopIndicator = useSlidingIndicator(desktopNavRef, `${tab}-${settings.lang}`);
  const mobileIndicator = useSlidingIndicator(mobileNavRef, `${tab}-${settings.lang}`);
  const requestCloseClearDialog = useAnimatedDialog(clearDialogRef, clearConfirmOpen, () => setClearConfirmOpen(false));

  const desktop = isElectronDesktop();
  const android = isAndroidNative();
  const t = STRINGS[settings.lang] || STRINGS.tr;

  const showToast = useCallback((type, msg) => {
    const id = ++toastSeqRef.current;
    setToast({ id, type, msg });
  }, []);

  const dismissToast = useCallback((id) => {
    setToast((cur) => (cur && (id == null || cur.id === id) ? null : cur));
  }, []);

  // Load IDB + Electron desktop disk once without race conditions
  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      try {
        const [idbVal, diskVal] = await Promise.all([
          idbLoadDataset().catch(() => null),
          desktop && window.vitalDeckDesktop.loadDataset ? window.vitalDeckDesktop.loadDataset().catch(() => null) : Promise.resolve(null)
        ]);
        if (!active) return;
        let combined = createEmptyDataset();
        if (hasAnyRecords(idbVal)) combined = mergeDatasets(combined, idbVal);
        if (hasAnyRecords(diskVal)) combined = mergeDatasets(combined, diskVal);
        if (hasAnyRecords(combined)) setRealDataset(combined);
      } finally {
        if (active) setDataReady(true);
      }
    };
    loadAll();
    return () => { active = false; };
  }, [desktop]);

  // Persist changes to IndexedDB + Electron disk (including explicit clears!)
  useEffect(() => {
    if (!dataReady) return;
    if (!hasAnyRecords(realDataset) && !clearedExplicitlyRef.current) return;
    clearedExplicitlyRef.current = false;
    idbSaveDataset(realDataset).catch(() => {});
    if (desktop && window.vitalDeckDesktop.saveDataset) {
      window.vitalDeckDesktop.saveDataset(realDataset).catch(() => {});
    }
  }, [realDataset, dataReady, desktop]);

  // Apply theme, status bar & window preferences
  useEffect(() => {
    const theme = normalizeTheme(settings.theme);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.lang = settings.lang;
    document.title = settings.lang === 'tr' ? 'VitalDeck — Sağlık & Toparlanma' : 'VitalDeck — Health & Recovery';
    const bg = theme === 'light' ? '#f1f4f9' : '#080c12';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
    if (android) {
      StatusBar.setBackgroundColor({ color: bg }).catch(() => {});
      StatusBar.setStyle({ style: theme === 'light' ? Style.Light : Style.Dark }).catch(() => {});
      try { window.VitalDeckChrome?.setThemeChrome?.(bg, theme === 'light'); } catch {}
    }
    if (desktop && window.vitalDeckDesktop.setThemePref) {
      window.vitalDeckDesktop.setThemePref(theme).catch(() => {});
    }
    const toSave = isHardwareVault() ? { ...settings, theme, aiApiKey: '' } : { ...settings, theme };
    if (isHardwareVault() && settings.aiApiKey) {
      readVaultSecret('vd_ai_api_key', settings.aiApiKey);
    }
    try { localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(toSave)); } catch {}
  }, [settings, android, desktop]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(profile)); } catch {}
  }, [profile]);

  useEffect(() => {
    if (settings.demoMode && !demoDataset) setDemoDataset(buildAcademicDemoDataset());
  }, [settings.demoMode, demoDataset]);

  // Desktop Electron incoming sync listener
  useEffect(() => {
    if (!desktop || !window.vitalDeckDesktop.onSyncReceived) return undefined;
    const unsub = window.vitalDeckDesktop.onSyncReceived((incoming) => {
      if (incoming) {
        setRealDataset((prev) => mergeDatasets(prev, incoming));
        setSettings((s) => ({ ...s, demoMode: false }));
        showToast('ok', settings.lang === 'tr' ? 'Telefondan yeni veri alındı.' : 'Received new data from phone.');
      }
    });
    return () => { if (typeof unsub === 'function') unsub(); };
  }, [desktop, settings.lang, showToast]);

  const handleQuickSync = useCallback(async () => {
    if (!android || syncing) return;
    setSyncing(true);
    try {
      const inc = await syncFromHealthConnect(settings.syncDays || 90);
      setRealDataset((prev) => mergeDatasets(prev, inc));
      setSettings((s) => ({ ...s, demoMode: false }));
      showToast('ok', `${inc.sleepSessions?.length || 0} ${settings.lang === 'tr' ? 'uyku' : 'sleep'} · ${inc.dailyMetrics?.length || 0} ${settings.lang === 'tr' ? 'gün eşitlendi.' : 'days synced.'}`);
    } catch (e) {
      showToast('err', e?.message || (settings.lang === 'tr' ? 'Eşitleme başarısız oldu.' : 'Sync failed.'));
    } finally {
      setSyncing(false);
    }
  }, [android, syncing, settings.syncDays, settings.lang, showToast]);

  useEffect(() => {
    if (!android || !settings.autoSyncOnResume) return undefined;
    const subPromise = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) handleQuickSync();
    });
    return () => { subPromise.then((h) => h.remove()).catch(() => {}); };
  }, [android, settings.autoSyncOnResume, handleQuickSync]);

  // Native Android hardware/gesture back button navigation
  useEffect(() => {
    if (!android) return undefined;
    const subPromise = CapApp.addListener('backButton', () => {
      const openSelectMenu = document.querySelector('[data-vd-select-menu]:not([data-state="closing"])');
      if (openSelectMenu) {
        openSelectMenu.dispatchEvent(new CustomEvent('vd-select-close', { bubbles: false }));
        return;
      }
      if (clearConfirmOpen) { requestCloseClearDialog(); return; }
      if (manualOpen) { setManualOpen(false); return; }
      if (breathOpen) { setBreathOpen(false); return; }
      if (tab !== 'today') { setTab('today'); return; }
      CapApp.exitApp().catch(() => {});
    });
    return () => { subPromise.then((h) => h.remove()).catch(() => {}); };
  }, [android, clearConfirmOpen, manualOpen, breathOpen, tab, requestCloseClearDialog]);

  // Hybrid OTA: confirm healthy boot (disarms crash rollback) + silent update check
  useEffect(() => {
    let active = true;
    notifyOtaBootHealthy();
    let progSub = null;
    if (android && AppUpdaterNative.addListener) {
      progSub = AppUpdaterNative.addListener('otaProgress', (ev) => {
        if (!active) return;
        setUpdateBanner((cur) => cur ? { ...cur, state: 'downloading', pct: ev?.percent ?? 0 } : cur);
      });
    }
    const timer = setTimeout(async () => {
      try {
        const res = await checkAllUpdates();
        if (!active) return;
        if (res.installed?.lastRollbackVersion) {
          showToast('err', settings.lang === 'tr' ? `OTA v${res.installed.lastRollbackVersion} başlatılamadı; güvenli sürüme dönüldü.` : `OTA v${res.installed.lastRollbackVersion} rolled back safely.`);
        }
        const dec = res.decision;
        if (dec.action === 'web-ota') {
          setUpdateBanner({ decision: dec, state: 'available', pct: 0 });
        } else if (dec.action === 'apk-required' || dec.action === 'apk-optional') {
          setUpdateBanner({ decision: dec, state: 'available', pct: 0 });
        }
      } catch {}
    }, 2500);
    return () => {
      active = false;
      clearTimeout(timer);
      if (progSub) progSub.then((h) => h.remove()).catch(() => {});
    };
  }, [android, settings.lang, showToast]);

  const handleApplyBannerUpdate = useCallback(async () => {
    if (!updateBanner?.decision) return;
    const dec = updateBanner.decision;
    setUpdateBanner((cur) => ({ ...cur, state: 'downloading', pct: 5 }));
    try {
      if (dec.action === 'web-ota') {
        await applyWebOtaUpdate(dec, true);
        showToast('ok', settings.lang === 'tr' ? `v${dec.version} uygulandı.` : `v${dec.version} applied.`);
        setUpdateBanner(null);
      } else {
        const r = await installApkUpdate(dec);
        if (r?.status === 'NEEDS_PERMISSION') {
          showToast('err', settings.lang === 'tr' ? 'APK kurulumu için izin verip tekrar dokun.' : 'Allow unknown-app installs, then tap again.');
          setUpdateBanner((cur) => cur ? { ...cur, state: 'available', pct: 0 } : null);
        } else {
          setUpdateBanner(null);
        }
      }
    } catch (e) {
      showToast('err', e?.message || (settings.lang === 'tr' ? 'Güncelleme başarısız.' : 'Update failed.'));
      setUpdateBanner((cur) => cur ? { ...cur, state: 'available', pct: 0 } : null);
    }
  }, [updateBanner, settings.lang, showToast]);

  const activeDataset = settings.demoMode && demoDataset ? demoDataset : realDataset;
  const setActiveDataset = settings.demoMode ? setDemoDataset : setRealDataset;

  const dailySeries = useMemo(() => buildDailySeries(activeDataset, profile), [activeDataset, profile]);
  const hasData = dailySeries.length > 0;

  const selectedIdx = useMemo(() => {
    if (!hasData) return -1;
    if (selectedDate) {
      const idx = dailySeries.findIndex((d) => d.date === selectedDate);
      if (idx >= 0) return idx;
    }
    return dailySeries.length - 1;
  }, [dailySeries, selectedDate, hasData]);

  const selectedDay = selectedIdx >= 0 ? dailySeries[selectedIdx] : null;
  const recent7 = useMemo(() => (selectedIdx >= 0 ? dailySeries.slice(Math.max(0, selectedIdx - 6), selectedIdx + 1) : []), [dailySeries, selectedIdx]);
  const recent14 = useMemo(() => (selectedIdx >= 0 ? dailySeries.slice(Math.max(0, selectedIdx - 13), selectedIdx + 1) : []), [dailySeries, selectedIdx]);
  const recent30 = useMemo(() => (selectedIdx >= 0 ? dailySeries.slice(Math.max(0, selectedIdx - 29), selectedIdx + 1) : []), [dailySeries, selectedIdx]);

  // 7-day ribbon windowed around selectedIdx so active day NEVER vanishes!
  const ribbonDays = useMemo(() => {
    if (!dailySeries.length) return [];
    const end = Math.min(dailySeries.length, Math.max(7, selectedIdx + 4));
    const start = Math.max(0, end - 7);
    return dailySeries.slice(start, end);
  }, [dailySeries, selectedIdx]);

  const analyzedSleeps = useMemo(() => dailySeries.map((d) => d.sleep).filter(Boolean), [dailySeries]);
  const sri = useMemo(() => computeSleepRegularityIndex(activeDataset.sleepSessions || []), [activeDataset.sleepSessions]);
  const jetlag = useMemo(() => computeSocialJetlag(analyzedSleeps), [analyzedSleeps]);
  const sleepDebt = useMemo(() => computeSleepDebt14d(dailySeries, profile.targetSleepHours, selectedDay?.date), [dailySeries, profile.targetSleepHours, selectedDay?.date]);
  const hrMaxInfo = useMemo(() => computeHrMax(profile.age, profile.measuredHrMax), [profile.age, profile.measuredHrMax]);
  const sleepPlanner = useMemo(() => computeSleepPlanner({ day: selectedDay, sleepDebt, targetSleepHours: profile.targetSleepHours, targetWakeTime: profile.targetWakeTime }), [selectedDay, sleepDebt, profile.targetSleepHours, profile.targetWakeTime]);
  const strainTarget = useMemo(() => computeOptimalStrainTarget(selectedDay?.recoveryZone, profile.restMode), [selectedDay?.recoveryZone, profile.restMode]);
  const chronotype = useMemo(() => computeChronotype(jetlag), [jetlag]);
  const azm = useMemo(() => computeActiveZoneMinutes(dailySeries, selectedDay?.date, profile.azmWeeklyGoal || 150), [dailySeries, selectedDay?.date, profile.azmWeeklyGoal]);
  const period7 = useMemo(() => computePeriodComparison(dailySeries, 7, selectedIdx >= 0 ? selectedIdx : null), [dailySeries, selectedIdx]);
  const period30 = useMemo(() => computePeriodComparison(dailySeries, 30, selectedIdx >= 0 ? selectedIdx : null), [dailySeries, selectedIdx]);
  const streaksRecords = useMemo(() => computeStreaksAndRecords(dailySeries, profile), [dailySeries, profile]);
  const resilience = useMemo(() => computeResilienceQuadrant(selectedDay), [selectedDay]);
  const arousal = useMemo(() => computeIntradayArousal(activeDataset.heartRateSamples || [], selectedDay?.date, selectedDay?.restingHr || 60), [activeDataset.heartRateSamples, selectedDay?.date, selectedDay?.restingHr]);
  const cycleSummary = useMemo(() => profile.cycleTrackingEnabled ? computeCycleSummary(dailySeries, profile.cycleLengthDays || 28) : null, [profile.cycleTrackingEnabled, profile.cycleLengthDays, dailySeries]);

  const correlations = useMemo(() => computeCorrelationInsights(dailySeries), [dailySeries]);
  const journalImpacts = useMemo(() => computeJournalImpacts(dailySeries), [dailySeries]);
  const sleepStats7d = useMemo(() => {
    const s7 = recent7.filter((d) => d.sleepMin != null);
    if (!s7.length) return null;
    return { avgSleepHours: Number((mean(s7.map((d) => d.sleepMin)) / 60).toFixed(2)), avgEfficiencyPct: Number((mean(s7.map((d) => d.sleepEfficiencyPct)) || 0).toFixed(1)) };
  }, [recent7]);

  const telemetryContext = useMemo(
    () => buildTelemetryContext({ latest: selectedDay, recentDays: dailySeries, sleepStats: sleepStats7d, sri, jetlag, sleepDebt, correlations, journalImpacts, hrMaxInfo }),
    [selectedDay, dailySeries, sleepStats7d, sri, jetlag, sleepDebt, correlations, journalImpacts, hrMaxInfo]
  );
  const briefing = useMemo(
    () => generateLocalScientificBriefing({ lang: settings.lang, context: telemetryContext, isDemo: settings.demoMode }),
    [settings.lang, telemetryContext, settings.demoMode]
  );

  const handleMergeDataset = useCallback((incoming) => {
    setRealDataset((prev) => mergeDatasets(prev, incoming));
    setSettings((s) => ({ ...s, demoMode: false }));
  }, []);

  const handleQuickWater = useCallback((date, deltaMl) => {
    setActiveDataset((prev) => {
      const rows = [...(prev.dailyMetrics || [])];
      const idx = rows.findIndex((r) => r.date === date);
      if (idx === -1) rows.push({ date, hydrationMl: Math.max(0, deltaMl), origins: ['manual-entry'] });
      else {
        const nextVal = Math.max(0, (rows[idx].hydrationMl || 0) + deltaMl);
        const origins = Array.from(new Set([...(rows[idx].origins || []), 'manual-entry']));
        rows[idx] = { ...rows[idx], hydrationMl: nextVal, origins };
      }
      return { ...prev, dailyMetrics: rows };
    });
  }, [setActiveDataset]);

  const handleManualSave = useCallback((incoming) => {
    if (incoming.__hydrationDelta != null && incoming.__date) {
      handleQuickWater(incoming.__date, incoming.__hydrationDelta);
      showToast('ok', settings.lang === 'tr' ? 'Su kaydı eklendi.' : 'Water logged.');
      return;
    }
    setActiveDataset((prev) => mergeDatasets(prev, incoming));
    showToast('ok', settings.lang === 'tr' ? 'Kayıt eklendi.' : 'Entry saved.');
  }, [setActiveDataset, handleQuickWater, settings.lang, showToast]);

  const handleDeleteWorkout = useCallback((startTime) => {
    clearedExplicitlyRef.current = true;
    setActiveDataset((prev) => ({ ...prev, workouts: (prev.workouts || []).filter((w) => w.startTime !== startTime) }));
  }, [setActiveDataset]);

  const handleDeleteMeal = useCallback((mealId) => {
    clearedExplicitlyRef.current = true;
    setActiveDataset((prev) => ({ ...prev, meals: (prev.meals || []).filter((m) => m.id !== mealId) }));
  }, [setActiveDataset]);

  const handleToggleJournalTag = useCallback((date, tagId) => {
    setActiveDataset((prev) => {
      const list = [...(prev.journal || [])];
      const idx = list.findIndex((j) => j.date === date);
      if (idx === -1) list.push({ date, tags: [tagId], rpe: null, morningFeeling: null, hydrationMl: null, note: '' });
      else {
        const cur = list[idx];
        const exists = cur.tags?.includes(tagId);
        list[idx] = { ...cur, tags: exists ? cur.tags.filter((x) => x !== tagId) : [...(cur.tags || []), tagId] };
      }
      return { ...prev, journal: list };
    });
  }, [setActiveDataset]);

  const handleUpdateJournalMeta = useCallback((date, patch) => {
    setActiveDataset((prev) => {
      const list = [...(prev.journal || [])];
      const idx = list.findIndex((j) => j.date === date);
      if (idx === -1) list.push({ date, tags: [], rpe: null, morningFeeling: null, hydrationMl: null, note: '', ...patch });
      else list[idx] = { ...list[idx], ...patch };
      return { ...prev, journal: list };
    });
  }, [setActiveDataset]);

  const handleToggleCycleStart = useCallback((date) => {
    setActiveDataset((prev) => {
      const list = [...(prev.journal || [])];
      const idx = list.findIndex((j) => j.date === date);
      if (idx === -1) list.push({ date, tags: [], cycleStart: true });
      else list[idx] = { ...list[idx], cycleStart: !list[idx].cycleStart };
      return { ...prev, journal: list };
    });
  }, [setActiveDataset]);

  const handleClearData = useCallback(() => {
    setClearConfirmOpen(true);
  }, []);

  const confirmClearData = useCallback(() => {
    clearedExplicitlyRef.current = true;
    const empty = createEmptyDataset();
    idbClearDataset().catch(() => {});
    if (desktop && window.vitalDeckDesktop.saveDataset) {
      window.vitalDeckDesktop.saveDataset(empty).catch(() => {});
    }
    setRealDataset(empty);
    setSelectedDate(null);
    requestCloseClearDialog();
    showToast('ok', settings.lang === 'tr' ? 'Yerel veriler temizlendi.' : 'Local data cleared.');
  }, [settings.lang, desktop, showToast, requestCloseClearDialog]);

  const handleToggleTheme = useCallback(() => {
    const nextTheme = normalizeTheme(settings.theme) === 'dark' ? 'light' : 'dark';
    const rootEl = document.documentElement;
    rootEl.setAttribute('data-theme-switching', 'true');
    rootEl.setAttribute('data-theme', nextTheme);
    setSettings((s) => ({ ...s, theme: nextTheme }));
    void rootEl.offsetHeight;
    let cleared = false;
    const clear = () => {
      if (cleared) return;
      cleared = true;
      rootEl.removeAttribute('data-theme-switching');
    };
    requestAnimationFrame(() => requestAnimationFrame(clear));
    setTimeout(clear, 64);
  }, [settings.theme]);

  const navItems = [
    { id: 'today', label: t.tabs.today, icon: Activity },
    { id: 'sleep', label: t.tabs.sleep, icon: Moon },
    { id: 'recovery', label: t.tabs.recovery, icon: HeartPulse },
    { id: 'strain', label: t.tabs.strain, icon: Flame },
    { id: 'insights', label: t.tabs.insights, icon: BarChart3 },
    { id: 'connect', label: t.tabs.connect, icon: Cable }
  ];

  const zoneDot = (z) => z === 'green' ? 'bg-emerald-500' : z === 'yellow' ? 'bg-amber-500' : z === 'red' ? 'bg-rose-500' : 'bg-slate-500';
  const currentTheme = normalizeTheme(settings.theme);

  return (
    <div className="vd-app min-h-dvh flex flex-col">
      <a href="#main-content" className="visually-hidden">{settings.lang === 'tr' ? 'İçeriğe atla' : 'Skip to content'}</a>

      {/* Frosted Sticky Header */}
      <header className={`vd-header sticky top-0 z-30 border-b border-[var(--vd-border)] ${desktop ? 'drag-region' : ''}`}>
        <div className="mx-auto max-w-6xl px-2.5 sm:px-5 h-16 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
            <img src="./icon.svg" alt="" width="36" height="36" className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl shrink-0" />
            <div className="min-w-0">
              <div className="text-[15px] sm:text-base font-bold leading-none tracking-tight whitespace-nowrap" translate="no">VitalDeck</div>
              <div className="hidden min-[400px]:block text-[10.5px] sm:text-[11px] text-[var(--vd-ink-muted)] mt-0.5 truncate">{t.brandSub}</div>
            </div>
          </div>

          <nav ref={desktopNavRef} className="vd-nav-rail relative hidden md:flex items-center gap-0.5 no-drag" aria-label={settings.lang === 'tr' ? 'Ana menü' : 'Primary'}>
            <span
              aria-hidden="true"
              className={`vd-tab-indicator${desktopIndicator.visible ? ' is-visible' : ''}${desktopIndicator.ready ? ' is-ready' : ''}`}
              style={{
                width: `${desktopIndicator.w}px`,
                height: `${desktopIndicator.h}px`,
                borderRadius: '10px',
                transform: `translate3d(${desktopIndicator.x}px, ${desktopIndicator.y}px, 0)`
              }}
            />
            {navItems.map((it) => {
              const Icon = it.icon;
              const active = tab === it.id;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setTab(it.id)}
                  data-nav-active={active ? 'true' : 'false'}
                  aria-current={active ? 'page' : undefined}
                  className={`vd-nav-btn px-3 py-1.5 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? 'text-[var(--vd-accent)] font-semibold'
                      : 'text-[var(--vd-ink-2)] hover:text-[var(--vd-ink)] hover:bg-[var(--vd-surface-2)]'
                  }`}
                >
                  <Icon size={14} aria-hidden="true" /> {it.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 sm:gap-1.5 no-drag shrink-0">
            {android && (
              <button type="button" onClick={handleQuickSync} disabled={syncing} className="vd-btn-icon" aria-label={settings.lang === 'tr' ? 'Eşitle' : 'Sync'}>
                <RefreshCw size={15} className={syncing ? 'animate-spin' : ''} aria-hidden="true" />
              </button>
            )}
            <button type="button" onClick={() => setManualOpen(true)} className="vd-btn-icon" aria-label={settings.lang === 'tr' ? 'Kayıt Ekle' : 'Add Entry'}>
              <Plus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, lang: s.lang === 'tr' ? 'en' : 'tr' }))}
              className="vd-btn min-h-[36px] px-2 sm:px-2.5 text-xs font-semibold"
              title="TR / EN"
              aria-label={settings.lang === 'tr' ? 'Dil değiştir (TR/EN)' : 'Switch language (EN/TR)'}
            >
              <Languages size={14} aria-hidden="true" /> {settings.lang.toUpperCase()}
            </button>
            <button type="button" onClick={handleToggleTheme} className="vd-btn-icon" aria-label={settings.lang === 'tr' ? 'Tema değiştir' : 'Toggle theme'}>
              <span key={currentTheme} className="vd-icon-swap inline-flex items-center justify-center">
                {currentTheme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <MoonStar size={16} aria-hidden="true" />}
              </span>
            </button>
            {desktop && (
              <div className="hidden sm:flex ml-1 items-center border-l border-[var(--vd-border)] pl-1.5 gap-0.5">
                <button type="button" onClick={() => window.vitalDeckDesktop.windowControl('min')} className="p-2 hover:bg-[var(--vd-surface-2)] rounded-lg transition-colors active:scale-95" aria-label="Minimize"><Minus size={14} aria-hidden="true" /></button>
                <button type="button" onClick={() => window.vitalDeckDesktop.windowControl('max')} className="p-2 hover:bg-[var(--vd-surface-2)] rounded-lg transition-colors active:scale-95" aria-label="Maximize"><Square size={12} aria-hidden="true" /></button>
                <button type="button" onClick={() => window.vitalDeckDesktop.windowControl('close')} className="p-2 hover:bg-rose-500 hover:text-white rounded-lg transition-colors active:scale-95" aria-label="Close"><X size={14} aria-hidden="true" /></button>
              </div>
            )}
          </div>
        </div>
      </header>

      <ToastHost toast={toast} onDismiss={dismissToast} lang={settings.lang} />

      <main id="main-content" className="vd-main flex-1 mx-auto w-full max-w-6xl px-3 sm:px-5 pt-3.5 pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] md:pt-4 md:pb-10 space-y-3.5">
        <AnimatedCollapse show={settings.demoMode}>
          <div className="vd-demo-strip px-3 sm:px-3.5 py-2 flex items-center justify-between gap-2.5 text-xs">
            <span className="flex items-center gap-2 text-[var(--vd-amber-text)] font-medium min-w-0 flex-1">
              <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
              <span className="leading-snug min-w-0">{t.demoBanner}</span>
            </span>
            <button type="button" onClick={() => setSettings((s) => ({ ...s, demoMode: false }))} className="vd-btn min-h-[28px] py-0.5 px-2.5 text-[11px] font-semibold whitespace-nowrap shrink-0">
              {t.demoDisable}
            </button>
          </div>
        </AnimatedCollapse>

        <AnimatedCollapse show={Boolean(updateBanner)}>
          {updateBanner && (
            <div className="rounded-xl border border-[var(--vd-accent)]/35 bg-[var(--vd-accent-soft)] px-3.5 py-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-[var(--vd-accent)] min-w-0">
                  <Download size={14} className={updateBanner.state === 'downloading' ? 'shrink-0 animate-pulse' : 'shrink-0'} aria-hidden="true" />
                  <span className="truncate">
                    {updateBanner.state === 'downloading'
                      ? (settings.lang === 'tr' ? `Güncelleme indiriliyor… %${updateBanner.pct}` : `Downloading update… ${updateBanner.pct}%`)
                      : updateBanner.decision.action === 'web-ota'
                        ? (settings.lang === 'tr' ? `Hızlı OTA güncellemesi hazır: v${updateBanner.decision.version}` : `Live OTA update ready: v${updateBanner.decision.version}`)
                        : (settings.lang === 'tr' ? `Yeni uygulama sürümü hazır: v${updateBanner.decision.version} (APK)` : `App update available: v${updateBanner.decision.version} (APK)`)}
                  </span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {updateBanner.state !== 'downloading' && (
                    <button type="button" onClick={handleApplyBannerUpdate} className="vd-btn-primary min-h-[28px] py-0.5 px-3 text-xs whitespace-nowrap">
                      {updateBanner.decision.action === 'web-ota'
                        ? (settings.lang === 'tr' ? 'Şimdi Güncelle' : 'Apply Now')
                        : (settings.lang === 'tr' ? 'İndir & Kur' : 'Download & Install')}
                    </button>
                  )}
                  <button type="button" onClick={() => setUpdateBanner(null)} className="vd-btn min-h-[28px] min-w-[28px] p-1 text-xs" aria-label={settings.lang === 'tr' ? 'Gizle' : 'Dismiss'}>
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
              {updateBanner.state === 'downloading' && (
                <div className="vd-banner-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(updateBanner.pct || 0)}>
                  <div
                    className="vd-bar-fill-clip rounded-full bg-[var(--vd-accent)]"
                    style={{ clipPath: `inset(0 ${(100 - Math.max(2, Math.min(100, updateBanner.pct || 0))).toFixed(1)}% 0 0 round 999px)` }}
                  />
                </div>
              )}
            </div>
          )}
        </AnimatedCollapse>

        {/* Compact Integrated 7-Day Interactive Day Rail */}
        <AnimatedCollapse show={hasData && ['today', 'sleep', 'recovery', 'strain'].includes(tab)}>
          <div className="vd-day-rail px-2 py-1.5 flex items-center justify-between gap-1.5 sm:gap-2">
            <button type="button" disabled={selectedIdx <= 0} onClick={() => setSelectedDate(dailySeries[selectedIdx - 1]?.date)} className="vd-btn-icon !min-w-[32px] !min-h-[32px] shrink-0" aria-label={settings.lang === 'tr' ? 'Önceki gün' : 'Previous day'}>
              <ChevronLeft size={15} />
            </button>
            <div className="flex-1 grid grid-cols-7 gap-1 sm:gap-1.5 max-w-xl mx-auto">
              {ribbonDays.map((day) => {
                const active = day.date === selectedDay?.date;
                const lbl = fmtShortDayLabel(day.date, settings.lang);
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDate(day.date)}
                    aria-pressed={active}
                    className={`vd-day-pill rounded-xl border py-1.5 px-0.5 flex flex-col items-center min-w-0 ${
                      active
                        ? 'border-[var(--vd-accent)] bg-[var(--vd-accent-soft)]'
                        : 'border-transparent hover:bg-[var(--vd-surface-2)]'
                    }`}
                  >
                    <span className={`text-[10px] font-medium leading-none ${active ? 'text-[var(--vd-accent)]' : 'text-[var(--vd-ink-muted)]'}`}>{lbl.wk}</span>
                    <span className={`mt-1 text-xs font-bold tabular-nums leading-none ${active ? 'text-[var(--vd-ink)]' : 'text-[var(--vd-ink-2)]'}`}>{lbl.day}</span>
                    <span className={`mt-1 h-1.5 w-1.5 rounded-full transition-colors duration-200 ${zoneDot(day.recoveryZone)}`} />
                  </button>
                );
              })}
            </div>
            <button type="button" disabled={selectedIdx >= dailySeries.length - 1} onClick={() => setSelectedDate(dailySeries[selectedIdx + 1]?.date)} className="vd-btn-icon !min-w-[32px] !min-h-[32px] shrink-0" aria-label={settings.lang === 'tr' ? 'Sonraki gün' : 'Next day'}>
              <ChevronRight size={15} />
            </button>
          </div>
        </AnimatedCollapse>

        <div key={tab} className="vd-view-stage pt-0.5">
        {tab === 'today' && (
          <TodayView
            t={t} lang={settings.lang} selectedDay={selectedDay} recent14={recent14}
            sleepDebt={sleepDebt} sri={sri} sleepPlanner={sleepPlanner} strainTarget={strainTarget}
            azm={azm} briefing={briefing} hasData={hasData} profile={profile} chronotype={chronotype}
            breathOpen={breathOpen} onSetBreathOpen={setBreathOpen}
            onNavigate={setTab} onSelectDate={setSelectedDate}
            onToggleJournalTag={handleToggleJournalTag} onUpdateJournalMeta={handleUpdateJournalMeta}
            onQuickWater={handleQuickWater}
            onToggleRestMode={() => setProfile((p) => ({ ...p, restMode: !p.restMode }))}
            onOpenManual={() => setManualOpen(true)}
            onEnableDemo={() => setSettings((s) => ({ ...s, demoMode: true }))}
          />
        )}
        {tab === 'sleep' && (
          <SleepView
            lang={settings.lang} selectedDay={selectedDay} recent14={recent14}
            sri={sri} jetlag={jetlag} sleepDebt={sleepDebt} sleepPlanner={sleepPlanner}
            chronotype={chronotype} profile={profile} onSelectDate={setSelectedDate}
          />
        )}
        {tab === 'recovery' && (
          <RecoveryView
            lang={settings.lang} selectedDay={selectedDay} recent7={recent7} recent30={recent30}
            resilience={resilience} streaksRecords={streaksRecords}
            cycleSummary={cycleSummary} profile={profile}
            onToggleCycleStart={handleToggleCycleStart} onSelectDate={setSelectedDate}
          />
        )}
        {tab === 'strain' && (
          <StrainView
            lang={settings.lang} selectedDay={selectedDay} recent30={recent30}
            workouts={activeDataset.workouts || []} heartRateSamples={activeDataset.heartRateSamples || []}
            arousal={arousal} azm={azm} profile={profile} onSelectDate={setSelectedDate}
            onOpenManual={() => setManualOpen(true)} onDeleteWorkout={handleDeleteWorkout}
          />
        )}
        {tab === 'insights' && (
          <InsightsView
            lang={settings.lang} correlations={correlations} journalImpacts={journalImpacts}
            period7={period7} period30={period30} selectedDay={selectedDay}
            meals={activeDataset.meals || []} telemetryContext={telemetryContext}
            settings={settings} isDemo={settings.demoMode}
            chat={aiChat} onChatChange={setAiChat}
            onDeleteMeal={handleDeleteMeal} onOpenManual={() => setManualOpen(true)}
          />
        )}
        {tab === 'connect' && (
          <ConnectView
            lang={settings.lang} dataset={realDataset} dailySeries={dailySeries}
            settings={settings} profile={profile}
            onUpdateSettings={(p) => setSettings((s) => ({ ...s, ...p }))}
            onUpdateProfile={(p) => setProfile((pr) => ({ ...pr, ...p }))}
            onMergeDataset={handleMergeDataset} onClearData={handleClearData}
            onToggleDemo={() => setSettings((s) => ({ ...s, demoMode: !s.demoMode }))}
            appVersion={APP_VERSION}
          />
        )}
        </div>
      </main>

      {/* Frosted Mobile Bottom Navigation */}
      <nav className="vd-mobile-nav md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--vd-border)] pb-2 pt-1.5" aria-label={settings.lang === 'tr' ? 'Mobil menü' : 'Mobile'}>
        <div ref={mobileNavRef} className="relative grid grid-cols-6 px-1">
          <span
            aria-hidden="true"
            className={`vd-mobile-indicator${mobileIndicator.visible ? ' is-visible' : ''}${mobileIndicator.ready ? ' is-ready' : ''}`}
            style={{
              width: `${mobileIndicator.w}px`,
              height: `${mobileIndicator.h}px`,
              transform: `translate3d(${mobileIndicator.x}px, ${mobileIndicator.y}px, 0)`
            }}
          />
          {navItems.map((it) => {
            const Icon = it.icon;
            const active = tab === it.id;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => setTab(it.id)}
                data-nav-active={active ? 'true' : 'false'}
                aria-current={active ? 'page' : undefined}
                className={`vd-nav-btn flex flex-col items-center justify-center py-1 px-0.5 rounded-xl text-[10.5px] font-medium ${
                  active ? 'text-[var(--vd-accent)] font-semibold' : 'text-[var(--vd-ink-muted)]'
                }`}
              >
                <Icon size={19} />
                <span className="mt-0.5 whitespace-nowrap">{it.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ManualEntryModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        lang={settings.lang}
        defaultDate={selectedDay?.date}
        onSaveEntry={handleManualSave}
      />

      {/* Accessible Native Confirmation Dialog (replaces window.confirm) */}
      <dialog
        ref={clearDialogRef}
        closedby="any"
        aria-labelledby="clear-data-title"
        aria-describedby="clear-data-desc"
        className="vd-dialog w-[min(92vw,420px)] rounded-2xl border border-[var(--vd-border-strong)] bg-[var(--vd-surface)] p-0 text-[var(--vd-ink)] shadow-2xl overflow-hidden"
      >
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-[var(--vd-rose-soft)] border border-rose-500/25 flex items-center justify-center shrink-0">
              <AlertTriangle size={19} className="text-[var(--vd-rose-text)]" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 id="clear-data-title" className="text-base font-semibold leading-snug">
                {settings.lang === 'tr' ? 'Tüm yerel veriler silinsin mi?' : 'Clear all local data?'}
              </h2>
              <p id="clear-data-desc" className="text-xs leading-relaxed text-[var(--vd-ink-2)]">
                {settings.lang === 'tr'
                  ? 'Bu cihazdaki uyku, HRV, nabız, antrenman, öğün ve günlük kayıtlarının tamamı kaldırılacak. Bu işlem geri alınamaz.'
                  : 'All sleep, HRV, heart rate, workout, meal, and journal records stored on this device will be permanently removed.'}
                {settings.demoMode && (
                  <>
                    {' '}
                    <span className="font-medium text-[var(--vd-amber-text)]">
                      {settings.lang === 'tr'
                        ? '(Demo önizlemesi etkilenmez; yalnızca gerçek kayıtlar silinir.)'
                        : '(Sample demo preview is unaffected; only real saved records are cleared.)'}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[var(--vd-border)]">
            <button
              type="button"
              autoFocus
              onClick={requestCloseClearDialog}
              className="vd-btn text-xs px-4"
            >
              {settings.lang === 'tr' ? 'Vazgeç' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={confirmClearData}
              className="vd-btn-danger text-xs px-4"
            >
              <Trash2 size={14} aria-hidden="true" />
              {settings.lang === 'tr' ? 'Verileri Sil' : 'Clear Data'}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
