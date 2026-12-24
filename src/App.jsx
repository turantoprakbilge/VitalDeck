import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Activity, Moon, HeartPulse, Flame, FlaskConical, Cable, Sun, MoonStar,
  AlertTriangle, Languages, Minus, Square, X
} from 'lucide-react';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  DEFAULT_PROFILE, DEFAULT_SETTINGS, createEmptyDataset, mergeDatasets
} from './lib/schema.js';
import {
  buildDailySeries, computeHrMax, computeSleepRegularityIndex,
  computeSocialJetlag, computeSleepDebt14d, mean
} from './lib/science.js';
import { computeCorrelationInsights, computeJournalImpacts } from './lib/insights.js';
import { buildTelemetryContext, generateLocalScientificBriefing } from './lib/aiCoach.js';
import { buildAcademicDemoDataset } from './lib/demoData.js';
import { isAndroidNative, isElectronDesktop } from './lib/connectors.js';
import { STRINGS } from './lib/i18n.js';

import { TodayView } from './components/TodayView.jsx';
import { SleepView } from './components/SleepView.jsx';
import { RecoveryView } from './components/RecoveryView.jsx';
import { StrainView } from './components/StrainView.jsx';
import { InsightsView } from './components/InsightsView.jsx';
import { ConnectView } from './components/ConnectView.jsx';

