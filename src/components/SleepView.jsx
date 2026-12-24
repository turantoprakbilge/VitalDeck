import React from 'react';
import { CheckCircle2, XCircle, Info, BedDouble, Sun, Moon } from 'lucide-react';
import { HypnogramChart, MiniBarChart } from './Charts.jsx';
import { CITATIONS } from '../lib/citations.js';

function fmtDur(min) {
  if (!Number.isFinite(min)) return '—';
  return `${Math.floor(min / 60)}sa ${String(Math.round(min % 60)).padStart(2, '0')}dk`;
}

export function SleepView({ lang, selectedDay, recent14, sri, jetlag, sleepDebt, sleepPlanner, chronotype, profile, onSelectDate }) {
  const tr = lang === 'tr';
  const s = selectedDay?.sleep;

  if (!selectedDay) {
    return (
      <div className="vd-card p-6 text-center text-sm text-[var(--vd-ink-muted)]">
        {tr ? 'Uyku kaydı yok.' : 'No sleep records yet.'}
      </div>
    );
  }

  const durBars = recent14.map((d) => ({
    label: d.date, shortLabel: d.date.slice(8),
    value: d.sleepMin != null ? Number((d.sleepMin / 60).toFixed(1)) : null,
    color: d.sleepMin >= 420 ? '#3b82f6' : '#f59e0b',
    selected: d.date === selectedDay.date
  }));

  const effBars = recent14.map((d) => ({
    label: d.date, shortLabel: d.date.slice(8),
    value: d.sleepEfficiencyPct,
    color: d.sleepEfficiencyPct >= 85 ? '#10b981' : '#f59e0b',
    selected: d.date === selectedDay.date
  }));

  const stageItems = s ? [
    { key: 'deep', label: tr ? 'Derin (N3)' : 'Deep (N3)', min: s.deepMin, pct: s.deepPct, ref: '13–23%', color: '#2563eb' },
    { key: 'rem', label: 'REM', min: s.remMin, pct: s.remPct, ref: '20–25%', color: '#0d9488' },
    { key: 'light', label: tr ? 'Hafif (N1+N2)' : 'Light (N1+N2)', min: s.lightMin, pct: s.lightPct, ref: '45–55%', color: '#60a5fa' },
    { key: 'awake', label: tr ? 'Uyanık (WASO)' : 'Awake (WASO)', min: s.awakeMin, pct: s.tibMin ? Number(((s.awakeMin / s.tibMin) * 100).toFixed(1)) : null, ref: '≤20 dk', color: '#f59e0b' }
  ] : [];

  const criteria = s ? [
    { label: tr ? 'Süre ≥ 7.0 sa (Watson 2015)' : 'Duration ≥ 7.0 h', ok: s.nsfFlags.durationOk, val: fmtDur(s.tstMin) },
    { label: tr ? 'Verimlilik ≥ %85 (Ohayon 2017)' : 'Efficiency ≥ 85%', ok: s.nsfFlags.efficiencyOk, val: s.efficiencyPct != null ? `%${s.efficiencyPct}` : '—' },
    { label: tr ? 'Dalmaya Süre SOL ≤ 30 dk' : 'SOL ≤ 30 min', ok: s.nsfFlags.solOk, val: s.solMin != null ? `${s.solMin} dk` : '—' },
    { label: tr ? 'WASO ≤ 20 dk' : 'WASO ≤ 20 min', ok: s.nsfFlags.wasoOk, val: s.hasStageBreakdown ? `${s.awakeMin} dk` : '—' },
    { label: tr ? 'Uyanma Sayısı ≤ 1' : 'Awakenings ≤ 1', ok: s.nsfFlags.awakeningsOk, val: s.hasStageBreakdown ? String(s.awakenings) : '—' }
  ] : [];

  return (
    <div className="space-y-4">
      {/* Hero Sleep KPIs */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {[
          { label: tr ? 'Toplam Uyku (TST)' : 'Total Sleep', val: s ? fmtDur(s.tstMin) : '—', sub: s ? `${tr ? 'Yatakta' : 'TIB'}: ${fmtDur(s.tibMin)}` : '—' },
          { label: tr ? 'Uyku Verimliliği' : 'Efficiency', val: s?.efficiencyPct != null ? `%${s.efficiencyPct}` : '—', sub: tr ? 'NSF hedef ≥ %85' : 'NSF ≥ 85%' },
          { label: tr ? 'Düzenlilik (SRI)' : 'Regularity (SRI)', val: sri ? `${sri.sri}` : '—', sub: sri ? `Phillips 2017 (${sri.pairsDays}g)` : (tr ? 'Min 3 gece' : 'Min 3 nights') },
          { label: tr ? 'Sosyal Jetlag' : 'Social Jetlag', val: jetlag ? `${jetlag.socialJetlagMin} dk` : '—', sub: jetlag ? `MSFsc ${jetlag.msfScFormatted}` : (tr ? 'İş+haftasonu' : 'Work+free') }
        ].map((k, i) => (
          <div key={i} className="vd-card p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">{k.label}</div>
            <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums">{k.val}</div>
            <div className="mt-0.5 font-mono text-[10px] text-[var(--vd-ink-muted)]">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* WHOOP Sleep Planner */}
      <section className="hw-deck p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2a2825]">
          <div className="flex items-center gap-2">
            <BedDouble size={18} className="text-[#60a5fa]" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#60a5fa]">{tr ? 'UYKU PLANLAYICI // WHOOP MODELİ' : 'SLEEP PLANNER'}</p>
              <h2 className="font-display text-xl font-semibold text-[#f4f1ea]">{tr ? 'Bu Gece İçin Önerilen Yatış Saatleri' : 'Tonight’s Target Bedtimes'}</h2>
            </div>
          </div>
          <span className="font-mono text-[11px] text-[#9b958a]">{tr ? 'Hedef Uyanış:' : 'Target Wake:'} {sleepPlanner.targetWakeTime}</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            { label: tr ? 'Peak (Tam Onarım)' : 'Peak (100% Need)', time: sleepPlanner.peakBedtime, dur: fmtDur(sleepPlanner.peakMin), color: '#10b981' },
            { label: tr ? 'Perform (Dengeli)' : 'Perform (Balanced)', time: sleepPlanner.performBedtime, dur: fmtDur(sleepPlanner.performMin), color: '#60a5fa' },
            { label: tr ? 'Minimum (Get By)' : 'Get By (Minimum)', time: sleepPlanner.minBedtime, dur: fmtDur(sleepPlanner.minNeedMin), color: '#f59e0b' }
          ].map((p, i) => (
            <div key={i} className="hw-well p-3.5 text-center">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#9b958a]">{p.label}</div>
              <div className="mt-1 font-mono text-3xl font-bold tabular-nums" style={{ color: p.color }}>{p.time}</div>
              <div className="mt-0.5 font-mono text-[11px] text-[#cfcac0]">{p.dur}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 font-mono text-[10px] text-[#9b958a]">
          {tr ? `Bazal ${fmtDur(sleepPlanner.baseMin)} + Efor (+${sleepPlanner.strainAdd}dk) + Uyku Borcu (+${sleepPlanner.debtAdd}dk) − Şekerleme (−${sleepPlanner.napCredit}dk) + 15dk dalma payı.`
              : `Base ${fmtDur(sleepPlanner.baseMin)} + Strain (+${sleepPlanner.strainAdd}m) + Debt (+${sleepPlanner.debtAdd}m) − Nap (−${sleepPlanner.napCredit}m) + 15m SOL.`}
        </p>
      </section>

      {/* Hypnogram */}
      <section className="vd-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-lg font-semibold">{tr ? 'Hipnogram & Gece Nabız Eğrisi' : 'Hypnogram & Nocturnal HR'}</h3>
            <p className="font-mono text-[11px] text-[var(--vd-ink-muted)]">
              {selectedDay.date} · {tr ? 'Hedef' : 'Target'}: {profile.targetSleepHours} sa
              {s?.hrNadirBpm != null ? ` · ${tr ? 'Nadir' : 'Nadir'}: ${s.hrNadirBpm} bpm (${s.hrNadirPct}%)` : ''}
            </p>
          </div>
          <span className="font-mono text-[10px] rounded border border-[var(--vd-rule-soft)] px-2 py-0.5 text-[var(--vd-ink-muted)]">
            {tr ? 'Bloklara dokun = detay' : 'Tap blocks = detail'}
          </span>
        </div>
        <HypnogramChart session={s} lang={lang} />
      </section>

      {/* Chronotype + Naps */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5">
          <div className="flex items-center gap-2 mb-2">
            <Sun size={16} className="text-amber-500" />
            <h3 className="font-display text-lg font-semibold">{tr ? 'Kronotip & Sirkadiyen Takvim' : 'Chronotype & Circadian Schedule'}</h3>
          </div>
          {chronotype ? (
            <div className="space-y-3">
              <div className="font-mono text-sm font-bold text-[var(--vd-accent)]">{tr ? chronotype.typeTr : chronotype.typeEn} · MSFsc {chronotype.msfSc}</div>
              <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                <div className="rounded bg-[var(--vd-surface-alt)] p-2.5"><div className="text-[10px] text-[var(--vd-ink-muted)]">{tr ? 'Sabah Gün Işığı' : 'Morning Light'}</div><strong>{chronotype.morningLight}</strong></div>
                <div className="rounded bg-[var(--vd-surface-alt)] p-2.5"><div className="text-[10px] text-[var(--vd-ink-muted)]">{tr ? 'Bilişsel Zirve' : 'Peak Focus'}</div><strong>{chronotype.peakFocus}</strong></div>
                <div className="rounded bg-[var(--vd-surface-alt)] p-2.5"><div className="text-[10px] text-[var(--vd-ink-muted)]">{tr ? 'Kafein Kesme' : 'Caffeine Cutoff'}</div><strong>{chronotype.caffeineCutoff}</strong></div>
                <div className="rounded bg-[var(--vd-surface-alt)] p-2.5"><div className="text-[10px] text-[var(--vd-ink-muted)]">{tr ? 'İdeal Uyku Penceresi' : 'Sleep Window'}</div><strong>{chronotype.idealSleepWindow}</strong></div>
              </div>
              <p className="font-mono text-[10px] text-[var(--vd-ink-muted)]">Roenneberg et al. (2012) — <a href={CITATIONS.roenneberg2012.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">DOI</a></p>
            </div>
          ) : (
            <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Kronotip tahmini için iş günü ve hafta sonu uyku kayıtları gerekir.' : 'Requires both weekday and weekend sleep logs.'}</p>
          )}
        </section>

        <section className="vd-card p-5">
          <div className="flex items-center gap-2 mb-2">
            <Moon size={16} className="text-indigo-500" />
            <h3 className="font-display text-lg font-semibold">{tr ? 'Gündüz Şekerlemeleri (Naps)' : 'Daytime Naps'}</h3>
          </div>
          {selectedDay.naps?.length ? (
            <ul className="space-y-2">
              {selectedDay.naps.map((n, i) => (
                <li key={i} className="rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] p-3 flex justify-between font-mono text-xs">
                  <span>{String(n.startTime).slice(11, 16)} – {String(n.endTime).slice(11, 16)}</span>
                  <strong>{n.tstMin} dk</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Bu gün için gündüz şekerlemesi kaydı yok (<180 dk, 09:00–20:00).' : 'No daytime naps logged for this date.'}</p>
          )}
          {sleepDebt && (
            <div className="mt-4 rounded border border-[var(--vd-rule-soft)] p-3 font-mono text-xs">
              <strong>{tr ? '14g Uyku Borcu:' : '14d Debt:'}</strong> {(sleepDebt.debtMinutes / 60).toFixed(1)} sa ({sleepDebt.nightsSampled} gece) —{' '}
              <a href={CITATIONS.vandongen2003.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">Van Dongen (2003)</a>
            </div>
          )}
        </section>
      </div>

      {/* Stage Architecture + NSF Checklist */}
      {s && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="vd-card p-5">
            <h3 className="font-display text-lg font-semibold mb-3">{tr ? 'Uyku Evreleri vs Yetişkin Referans' : 'Stages vs Reference'}</h3>
            <div className="space-y-3">
              {stageItems.map((st) => (
                <div key={st.key}>
                  <div className="flex justify-between font-mono text-xs mb-1">
                    <span className="font-medium">{st.label}</span>
                    <span className="tabular-nums text-[var(--vd-ink-muted)]">{s.hasStageBreakdown ? `${st.min} dk (${st.pct != null ? `%${st.pct}` : '—'})` : '—'} · Ref {st.ref}</span>
                  </div>
                  <div className="h-2.5 w-full rounded bg-[var(--vd-surface-alt)] overflow-hidden">
                    <div className="h-full rounded transition-all" style={{ width: s.hasStageBreakdown && st.pct != null ? `${Math.min(100, st.pct)}%` : '0%', backgroundColor: st.color }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-start gap-2 rounded bg-[var(--vd-surface-alt)] p-3 text-xs text-[var(--vd-ink-muted)]">
              <Info size={14} className="shrink-0 mt-0.5 text-[var(--vd-accent)]" />
              <span>{tr ? CITATIONS.chinoy2021.noteTr : CITATIONS.chinoy2021.noteEn} <a href={CITATIONS.chinoy2021.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">DOI</a></span>
            </div>
          </section>

          <section className="vd-card p-5">
            <h3 className="font-display text-lg font-semibold mb-3">{tr ? 'NSF & AASM Kalite Kriterleri' : 'NSF & AASM Criteria'}</h3>
            <ul className="space-y-2.5">
              {criteria.map((c, i) => (
                <li key={i} className="flex items-center justify-between gap-2 border-b border-[var(--vd-rule-faint)] pb-2 text-sm">
                  <span className="flex items-center gap-2 min-w-0">
                    {c.ok === true && <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />}
                    {c.ok === false && <XCircle size={16} className="text-amber-500 shrink-0" />}
                    {c.ok === null && <Info size={16} className="text-[var(--vd-ink-muted)] shrink-0" />}
                    <span className="truncate">{c.label}</span>
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums shrink-0">{c.val}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* 14-day Clickable Sleep Duration & Efficiency (or Bedtime Consistency when stages absent) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5">
          <h3 className="font-display text-base font-semibold mb-2">{tr ? '14 Gece Süre (sa) — Tıkla Seç' : '14 Nights Duration (h)'}</h3>
          <MiniBarChart items={durBars} maxVal={10} unit="h" targetLine={7} height={145} onSelectItem={(it) => onSelectDate(it.label)} />
        </section>
        <section className="vd-card p-5">
          <h3 className="font-display text-base font-semibold mb-2">{tr ? '14 Gece Verimlilik (%)' : '14 Nights Efficiency (%)'}</h3>
          {recent14.some((d) => d.sleepEfficiencyPct != null) ? (
            <MiniBarChart items={effBars} maxVal={100} unit="%" targetLine={85} height={145} onSelectItem={(it) => onSelectDate(it.label)} />
          ) : (
            <div className="flex h-36 items-center justify-center rounded border border-dashed border-[var(--vd-rule-soft)] px-4 text-center font-mono text-xs text-[var(--vd-ink-muted)]">
              {tr
                ? 'OHealth uyku evrelerini (uyanık/derin/REM) Health Connect’e aktarmadığı için Uyku Verimliliği ölçülemez. Sahte %100 yerine boş bırakıldı.'
                : 'OHealth did not export awake/stage records to Health Connect, so Sleep Efficiency cannot be measured (never fabricated as 100%).'}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
