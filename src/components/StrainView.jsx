import React from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { TrendLineChart, MiniBarChart, IntradayHrChart } from './Charts.jsx';
import { computeKarvonenZones, computeHrMax, estimateVo2MaxUth, computeBmrMifflin, computeVo2FitnessTier } from '../lib/science.js';
import { CITATIONS } from '../lib/citations.js';

export function StrainView({ lang, selectedDay, recent30, workouts, arousal, azm, profile, onSelectDate, onOpenManual, onDeleteWorkout }) {
  const tr = lang === 'tr';
  const hrMaxInfo = computeHrMax(profile?.age, profile?.measuredHrMax);
  const rhr = selectedDay?.restingHr ?? 60;
  const zones = computeKarvonenZones(hrMaxInfo.value, rhr);

  const directVo2 = [...(recent30 || [])].reverse().find((d) => d.vo2Max != null)?.vo2Max ?? null;
  const uthVo2 = selectedDay?.restingHr ? estimateVo2MaxUth(hrMaxInfo.value, selectedDay.restingHr) : null;
  const vo2Shown = directVo2 ?? uthVo2;
  const vo2Tier = vo2Shown != null ? computeVo2FitnessTier(vo2Shown, profile?.age, profile?.sex) : null;

  const latestWeight = [...(recent30 || [])].reverse().find((d) => d.weightKg != null)?.weightKg ?? profile?.weightKg;
  const bmr = computeBmrMifflin({ weightKg: latestWeight, heightCm: profile?.heightCm, age: profile?.age, sex: profile?.sex });

  const trimpBars = (recent30 || []).slice(-14).map((d) => ({
    label: d.date, shortLabel: d.date.slice(8),
    value: d.totalTrimp,
    color: d.dayStrain >= 14 ? '#e11d48' : d.dayStrain >= 10 ? '#ff4d1c' : '#3b82f6',
    selected: d.date === selectedDay?.date
  }));

  const acwrData = (recent30 || []).map((d) => ({
    label: d.date.slice(5), fullDate: d.date, value: d.acwr, bandLow: 0.8, bandHigh: 1.3, alert: d.acwr != null && (d.acwr > 1.5 || d.acwr < 0.7)
  }));

  const weightData = (recent30 || []).map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.weightKg }));
  const recentWorkouts = [...(workouts || [])].sort((a, b) => new Date(b.startTime) - new Date(a.startTime)).slice(0, 25);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="vd-card p-4">
          <div className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">HRmax ({hrMaxInfo.method === 'measured' ? (tr ? 'Ölçülen' : 'Meas.') : 'Tanaka'})</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{hrMaxInfo.value} bpm</div>
          <div className="font-mono text-[10px] text-[var(--vd-ink-muted)]">208 − 0.7×{profile.age}</div>
        </div>
        <div className="vd-card p-4">
          <div className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Aktif Bölge Dk (7g)' : 'Weekly AZM'}</div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums whitespace-nowrap text-[var(--vd-accent)]">{azm.weeklyAzm} / {azm.goal}</div>
          <div className="font-mono text-[10px] text-[var(--vd-ink-muted)]">WHO 2020 · {azm.pct}%</div>
        </div>
        <div className="vd-card p-4">
          <div className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'VO₂max (FRIEND)' : 'VO₂max'}</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums" style={{ color: vo2Tier?.color }}>{vo2Shown != null ? (directVo2 != null ? vo2Shown : `~${vo2Shown}`) : '—'}</div>
          <div className="font-mono text-[10px] text-[var(--vd-ink-muted)] truncate">{vo2Tier ? (tr ? vo2Tier.tierTr : vo2Tier.tierEn) : '—'} {directVo2 == null && vo2Shown != null ? '(Uth*)' : ''}</div>
        </div>
        <div className="vd-card p-4">
          <div className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'BMR / Toplam kcal' : 'BMR / TDEE'}</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{bmr ?? '—'}</div>
          <div className="font-mono text-[10px] text-[var(--vd-ink-muted)]">{selectedDay?.totalKcal ? `${tr ? 'Cihaz:' : 'Device:'} ${selectedDay.totalKcal}` : (bmr ? 'Mifflin–St Jeor' : (tr ? 'Profilde boy/kg gir' : 'Add ht/wt in Sync'))}</div>
        </div>
      </div>

      {/* Intraday 24h HR & Physiological Arousal (renders REAL 3,400+ Oppo Watch X3 HR samples!) */}
      <section className="vd-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div>
            <h2 className="font-display text-lg font-semibold">{tr ? 'Gün İçi Nabız & Stres/Aktivasyon Zaman Çizelgesi' : 'Intraday HR & Arousal Timeline'}</h2>
            <p className="font-mono text-[10px] text-[var(--vd-ink-muted)]">
              {selectedDay?.date} · {tr ? 'Optik KAH egzersiz/kafein/sıcaklık etkisini psikolojik stresten ayıramaz.' : 'Optical HR reflects arousal; cannot isolate psychological stress from activity/heat.'}
            </p>
          </div>
        </div>
        <IntradayHrChart arousal={arousal} restingHr={rhr} lang={lang} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5">
          <h3 className="font-display text-base font-semibold mb-1">{tr ? '14 Gün Banister TRIMP Yükü' : '14d Banister TRIMP Load'}</h3>
          <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mb-2">Banister (1991) · Day Strain 0–21 log</p>
          <MiniBarChart items={trimpBars} maxVal={180} height={155} onSelectItem={(it) => onSelectDate(it.label)} />
        </section>

        <section className="vd-card p-5">
          <h3 className="font-display text-base font-semibold mb-1">{tr ? 'Akut:Kronik Yük Oranı (EWMA ACWR)' : 'EWMA ACWR'}</h3>
          <TrendLineChart data={acwrData} color="#ff4d1c" height={140} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
          <div className="mt-2 flex items-start gap-2 rounded bg-amber-500/10 border border-amber-500/35 p-2.5 text-[11px]">
            <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-500" />
            <span>
              <strong>Impellizzeri et al. (2020):</strong> {tr ? CITATIONS.impellizzeri2020.noteTr : CITATIONS.impellizzeri2020.noteEn}{' '}
              <a href={CITATIONS.impellizzeri2020.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">DOI</a>
            </span>
          </div>
        </section>
      </div>

      {/* Karvonen Zones + Weight Trend */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="vd-card p-5 lg:col-span-3">
          <h3 className="font-display text-lg font-semibold mb-2">{tr ? 'Karvonen HRR Bölgeleri' : 'Karvonen HRR Zones'}</h3>
          <div className="grid gap-2 sm:grid-cols-5">
            {zones.map((z) => (
              <div key={z.zone} className="rounded-lg border border-[var(--vd-rule-soft)] p-2.5 bg-[var(--vd-surface-alt)]">
                <div className="flex items-center justify-between"><span className="font-mono text-xs font-bold" style={{ color: z.color }}>{z.zone}</span><span className="font-mono text-[9px] text-[var(--vd-ink-muted)]">w={z.edwards}</span></div>
                <div className="mt-1 font-mono text-xs font-bold tabular-nums">{z.minBpm}–{z.maxBpm}</div>
                <div className="mt-0.5 text-[10px] text-[var(--vd-ink-muted)] leading-tight">{tr ? z.labelTr : z.labelEn}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="vd-card p-5 lg:col-span-2">
          <h3 className="font-display text-lg font-semibold mb-2">{tr ? 'Kilo Eğilimi (kg)' : 'Weight Trend (kg)'}</h3>
          <TrendLineChart data={weightData} color="#0d9488" height={120} unit=" kg" />
        </section>
      </div>

      {/* Workout Ledger */}
      <section className="vd-card p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-display text-lg font-semibold">{tr ? 'Antrenman Kayıtları' : 'Workout Ledger'}</h3>
          <button type="button" onClick={onOpenManual} className="keycap-orange px-3 py-1.5 text-xs font-semibold">
            <Plus size={14} /> {tr ? 'Ekle' : 'Log'}
          </button>
        </div>
        {!recentWorkouts.length ? (
          <p className="text-sm text-[var(--vd-ink-muted)]">{tr ? 'Kayıtlı antrenman yok.' : 'No workouts logged yet.'}</p>
        ) : (
          <div className="vd-table-wrap" tabIndex={0} role="region" aria-label="Workouts">
            <table className="vd-table">
              <thead><tr><th>{tr ? 'Tarih' : 'Date'}</th><th>{tr ? 'Aktivite' : 'Activity'}</th><th>{tr ? 'Süre' : 'Dur'}</th><th>{tr ? 'Ort. KAH' : 'Avg HR'}</th><th>kcal</th><th>{tr ? 'Kaynak' : 'Source'}</th><th></th></tr></thead>
              <tbody>
                {recentWorkouts.map((w, i) => (
                  <tr key={i}>
                    <th>{String(w.startTime).slice(0, 10)}</th>
                    <td data-label={tr ? 'Aktivite' : 'Activity'}>{w.title || w.type}</td>
                    <td data-label={tr ? 'Süre' : 'Dur'} className="font-mono tabular-nums">{Math.round(w.durationMin)} dk</td>
                    <td data-label="HR" className="font-mono tabular-nums">{w.avgHr ? `${Math.round(w.avgHr)} bpm` : '—'}</td>
                    <td data-label="kcal" className="font-mono tabular-nums">{w.calories ?? '—'}</td>
                    <td data-label="Src" className="font-mono text-[10px] text-[var(--vd-ink-muted)]">{w.source || '—'}</td>
                    <td>
                      {w.source === 'manual-entry' && (
                        <button type="button" onClick={() => onDeleteWorkout(w.startTime)} className="text-rose-500 p-1 hover:bg-rose-500/10 rounded" aria-label="Delete">
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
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
