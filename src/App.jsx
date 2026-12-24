import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Activity, Moon, HeartPulse, Flame, FlaskConical, Cable, Sun, MoonStar,
  AlertTriangle, Languages, Minus, Square, X, Plus, ChevronLeft, ChevronRight, RefreshCw
} from 'lucide-react';
import { StatusBar, Style } from '@capacitor/status-bar';
import { App as CapApp } from '@capacitor/app';
import {
  DEFAULT_PROFILE, DEFAULT_SETTINGS, createEmptyDataset, mergeDatasets
} from './lib/schema.js';
import { idbLoadDataset, idbSaveDataset, idbClearDataset } from './lib/idb.js';
import {
  buildDailySeries, computeHrMax, computeSleepRegularityIndex, computeSocialJetlag,
  computeSleepDebt14d, computeSleepPlanner, computeOptimalStrainTarget, computeChronotype,
  computeActiveZoneMinutes, computePeriodComparison, computeStreaksAndRecords,
  computeResilienceQuadrant, computeIntradayArousal, mean
} from './lib/science.js';
import { computeCorrelationInsights, computeJournalImpacts } from './lib/insights.js';
import { buildTelemetryContext, generateLocalScientificBriefing } from './lib/aiCoach.js';
import { buildAcademicDemoDataset } from './lib/demoData.js';
import { isAndroidNative, isElectronDesktop, syncFromHealthConnect } from './lib/connectors.js';
import { isHardwareVault, readVaultSecret } from './lib/secureVault.js';
import { STRINGS } from './lib/i18n.js';

import { TodayView } from './components/TodayView.jsx';
import { SleepView } from './components/SleepView.jsx';
import { RecoveryView } from './components/RecoveryView.jsx';
import { StrainView } from './components/StrainView.jsx';
import { InsightsView } from './components/InsightsView.jsx';
import { ConnectView } from './components/ConnectView.jsx';
import { ManualEntryModal } from './components/ManualEntryModal.jsx';

