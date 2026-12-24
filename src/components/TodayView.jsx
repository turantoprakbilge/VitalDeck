import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowRight, HeartPulse, Moon, Flame, Activity, Sparkles,
  Droplets, Award, BedDouble, TrendingUp, TrendingDown, ShieldAlert, Wind, X
} from 'lucide-react';
import { RadialGauge, TrendLineChart, MiniBarChart, ContributorBar } from './Charts.jsx';
import { CircadianRibbon } from './CircadianRibbon.jsx';
import { BreathingTimer } from './BreathingTimer.jsx';
import { SafeMarkdown } from './SafeMarkdown.jsx';
import { JOURNAL_TAGS } from '../lib/schema.js';

export function TodayView({
  t, lang, selectedDay, recent14, sleepDebt, sri, sleepPlanner, strainTarget,
  azm, period7, streaksRecords, briefing, hasData, profile, chronotype,
  onNavigate, onSelectDate, onToggleJournalTag, onUpdateJournalMeta, onQuickWater, onEnableDemo
}) {
  const tr = lang === 'tr';
  const [noteDraft, setNoteDraft] = useState(selectedDay?.note || '');
  const [showNoteSaved, setShowNoteSaved] = useState(false);
  const [waterPop, setWaterPop] = useState(false);
  const breathDialogRef = useRef(null);

  useEffect(() => {
    setNoteDraft(selectedDay?.note || '');
  }, [selectedDay?.date, selectedDay?.note]);

  if (!hasData || !selectedDay) {
    return (
      <div className="mx-auto max-w-3xl space-y-5 py-6">
        <section className="hw-deck p-6 sm:p-8">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff5722] font-semibold">
            <span className="h-2 w-2 rounded-full bg-[#10b981] led-live" />
            {tr ? 'VITALDECK // TELEMETRİ HAZIR' : 'VITALDECK // TELEMETRY READY'}
          </div>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#f4f1ea]">
            {t.noDataTitle}
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#cfcac0]">{t.noDataBody}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => onNavigate('connect')} className="keycap-orange px-4 py-2.5 text-sm font-semibold">
              {t.goConnect} <ArrowRight size={16} />
            </button>
            <button type="button" onClick={onEnableDemo} className="hw-key px-4 py-2.5 text-sm font-medium">
              {t.demoEnable}
            </button>
          </div>
        </section>
      </div>
    );
  }

  const d = selectedDay;
  const recoveryColor =
    d.recoveryZone === 'green' ? '#10b981'
      : d.recoveryZone === 'yellow' ? '#f59e0b'
        : d.recoveryZone === 'red' ? '#e11d48' : '#6b7280';

  const recoveryLabel =
    d.recoveryZone === 'green' ? (tr ? 'YÜKSEK' : 'PRIME')
      : d.recoveryZone === 'yellow' ? (tr ? 'DENGELİ' : 'STEADY')
        : d.recoveryZone === 'red' ? (tr ? 'DİNLEN' : 'RECOVER') : t.insufficient;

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
    color: x.sleepMin >= 420 ? '#3b82f6' : '#f59e0b',
    selected: x.date === d.date
  }));

  const stepsPct = d.steps != null ? Math.min(100, Math.round((d.steps / (profile.stepsGoal || 8500)) * 100)) : 0;
  const waterMl = d.hydrationMl || 0;
  const waterPct = Math.min(100, Math.round((waterMl / (profile.hydrationGoalMl || 2500)) * 100));

  // Oura-style Contributors
  const contributors = [
    {
      label: tr ? 'İstirahat KAH (Bazala Göre)' : 'Resting HR vs Baseline',
      valueLabel: d.restingHr != null ? `${d.restingHr} bpm${d.zRhr != null ? ` (${d.zRhr >= 0 ? '+' : ''}${d.zRhr} SD)` : ''}` : '—',
      pct: d.zRhr != null ? Math.max(8, Math.min(100, 72 - d.zRhr * 22)) : (d.restingHr ? 75 : 0),
      status: d.zRhr == null ? 'muted' : d.zRhr <= 0.3 ? 'optimal' : d.zRhr <= 1.0 ? 'fair' : 'watch'
    },
    {
      label: tr ? 'HRV (lnRMSSD)' : 'HRV (lnRMSSD)',
      valueLabel: d.hrvRmssdMs != null ? `${d.hrvRmssdMs} ms` : (tr ? 'OHealth aktarmadı' : 'Not exported'),
      pct: d.zHrv != null ? Math.max(8, Math.min(100, 65 + d.zHrv * 22)) : 0,
      status: d.zHrv == null ? 'muted' : d.zHrv >= -0.3 ? 'optimal' : d.zHrv >= -1.0 ? 'fair' : 'watch',
      sub: d.hrvRmssdMs == null ? (tr ? 'Skor ağırlığı diğer gerçek sensörlere paylaştırıldı.' : 'Weight redistributed to active sensors.') : ''
    },
    {
      label: tr ? 'Uyku Süresi & Kalite' : 'Sleep Duration & Quality',
      valueLabel: d.sleepMin != null ? `${(d.sleepMin / 60).toFixed(1)} ${tr ? 'sa' : 'h'}${d.sleepScore != null ? ` · ${d.sleepScore}` : ''}` : '—',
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
      label: tr ? 'Cilt Sıcaklık Sapması (ΔT)' : 'Skin Temp Deviation (ΔT)',
      valueLabel: d.tempDevC != null ? `${d.tempDevC >= 0 ? '+' : ''}${d.tempDevC}°C` : (tr ? 'Aktarılmadı' : 'Not exported'),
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
    <div className="space-y-4">
      {d.strainAlert && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3.5 flex items-start gap-2.5">
          <AlertTriangle className="text-rose-500 shrink-0 mt-0.5" size={18} />
          <div className="text-xs sm:text-sm">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              {tr ? 'Çoklu Sinyal Sapma Uyarısı' : 'Multi-Signal Deviation Notice'}
            </p>
            <p className="mt-0.5 text-[var(--vd-ink-secondary)]">
              {d.anomalyFlags.map((f) => (tr ? f.tr : f.en)).join(' · ')} — {tr ? 'Dinlenme ve sıvıyı önceliklendir (klinik tanı değildir).' : 'Prioritize rest & hydration (not a diagnosis).'}
            </p>
          </div>
        </div>
      )}

      {profile.restMode && (
        <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 flex items-center gap-2 font-mono text-xs text-sky-700 dark:text-sky-300">
          <ShieldAlert size={15} />
          {tr ? 'DİNLENME MODU AKTİF — Efor hedefleri toparlanmaya göre yumuşatıldı.' : 'REST MODE ACTIVE — Strain targets softened for recovery.'}
        </div>
      )}

      {/* Hero Recessed Matte-Carbon Watch-Dial Console */}
      <section className="hw-deck p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2a2825]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#ff5722] font-semibold flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#10b981] led-live" />
              {tr ? 'CANLI FİZYOLOJİK KONSOL' : 'LIVE PHYSIOLOGY DECK'} · {d.date}
            </p>
            <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-semibold text-[#f4f1ea]">
              {tr ? 'Hazırlık, Uyku & Efor Özeti' : 'Readiness, Sleep & Strain'}
            </h2>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => breathDialogRef.current?.showModal()}
              className="hw-key px-2.5 py-1 text-[10px] font-mono font-bold inline-flex items-center gap-1.5"
              title={tr ? 'Hızlı Vagal Reset nefes egzersizi aç' : 'Quick Vagal Reset breathing session'}
            >
              <Wind size={12} className="text-[#10b981]" />
              {tr ? 'Nefes Reset' : 'Vagal Reset'}
            </button>
            <span className="font-mono text-[10px] rounded bg-[#1d1c1a] border border-[#2e2c28] px-2.5 py-1 text-[#b7b2a8] max-w-full truncate">
              {d.origins.join(', ') || '—'}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-6 justify-items-center">
          <button type="button" onClick={() => onNavigate('recovery')} className="hover:scale-[1.02] transition-transform">
            <RadialGauge value={d.recoveryScore} max={100} label={t.recovery} sublabel={recoveryLabel} color={recoveryColor} unit="%" size={104} />
          </button>
          <button type="button" onClick={() => onNavigate('sleep')} className="hover:scale-[1.02] transition-transform">
            <RadialGauge value={d.sleepScore} max={100} label={t.sleepScore} sublabel={d.sleepMin != null ? `${(d.sleepMin / 60).toFixed(1)} ${tr ? 'sa' : 'h'}` : t.insufficient} color="#60a5fa" size={104} />
          </button>
          <button type="button" onClick={() => onNavigate('strain')} className="hover:scale-[1.02] transition-transform">
            <RadialGauge value={d.dayStrain} max={21} label={t.dayStrain} sublabel={`${strainTarget.low}–${strainTarget.high}`} color="#ff5722" size={104} />
          </button>
        </div>

        <div className="mt-5 hw-well p-3 grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          {[
            { icon: HeartPulse, label: t.rhr, val: d.restingHr != null ? `${d.restingHr}` : '—', meta: d.zRhr != null ? `${d.zRhr >= 0 ? '+' : ''}${d.zRhr} SD` : 'bpm' },
            { icon: Activity, label: t.hrv, val: d.hrvRmssdMs != null ? `${d.hrvRmssdMs}` : '—', meta: d.hrvRmssdMs != null ? 'ms' : (tr ? 'yok' : 'N/A') },
            { icon: Moon, label: tr ? 'Uyku' : 'Sleep', val: d.sleepMin != null ? `${(d.sleepMin / 60).toFixed(1)}h` : '—', meta: d.sleepEfficiencyPct != null ? `%${d.sleepEfficiencyPct}` : '' },
            { icon: Flame, label: t.skinTemp, val: d.tempDevC != null ? `${d.tempDevC >= 0 ? '+' : ''}${d.tempDevC}°` : '—', meta: tr ? 'medyan' : 'ΔT' },
            { icon: Activity, label: t.spo2, val: d.spo2Pct != null ? `${d.spo2Pct}%` : '—', meta: d.respiratoryRate != null ? `${d.respiratoryRate} rpm` : '' },
            { icon: Activity, label: t.steps, val: d.steps != null ? d.steps.toLocaleString('tr-TR') : '—', meta: `${stepsPct}%` }
          ].map((m, idx) => (
            <div key={idx} className="min-w-0">
              <div className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-[#9b958a]">
                <m.icon size={10} className="text-[#ff5722] shrink-0" />
                <span className="truncate">{m.label}</span>
              </div>
              <div className="mt-0.5 font-mono text-sm sm:text-base font-bold text-[#f4f1ea] tabular-nums">{m.val}</div>
              <div className="font-mono text-[9px] text-[#8f8a80] truncate">{m.meta}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Coaching Row: WHOOP Optimal Strain + Sleep Planner + Fitbit Daily Goals */}
      <div className="grid gap-3 md:grid-cols-3">
        <section className="vd-card p-4">
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">{tr ? 'Optimal Efor Hedefi' : 'Optimal Strain Target'}</span>
            <Flame size={15} style={{ color: strainTarget.color }} />
          </div>
          <div className="font-mono text-2xl font-bold tabular-nums" style={{ color: strainTarget.color }}>
            {strainTarget.low.toFixed(1)} – {strainTarget.high.toFixed(1)}
          </div>
          <p className="mt-1 text-xs font-medium">{tr ? strainTarget.labelTr : strainTarget.labelEn}</p>
          <div className="mt-2.5 h-2 rounded-full bg-[var(--vd-surface-alt)] overflow-hidden relative">
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, ((d.dayStrain || 0) / 21) * 100)}%`, backgroundColor: strainTarget.color }} />
          </div>
          <p className="mt-1 font-mono text-[10px] text-[var(--vd-ink-muted)]">
            {tr ? 'Şu an:' : 'Current:'} {d.dayStrain ?? '—'} / 21 · TRIMP {d.totalTrimp}
          </p>
        </section>

        <section className="vd-card p-4">
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">{tr ? 'Uyku Planlayıcı (WHOOP)' : 'Sleep Planner'}</span>
            <BedDouble size={15} className="text-blue-500" />
          </div>
          <div className="font-mono text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
            {sleepPlanner.performBedtime}
          </div>
          <p className="mt-1 text-xs text-[var(--vd-ink-secondary)]">
            {tr ? 'Performans yatış saati' : 'Perform bedtime'} · {(sleepPlanner.performMin / 60).toFixed(1)} {tr ? 'sa' : 'h'} ({tr ? 'Uyanış' : 'Wake'} {sleepPlanner.targetWakeTime})
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px] text-[var(--vd-ink-muted)]">
            <span className="rounded bg-[var(--vd-surface-alt)] px-1.5 py-0.5">Peak {sleepPlanner.peakBedtime}</span>
            <span className="rounded bg-[var(--vd-surface-alt)] px-1.5 py-0.5">Min {sleepPlanner.minBedtime}</span>
            {sleepPlanner.debtAdd > 0 && <span className="text-amber-600 dark:text-amber-400">+{sleepPlanner.debtAdd}{tr ? 'dk borç' : 'm debt'}</span>}
          </div>
        </section>

        <section className="vd-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">{tr ? 'Günlük Hedefler (WHO/Fitbit)' : 'Daily Goals (WHO/Fitbit)'}</span>
            <Droplets size={15} className="text-teal-500" />
          </div>
          <div className="space-y-1.5 text-[11px] font-mono">
            <div className="flex justify-between"><span>{tr ? 'Haftalık AZM' : 'Weekly AZM'}</span><span className="font-bold">{azm.weeklyAzm}/{azm.goal} {tr ? 'dk' : 'm'} ({azm.pct}%)</span></div>
            <div className="h-1.5 rounded-full bg-[var(--vd-surface-alt)] overflow-hidden"><div className="h-full bg-orange-500" style={{ width: `${azm.pct}%` }} /></div>
            <div className="flex justify-between pt-1"><span>{tr ? 'Adım' : 'Steps'}</span><span className="font-bold">{(d.steps || 0).toLocaleString('tr-TR')}/{(profile.stepsGoal || 8500).toLocaleString('tr-TR')}</span></div>
            <div className="h-1.5 rounded-full bg-[var(--vd-surface-alt)] overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${stepsPct}%` }} /></div>
            <div className="flex items-center justify-between pt-1">
              <span>{tr ? 'Su' : 'Water'}: <strong>{waterMl}</strong>/{profile.hydrationGoalMl || 2500} mL</span>
              <button
                type="button"
                onClick={() => {
                  onQuickWater(d.date, 250);
                  setWaterPop(true);
                  setTimeout(() => setWaterPop(false), 320);
                }}
                className={`rounded bg-teal-600 text-white px-2 py-0.5 text-[10px] font-bold hover:bg-teal-700 transition-transform${waterPop ? ' scale-110' : ''}`}
              >
                +250 mL
              </button>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--vd-surface-alt)] overflow-hidden"><div className="h-full bg-teal-500 transition-all duration-300" style={{ width: `${waterPct}%` }} /></div>
          </div>
        </section>
      </div>

      {/* Interactive 24-Hour Circadian Rhythm Ribbon */}
      <CircadianRibbon lang={lang} sleepPlanner={sleepPlanner} chronotype={chronotype} />

      {/* Native Top-Layer Vagal Reset Breathwork Dialog */}
      <dialog ref={breathDialogRef} closedby="any" className="vd-dialog vd-breath-dialog rounded-xl p-0 bg-transparent border-0 max-w-lg w-[calc(100vw-24px)]">
        <div className="relative">
          <button
            type="button"
            onClick={() => breathDialogRef.current?.close()}
            aria-label={tr ? 'Kapat' : 'Close'}
            className="absolute top-3 right-3 z-10 p-1.5 rounded-md border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] text-[var(--vd-ink)] hover:border-[var(--vd-accent)]"
          >
            <X size={15} />
          </button>
          <BreathingTimer lang={lang} />
        </div>
      </dialog>

      {/* Contributors + Interactive Trends */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="vd-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">{tr ? 'Hazırlık Katkıları' : 'Readiness Contributors'}</h3>
            <button type="button" onClick={() => onNavigate('recovery')} className="font-mono text-[10px] text-[var(--vd-accent)] hover:underline">{tr ? 'Formül →' : 'Formula →'}</button>
          </div>
          {contributors.map((c, i) => <ContributorBar key={i} {...c} />)}
        </section>

        <section className="vd-card p-4">
          <div className="flex items-center justify-between mb-1.5">
            <div>
              <h3 className="font-display text-base font-semibold">{hasAnyHrv ? (tr ? 'lnRMSSD & SWC Bandı' : 'lnRMSSD & SWC Band') : (tr ? 'İstirahat KAH (14 Gün)' : 'Resting HR (14 Days)')}</h3>
              <p className="font-mono text-[10px] text-[var(--vd-ink-muted)]">{hasAnyHrv ? 'Plews et al. (2013)' : (tr ? 'OHealth HRV vermedi → RHR eğilimi' : 'No HRV from OHealth → RHR trend')}</p>
            </div>
          </div>
          <TrendLineChart data={hrvTrend} color="#ff4d1c" secondaryColor="#10b981" onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} ariaLabel="14 day autonomic trend" />
        </section>

        <section className="vd-card p-4">
          <div className="flex items-center justify-between mb-1.5">
            <div>
              <h3 className="font-display text-base font-semibold">{tr ? '14 Gece Uyku (saat)' : '14 Nights Sleep (h)'}</h3>
              <p className="font-mono text-[10px] text-[var(--vd-ink-muted)]">
                {sleepDebt ? `${tr ? 'Borç' : 'Debt'}: ${(sleepDebt.debtMinutes / 60).toFixed(1)}${tr ? 'sa' : 'h'}` : '—'}{sri ? ` · SRI: ${sri.sri}` : ''}
              </p>
            </div>
          </div>
          <MiniBarChart items={sleepBars} maxVal={10} unit="h" targetLine={7} height={155} onSelectItem={(it) => onSelectDate(it.label)} />
        </section>
      </div>

      {/* Streaks/Records + Weekly Report Deltas */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-4">
          <div className="flex items-center gap-2 mb-3">
            <Award size={16} className="text-[var(--vd-accent)]" />
            <h3 className="font-display text-base font-semibold">{tr ? 'Seriler & Kişisel Rekorlar' : 'Streaks & Personal Records'}</h3>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {[
              { label: tr ? '≥7sa Uyku' : '≥7h Sleep', val: `${streaksRecords.streaks.sleepStreak}${tr ? 'g' : 'd'}` },
              { label: tr ? 'Adım Hedefi' : 'Steps Goal', val: `${streaksRecords.streaks.stepsStreak}${tr ? 'g' : 'd'}` },
              { label: tr ? 'Günlük Kayıt' : 'Journal', val: `${streaksRecords.streaks.journalStreak}${tr ? 'g' : 'd'}` }
            ].map((s, i) => (
              <div key={i} className="rounded-lg border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] p-2.5 text-center">
                <div className="font-mono text-xl font-bold tabular-nums text-[var(--vd-accent)]">{s.val}</div>
                <div className="font-mono text-[9px] uppercase text-[var(--vd-ink-muted)]">{s.label}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
            <div className="rounded border border-[var(--vd-rule-faint)] px-2.5 py-1.5 flex justify-between"><span>{tr ? 'En İyi HRV' : 'Best HRV'}</span><strong>{streaksRecords.records.bestHrv ? `${streaksRecords.records.bestHrv.value} ms` : '—'}</strong></div>
            <div className="rounded border border-[var(--vd-rule-faint)] px-2.5 py-1.5 flex justify-between"><span>{tr ? 'En Düşük RHR' : 'Lowest RHR'}</span><strong>{streaksRecords.records.lowRhr ? `${streaksRecords.records.lowRhr.value} bpm` : '—'}</strong></div>
            <div className="rounded border border-[var(--vd-rule-faint)] px-2.5 py-1.5 flex justify-between"><span>{tr ? 'En Uzun Uyku' : 'Longest Sleep'}</span><strong>{streaksRecords.records.bestSleep ? `${streaksRecords.records.bestSleep.value} sa` : '—'}</strong></div>
            <div className="rounded border border-[var(--vd-rule-faint)] px-2.5 py-1.5 flex justify-between"><span>{tr ? 'Max TRIMP' : 'Peak TRIMP'}</span><strong>{streaksRecords.records.maxTrimp ? `${streaksRecords.records.maxTrimp.value}` : '—'}</strong></div>
          </div>
        </section>

        <section className="vd-card p-4">
          <h3 className="font-display text-base font-semibold mb-2.5">{tr ? 'Haftalık Rapor (Son 7g vs Önceki 7g)' : 'Weekly Report (7d vs Prior 7d)'}</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {period7.map((m) => {
              const good = m.delta == null || m.higherBetter == null ? null : (m.higherBetter ? m.delta > 0 : m.delta < 0);
              return (
                <div key={m.key} className="rounded-lg border border-[var(--vd-rule-faint)] bg-[var(--vd-surface-alt)] p-2">
                  <div className="font-mono text-[9px] uppercase text-[var(--vd-ink-muted)] truncate">{tr ? m.labelTr : m.labelEn}</div>
                  <div className="font-mono text-sm font-bold tabular-nums mt-0.5">{m.current != null ? `${m.current}${m.unit}` : '—'}</div>
                  {m.delta != null && (
                    <div className={`inline-flex items-center gap-0.5 font-mono text-[10px] ${good === true ? 'text-emerald-600 dark:text-emerald-400' : good === false ? 'text-rose-500' : 'text-[var(--vd-ink-muted)]'}`}>
                      {m.delta > 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Briefing + Full Interactive Journal */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="vd-card p-5 lg:col-span-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2"><Sparkles size={16} className="text-[var(--vd-accent)]" /><h3 className="font-display text-lg font-semibold">{tr ? 'Bilimsel Sabah Özeti' : 'Evidence Morning Briefing'}</h3></div>
            <button type="button" onClick={() => onNavigate('insights')} className="font-mono text-[11px] text-[var(--vd-accent)] hover:underline">{tr ? 'AI Koça Sor →' : 'Ask AI →'}</button>
          </div>
          <SafeMarkdown text={briefing} />
          <p className="mt-3 pt-2 border-t border-[var(--vd-rule-faint)] font-mono text-[10px] text-[var(--vd-ink-muted)]">{t.notDiagnosis}</p>
        </section>

        <section className="vd-card p-5 lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold">{tr ? 'Günlük Davranış & His' : 'Daily Journal & Feeling'}</h3>
            <span className="font-mono text-[10px] text-[var(--vd-ink-muted)]">{d.date}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] text-[var(--vd-ink-muted)] mr-1">{tr ? 'Sabah:' : 'Mood:'}</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onUpdateJournalMeta(d.date, { morningFeeling: n })}
                className={`h-7 w-7 rounded border font-mono text-xs font-bold ${
                  d.morningFeeling === n ? 'border-[var(--vd-accent)] bg-[var(--vd-accent)] text-[#faf7f0]' : 'border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)]'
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
                  className={`rounded border px-2 py-1 font-mono text-[10px] transition-colors ${
                    active ? 'border-[var(--vd-accent)] bg-[var(--vd-accent)] text-[#faf7f0]' : 'border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] text-[var(--vd-ink-secondary)] hover:border-[var(--vd-rule)]'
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
              placeholder={tr ? 'Kısa günlük not...' : 'Short daily note...'}
              className="flex-1 rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 text-xs"
            />
            <button type="button" onClick={handleSaveNote} className="keycap-btn px-3 py-1.5 text-xs font-semibold">
              {showNoteSaved ? '✓' : (tr ? 'Not Al' : 'Save')}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
