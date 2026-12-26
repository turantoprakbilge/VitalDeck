import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowRight, Check, ChevronRight, HeartPulse, Moon, Flame, Activity, Sparkles,
  Droplets, BedDouble, ShieldAlert, Wind, Plus, Minus, Thermometer, Waves,
  Smartphone, Upload, FlaskConical
} from 'lucide-react';
import { RadialGauge, TrendLineChart, MiniBarChart, ContributorBar } from './Charts.jsx';
import { CircadianRibbon } from './CircadianRibbon.jsx';
import { BreathingTimer } from './BreathingTimer.jsx';
import { SafeMarkdown } from './SafeMarkdown.jsx';
import { JOURNAL_TAGS } from '../lib/schema.js';
import { fmtPct, fmtNum, fmtMin, fmtFullDate, resolveSemanticTextColor } from '../lib/format.js';
import { AnimatedCollapse, useAnimatedDialog } from './MotionPrimitives.jsx';

export function TodayView({
  t, lang, selectedDay, recent14, sleepDebt, sri, sleepPlanner, strainTarget,
  azm, briefing, hasData, profile, chronotype,
  breathOpen: breathOpenProp, onSetBreathOpen,
  onNavigate, onSelectDate, onToggleJournalTag, onUpdateJournalMeta, onQuickWater,
  onToggleRestMode, onOpenManual, onEnableDemo
}) {
  const tr = lang === 'tr';
  const [noteDraft, setNoteDraft] = useState(selectedDay?.note || '');
  const [showNoteSaved, setShowNoteSaved] = useState(false);
  const [localBreathOpen, setLocalBreathOpen] = useState(false);
  const breathOpen = breathOpenProp !== undefined ? breathOpenProp : localBreathOpen;
  const setBreathOpen = onSetBreathOpen || setLocalBreathOpen;
  const breathDialogRef = useRef(null);
  const noteSavedTimerRef = useRef(null);

  useEffect(() => { setNoteDraft(selectedDay?.note || ''); }, [selectedDay?.date, selectedDay?.note]);
  useEffect(() => () => { if (noteSavedTimerRef.current) clearTimeout(noteSavedTimerRef.current); }, []);

  const requestCloseBreath = useAnimatedDialog(breathDialogRef, breathOpen, () => setBreathOpen(false));

  if (!hasData || !selectedDay) {
    return (
      <div className="mx-auto max-w-3xl py-6 sm:py-10 space-y-5">
        <section className="vd-card-hero p-7 sm:p-11 text-center space-y-5">
          <div className="mx-auto h-16 w-16 rounded-2xl bg-[var(--vd-accent-soft)] border border-[var(--vd-accent)]/25 flex items-center justify-center">
            <HeartPulse size={30} className="text-[var(--vd-accent)]" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{t.noDataTitle}</h1>
            <p className="mx-auto max-w-lg text-sm leading-relaxed text-[var(--vd-ink-2)]">{t.noDataBody}</p>
          </div>
          <div className="pt-1 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => onNavigate('connect')} className="vd-btn-primary px-5 py-2.5 text-sm">
              {t.goConnect} <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button type="button" onClick={onEnableDemo} className="vd-btn px-5 py-2.5 text-sm">
              {t.demoEnable}
            </button>
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              icon: Smartphone,
              color: 'var(--vd-accent)',
              title: tr ? 'Canlı Health Connect' : 'Live Health Connect',
              body: tr ? 'Oppo Watch X3 ve OHealth verilerini Android APK üzerinden doğrudan oku.' : 'Sync Oppo Watch X3 & Health Connect records directly on Android.'
            },
            {
              icon: Upload,
              color: 'var(--vd-green-text)',
              title: tr ? 'Dışa Aktarım İçe Al' : 'Import Exports',
              body: tr ? 'Oura JSON/CSV, WHOOP CSV veya Google Takeout dosyalarını anında ekle.' : 'Load Oura JSON/CSV, WHOOP CSV, or Google Takeout exports.'
            },
            {
              icon: FlaskConical,
              color: 'var(--vd-indigo)',
              title: tr ? 'Yerel & Gizli' : 'Private & On-Device',
              body: tr ? 'Hesap, abonelik veya reklam yok; tüm analiz cihazında hesaplanır.' : 'Zero subscriptions, accounts, or trackers — 100% local analytics.'
            }
          ].map((item, i) => (
            <div key={i} className="vd-card p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--vd-ink)]">
                <item.icon size={15} style={{ color: item.color }} aria-hidden="true" />
                {item.title}
              </div>
              <p className="text-xs leading-relaxed text-[var(--vd-ink-muted)]">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const d = selectedDay;
  const recoveryColor =
    d.recoveryZone === 'green' ? '#10b981'
      : d.recoveryZone === 'yellow' ? '#f59e0b'
        : d.recoveryZone === 'red' ? '#f43f5e' : '#94a3b8';
  const recoveryColorEnd =
    d.recoveryZone === 'green' ? '#2dd4bf'
      : d.recoveryZone === 'yellow' ? '#fbbf24'
        : d.recoveryZone === 'red' ? '#fb7185' : null;
  const recoveryTextColor =
    d.recoveryZone === 'green' ? 'var(--vd-green-text)'
      : d.recoveryZone === 'yellow' ? 'var(--vd-amber-text)'
        : d.recoveryZone === 'red' ? 'var(--vd-rose-text)' : 'var(--vd-ink-muted)';

  const recoveryLabel =
    d.recoveryZone === 'green' ? (tr ? 'Yüksek' : 'Optimal')
      : d.recoveryZone === 'yellow' ? (tr ? 'Dengeli' : 'Moderate')
        : d.recoveryZone === 'red' ? (tr ? 'Dinlen' : 'Recover') : t.insufficient;

  const hrvTrend = recent14.map((x) => ({
    label: x.date.slice(5), fullDate: x.date,
    value: x.lnRmssd != null ? x.lnRmssd : x.restingHr,
    secondary: x.lnRmssd != null ? x.lnRmssd7dMean : null,
    bandLow: x.lnRmssd != null ? x.swcLow : null,
    bandHigh: x.lnRmssd != null ? x.swcHigh : null,
    alert: x.strainAlert
  }));
  const hasAnyHrv = recent14.some((x) => x.lnRmssd != null);

  const sleepBars = recent14.map((x) => ({
    label: x.date, shortLabel: x.date.slice(8),
    value: x.sleepMin != null ? Number((x.sleepMin / 60).toFixed(1)) : null,
    color: x.sleepMin >= 420 ? 'var(--vd-sleep)' : 'var(--vd-amber)',
    selected: x.date === d.date
  }));

  const stepsPct = d.steps != null ? Math.min(100, Math.round((d.steps / (profile.stepsGoal || 8500)) * 100)) : 0;
  const waterMl = d.hydrationMl || 0;
  const waterGoal = profile.hydrationGoalMl || 2500;
  const waterPct = Math.min(100, Math.round((waterMl / waterGoal) * 100));

  const contributors = [
    {
      label: tr ? 'Dinlenme Nabzı' : 'Resting HR',
      valueLabel: d.restingHr != null ? `${d.restingHr} bpm` : '—',
      pct: d.zRhr != null ? Math.max(8, Math.min(100, 72 - d.zRhr * 22)) : (d.restingHr ? 75 : 0),
      status: d.zRhr == null ? 'muted' : d.zRhr <= 0.3 ? 'optimal' : d.zRhr <= 1.0 ? 'fair' : 'watch'
    },
    {
      label: tr ? 'HRV (Otonom Denge)' : 'HRV (Autonomic)',
      valueLabel: d.hrvRmssdMs != null ? `${d.hrvRmssdMs} ms` : (tr ? 'Veri yok' : 'Missing'),
      pct: d.zHrv != null ? Math.max(8, Math.min(100, 65 + d.zHrv * 22)) : 0,
      status: d.zHrv == null ? 'muted' : d.zHrv >= -0.3 ? 'optimal' : d.zHrv >= -1.0 ? 'fair' : 'watch',
      sub: d.hrvRmssdMs == null ? (tr ? 'Mevcut sensörlere göre ağırlık yeniden dağıtıldı.' : 'Weight redistributed to available sensors.') : ''
    },
    {
      label: tr ? 'Uyku Kalitesi' : 'Sleep Quality',
      valueLabel: d.sleepMin != null ? `${(d.sleepMin / 60).toFixed(1)} ${tr ? 'sa' : 'h'}` : '—',
      pct: d.sleepScore ?? (d.sleepMin ? Math.min(100, (d.sleepMin / 450) * 100) : 0),
      status: d.sleepMin == null ? 'muted' : d.sleepMin >= 420 ? 'optimal' : d.sleepMin >= 360 ? 'fair' : 'watch'
    },
    {
      label: tr ? 'Solunum Hızı' : 'Respiratory Rate',
      valueLabel: d.respiratoryRate != null ? `${d.respiratoryRate} rpm` : '—',
      pct: d.zResp != null ? Math.max(10, Math.min(100, 78 - d.zResp * 20)) : (d.respiratoryRate ? 80 : 0),
      status: d.zResp == null ? 'muted' : d.zResp <= 0.5 ? 'optimal' : d.zResp <= 1.2 ? 'fair' : 'watch'
    },
    {
      label: tr ? 'Cilt Sıcaklık Sapması' : 'Skin Temp ΔT',
      valueLabel: d.tempDevC != null ? `${d.tempDevC >= 0 ? '+' : ''}${d.tempDevC}°C` : (tr ? 'Veri yok' : 'Missing'),
      pct: d.tempDevC != null ? Math.max(10, Math.min(100, 88 - Math.abs(d.tempDevC) * 45)) : 0,
      status: d.tempDevC == null ? 'muted' : Math.abs(d.tempDevC) < 0.35 ? 'optimal' : d.tempDevC < 0.6 ? 'fair' : 'watch'
    }
  ];

  const handleSaveNote = () => {
    onUpdateJournalMeta(d.date, { note: noteDraft });
    setShowNoteSaved(true);
    if (noteSavedTimerRef.current) clearTimeout(noteSavedTimerRef.current);
    noteSavedTimerRef.current = setTimeout(() => setShowNoteSaved(false), 1600);
  };

  const clipInset = (frac) => `inset(0 ${((1 - Math.max(0, Math.min(1, frac))) * 100).toFixed(2)}% 0 0 round 999px)`;
  const targetLeftPct = (Math.max(0, Math.min(21, strainTarget.low)) / 21) * 100;
  const targetWidthPct = ((Math.max(strainTarget.low, Math.min(21, strainTarget.high)) - Math.max(0, Math.min(21, strainTarget.low))) / 21) * 100;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Alerts */}
      <div>
        <AnimatedCollapse show={Boolean(d.strainAlert)}>
          <div role="alert" className="mb-3.5 rounded-2xl border border-rose-500/40 bg-[var(--vd-rose-soft)] p-4 flex items-start gap-3">
            <AlertTriangle className="text-[var(--vd-rose-text)] shrink-0 mt-0.5" size={18} />
            <div className="text-sm">
              <p className="font-semibold text-[var(--vd-rose-text)]">{tr ? 'Çoklu Sinyal Sapması' : 'Multi-Signal Deviation'}</p>
              <p className="text-xs text-[var(--vd-ink-2)] mt-0.5">
                {d.anomalyFlags.map((f) => (tr ? f.tr : f.en)).join(' · ')} — {tr ? 'Bugün dinlenme ve sıvı alımını önceliklendirebilirsin. Tıbbi tanı değildir.' : 'Consider extra rest and hydration today. Not a medical diagnosis.'}
              </p>
            </div>
          </div>
        </AnimatedCollapse>

        <AnimatedCollapse show={Boolean(profile.restMode)}>
          <div className="mb-3.5 rounded-2xl border border-sky-500/35 bg-[var(--vd-accent-soft)] px-4 py-3 flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 font-medium text-[var(--vd-accent)]">
              <ShieldAlert size={16} aria-hidden="true" />
              {tr ? 'Dinlenme Modu aktif — Efor hedefleri toparlanmaya göre yumuşatıldı.' : 'Rest Mode active — Strain targets softened for recovery.'}
            </span>
            <button type="button" onClick={onToggleRestMode} className="vd-btn text-xs min-h-[28px] py-0.5 px-2.5 shrink-0">
              {tr ? 'Kapat' : 'Off'}
            </button>
          </div>
        </AnimatedCollapse>

        {/* Flagship Hero Telemetry Card */}
        <section className="vd-card-hero p-5 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-start sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                {tr ? 'Günlük Sağlık Özeti' : 'Daily Overview'}
              </h1>
              <p className="text-xs font-medium text-[var(--vd-ink-muted)] tabular-nums mt-0.5">
                {fmtFullDate(d.date, lang)} · {d.date}
              </p>
            </div>
            <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
              <button type="button" onClick={() => setBreathOpen(true)} className="vd-btn text-xs px-2 sm:px-3 whitespace-nowrap">
                <Wind size={14} className="text-[var(--vd-green-text)] shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{tr ? 'Nefes' : 'Breathe'}</span>
                <span className="hidden sm:inline">{tr ? 'Nefes Reset' : 'Breathwork'}</span>
              </button>
              <button
                type="button"
                aria-pressed={Boolean(profile.restMode)}
                onClick={onToggleRestMode}
                className={`vd-btn text-xs px-2 sm:px-3 whitespace-nowrap ${profile.restMode ? 'border-[var(--vd-accent)] bg-[var(--vd-accent-soft)] text-[var(--vd-accent)]' : ''}`}
              >
                <ShieldAlert size={14} className="shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{tr ? 'Dinlen' : 'Rest'}</span>
                <span className="hidden sm:inline">{tr ? 'Dinlenme Modu' : 'Rest Mode'}</span>
              </button>
              <button type="button" onClick={onOpenManual} className="vd-btn-primary text-xs px-2 sm:px-3.5 whitespace-nowrap">
                <Plus size={14} className="shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{tr ? 'Ekle' : 'Log'}</span>
                <span className="hidden sm:inline">{tr ? 'Kayıt Ekle' : 'Log Entry'}</span>
              </button>
            </div>
          </div>

          {/* 3 Precision Biometric Rings */}
          <div className="grid grid-cols-3 gap-2 sm:gap-8 justify-items-center py-1">
            <button type="button" onClick={() => onNavigate('recovery')} className="vd-ring-btn">
              <RadialGauge
                value={d.recoveryScore}
                max={100}
                label={t.recovery}
                sublabel={recoveryLabel}
                sublabelColor={recoveryTextColor}
                color={recoveryColor}
                colorEnd={recoveryColorEnd}
                unit="%"
                size={114}
              />
            </button>
            <button type="button" onClick={() => onNavigate('sleep')} className="vd-ring-btn">
              <RadialGauge
                value={d.sleepScore}
                max={100}
                label={t.sleepScore}
                sublabel={d.sleepMin != null ? `${(d.sleepMin / 60).toFixed(1)} ${tr ? 'sa' : 'h'}` : t.insufficient}
                color="#3b82f6"
                colorEnd="#38bdf8"
                size={114}
              />
            </button>
            <button type="button" onClick={() => onNavigate('strain')} className="vd-ring-btn">
              <RadialGauge
                value={d.dayStrain}
                max={21}
                label={t.dayStrain}
                sublabel={`${strainTarget.low}–${strainTarget.high}`}
                targetRange={{ low: strainTarget.low, high: strainTarget.high }}
                color="#f59e0b"
                colorEnd="#fb923c"
                size={114}
              />
            </button>
          </div>

          {/* Unified Hairline-Divided 6-Metric Vitals Strip */}
          <div className="vd-metric-strip grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { icon: HeartPulse, label: t.rhr, val: d.restingHr != null ? `${d.restingHr}` : '—', unit: 'bpm', meta: d.zRhr != null ? `${d.zRhr >= 0 ? '+' : ''}${d.zRhr} SD` : '', good: d.zRhr != null && d.zRhr <= 0.2 },
              { icon: Waves, label: t.hrv, val: d.hrvRmssdMs != null ? `${d.hrvRmssdMs}` : '—', unit: 'ms', meta: d.zHrv != null ? `${d.zHrv >= 0 ? '+' : ''}${d.zHrv} SD` : '', good: d.zHrv != null && d.zHrv >= 0.2 },
              { icon: Moon, label: tr ? 'Uyku' : 'Sleep', val: d.sleepMin != null ? `${(d.sleepMin / 60).toFixed(1)}` : '—', unit: tr ? 'sa' : 'h', meta: d.sleepEfficiencyPct != null ? fmtPct(d.sleepEfficiencyPct, lang) : '', good: d.sleepEfficiencyPct != null && d.sleepEfficiencyPct >= 85 },
              { icon: Thermometer, label: t.skinTemp, val: d.tempDevC != null ? `${d.tempDevC >= 0 ? '+' : ''}${d.tempDevC}` : '—', unit: '°C', meta: d.tempDevC != null ? (Math.abs(d.tempDevC) < 0.35 ? (tr ? 'Bazalda' : 'Baseline') : (tr ? 'Sapma' : 'Elevated')) : '', good: d.tempDevC != null && Math.abs(d.tempDevC) < 0.35 },
              { icon: Activity, label: t.spo2, val: d.spo2Pct != null ? `${d.spo2Pct}` : '—', unit: '%', meta: d.respiratoryRate != null ? `${d.respiratoryRate} rpm` : '', good: d.spo2Pct != null && d.spo2Pct >= 95 },
              { icon: Flame, label: t.steps, val: d.steps != null ? fmtNum(d.steps, lang) : '—', unit: '', meta: d.steps != null ? fmtPct(stepsPct, lang) : '', good: stepsPct >= 80 }
            ].map((m, idx) => (
              <div key={idx} className="vd-metric-cell p-3.5 min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--vd-ink-muted)]">
                  <m.icon size={13} className="text-[var(--vd-accent)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{m.label}</span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-1">
                  <span className="text-lg font-bold text-[var(--vd-ink)] tabular-nums leading-tight">{m.val}</span>
                  {m.val !== '—' && m.unit && <span className="text-[11px] text-[var(--vd-ink-muted)]">{m.unit}</span>}
                </div>
                {m.meta && (
                  <div className={`text-[11px] tabular-nums mt-0.5 font-medium ${m.good ? 'text-[var(--vd-green-text)]' : 'text-[var(--vd-ink-muted)]'}`}>
                    {m.meta}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Coaching Row: Strain Target + Sleep Planner + Daily Goals */}
      <div className="grid gap-4 md:grid-cols-3">
        <section className="vd-card p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'Günlük Efor Hedefi' : 'Optimal Strain Target'}</span>
              <Flame size={16} style={{ color: resolveSemanticTextColor(strainTarget.color) }} aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums tracking-tight" style={{ color: resolveSemanticTextColor(strainTarget.color) }}>
              {strainTarget.low.toFixed(1)} – {strainTarget.high.toFixed(1)}
            </div>
            <p className="mt-1 text-xs text-[var(--vd-ink-2)]">{tr ? strainTarget.labelTr : strainTarget.labelEn}</p>
          </div>
          <div className="space-y-1.5">
            <div className="relative h-2.5 rounded-full bg-[var(--vd-surface-2)] overflow-hidden">
              <div
                className="vd-strain-target-zone z-20"
                style={{ left: `${targetLeftPct.toFixed(1)}%`, width: `${targetWidthPct.toFixed(1)}%` }}
                aria-hidden="true"
              />
              <div className="vd-bar-fill-clip rounded-full relative z-10" style={{ clipPath: clipInset((d.dayStrain || 0) / 21), backgroundColor: strainTarget.color }} />
            </div>
            <p className="text-xs text-[var(--vd-ink-muted)] tabular-nums">
              {tr ? 'Şu an:' : 'Current:'} {d.dayStrain ?? '—'} / 21 · TRIMP {d.workoutTrimp}
            </p>
          </div>
        </section>

        <section className="vd-card p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'Uyku Planlayıcı' : 'Sleep Planner'}</span>
              <BedDouble size={16} className="text-[var(--vd-sleep-text)]" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-[var(--vd-sleep-text)]">
              {sleepPlanner.performBedtime}
            </div>
            <p className="mt-1 text-xs text-[var(--vd-ink-2)]">
              {tr ? 'Önerilen yatış' : 'Target bedtime'} · {(sleepPlanner.performMin / 60).toFixed(1)} {tr ? 'sa' : 'h'} ({tr ? 'Uyanış' : 'Wake'} {sleepPlanner.targetWakeTime})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
            <span className="vd-pill vd-ok">{tr ? 'Tam' : 'Peak'} {sleepPlanner.peakBedtime}</span>
            <span className="vd-pill vd-muted">Min {sleepPlanner.minBedtime}</span>
            {sleepPlanner.debtAdd > 0 && <span className="vd-pill vd-warn">+{fmtMin(sleepPlanner.debtAdd, lang)} {tr ? 'borç' : 'debt'}</span>}
          </div>
        </section>

        <section className="vd-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'Günlük Hedefler' : 'Daily Goals'}</span>
            <Droplets size={16} className="text-[var(--vd-teal)]" aria-hidden="true" />
          </div>
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="flex justify-between mb-1"><span className="text-[var(--vd-ink-2)]">{tr ? 'Haftalık Aktif Dk' : 'Weekly Active Min'}</span><strong className="tabular-nums">{azm.weeklyAzm}/{azm.goal}</strong></div>
              <div className="h-2 rounded-full bg-[var(--vd-surface-2)] overflow-hidden"><div className="vd-bar-fill-clip rounded-full bg-[var(--vd-strain)]" style={{ clipPath: clipInset(azm.pct / 100) }} /></div>
            </div>
            <div>
              <div className="flex justify-between mb-1"><span className="text-[var(--vd-ink-2)]">{tr ? 'Adım' : 'Steps'}</span><strong className="tabular-nums">{fmtNum(d.steps || 0, lang)}/{fmtNum(profile.stepsGoal || 8500, lang)}</strong></div>
              <div className="h-2 rounded-full bg-[var(--vd-surface-2)] overflow-hidden"><div className="vd-bar-fill-clip rounded-full bg-[var(--vd-green)]" style={{ clipPath: clipInset(stepsPct / 100) }} /></div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1 gap-2">
                <span className="text-[var(--vd-ink-2)] tabular-nums">{tr ? 'Su:' : 'Water:'} <strong>{fmtNum(waterMl, lang)}</strong>/{fmtNum(waterGoal, lang)} mL</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => onQuickWater(d.date, -250)} disabled={waterMl <= 0} className="vd-btn min-h-[28px] min-w-[28px] px-1.5 py-0 text-xs" aria-label={tr ? '250 mL azalt' : 'Remove 250 mL'}>
                    <Minus size={12} aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => onQuickWater(d.date, 250)} className="vd-btn-primary min-h-[28px] px-2.5 py-0 text-xs tabular-nums whitespace-nowrap shrink-0">
                    +250 mL
                  </button>
                </div>
              </div>
              <div className="h-2 rounded-full bg-[var(--vd-surface-2)] overflow-hidden"><div className="vd-bar-fill-clip rounded-full bg-[var(--vd-teal)]" style={{ clipPath: clipInset(waterPct / 100) }} /></div>
            </div>
          </div>
        </section>
      </div>

      {/* Contributors + Trends */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="vd-card p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{tr ? 'Toparlanma Bileşenleri' : 'Recovery Contributors'}</h2>
            <button type="button" onClick={() => onNavigate('recovery')} className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--vd-accent)] hover:underline shrink-0">
              {tr ? 'Detay' : 'Details'} <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
          {contributors.map((c, i) => <ContributorBar key={i} {...c} />)}
        </section>

        <section className="vd-card p-5 flex flex-col justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{hasAnyHrv ? (tr ? 'HRV Eğilimi (14 Gün)' : 'HRV Trend (14 Days)') : (tr ? 'Dinlenme Nabzı (14 Gün)' : 'Resting HR (14 Days)')}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)]">{hasAnyHrv ? (tr ? 'lnRMSSD, 7 günlük ortalama ve normal bant' : 'lnRMSSD, 7-day average & normal band') : (tr ? 'Cihaz HRV aktarmadığı için nabız eğilimi gösteriliyor' : 'Showing RHR trend while HRV is unavailable')}</p>
          </div>
          <TrendLineChart lang={lang} data={hrvTrend} color="var(--vd-accent)" secondaryColor="var(--vd-green)" onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} ariaLabel={tr ? '14 günlük otonom eğilim' : '14 day trend'} />
        </section>

        <section className="vd-card p-5 flex flex-col justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{tr ? '14 Gece Uyku (saat)' : '14 Nights Sleep (h)'}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)] tabular-nums">
              {sleepDebt ? `${tr ? 'Uyku borcu:' : 'Debt:'} ${(sleepDebt.debtMinutes / 60).toFixed(1)} ${tr ? 'sa' : 'h'}` : '—'}
              {sri ? ` · ${tr ? 'Düzenlilik:' : 'Regularity:'} ${sri.sri}` : ''}
            </p>
          </div>
          <MiniBarChart
            lang={lang}
            items={sleepBars}
            maxVal={10}
            unit={tr ? ' sa' : 'h'}
            targetLine={7}
            height={172}
            onSelectItem={(it) => onSelectDate(it.label)}
            emptyLabel={tr ? 'Yeterli ölçüm yok' : 'No sleep data yet'}
            noDataLabel={tr ? 'veri yok' : 'no data'}
          />
        </section>
      </div>

      {/* Circadian Rhythm */}
      <CircadianRibbon lang={lang} sleepPlanner={sleepPlanner} chronotype={chronotype} />

      {/* Daily Briefing + Quick Journal */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="vd-card p-5 lg:col-span-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={17} className="text-[var(--vd-accent)]" aria-hidden="true" />
              <h2 className="text-base font-semibold">{tr ? 'Günlük Değerlendirme' : 'Daily Assessment'}</h2>
            </div>
            <button type="button" onClick={() => onNavigate('insights')} className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--vd-accent)] hover:underline shrink-0">
              {tr ? 'Koça Sor' : 'Ask Coach'} <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
          <SafeMarkdown text={briefing} />
          <p className="pt-2.5 border-t border-[var(--vd-border-faint)] text-[11px] text-[var(--vd-ink-muted)]">{t.notDiagnosis}</p>
        </section>

        <section className="vd-card p-5 lg:col-span-2 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">{tr ? 'Günlük Kayıt' : 'Daily Journal'}</h2>
            <span className="text-xs text-[var(--vd-ink-muted)] tabular-nums">{d.date}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[var(--vd-ink-muted)] mr-1">{tr ? 'Sabah his:' : 'Feeling:'}</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={d.morningFeeling === n}
                onClick={() => onUpdateJournalMeta(d.date, { morningFeeling: n })}
                className={`vd-chip h-8 w-8 rounded-lg border text-xs font-semibold tabular-nums ${
                  d.morningFeeling === n
                    ? 'border-[var(--vd-accent)] bg-[var(--vd-accent)] text-[var(--vd-accent-ink)]'
                    : 'border-[var(--vd-border)] bg-[var(--vd-surface-2)] text-[var(--vd-ink-2)] hover:bg-[var(--vd-surface-hover)]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {JOURNAL_TAGS.map((tag) => {
              const active = d.journalTags?.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={Boolean(active)}
                  onClick={() => onToggleJournalTag(d.date, tag.id)}
                  className={`vd-chip rounded-full border px-2.5 py-1 text-xs font-medium ${
                    active
                      ? 'border-[var(--vd-accent)] bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] font-semibold'
                      : 'border-[var(--vd-border)] bg-[var(--vd-surface-2)] text-[var(--vd-ink-2)] hover:bg-[var(--vd-surface-hover)]'
                  }`}
                >
                  {tr ? tag.tr : tag.en}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              autoComplete="off"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder={tr ? 'Kısa bir not ekle…' : 'Add a quick note…'}
              aria-label={tr ? 'Günlük not' : 'Daily note'}
              className="vd-input flex-1 text-xs"
            />
            <button type="button" onClick={handleSaveNote} className="vd-btn text-xs shrink-0 min-w-[68px]" aria-label={showNoteSaved ? (tr ? 'Kaydedildi' : 'Saved') : (tr ? 'Kaydet' : 'Save')}>
              <span key={showNoteSaved ? 'saved' : 'save'} className="vd-icon-swap inline-flex items-center justify-center">
                {showNoteSaved ? <Check size={15} className="text-[var(--vd-green-text)]" aria-hidden="true" /> : (tr ? 'Kaydet' : 'Save')}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Native Breathwork Dialog */}
      <dialog
        ref={breathDialogRef}
        closedby="any"
        aria-label={tr ? 'Nefes Egzersizi' : 'Breathwork'}
        className="vd-dialog rounded-2xl p-0 bg-transparent border-0 w-[min(94vw,560px)]"
      >
        <BreathingTimer lang={lang} active={breathOpen} isDialog onClose={requestCloseBreath} />
      </dialog>
    </div>
  );
}