const STORAGE_KEY_DATA = 'vitaldeck:dataset:v1';
const STORAGE_KEY_SETTINGS = 'vitaldeck:settings:v1';
const STORAGE_KEY_PROFILE = 'vitaldeck:profile:v1';

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [tab, setTab] = useState('today');
  const [settings, setSettings] = useState(() => loadJson(STORAGE_KEY_SETTINGS, DEFAULT_SETTINGS));
  const [profile, setProfile] = useState(() => loadJson(STORAGE_KEY_PROFILE, DEFAULT_PROFILE));
  const [realDataset, setRealDataset] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_DATA);
      return raw ? JSON.parse(raw) : createEmptyDataset();
    } catch {
      return createEmptyDataset();
    }
  });

  const desktop = isElectronDesktop();
  const android = isAndroidNative();
  const t = STRINGS[settings.lang] || STRINGS.tr;

  // Apply theme attribute & Android status bar
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.lang = settings.lang;
    const bg = settings.theme === 'carbon' ? '#0f0f0e' : '#f2eee4';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
    if (android) {
      StatusBar.setBackgroundColor({ color: bg }).catch(() => {});
      StatusBar.setStyle({ style: settings.theme === 'carbon' ? Style.Dark : Style.Light }).catch(() => {});
    }
    try { localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings)); } catch {}
  }, [settings, android]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(profile)); } catch {}
  }, [profile]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(realDataset)); } catch {}
  }, [realDataset]);

  // Listen for live sync payloads pushed from Android phone to Desktop Electron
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

  const demoDataset = useMemo(() => (settings.demoMode ? buildAcademicDemoDataset() : null), [settings.demoMode]);
  const activeDataset = settings.demoMode && demoDataset ? demoDataset : realDataset;

  const dailySeries = useMemo(() => buildDailySeries(activeDataset, profile), [activeDataset, profile]);
  const hasData = dailySeries.length > 0;
  const latest = hasData ? dailySeries[dailySeries.length - 1] : null;
  const recent14 = useMemo(() => dailySeries.slice(-14), [dailySeries]);
  const recent30 = useMemo(() => dailySeries.slice(-30), [dailySeries]);

  const analyzedSleeps = useMemo(() => dailySeries.map((d) => d.sleep).filter(Boolean), [dailySeries]);
  const sri = useMemo(() => computeSleepRegularityIndex(activeDataset.sleepSessions || []), [activeDataset.sleepSessions]);
  const jetlag = useMemo(() => computeSocialJetlag(analyzedSleeps), [analyzedSleeps]);
  const sleepDebt = useMemo(() => computeSleepDebt14d(dailySeries, profile.targetSleepHours), [dailySeries, profile.targetSleepHours]);
  const hrMaxInfo = useMemo(() => computeHrMax(profile.age, profile.measuredHrMax), [profile.age, profile.measuredHrMax]);

  const correlations = useMemo(() => computeCorrelationInsights(dailySeries), [dailySeries]);
  const journalImpacts = useMemo(() => computeJournalImpacts(dailySeries), [dailySeries]);

  const sleepStats7d = useMemo(() => {
    const s7 = dailySeries.slice(-7).filter((d) => d.sleepMin != null);
    if (!s7.length) return null;
    return {
      avgSleepHours: Number((mean(s7.map((d) => d.sleepMin)) / 60).toFixed(2)),
      avgEfficiencyPct: Number((mean(s7.map((d) => d.sleepEfficiencyPct)) || 0).toFixed(1))
    };
  }, [dailySeries]);

  const telemetryContext = useMemo(
    () => buildTelemetryContext({ latest, recentDays: dailySeries, sleepStats: sleepStats7d, sri, jetlag, sleepDebt, correlations, journalImpacts, hrMaxInfo }),
    [latest, dailySeries, sleepStats7d, sri, jetlag, sleepDebt, correlations, journalImpacts, hrMaxInfo]
  );

  const briefing = useMemo(
    () => generateLocalScientificBriefing({ lang: settings.lang, context: telemetryContext, isDemo: settings.demoMode }),
    [settings.lang, telemetryContext, settings.demoMode]
  );

  const handleMergeDataset = useCallback((incoming) => {
    setRealDataset((prev) => {
      const merged = mergeDatasets(prev, incoming);
      if (desktop && window.vitalDeckDesktop.saveDataset) {
        window.vitalDeckDesktop.saveDataset(merged).catch(() => {});
      }
      return merged;
    });
    setSettings((s) => ({ ...s, demoMode: false }));
  }, [desktop]);

  const handleToggleJournalTag = useCallback((date, tagId) => {
    const updater = (prev) => {
      const list = [...(prev.journal || [])];
      const idx = list.findIndex((j) => j.date === date);
      if (idx === -1) {
        list.push({ date, tags: [tagId], rpe: null, note: '' });
      } else {
        const cur = list[idx];
        const exists = cur.tags.includes(tagId);
        list[idx] = { ...cur, tags: exists ? cur.tags.filter((x) => x !== tagId) : [...cur.tags, tagId] };
      }
      return { ...prev, journal: list };
    };
    setRealDataset((prev) => updater(prev));
  }, []);

  const handleClearData = useCallback(() => {
    if (!window.confirm(settings.lang === 'tr' ? 'Tüm yerel VitalDeck verilerini silmek istiyor musun?' : 'Clear all local VitalDeck data?')) return;
    const empty = createEmptyDataset();
    setRealDataset(empty);
    if (desktop && window.vitalDeckDesktop.saveDataset) {
      window.vitalDeckDesktop.saveDataset(empty).catch(() => {});
    }
  }, [settings.lang, desktop]);

  const navItems = [
    { id: 'today', label: t.tabs.today, icon: Activity },
    { id: 'sleep', label: t.tabs.sleep, icon: Moon },
    { id: 'recovery', label: t.tabs.recovery, icon: HeartPulse },
    { id: 'strain', label: t.tabs.strain, icon: Flame },
    { id: 'insights', label: t.tabs.insights, icon: FlaskConical },
    { id: 'connect', label: t.tabs.connect, icon: Cable }
  ];

  return (
    <div className="vd-canvas min-h-dvh flex flex-col">
      {/* Editorial Top Header */}
      <header className={`safe-top sticky top-0 z-30 border-b border-[var(--vd-rule-soft)] bg-[var(--vd-bg)]/95 backdrop-blur-sm ${desktop ? 'drag-region' : ''}`}>
        <div className="mx-auto max-w-6xl px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="./icon.svg" alt="VitalDeck" className="h-8 w-8 rounded-lg shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-lg font-semibold leading-none tracking-tight">VitalDeck</div>
              <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--vd-ink-muted)] truncate mt-0.5">
                {t.brandSub}
              </div>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 no-drag" aria-label="Main navigation">
            {navItems.map((it) => {
              const Icon = it.icon;
              const active = tab === it.id;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setTab(it.id)}
                  className={`px-3 py-1.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[var(--vd-accent)] text-[#faf7f0] font-semibold'
                      : 'text-[var(--vd-ink-secondary)] hover:bg-[var(--vd-surface-alt)]'
                  }`}
                >
                  <Icon size={14} /> {it.label}
                </button>
              );
            })}
          </nav>

          {/* Utility Controls */}
          <div className="flex items-center gap-1.5 no-drag shrink-0">
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, lang: s.lang === 'tr' ? 'en' : 'tr' }))}
              className="keycap-btn px-2 py-1 text-[11px] font-mono font-semibold"
              title="TR / EN"
            >
              <Languages size={13} /> {settings.lang.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, theme: s.theme === 'broadsheet' ? 'carbon' : 'broadsheet' }))}
              className="keycap-btn p-1.5"
              aria-label="Toggle theme"
              title={settings.theme === 'broadsheet' ? 'Carbon Dark' : 'Broadsheet Light'}
            >
              {settings.theme === 'broadsheet' ? <MoonStar size={14} /> : <Sun size={14} />}
            </button>
            {desktop && (
              <div className="ml-1 flex items-center border-l border-[var(--vd-rule-soft)] pl-1.5 gap-0.5">
                <button type="button" onClick={() => window.vitalDeckDesktop.windowControl('min')} className="p-1.5 hover:bg-[var(--vd-surface-alt)] rounded" aria-label="Minimize">
                  <Minus size={13} />
                </button>
                <button type="button" onClick={() => window.vitalDeckDesktop.windowControl('max')} className="p-1.5 hover:bg-[var(--vd-surface-alt)] rounded" aria-label="Maximize">
                  <Square size={11} />
                </button>
                <button type="button" onClick={() => window.vitalDeckDesktop.windowControl('close')} className="p-1.5 hover:bg-rose-500 hover:text-white rounded" aria-label="Close">
                  <X size={13} />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Loud Synthetic Demo Banner */}
      {settings.demoMode && (
        <div className="border-b border-amber-500/40 bg-amber-500/15 px-4 py-2">
          <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-semibold">
              <AlertTriangle size={14} /> {t.demoBanner}
            </span>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, demoMode: false }))}
              className="rounded bg-amber-600 text-white px-2.5 py-0.5 text-[11px] font-semibold hover:bg-amber-700"
            >
              {t.demoDisable}
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-5 pb-24 md:pb-8">
        {tab === 'today' && (
          <TodayView
            t={t}
            lang={settings.lang}
            latest={latest}
            recent14={recent14}
            sleepDebt={sleepDebt}
            sri={sri}
            briefing={briefing}
            hasData={hasData}
            onNavigate={setTab}
            onToggleJournalTag={handleToggleJournalTag}
            onEnableDemo={() => setSettings((s) => ({ ...s, demoMode: true }))}
          />
        )}
        {tab === 'sleep' && (
          <SleepView
            lang={settings.lang}
            latest={latest}
            recent14={recent14}
            sri={sri}
            jetlag={jetlag}
            sleepDebt={sleepDebt}
            profile={profile}
          />
        )}
        {tab === 'recovery' && <RecoveryView lang={settings.lang} latest={latest} recent30={recent30} />}
        {tab === 'strain' && (
          <StrainView
            lang={settings.lang}
            latest={latest}
            recent30={recent30}
            workouts={activeDataset.workouts || []}
            profile={profile}
          />
        )}
        {tab === 'insights' && (
          <InsightsView
            lang={settings.lang}
            correlations={correlations}
            journalImpacts={journalImpacts}
            telemetryContext={telemetryContext}
            settings={settings}
            isDemo={settings.demoMode}
          />
        )}
        {tab === 'connect' && (
          <ConnectView
            lang={settings.lang}
            dataset={realDataset}
            dailySeries={dailySeries}
            settings={settings}
            profile={profile}
            onUpdateSettings={(p) => setSettings((s) => ({ ...s, ...p }))}
            onUpdateProfile={(p) => setProfile((pr) => ({ ...pr, ...p }))}
            onMergeDataset={handleMergeDataset}
            onClearData={handleClearData}
            onToggleDemo={() => setSettings((s) => ({ ...s, demoMode: !s.demoMode }))}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--vd-rule-soft)] bg-[var(--vd-surface)]/95 backdrop-blur-sm safe-bottom"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-6 px-1 pt-1">
          {navItems.map((it) => {
            const Icon = it.icon;
            const active = tab === it.id;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => setTab(it.id)}
                className={`flex flex-col items-center justify-center py-1.5 px-0.5 rounded text-[10px] font-mono ${
                  active ? 'text-[var(--vd-accent)] font-bold' : 'text-[var(--vd-ink-muted)]'
                }`}
              >
                <Icon size={18} />
                <span className="mt-0.5 truncate max-w-full">{it.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
