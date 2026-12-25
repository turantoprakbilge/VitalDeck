import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowRight, HeartPulse, Moon, Flame, Activity, Sparkles,
  Droplets, BedDouble, ShieldAlert, Wind, X, Plus, Minus, Thermometer, Waves
} from 'lucide-react';
import { RadialGauge, TrendLineChart, MiniBarChart, ContributorBar } from './Charts.jsx';
import { CircadianRibbon } from './CircadianRibbon.jsx';
import { BreathingTimer } from './BreathingTimer.jsx';
import { SafeMarkdown } from './SafeMarkdown.jsx';
import { JOURNAL_TAGS } from '../lib/schema.js';

export function TodayView({
  t, lang, selectedDay, recent14, sleepDebt, sri, sleepPlanner, strainTarget,
  azm, briefing, hasData, profile, chronotype,
  onNavigate, onSelectDate, onToggleJournalTag, onUpdateJournalMeta, onQuickWater,
  onToggleRestMode, onOpenManual, onEnableDemo
}) {
  const tr = lang === 'tr';
  const [noteDraft, setNoteDraft] = useState(selectedDay?.note || '');
  const [showNoteSaved, setShowNoteSaved] = useState(false);
  const [breathOpen, setBreathOpen] = useState(false);
  const breathDialogRef = useRef(null);

  useEffect(() => { setNoteDraft(selectedDay?.note || ''); }, [selectedDay?.date, selectedDay?.note]);

  useEffect(() => {
    const dlg = breathDialogRef.current;
    if (!dlg) return;
    if (breathOpen && !dlg.open) dlg.showModal();
    if (!breathOpen && dlg.open) dlg.close();
  }, [breathOpen]);

  if (!hasData || !selectedDay) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <section className="vd-card-hero p-7 sm:p-10 text-center space-y-4">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-[var(--vd-accent-soft)] flex items-center justify-center">
            <HeartPulse size={28} className="text-[var(--vd-accent)]" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{t.noDataTitle}</h1>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-[var(--vd-ink-2)]">{t.noDataBody}</p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => onNavigate('connect')} className="vd-btn-primary px-5 py-2.5 text-sm">
              {t.goConnect} <ArrowRight size={16} />
            </button>
            <button type="button" onClick={onEnableDemo} className="vd-btn px-5 py-2.5 text-sm">
              {t.demoEnable}
            </button>
          </div>
        </section>
      </div>
    );
  }

  const d = selectedDay;
  const recoveryColor =
    d.recoveryZone === 'green' ? 'var(--vd-green)'
      : d.recoveryZone === 'yellow' ? 'var(--vd-amber)'
        : d.recoveryZone === 'red' ? 'var(--vd-rose)' : 'var(--vd-ink-muted)';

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
    setTimeout(() => setShowNoteSaved(false), 1600);
  };

  return (
    <div className="space-y-5">
      {/* Alerts */}
      {d.strainAlert && (
        <div role="alert" className="rounded-2xl border border-rose-500/40 bg-[var(--vd-rose-soft)] p-4 flex items-start gap-3">
          <AlertTriangle className="text-[var(--vd-rose-text)] shrink-0 mt-0.5" size={18} />
          <div className="text-sm">
            <p className="font-semibold text-[var(--vd-rose-text)]">{tr ? 'Çoklu Sinyal Sapması' : 'Multi-Signal Deviation'}</p>
            <p className="text-xs text-[var(--vd-ink-2)] mt-0.5">
              {d.anomalyFlags.map((f) => (tr ? f.tr : f.en)).join(' · ')} — {tr ? 'Bugün dinlenme ve sıvı alımını önceliklendirebilirsin. Tıbbi tanı değildir.' : 'Consider extra rest and hydration today. Not a medical diagnosis.'}
            </p>
          </div>
        </div>
      )}

      {profile.restMode && (
        <div className="rounded-2xl border border-sky-500/35 bg-[var(--vd-accent-soft)] px-4 py-3 flex items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2 font-medium text-[var(--vd-accent)]">
            <ShieldAlert size={16} />
            {tr ? 'Dinlenme Modu aktif — Efor hedefleri toparlanmaya göre yumuşatıldı.' : 'Rest Mode active — Strain targets softened for recovery.'}
          </span>
          <button type="button" onClick={onToggleRestMode} className="vd-btn text-xs min-h-[28px] py-0.5 px-2.5">
            {tr ? 'Kapat' : 'Off'}
          </button>
        </div>
      )}

      {/* Hero Summary Card */}
      <section className="vd-card-hero p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--vd-ink-muted)] tabular-nums">{d.date}</p>
            <h1 className="text-2xl font-bold tracking-tight mt-0.5">
              {tr ? 'Günlük Sağlık Özeti' : 'Daily Overview'}
            </h1>
          </div>
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
            <button type="button" onClick={() => setBreathOpen(true)} className="vd-btn text-xs px-2 sm:px-3 whitespace-nowrap">
              <Wind size={14} className="text-[var(--vd-green-text)] shrink-0" />
              <span className="sm:hidden">{tr ? 'Nefes' : 'Breathe'}</span>
              <span className="hidden sm:inline">{tr ? 'Nefes Reset' : 'Breathwork'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleRestMode}
              className={`vd-btn text-xs px-2 sm:px-3 whitespace-nowrap ${profile.restMode ? 'border-[var(--vd-accent)] bg-[var(--vd-accent-soft)] text-[var(--vd-accent)]' : ''}`}
            >
              <ShieldAlert size={14} className="shrink-0" />
              <span className="sm:hidden">{tr ? 'Dinlen' : 'Rest'}</span>
              <span className="hidden sm:inline">{tr ? 'Dinlenme Modu' : 'Rest Mode'}</span>
            </button>
            <button type="button" onClick={onOpenManual} className="vd-btn-primary text-xs px-2 sm:px-3.5 whitespace-nowrap">
              <Plus size={14} className="shrink-0" />
              <span className="sm:hidden">{tr ? 'Ekle' : 'Log'}</span>
              <span className="hidden sm:inline">{tr ? 'Kayıt Ekle' : 'Log'}</span>
            </button>
          </div>
        </div>

        {/* 3 Hero Rings */}
        <div className="grid grid-cols-3 gap-2 sm:gap-8 justify-items-center py-1">
          <button type="button" onClick={() => onNavigate('recovery')} className="hover:opacity-90 transition-opacity rounded-2xl p-1">
            <RadialGauge value={d.recoveryScore} max={100} label={t.recovery} sublabel={recoveryLabel} color={recoveryColor} unit="%" size={108} />
          </button>
          <button type="button" onClick={() => onNavigate('sleep')} className="hover:opacity-90 transition-opacity rounded-2xl p-1">
            <RadialGauge value={d.sleepScore} max={100} label={t.sleepScore} sublabel={d.sleepMin != null ? `${(d.sleepMin / 60).toFixed(1)} ${tr ? 'sa' : 'h'}` : t.insufficient} color="var(--vd-sleep)" size={108} />
          </button>
          <button type="button" onClick={() => onNavigate('strain')} className="hover:opacity-90 transition-opacity rounded-2xl p-1">
            <RadialGauge value={d.dayStrain} max={21} label={t.dayStrain} sublabel={`${strainTarget.low}–${strainTarget.high}`} color="var(--vd-strain)" size={108} />
          </button>
        </div>

        {/* Clean 6-Metric Vitals Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { icon: HeartPulse, label: t.rhr, val: d.restingHr != null ? `${d.restingHr}` : '—', unit: 'bpm', meta: d.zRhr != null ? `${d.zRhr >= 0 ? '+' : ''}${d.zRhr} SD` : '' },
            { icon: Waves, label: t.hrv, val: d.hrvRmssdMs != null ? `${d.hrvRmssdMs}` : '—', unit: 'ms', meta: d.zHrv != null ? `${d.zHrv >= 0 ? '+' : ''}${d.zHrv} SD` : '' },
            { icon: Moon, label: tr ? 'Uyku' : 'Sleep', val: d.sleepMin != null ? `${(d.sleepMin / 60).toFixed(1)}` : '—', unit: tr ? 'sa' : 'h', meta: d.sleepEfficiencyPct != null ? `%${d.sleepEfficiencyPct}` : '' },
            { icon: Thermometer, label: t.skinTemp, val: d.tempDevC != null ? `${d.tempDevC >= 0 ? '+' : ''}${d.tempDevC}` : '—', unit: '°C', meta: '' },
            { icon: Activity, label: t.spo2, val: d.spo2Pct != null ? `${d.spo2Pct}` : '—', unit: '%', meta: d.respiratoryRate != null ? `${d.respiratoryRate} rpm` : '' },
            { icon: Flame, label: t.steps, val: d.steps != null ? d.steps.toLocaleString('tr-TR') : '—', unit: '', meta: d.steps != null ? `%${stepsPct}` : '' }
          ].map((m, idx) => (
            <div key={idx} className="vd-well p-3 min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--vd-ink-muted)]">
                <m.icon size={13} className="text-[var(--vd-accent)] shrink-0" />
                <span className="truncate">{m.label}</span>
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-lg font-bold text-[var(--vd-ink)] tabular-nums leading-tight">{m.val}</span>
                {m.val !== '—' && m.unit && <span className="text-[11px] text-[var(--vd-ink-muted)]">{m.unit}</span>}
              </div>
              {m.meta && <div className="text-[11px] text-[var(--vd-ink-muted)] tabular-nums mt-0.5">{m.meta}</div>}
            </div>
          ))}
        </div>
      </section>

      {/* Coaching Row: Strain Target + Sleep Planner + Daily Goals */}
      <div className="grid gap-4 md:grid-cols-3">
        <section className="vd-card p-5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'Günlük Efor Hedefi' : 'Optimal Strain Target'}</span>
              <Flame size={16} style={{ color: strainTarget.color }} />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums" style={{ color: strainTarget.color }}>
              {strainTarget.low.toFixed(1)} – {strainTarget.high.toFixed(1)}
            </div>
            <p className="mt-1 text-xs text-[var(--vd-ink-2)]">{tr ? strainTarget.labelTr : strainTarget.labelEn}</p>
          </div>
          <div>
            <div className="h-2 rounded-full bg-[var(--vd-surface-2)] overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, ((d.dayStrain || 0) / 21) * 100)}%`, backgroundColor: strainTarget.color }} />
            </div>
            <p className="mt-1.5 text-xs text-[var(--vd-ink-muted)] tabular-nums">
              {tr ? 'Şu an:' : 'Current:'} {d.dayStrain ?? '—'} / 21 · {tr ? 'Antrenman TRIMP' : 'Workout TRIMP'} {d.workoutTrimp}
            </p>
          </div>
        </section>

        <section className="vd-card p-5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'Uyku Planlayıcı' : 'Sleep Planner'}</span>
              <BedDouble size={16} className="text-[var(--vd-sleep)]" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular-nums text-[var(--vd-sleep)]">
              {sleepPlanner.performBedtime}
            </div>
            <p className="mt-1 text-xs text-[var(--vd-ink-2)]">
              {tr ? 'Önerilen yatış' : 'Target bedtime'} · {(sleepPlanner.performMin / 60).toFixed(1)} {tr ? 'sa' : 'h'} ({tr ? 'Uyanış' : 'Wake'} {sleepPlanner.targetWakeTime})
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
            <span className="vd-pill vd-ok">{tr ? 'Tam' : 'Peak'} {sleepPlanner.peakBedtime}</span>
            <span className="vd-pill vd-muted">Min {sleepPlanner.minBedtime}</span>
            {sleepPlanner.debtAdd > 0 && <span className="vd-pill vd-warn">+{sleepPlanner.debtAdd} dk {tr ? 'borç' : 'debt'}</span>}
          </div>
        </section>

        <section className="vd-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'Günlük Hedefler' : 'Daily Goals'}</span>
            <Droplets size={16} className="text-[var(--vd-teal)]" />
          </div>
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="flex justify-between mb-1"><span className="text-[var(--vd-ink-2)]">{tr ? 'Haftalık Aktif Dk' : 'Weekly Active Min'}</span><strong className="tabular-nums">{azm.weeklyAzm}/{azm.goal}</strong></div>
              <div className="h-2 rounded-full bg-[var(--vd-surface-2)] overflow-hidden"><div className="h-full rounded-full bg-[var(--vd-strain)]" style={{ width: `${azm.pct}%` }} /></div>
            </div>
            <div>
              <div className="flex justify-between mb-1"><span className="text-[var(--vd-ink-2)]">{tr ? 'Adım' : 'Steps'}</span><strong className="tabular-nums">{(d.steps || 0).toLocaleString('tr-TR')}/{(profile.stepsGoal || 8500).toLocaleString('tr-TR')}</strong></div>
              <div className="h-2 rounded-full bg-[var(--vd-surface-2)] overflow-hidden"><div className="h-full rounded-full bg-[var(--vd-green)]" style={{ width: `${stepsPct}%` }} /></div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1 gap-2">
                <span className="text-[var(--vd-ink-2)] tabular-nums">{tr ? 'Su:' : 'Water:'} <strong>{waterMl}</strong>/{waterGoal} mL</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => onQuickWater(d.date, -250)} disabled={waterMl <= 0} className="vd-btn min-h-[26px] px-2 py-0 text-xs" aria-label={tr ? '250 mL azalt' : 'Remove 250 mL'}>
                    <Minus size={12} />
                  </button>
                  <button type="button" onClick={() => onQuickWater(d.date, 250)} className="vd-btn-primary min-h-[26px] px-2 py-0 text-xs">
                    +250 mL
                  </button>
                </div>
              </div>
              <div className="h-2 rounded-full bg-[var(--vd-surface-2)] overflow-hidden"><div className="h-full rounded-full bg-[var(--vd-teal)] transition-all" style={{ width: `${waterPct}%` }} /></div>
            </div>
          </div>
        </section>
      </div>

      {/* Contributors + Trends */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="vd-card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">{tr ? 'Toparlanma Bileşenleri' : 'Recovery Contributors'}</h2>
            <button type="button" onClick={() => onNavigate('recovery')} className="text-xs font-medium text-[var(--vd-accent)] hover:underline">{tr ? 'Detay →' : 'Details →'}</button>
          </div>
          {contributors.map((c, i) => <ContributorBar key={i} {...c} />)}
        </section>

        <section className="vd-card p-5 flex flex-col justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{hasAnyHrv ? (tr ? 'HRV Eğilimi (14 Gün)' : 'HRV Trend (14 Days)') : (tr ? 'Dinlenme Nabzı (14 Gün)' : 'Resting HR (14 Days)')}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)]">{hasAnyHrv ? (tr ? 'lnRMSSD, 7 günlük ortalama ve normal bant' : 'lnRMSSD, 7-day average & normal band') : (tr ? 'Cihaz HRV aktarmadığı için nabız eğilimi gösteriliyor' : 'Showing RHR trend while HRV is unavailable')}</p>
          </div>
          <TrendLineChart data={hrvTrend} color="var(--vd-accent)" secondaryColor="var(--vd-green)" onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} ariaLabel={tr ? '14 günlük otonom eğilim' : '14 day trend'} />
        </section>

        <section className="vd-card p-5 flex flex-col justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{tr ? '14 Gece Uyku (saat)' : '14 Nights Sleep (h)'}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)] tabular-nums">
              {sleepDebt ? `${tr ? 'Uyku borcu:' : 'Debt:'} ${(sleepDebt.debtMinutes / 60).toFixed(1)} ${tr ? 'sa' : 'h'}` : '—'}
              {sri ? ` · ${tr ? 'Düzenlilik:' : 'Regularity:'} ${sri.sri}` : ''}
            </p>
          </div>
          <MiniBarChart items={sleepBars} maxVal={10} unit="h" targetLine={7} height={164} onSelectItem={(it) => onSelectDate(it.label)} />
        </section>
      </div>

      {/* Circadian Rhythm */}
      <CircadianRibbon lang={lang} sleepPlanner={sleepPlanner} chronotype={chronotype} />

      {/* Daily Briefing + Quick Journal */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="vd-card p-5 lg:col-span-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={17} className="text-[var(--vd-accent)]" />
              <h2 className="text-base font-semibold">{tr ? 'Günlük Değerlendirme' : 'Daily Assessment'}</h2>
            </div>
            <button type="button" onClick={() => onNavigate('insights')} className="text-xs font-medium text-[var(--vd-accent)] hover:underline">{tr ? 'Koça Sor →' : 'Ask Coach →'}</button>
          </div>
          <SafeMarkdown text={briefing} />
          <p className="pt-2 border-t border-[var(--vd-border-faint)] text-[11px] text-[var(--vd-ink-muted)]">{t.notDiagnosis}</p>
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
                onClick={() => onUpdateJournalMeta(d.date, { morningFeeling: n })}
                className={`h-8 w-8 rounded-lg border text-xs font-semibold transition-colors ${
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
                  onClick={() => onToggleJournalTag(d.date, tag.id)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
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
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder={tr ? 'Kısa bir not ekle...' : 'Add a quick note...'}
              aria-label={tr ? 'Günlük not' : 'Daily note'}
              className="vd-input flex-1 text-xs"
            />
            <button type="button" onClick={handleSaveNote} className="vd-btn text-xs shrink-0">
              {showNoteSaved ? '✓' : (tr ? 'Kaydet' : 'Save')}
            </button>
          </div>
        </section>
      </div>

      {/* Native Breathwork Dialog (stops animation timer on close!) */}
      <dialog
        ref={breathDialogRef}
        closedby="any"
        aria-label={tr ? 'Nefes Egzersizi' : 'Breathwork'}
        onClose={() => setBreathOpen(false)}
        onClick={(e) => { if (!('closedBy' in HTMLDialogElement.prototype) && e.target === breathDialogRef.current) setBreathOpen(false); }}
        className="vd-dialog rounded-2xl p-0 bg-transparent border-0 w-[min(94vw,560px)]"
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => setBreathOpen(false)}
            aria-label={tr ? 'Kapat' : 'Close'}
            className="vd-btn-icon absolute top-4 right-4 z-10"
          >
            <X size={16} />
          </button>
          <BreathingTimer lang={lang} active={breathOpen} />
        </div>
      </dialog>
    </div>
  );
}
