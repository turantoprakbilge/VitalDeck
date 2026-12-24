import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { TrendLineChart, MiniBarChart } from './Charts.jsx';
import { computeKarvonenZones, computeHrMax, estimateVo2MaxUth } from '../lib/science.js';
import { CITATIONS } from '../lib/citations.js';

export function StrainView({ lang, latest, recent30, workouts, profile }) {
  const tr = lang === 'tr';
  const hrMaxInfo = computeHrMax(profile?.age, profile?.measuredHrMax);
  const rhr = latest?.restingHr ?? 60;
  const zones = computeKarvonenZones(hrMaxInfo.value, rhr);

  const directVo2 = [...(recent30 || [])].reverse().find((d) => d.vo2Max != null)?.vo2Max ?? null;
  const uthVo2 = latest?.restingHr ? estimateVo2MaxUth(hrMaxInfo.value, latest.restingHr) : null;

  const trimpBars = (recent30 || []).slice(-14).map((d) => ({
    label: d.date,
    shortLabel: d.date.slice(8),
    value: d.totalTrimp,
    color: d.dayStrain >= 14 ? '#e11d48' : d.dayStrain >= 10 ? '#ff4d1c' : '#2563eb'
  }));

  const acwrData = (recent30 || []).map((d) => ({
    label: d.date.slice(5),
    value: d.acwr,
    bandLow: 0.8,
    bandHigh: 1.3,
    alert: d.acwr != null && (d.acwr > 1.5 || d.acwr < 0.7)
  }));

  const recentWorkouts = [...(workouts || [])].sort((a, b) => new Date(b.startTime) - new Date(a.startTime)).slice(0, 20);

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="vd-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">HRmax ({hrMaxInfo.method === 'measured' ? (tr ? 'Ölçülen' : 'Measured') : 'Tanaka 2001'})</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{hrMaxInfo.value} bpm</div>
          <div className="mt-0.5 font-mono text-[10px] text-[var(--vd-ink-muted)]">208 − 0.7 × {profile.age} (±10 bpm)</div>
        </div>
        <div className="vd-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">{tr ? 'Günlük Efor / TRIMP' : 'Day Strain / TRIMP'}</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{latest?.dayStrain != null ? `${latest.dayStrain} / 21` : '—'}</div>
          <div className="mt-0.5 font-mono text-[10px] text-[var(--vd-ink-muted)]">Banister TRIMP: {latest?.totalTrimp ?? '—'}</div>
        </div>
        <div className="vd-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">{tr ? 'Haftalık Yük Değişimi' : 'Weekly Load Δ%'}</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {latest?.weeklyLoadChangePct != null ? `${latest.weeklyLoadChangePct >= 0 ? '+' : ''}${latest.weeklyLoadChangePct}%` : '—'}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[var(--vd-ink-muted)]">ACWR (EWMA): {latest?.acwr ?? '—'}</div>
        </div>
        <div className="vd-card p-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">
            VO₂max ({directVo2 != null ? (tr ? 'Doğrudan' : 'Direct') : 'Uth 2004 *'})
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {directVo2 != null ? `${directVo2}` : (uthVo2 != null ? `~${uthVo2}` : '—')}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[var(--vd-ink-muted)]">
            {directVo2 != null ? 'mL/kg/dk (Health Connect)' : (tr ? '* Kaba tahmin (±4–6 hata)' : '* Coarse est. (±4–6 error)')}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5">
          <h3 className="font-display text-lg font-semibold mb-1">{tr ? 'Son 14 Gün Banister TRIMP Yükü' : 'Last 14 Days Banister TRIMP Load'}</h3>
          <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mb-3">
            Banister (1991) · Day Strain = min(21, 5.2 × ln(1 + TRIMP/7.5))
          </p>
          <MiniBarChart items={trimpBars} maxVal={180} height={155} />
        </section>

        <section className="vd-card p-5">
          <h3 className="font-display text-lg font-semibold mb-1">{tr ? 'Akut:Kronik Yük Oranı (EWMA ACWR)' : 'Acute:Chronic Workload Ratio (EWMA)'}</h3>
          <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mb-2">
            Gabbett (2016) · {tr ? 'Referans bant 0.8–1.3' : 'Reference band 0.8–1.3'}
          </p>
          <TrendLineChart data={acwrData} color="#ff4d1c" height={150} ariaLabel="ACWR EWMA chart" />
          <div className="mt-2 flex items-start gap-2 rounded bg-amber-500/10 border border-amber-500/30 p-2.5 text-[11px] text-[var(--vd-ink-secondary)]">
            <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-500" />
            <span>
              <strong>{tr ? 'Akademik Eleştiri (Impellizzeri et al., 2020):' : 'Methodological Critique (Impellizzeri et al., 2020):'}</strong>{' '}
              {tr ? CITATIONS.impellizzeri2020.noteTr : CITATIONS.impellizzeri2020.noteEn}{' '}
              <a href={CITATIONS.impellizzeri2020.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">DOI</a>
            </span>
          </div>
        </section>
      </div>

      {/* Karvonen HRR Zones */}
      <section className="vd-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-lg font-semibold">{tr ? 'Karvonen Kalp Atım Hızı Bölgeleri (HRR)' : 'Karvonen Heart Rate Reserve Zones'}</h3>
            <p className="font-mono text-[11px] text-[var(--vd-ink-muted)]">
              RHR {rhr} bpm · HRmax {hrMaxInfo.value} bpm · Karvonen et al. (1957) &amp; Edwards (1993)
            </p>
          </div>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-5">
          {zones.map((z) => (
            <div key={z.zone} className="rounded border border-[var(--vd-rule-soft)] p-3 bg-[var(--vd-surface-alt)]">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold" style={{ color: z.color }}>{z.zone}</span>
                <span className="font-mono text-[10px] text-[var(--vd-ink-muted)]">w={z.edwards}</span>
              </div>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums">{z.minBpm}–{z.maxBpm} bpm</div>
              <div className="mt-0.5 text-[11px] text-[var(--vd-ink-muted)] leading-tight">{tr ? z.labelTr : z.labelEn}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Workout Ledger */}
      <section className="vd-card p-5">
        <h3 className="font-display text-lg font-semibold mb-3">{tr ? 'Antrenman Kayıtları' : 'Workout Ledger'}</h3>
        {!recentWorkouts.length ? (
          <p className="text-sm text-[var(--vd-ink-muted)]">{tr ? 'Kayıtlı antrenman yok.' : 'No workouts logged yet.'}</p>
        ) : (
          <div className="vd-table-wrap" tabIndex={0} role="region" aria-label={tr ? 'Antrenman tablosu' : 'Workouts table'}>
            <table className="vd-table">
              <thead>
                <tr>
                  <th>{tr ? 'Tarih' : 'Date'}</th>
                  <th>{tr ? 'Aktivite' : 'Activity'}</th>
                  <th>{tr ? 'Süre' : 'Duration'}</th>
                  <th>{tr ? 'Ort. KAH' : 'Avg HR'}</th>
                  <th>{tr ? 'Kalori' : 'kcal'}</th>
                  <th>sRPE</th>
                  <th>{tr ? 'Kaynak' : 'Source'}</th>
                </tr>
              </thead>
              <tbody>
                {recentWorkouts.map((w, i) => (
                  <tr key={i} className="vd-cv-row">
                    <th>{String(w.startTime).slice(0, 10)}</th>
                    <td data-label={tr ? 'Aktivite' : 'Activity'}>{w.title || w.type}</td>
                    <td data-label={tr ? 'Süre' : 'Duration'} className="font-mono tabular-nums">{Math.round(w.durationMin)} dk</td>
                    <td data-label={tr ? 'Ort. KAH' : 'Avg HR'} className="font-mono tabular-nums">{w.avgHr ? `${Math.round(w.avgHr)} bpm` : '—'}</td>
                    <td data-label={tr ? 'Kalori' : 'kcal'} className="font-mono tabular-nums">{w.calories ?? '—'}</td>
                    <td data-label="sRPE" className="font-mono tabular-nums">{w.rpe != null ? Math.round(w.durationMin * w.rpe) : '—'}</td>
                    <td data-label={tr ? 'Kaynak' : 'Source'} className="font-mono text-[11px] text-[var(--vd-ink-muted)]">{w.source || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