const STORAGE_KEY_SETTINGS = 'vitaldeck:settings:v1';
const STORAGE_KEY_PROFILE = 'vitaldeck:profile:v1';

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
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
  const [syncing, setSyncing] = useState(false);
  const [aiChat, setAiChat] = useState([]);

  const desktop = isElectronDesktop();
  const android = isAndroidNative();
  const t = STRINGS[settings.lang] || STRINGS.tr;

  // Load dataset asynchronously from IndexedDB (eliminates 5 MB localStorage quota bug!)
  useEffect(() => {
    idbLoadDataset().then((saved) => {
      if (saved) setRealDataset(saved);
    }).finally(() => setDataReady(true));
  }, []);

  // Save realDataset to IndexedDB + Electron disk ONLY when it actually has records
  // (avoids overwriting desktop dataset.json before loadDataset() resolves!)
  useEffect(() => {
    if (!dataReady) return;
    const nonEmpty = Boolean(
      realDataset.dailyMetrics?.length || realDataset.sleepSessions?.length ||
      realDataset.workouts?.length || realDataset.hrvSamples?.length ||
      realDataset.heartRateSamples?.length || realDataset.journal?.length
    );
    if (!nonEmpty) return;
    idbSaveDataset(realDataset).catch(() => {});
    if (desktop && window.vitalDeckDesktop.saveDataset) {
      window.vitalDeckDesktop.saveDataset(realDataset).catch(() => {});
    }
  }, [realDataset, dataReady, desktop]);

  // Apply theme, status bar & Electron window bg pref
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.lang = settings.lang;
    const bg = settings.theme === 'carbon' ? '#0c0c0b' : '#f2eee4';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
    if (android) {
      StatusBar.setBackgroundColor({ color: bg }).catch(() => {});
      StatusBar.setStyle({ style: settings.theme === 'carbon' ? Style.Dark : Style.Light }).catch(() => {});
    }
    if (desktop && window.vitalDeckDesktop.setThemePref) {
      window.vitalDeckDesktop.setThemePref(settings.theme).catch(() => {});
    }
    const toSave = isHardwareVault()
      ? { ...settings, aiApiKey: '' }
      : settings;
    if (isHardwareVault() && settings.aiApiKey) {
      readVaultSecret('vd_ai_api_key', settings.aiApiKey);
    }
    try { localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(toSave)); } catch {}
  }, [settings, android, desktop]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(profile)); } catch {}
  }, [profile]);

  // Lazy-build mutable demo dataset so Journal/Manual edits work inside Demo Mode too!
  useEffect(() => {
    if (settings.demoMode && !demoDataset) setDemoDataset(buildAcademicDemoDataset());
  }, [settings.demoMode, demoDataset]);

  // Desktop Electron sync receiver
  useEffect(() => {
    if (!desktop || !window.vitalDeckDesktop.onSyncReceived) return;
    window.vitalDeckDesktop.loadDataset?.().then((saved) => {
      if (saved && (saved.dailyMetrics?.length || saved.sleepSessions?.length)) {
        setRealDataset((prev) => mergeDatasets(prev, saved));
      }
    }).catch(() => {});
    const unsub = window.vitalDeckDesktop.onSyncReceived((incoming) => {
      if (incoming) {
        setRealDataset((prev) => mergeDatasets(prev, incoming));
        setSettings((s) => ({ ...s, demoMode: false }));
      }
    });
    return () => { if (typeof unsub === 'function') unsub(); };
  }, [desktop]);

  const handleQuickSync = useCallback(async () => {
    if (!android || syncing) return;
    setSyncing(true);
    try {
      const inc = await syncFromHealthConnect(settings.syncDays || 90);
      setRealDataset((prev) => mergeDatasets(prev, inc));
      setSettings((s) => ({ ...s, demoMode: false }));
    } catch {}
    finally { setSyncing(false); }
  }, [android, syncing, settings.syncDays]);

  // Auto-sync Health Connect when returning to app on Android
  useEffect(() => {
    if (!android || !settings.autoSyncOnResume) return undefined;
    const subPromise = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) handleQuickSync();
    });
    return () => { subPromise.then((h) => h.remove()).catch(() => {}); };
  }, [android, settings.autoSyncOnResume, handleQuickSync]);

  const activeDataset = settings.demoMode && demoDataset ? demoDataset : realDataset;
  const setActiveDataset = settings.demoMode ? setDemoDataset : setRealDataset;

  const dailySeries = useMemo(() => buildDailySeries(activeDataset, profile), [activeDataset, profile]);
  const hasData = dailySeries.length > 0;

  // Keep selectedDate valid whenever dataset changes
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

  const analyzedSleeps = useMemo(() => dailySeries.map((d) => d.sleep).filter(Boolean), [dailySeries]);
  const sri = useMemo(() => computeSleepRegularityIndex(activeDataset.sleepSessions || []), [activeDataset.sleepSessions]);
  const jetlag = useMemo(() => computeSocialJetlag(analyzedSleeps), [analyzedSleeps]);
  const sleepDebt = useMemo(() => computeSleepDebt14d(selectedIdx >= 0 ? dailySeries.slice(0, selectedIdx + 1) : [], profile.targetSleepHours), [dailySeries, selectedIdx, profile.targetSleepHours]);
  const hrMaxInfo = useMemo(() => computeHrMax(profile.age, profile.measuredHrMax), [profile.age, profile.measuredHrMax]);
  const sleepPlanner = useMemo(() => computeSleepPlanner({ day: selectedDay, sleepDebt, targetSleepHours: profile.targetSleepHours, targetWakeTime: profile.targetWakeTime }), [selectedDay, sleepDebt, profile.targetSleepHours, profile.targetWakeTime]);
  const strainTarget = useMemo(() => computeOptimalStrainTarget(selectedDay?.recoveryZone, profile.restMode), [selectedDay?.recoveryZone, profile.restMode]);
  const chronotype = useMemo(() => computeChronotype(jetlag), [jetlag]);
  const azm = useMemo(() => computeActiveZoneMinutes(dailySeries, selectedDay?.date, profile.azmWeeklyGoal || 150), [dailySeries, selectedDay?.date, profile.azmWeeklyGoal]);
  const period7 = useMemo(() => computePeriodComparison(dailySeries, 7, selectedIdx >= 0 ? selectedIdx : null), [dailySeries, selectedIdx]);
  const streaksRecords = useMemo(() => computeStreaksAndRecords(dailySeries, profile), [dailySeries, profile]);
  const resilience = useMemo(() => computeResilienceQuadrant(selectedDay), [selectedDay]);
  const arousal = useMemo(() => computeIntradayArousal(activeDataset.heartRateSamples || [], selectedDay?.date, selectedDay?.restingHr || 60), [activeDataset.heartRateSamples, selectedDay?.date, selectedDay?.restingHr]);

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

  const handleManualSave = useCallback((incoming) => {
    setActiveDataset((prev) => mergeDatasets(prev, incoming));
  }, [setActiveDataset]);

  const handleDeleteWorkout = useCallback((startTime) => {
    setActiveDataset((prev) => ({ ...prev, workouts: (prev.workouts || []).filter((w) => w.startTime !== startTime) }));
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

  const handleQuickWater = useCallback((date, deltaMl) => {
    setActiveDataset((prev) => {
      const rows = [...(prev.dailyMetrics || [])];
      const idx = rows.findIndex((r) => r.date === date);
      if (idx === -1) rows.push({ date, hydrationMl: Math.max(0, deltaMl), origins: ['manual-entry'] });
      else rows[idx] = { ...rows[idx], hydrationMl: Math.max(0, (rows[idx].hydrationMl || 0) + deltaMl) };
      return { ...prev, dailyMetrics: rows };
    });
  }, [setActiveDataset]);

  const handleClearData = useCallback(() => {
    if (!window.confirm(settings.lang === 'tr' ? 'Tüm yerel VitalDeck verilerini silmek istiyor musun?' : 'Clear all local VitalDeck data?')) return;
    const empty = createEmptyDataset();
    idbClearDataset().catch(() => {});
    if (desktop && window.vitalDeckDesktop.saveDataset) {
      window.vitalDeckDesktop.saveDataset(empty).catch(() => {});
    }
    setRealDataset(empty);
    setSelectedDate(null);
  }, [settings.lang, desktop]);

  const navItems = [
    { id: 'today', label: t.tabs.today, icon: Activity },
    { id: 'sleep', label: t.tabs.sleep, icon: Moon },
    { id: 'recovery', label: t.tabs.recovery, icon: HeartPulse },
    { id: 'strain', label: t.tabs.strain, icon: Flame },
    { id: 'insights', label: t.tabs.insights, icon: FlaskConical },
    { id: 'connect', label: t.tabs.connect, icon: Cable }
  ];

  const zoneDot = (z) => z === 'green' ? 'bg-emerald-500' : z === 'yellow' ? 'bg-amber-500' : z === 'red' ? 'bg-rose-500' : 'bg-stone-400';

  return (
    <div className="vd-canvas min-h-dvh flex flex-col">
      {/* SOLID Opaque Header (fixes Android scrolled-content orange bleed!) */}
      <header className={`sticky top-0 z-30 border-b border-[var(--vd-rule-soft)] bg-[var(--vd-bg)] ${desktop ? 'drag-region' : ''}`}>
        <div className="mx-auto max-w-6xl px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="./icon.svg" alt="VitalDeck" className="h-8 w-8 rounded-lg shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-lg font-semibold leading-none tracking-tight">VitalDeck</div>
              <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--vd-ink-muted)] mt-0.5 whitespace-nowrap">
                {t.brandSub}
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 no-drag" aria-label="Main navigation">
            {navItems.map((it) => {
              const Icon = it.icon;
              const active = tab === it.id;
              return (
                <button key={it.id} type="button" onClick={() => setTab(it.id)} className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${active ? 'bg-[var(--vd-accent)] text-[#faf7f0] font-semibold' : 'text-[var(--vd-ink-secondary)] hover:bg-[var(--vd-surface-alt)]'}`}>
                  <Icon size={14} /> {it.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 no-drag shrink-0">
            {android && (
              <button type="button" onClick={handleQuickSync} disabled={syncing} className="keycap-btn p-1.5" aria-label="Sync Health Connect">
                <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              </button>
            )}
            <button type="button" onClick={() => setManualOpen(true)} className="keycap-orange p-1.5" aria-label="Add Entry">
              <Plus size={15} />
            </button>
            <button type="button" onClick={() => setSettings((s) => ({ ...s, lang: s.lang === 'tr' ? 'en' : 'tr' }))} className="keycap-btn px-2 py-1 text-[11px] font-mono font-semibold" title="TR / EN">
              <Languages size={12} /> {settings.lang.toUpperCase()}
            </button>
            <button type="button" onClick={() => setSettings((s) => ({ ...s, theme: s.theme === 'broadsheet' ? 'carbon' : 'broadsheet' }))} className="keycap-btn p-1.5" aria-label="Toggle theme">
              {settings.theme === 'broadsheet' ? <MoonStar size={14} /> : <Sun size={14} />}
            </button>
            {desktop && (
              <div className="ml-1 flex items-center border-l border-[var(--vd-rule-soft)] pl-1 gap-0.5">
                <button type="button" onClick={() => window.vitalDeckDesktop.windowControl('min')} className="p-1.5 hover:bg-[var(--vd-surface-alt)] rounded" aria-label="Min"><Minus size={13} /></button>
                <button type="button" onClick={() => window.vitalDeckDesktop.windowControl('max')} className="p-1.5 hover:bg-[var(--vd-surface-alt)] rounded" aria-label="Max"><Square size={11} /></button>
                <button type="button" onClick={() => window.vitalDeckDesktop.windowControl('close')} className="p-1.5 hover:bg-rose-500 hover:text-white rounded" aria-label="Close"><X size={13} /></button>
              </div>
            )}
          </div>
        </div>
      </header>

      {settings.demoMode && (
        <div className="border-b border-amber-500/40 bg-amber-500/15 px-3 py-1.5">
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-2 text-[11px] font-mono">
            <span className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-semibold"><AlertTriangle size={13} className="shrink-0" /> {t.demoBanner}</span>
            <button type="button" onClick={() => setSettings((s) => ({ ...s, demoMode: false }))} className="rounded bg-amber-600 text-white px-2 py-0.5 text-[10px] font-bold shrink-0">{t.demoDisable}</button>
          </div>
        </div>
      )}

      {/* WHOOP/Oura-style 7-Day Interactive Day Switcher Ribbon (fits cleanly on 360px with zero scroll!) */}
      {hasData && ['today', 'sleep', 'recovery', 'strain'].includes(tab) && (
        <div className="border-b border-[var(--vd-rule-faint)] bg-[var(--vd-surface)]">
          <div className="mx-auto max-w-6xl px-2.5 sm:px-4 py-2 flex items-center justify-between gap-1.5">
            <button type="button" disabled={selectedIdx <= 0} onClick={() => setSelectedDate(dailySeries[selectedIdx - 1]?.date)} className="keycap-btn p-1 disabled:opacity-30 shrink-0" aria-label="Previous day">
              <ChevronLeft size={14} />
            </button>
            <div className="flex-1 grid grid-cols-7 gap-1 max-w-xl mx-auto">
              {dailySeries.slice(-7).map((day) => {
                const active = day.date === selectedDay?.date;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDate(day.date)}
                    className={`rounded-lg border py-1 px-0.5 flex flex-col items-center min-w-0 ${active ? 'border-[var(--vd-accent)] bg-[var(--vd-accent-soft)]' : 'border-[var(--vd-rule-faint)] bg-[var(--vd-surface-alt)]'}`}
                  >
                    <span className="font-mono text-[9px] text-[var(--vd-ink-muted)] sm:hidden">{day.date.slice(8)}</span>
                    <span className="font-mono text-[9px] text-[var(--vd-ink-muted)] hidden sm:inline">{day.date.slice(5)}</span>
                    <span className={`mt-1 h-2 w-2 rounded-full ${zoneDot(day.recoveryZone)}`} />
                  </button>
                );
              })}
            </div>
            <button type="button" disabled={selectedIdx >= dailySeries.length - 1} onClick={() => setSelectedDate(dailySeries[selectedIdx + 1]?.date)} className="keycap-btn p-1 disabled:opacity-30 shrink-0" aria-label="Next day">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 mx-auto w-full max-w-6xl px-3 sm:px-4 py-4 pb-24 md:pb-8">
        {tab === 'today' && (
          <TodayView
            t={t} lang={settings.lang} selectedDay={selectedDay} recent14={recent14}
            sleepDebt={sleepDebt} sri={sri} sleepPlanner={sleepPlanner} strainTarget={strainTarget}
            azm={azm} period7={period7} streaksRecords={streaksRecords} briefing={briefing}
            hasData={hasData} profile={profile} chronotype={chronotype} onNavigate={setTab} onSelectDate={setSelectedDate}
            onToggleJournalTag={handleToggleJournalTag} onUpdateJournalMeta={handleUpdateJournalMeta}
            onQuickWater={handleQuickWater} onEnableDemo={() => setSettings((s) => ({ ...s, demoMode: true }))}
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
            resilience={resilience} onSelectDate={setSelectedDate}
          />
        )}
        {tab === 'strain' && (
          <StrainView
            lang={settings.lang} selectedDay={selectedDay} recent30={recent30}
            workouts={activeDataset.workouts || []} arousal={arousal} azm={azm}
            profile={profile} onSelectDate={setSelectedDate}
            onOpenManual={() => setManualOpen(true)} onDeleteWorkout={handleDeleteWorkout}
          />
        )}
        {tab === 'insights' && (
          <InsightsView
            lang={settings.lang} correlations={correlations} journalImpacts={journalImpacts}
            telemetryContext={telemetryContext} settings={settings} isDemo={settings.demoMode}
            chat={aiChat} onChatChange={setAiChat}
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
          />
        )}
      </main>

      {/* Non-truncating Mobile Bottom Nav Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--vd-rule-soft)] bg-[var(--vd-surface)] pb-2 pt-1.5" aria-label="Mobile navigation">
        <div className="grid grid-cols-6 px-1">
          {navItems.map((it) => {
            const Icon = it.icon;
            const active = tab === it.id;
            return (
              <button key={it.id} type="button" onClick={() => setTab(it.id)} className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-md text-[10px] font-mono ${active ? 'text-[var(--vd-accent)] font-bold' : 'text-[var(--vd-ink-muted)]'}`}>
                <Icon size={18} />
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
    </div>
  );
}
