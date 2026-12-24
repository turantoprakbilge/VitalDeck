import React from 'react';
import { CheckCircle2, XCircle, Info } from 'lucide-react';
import { HypnogramChart, MiniBarChart } from './Charts.jsx';
import { CITATIONS } from '../lib/citations.js';

function fmtDur(min) {
  if (!Number.isFinite(min)) return '—';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}sa ${String(m).padStart(2, '0')}dk`;
}

export function SleepView({ lang, latest, recent14, sri, jetlag, sleepDebt, profile }) {
  const tr = lang === 'tr';
  const s = latest?.sleep;

  if (!s) {
    return (
      <div className="vd-card p-6 text-center">
        <p className="font-display text-xl font-semibold">{tr ? 'Uyku Kaydı Yok' : 'No Sleep Records Yet'}</p>
        <p className="mt-2 text-sm text-[var(--vd-ink-muted)]">
          {tr
            ? 'Oppo Watch X3 → OHealth → Health Connect bağlantısını kurduğunda uyku süresi ve evreleri burada listelenir.'
            : 'Connect Oppo Watch X3 → OHealth → Health Connect to inspect sleep duration and stages.'}
        </p>
      </div>
    );
  }

  const stageItems = [
    { key: 'deep', label: tr ? 'Derin (N3)' : 'Deep (N3)', min: s.deepMin, pct: s.deepPct, ref: '13–23%', color: '#2563eb' },
    { key: 'rem', label: 'REM', min: s.remMin, pct: s.remPct, ref: '20–25%', color: '#0d9488' },
    { key: 'light', label: tr ? 'Hafif (N1+N2)' : 'Light (N1+N2)', min: s.lightMin, pct: s.lightPct, ref: '45–55%', color: '#60a5fa' },
    { key: 'awake', label: tr ? 'Uyanık (WASO)' : 'Awake (WASO)', min: s.awakeMin, pct: s.tibMin ? Number(((s.awakeMin / s.tibMin) * 100).toFixed(1)) : null, ref: '≤20 dk', color: '#f59e0b' }
  ];

  const effBars = recent14.map((d) => ({
    label: d.date,
    shortLabel: d.date.slice(8),
    value: d.sleepEfficiencyPct,
    color: d.sleepEfficiencyPct >= 85 ? '#10b981' : '#f59e0b'
  }));

  const criteria = [
    { label: tr ? 'Toplam Uyku ≥ 7.0 sa (Watson 2015)' : 'Duration ≥ 7.0 h (Watson 2015)', ok: s.nsfFlags.durationOk, val: fmtDur(s.tstMin) },
    { label: tr ? 'Uyku Verimliliği ≥ %85 (Ohayon 2017)' : 'Efficiency ≥ 85% (Ohayon 2017)', ok: s.nsfFlags.efficiencyOk, val: s.efficiencyPct != null ? `%${s.efficiencyPct}` : '—' },
    { label: tr ? 'Uykuya Dalma SOL ≤ 30 dk (Ohayon 2017)' : 'Sleep Onset Latency ≤ 30 m', ok: s.nsfFlags.solOk, val: s.solMin != null ? `${s.solMin} dk` : '—' },
    { label: tr ? 'Gece Uyanıklığı WASO ≤ 20 dk' : 'WASO ≤ 20 min', ok: s.nsfFlags.wasoOk, val: s.hasStageBreakdown ? `${s.awakeMin} dk` : '—' },
    { label: tr ? 'Gece Uyanma Sayısı ≤ 1' : 'Awakenings ≤ 1', ok: s.nsfFlags.awakeningsOk, val: s.hasStageBreakdown ? String(s.awakenings) : '—' }
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: tr ? 'Toplam Uyku (TST)' : 'Total Sleep (TST)', val: fmtDur(s.tstMin), sub: `${tr ? 'Yatakta' : 'TIB'}: ${fmtDur(s.tibMin)}` },
          { label: tr ? 'Uyku Verimliliği' : 'Sleep Efficiency', val: s.efficiencyPct != null ? `%${s.efficiencyPct}` : '—', sub: tr ? 'NSF hedef ≥ %85' : 'NSF target ≥ 85%' },
          { label: tr ? 'Uyku Düzenliliği (SRI)' : 'Regularity (SRI)', val: sri ? `${sri.sri}` : '—', sub: sri ? `Phillips 2017 (${sri.pairsDays}g)` : (tr ? 'Min 3 gece gerekir' : 'Needs ≥3 nights') },
          { label: tr ? 'Sosyal Jetlag / MSFsc' : 'Social Jetlag / MSFsc', val: jetlag ? `${jetlag.socialJetlagMin} dk` : '—', sub: jetlag ? `MSFsc ${jetlag.msfScFormatted}` : (tr ? 'İş+haftasonu gerekir' : 'Needs work+free nights') }
        ].map((k, i) => (
          <div key={i} className="vd-card p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">{k.label}</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{k.val}</div>
            <div className="mt-0.5 font-mono text-[11px] text-[var(--vd-ink-muted)]">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Hypnogram */}
      <section className="vd-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-xl font-semibold">{tr ? 'Hipnogram & Gece Nabız Eğrisi' : 'Hypnogram & Nocturnal HR'}</h2>
            <p className="font-mono text-[11px] text-[var(--vd-ink-muted)]">
              {latest.date} · {tr ? 'Hedef' : 'Target'}: {profile.targetSleepHours} sa
              {s.hrNadirBpm != null ? ` · ${tr ? 'Nabız Nadir' : 'HR Nadir'}: ${s.hrNadirBpm} bpm (${s.hrNadirPct}%)` : ''}
            </p>
          </div>
          <span className="font-mono text-[10px] rounded border border-[var(--vd-rule-soft)] px-2 py-0.5 text-[var(--vd-ink-muted)]">
            {tr ? 'Turuncu çizgi = Gece KAH' : 'Orange dashed = Nocturnal HR'}
          </span>
        </div>
        <HypnogramChart session={s} lang={lang} />
      </section>

      {/* Stage Architecture + NSF Checklist */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5">
          <h3 className="font-display text-lg font-semibold mb-3">{tr ? 'Uyku Evreleri vs Yetişkin Referans' : 'Sleep Stages vs Adult Reference'}</h3>
          <div className="space-y-3">
            {stageItems.map((st) => (
              <div key={st.key}>
                <div className="flex justify-between font-mono text-xs mb-1">
                  <span className="font-medium">{st.label}</span>
                  <span className="tabular-nums text-[var(--vd-ink-muted)]">
                    {s.hasStageBreakdown ? `${st.min} dk (${st.pct != null ? `%${st.pct}` : '—'})` : '—'} · Ref {st.ref}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded bg-[var(--vd-surface-alt)] overflow-hidden">
                  <div
                    className="h-full rounded transition-all"
                    style={{ width: s.hasStageBreakdown && st.pct != null ? `${Math.min(100, st.pct)}%` : '0%', backgroundColor: st.color }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-start gap-2 rounded bg-[var(--vd-surface-alt)] p-3 text-xs text-[var(--vd-ink-muted)]">
            <Info size={14} className="shrink-0 mt-0.5 text-[var(--vd-accent)]" />
            <span>
              {tr ? CITATIONS.chinoy2021.noteTr : CITATIONS.chinoy2021.noteEn}{' '}
              <a href={CITATIONS.chinoy2021.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">
                DOI
              </a>
            </span>
          </div>
        </section>

        <section className="vd-card p-5">
          <h3 className="font-display text-lg font-semibold mb-3">{tr ? 'NSF & AASM Kalite Kriterleri' : 'NSF & AASM Quality Criteria'}</h3>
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
          {sleepDebt && (
            <div className="mt-4 rounded border border-[var(--vd-rule-soft)] p-3 font-mono text-xs">
              <strong>{tr ? '14 Günlük Kümülatif Uyku Borcu:' : '14-Day Cumulative Debt:'}</strong>{' '}
              {(sleepDebt.debtMinutes / 60).toFixed(1)} sa ({sleepDebt.nightsSampled} {tr ? 'gece' : 'nights'}) —{' '}
              <a href={CITATIONS.vandongen2003.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">
                Van Dongen (2003)
              </a>
            </div>
          )}
        </section>
      </div>

      {/* 14-day Sleep Efficiency */}
      <section className="vd-card p-5">
        <h3 className="font-display text-lg font-semibold mb-2">{tr ? '14 Günlük Uyku Verimliliği (%)' : '14-Day Sleep Efficiency (%)'}</h3>
        <MiniBarChart items={effBars} maxVal={100} unit="%" height={140} />
      </section>
    </div>
  );
}
