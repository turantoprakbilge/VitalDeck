import React from 'react';
import { CheckCircle2, XCircle, Info, BedDouble, Sun, Moon } from 'lucide-react';
import { HypnogramChart, MiniBarChart } from './Charts.jsx';

function fmtDur(min) {
  if (!Number.isFinite(min)) return '—';
  return `${Math.floor(min / 60)} sa ${String(Math.round(min % 60)).padStart(2, '0')} dk`;
}

export function SleepView({ lang, selectedDay, recent14, sri, jetlag, sleepDebt, sleepPlanner, chronotype, profile, onSelectDate }) {
  const tr = lang === 'tr';
  const s = selectedDay?.sleep;

  if (!selectedDay) {
    return (
      <div className="vd-card p-8 text-center text-sm text-[var(--vd-ink-muted)]">
        {tr ? 'Henüz uyku kaydı bulunmuyor.' : 'No sleep records available yet.'}
      </div>
    );
  }

  const durBars = recent14.map((d) => ({
    label: d.date, shortLabel: d.date.slice(8),
    value: d.sleepMin != null ? Number((d.sleepMin / 60).toFixed(1)) : null,
    color: d.sleepMin >= 420 ? 'var(--vd-sleep)' : 'var(--vd-amber)',
    selected: d.date === selectedDay.date
  }));

  const effBars = recent14.map((d) => ({
    label: d.date, shortLabel: d.date.slice(8),
    value: d.sleepEfficiencyPct,
    color: d.sleepEfficiencyPct >= 85 ? 'var(--vd-green)' : 'var(--vd-amber)',
    selected: d.date === selectedDay.date
  }));

  const stageItems = s ? [
    { key: 'deep', label: tr ? 'Derin Uyku' : 'Deep Sleep', min: s.deepMin, pct: s.deepPct, ref: '13–23%', color: '#6366f1' },
    { key: 'rem', label: 'REM', min: s.remMin, pct: s.remPct, ref: '20–25%', color: '#14b8a6' },
    { key: 'light', label: tr ? 'Hafif Uyku' : 'Light Sleep', min: s.lightMin, pct: s.lightPct, ref: '45–55%', color: '#38bdf8' },
    { key: 'awake', label: tr ? 'Gece Uyanıklık' : 'Awake Time', min: s.awakeMin, pct: s.tibMin ? Number(((s.awakeMin / s.tibMin) * 100).toFixed(1)) : null, ref: '≤ 20 dk', color: '#f59e0b' }
  ] : [];

  const criteria = s ? [
    { label: tr ? 'Toplam süre ≥ 7 saat' : 'Duration ≥ 7 hours', ok: s.qualityFlags.durationOk, val: fmtDur(s.tstMin) },
    { label: tr ? 'Uyku verimliliği ≥ %85' : 'Sleep efficiency ≥ 85%', ok: s.qualityFlags.efficiencyOk, val: s.efficiencyPct != null ? `%${s.efficiencyPct}` : '—' },
    { label: tr ? 'Uykuya dalma ≤ 30 dk' : 'Sleep onset ≤ 30 min', ok: s.qualityFlags.solOk, val: s.solMin != null ? `${s.solMin} dk` : '—' },
    { label: tr ? 'Gece uyanık kalma ≤ 20 dk' : 'Wake after onset ≤ 20 min', ok: s.qualityFlags.wasoOk, val: s.hasAwakeStageData ? `${s.awakeMin} dk` : '—' },
    { label: tr ? 'Gece uyanma sayısı ≤ 1' : 'Awakenings ≤ 1', ok: s.qualityFlags.awakeningsOk, val: s.hasAwakeStageData ? String(s.awakenings) : '—' }
  ] : [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr ? 'Uyku Analizi' : 'Sleep Analysis'}</h1>
        <p className="text-xs text-[var(--vd-ink-muted)] mt-0.5 tabular-nums">
          {selectedDay.date} · {tr ? 'Kişisel hedef:' : 'Target:'} {profile.targetSleepHours} {tr ? 'saat' : 'h'}
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {[
          { label: tr ? 'Toplam Uyku' : 'Total Sleep', val: s ? fmtDur(s.tstMin) : '—', sub: s ? `${tr ? 'Yatakta' : 'In bed'}: ${fmtDur(s.tibMin)}` : '—' },
          { label: tr ? 'Verimlilik' : 'Efficiency', val: s?.efficiencyPct != null ? `%${s.efficiencyPct}` : '—', sub: tr ? 'İyi eşik: ≥ %85' : 'Good target: ≥ 85%' },
          { label: tr ? 'Düzenlilik' : 'Regularity', val: sri ? `${sri.sri}` : '—', sub: sri ? `${sri.pairsDays} ${tr ? 'günlük uyum' : 'days paired'}` : (tr ? 'En az 3 gece gerekir' : 'Needs ≥ 3 nights') },
          { label: tr ? 'Sosyal Jetlag' : 'Social Jetlag', val: jetlag ? `${jetlag.socialJetlagMin} dk` : '—', sub: jetlag ? `${tr ? 'Hafta içi / sonu farkı' : 'Work vs free shift'}` : (tr ? 'Hafta içi + sonu gerekir' : 'Needs work & weekend') }
        ].map((k, i) => (
          <div key={i} className="vd-card p-4">
            <div className="text-xs font-medium text-[var(--vd-ink-muted)]">{k.label}</div>
            <div className="mt-1.5 text-xl sm:text-2xl font-bold tabular-nums">{k.val}</div>
            <div className="mt-0.5 text-xs text-[var(--vd-ink-muted)]">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Sleep Planner */}
      <section className="vd-card-hero p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[var(--vd-accent-soft)] flex items-center justify-center">
              <BedDouble size={18} className="text-[var(--vd-sleep)]" />
            </div>
            <div>
              <h2 className="text-base font-semibold leading-tight">{tr ? 'Bu Geceki Uyku Planlayıcı' : 'Tonight’s Sleep Planner'}</h2>
              <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Efor, uyku borcu ve şekerlemelere göre dinamik öneri' : 'Adjusted for strain, sleep debt & naps'}</p>
            </div>
          </div>
          <span className="vd-pill vd-muted tabular-nums">{tr ? 'Uyanış:' : 'Wake:'} {sleepPlanner.targetWakeTime}</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: tr ? 'Tam Toparlanma (Peak)' : 'Peak Need', time: sleepPlanner.peakBedtime, dur: fmtDur(sleepPlanner.peakMin), color: 'var(--vd-green-text)' },
            { label: tr ? 'Dengeli (Perform)' : 'Perform', time: sleepPlanner.performBedtime, dur: fmtDur(sleepPlanner.performMin), color: 'var(--vd-sleep)' },
            { label: tr ? 'Minimum (Get By)' : 'Get By', time: sleepPlanner.minBedtime, dur: fmtDur(sleepPlanner.minNeedMin), color: 'var(--vd-amber-text)' }
          ].map((p, i) => (
            <div key={i} className="vd-well p-4 text-center">
              <div className="text-xs font-medium text-[var(--vd-ink-muted)]">{p.label}</div>
              <div className="mt-1 text-3xl font-bold tabular-nums" style={{ color: p.color }}>{p.time}</div>
              <div className="mt-0.5 text-xs text-[var(--vd-ink-2)] tabular-nums">{p.dur}</div>
            </div>
          ))}
        </div>

        <p className="text-xs text-[var(--vd-ink-muted)] tabular-nums">
          {tr
            ? `Bazal ${fmtDur(sleepPlanner.baseMin)} + Efor (+${sleepPlanner.strainAdd} dk) + Uyku borcu (+${sleepPlanner.debtAdd} dk) − Şekerleme (−${sleepPlanner.napCredit} dk) + 15 dk uykuya dalma payı.`
            : `Base ${fmtDur(sleepPlanner.baseMin)} + Strain (+${sleepPlanner.strainAdd}m) + Debt (+${sleepPlanner.debtAdd}m) − Nap (−${sleepPlanner.napCredit}m) + 15m onset.`}
        </p>
      </section>

      {/* Hypnogram */}
      <section className="vd-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{tr ? 'Uyku Evreleri & Gece Nabız Eğrisi' : 'Hypnogram & Nocturnal Heart Rate'}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)] tabular-nums">
              {s?.hrAvgSleep != null ? `${tr ? 'Gece ort. nabız:' : 'Avg HR:'} ${s.hrAvgSleep} bpm` : ''}
              {s?.hrNadirBpm != null ? ` · ${tr ? 'En düşük:' : 'Lowest:'} ${s.hrNadirBpm} bpm (%${s.hrNadirPct})` : ''}
            </p>
          </div>
          <span className="vd-pill vd-muted">{tr ? 'Detay için bloklara dokun' : 'Tap blocks for detail'}</span>
        </div>
        <HypnogramChart session={s} lang={lang} />
      </section>

      {/* Stage Architecture + Quality Checklist */}
      {s && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="vd-card p-5 space-y-4">
            <h2 className="text-base font-semibold">{tr ? 'Evre Dağılımı & Referans Aralık' : 'Sleep Stages vs Typical Range'}</h2>
            <div className="space-y-3">
              {stageItems.map((st) => (
                <div key={st.key}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-[var(--vd-ink-2)]">{st.label}</span>
                    <span className="tabular-nums text-[var(--vd-ink-muted)]">
                      {s.hasStageBreakdown || (st.key === 'awake' && s.hasAwakeStageData)
                        ? `${st.min} dk${st.pct != null ? ` (%${st.pct})` : ''}`
                        : '—'} · {tr ? 'Tipik' : 'Ref'} {st.ref}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[var(--vd-surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: (s.hasStageBreakdown || (st.key === 'awake' && s.hasAwakeStageData)) && st.pct != null
                          ? `${Math.min(100, st.pct)}%` : '0%',
                        backgroundColor: st.color
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="vd-well p-3 flex items-start gap-2.5 text-xs text-[var(--vd-ink-muted)]">
              <Info size={15} className="shrink-0 mt-0.5 text-[var(--vd-accent)]" />
              <span>
                {tr
                  ? 'Giyilebilir cihazların optik sensörlerle yaptığı derin/REM evre ayrımları laboratuvar ölçümüne kıyasla hata payı taşır; tek gecelik değerlerden çok uzun dönem eğilimleri yorumlanmalıdır.'
                  : 'Consumer optical wearables carry error margins for sleep-stage classification compared with lab polysomnography; focus on multi-week trends.'}
              </span>
            </div>
          </section>

          <section className="vd-card p-5 space-y-3">
            <h2 className="text-base font-semibold">{tr ? 'Uyku Kalitesi Kontrol Listesi' : 'Sleep Quality Checklist'}</h2>
            <ul className="divide-y divide-[var(--vd-border-faint)]">
              {criteria.map((c, i) => (
                <li key={i} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="flex items-center gap-2.5 min-w-0">
                    {c.ok === true && <CheckCircle2 size={17} className="text-[var(--vd-green-text)] shrink-0" />}
                    {c.ok === false && <XCircle size={17} className="text-[var(--vd-amber-text)] shrink-0" />}
                    {c.ok === null && <Info size={17} className="text-[var(--vd-ink-muted)] shrink-0" />}
                    <span className="truncate text-[var(--vd-ink-2)]">{c.label}</span>
                  </span>
                  <span className="text-xs font-semibold tabular-nums shrink-0">{c.val}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* Chronotype + Naps & Sleep Debt */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sun size={17} className="text-[var(--vd-amber-text)]" />
            <h2 className="text-base font-semibold">{tr ? 'Kronotip & Önerilen Zamanlar' : 'Chronotype & Ideal Windows'}</h2>
          </div>
          {chronotype ? (
            <div className="space-y-3">
              <div className="text-sm font-semibold text-[var(--vd-accent)]">
                {tr ? chronotype.typeTr : chronotype.typeEn} · {tr ? 'Uyku orta noktası:' : 'Mid-sleep:'} {chronotype.msfSc}
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="vd-well p-3"><div className="text-[var(--vd-ink-muted)]">{tr ? 'Sabah Işığı' : 'Morning Light'}</div><strong className="block mt-0.5 tabular-nums text-sm">{chronotype.morningLight}</strong></div>
                <div className="vd-well p-3"><div className="text-[var(--vd-ink-muted)]">{tr ? 'Odak Zirvesi' : 'Peak Focus'}</div><strong className="block mt-0.5 tabular-nums text-sm">{chronotype.peakFocus}</strong></div>
                <div className="vd-well p-3"><div className="text-[var(--vd-ink-muted)]">{tr ? 'Kafein Sınırı' : 'Caffeine Cutoff'}</div><strong className="block mt-0.5 tabular-nums text-sm">{chronotype.caffeineCutoff}</strong></div>
                <div className="vd-well p-3"><div className="text-[var(--vd-ink-muted)]">{tr ? 'İdeal Uyku Aralığı' : 'Sleep Window'}</div><strong className="block mt-0.5 tabular-nums text-sm">{chronotype.idealSleepWindow}</strong></div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--vd-ink-muted)] leading-relaxed">
              {tr ? 'Kronotip tahmini için hafta içi ve hafta sonu uyku kayıtları gereklidir.' : 'Requires both weekday and weekend sleep logs.'}
            </p>
          )}
        </section>

        <section className="vd-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Moon size={17} className="text-[var(--vd-indigo)]" />
            <h2 className="text-base font-semibold">{tr ? 'Gündüz Şekerlemeleri & Uyku Borcu' : 'Naps & Sleep Debt'}</h2>
          </div>
          {selectedDay.naps?.length ? (
            <ul className="space-y-2">
              {selectedDay.naps.map((n, i) => (
                <li key={i} className="vd-well px-3.5 py-2.5 flex justify-between text-xs tabular-nums">
                  <span>{String(n.startTime).slice(11, 16)} – {String(n.endTime).slice(11, 16)}</span>
                  <strong>{n.tstMin} dk</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[var(--vd-ink-muted)]">
              {tr ? 'Bu gün için gündüz şekerlemesi kaydı yok.' : 'No daytime naps recorded on this date.'}
            </p>
          )}
          {sleepDebt && (
            <div className="vd-well p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[var(--vd-ink-2)]">{tr ? '14 günlük net uyku borcu' : '14-day net sleep debt'}</span>
                <strong className="tabular-nums text-[var(--vd-ink)]">{(sleepDebt.debtMinutes / 60).toFixed(1)} {tr ? 'sa' : 'h'}</strong>
              </div>
              <p className="text-[var(--vd-ink-muted)]">
                {tr
                  ? `${sleepDebt.nightsSampled} gece üzerinden hesaplandı. Biriken uyku açığı, yorgunluk hissi sabit kalsa bile dikkat ve reaksiyon süresini etkileyebilir.`
                  : `Calculated across ${sleepDebt.nightsSampled} nights. Cumulative sleep restriction impairs alertness even when subjective sleepiness plateaus.`}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* 14-day clickable trends */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5 space-y-3">
          <h2 className="text-base font-semibold">{tr ? '14 Gece Uyku Süresi (saat)' : '14 Nights Duration (h)'}</h2>
          <MiniBarChart items={durBars} maxVal={10} unit="h" targetLine={7} height={160} onSelectItem={(it) => onSelectDate(it.label)} />
        </section>
        <section className="vd-card p-5 space-y-3">
          <h2 className="text-base font-semibold">{tr ? '14 Gece Verimlilik (%)' : '14 Nights Efficiency (%)'}</h2>
          {recent14.some((d) => d.sleepEfficiencyPct != null) ? (
            <MiniBarChart items={effBars} maxVal={100} unit="%" targetLine={85} height={160} onSelectItem={(it) => onSelectDate(it.label)} />
          ) : (
            <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[var(--vd-border-strong)] bg-[var(--vd-surface-2)] px-4 text-center text-xs text-[var(--vd-ink-muted)]">
              {tr
                ? 'Saat uygulaması uyanıklık/evre verisi aktarmadığında verimlilik sahte %100 yerine boş bırakılır.'
                : 'Efficiency is left blank instead of fabricated as 100% when stage/awake records are absent.'}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
