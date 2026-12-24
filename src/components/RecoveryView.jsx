import React from 'react';
import { TrendLineChart, ResilienceQuadrant } from './Charts.jsx';
import { BreathingTimer } from './BreathingTimer.jsx';
import { CITATIONS } from '../lib/citations.js';

export function RecoveryView({ lang, selectedDay, recent7, recent30, resilience, onSelectDate }) {
  const tr = lang === 'tr';

  if (!selectedDay) {
    return (
      <div className="vd-card p-6 text-center text-sm text-[var(--vd-ink-muted)]">
        {tr ? 'Otonom analiz için henüz veri yok.' : 'No data available for autonomic analysis.'}
      </div>
    );
  }

  const hrvData = recent30.map((d) => ({
    label: d.date.slice(5), fullDate: d.date,
    value: d.lnRmssd, secondary: d.lnRmssd7dMean, bandLow: d.swcLow, bandHigh: d.swcHigh, alert: d.strainAlert
  }));
  const rhrData = recent30.map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.restingHr }));
  const tempData = recent30.map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.tempDevC, alert: d.tempDevC != null && d.tempDevC >= 0.5 }));
  const respData = recent30.map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.respiratoryRate }));
  const spo2Data = recent30.map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.spo2Pct, alert: d.spo2Pct != null && d.spo2Pct < 94 }));

  // Oura-style 7-Day Symptom Radar Deviation Heatmap
  const radarRows = [
    { key: 'rhr', label: tr ? 'İst. KAH' : 'RHR', getState: (d) => d.zRhr == null ? 'na' : d.zRhr >= 1.0 ? 'major' : d.zRhr >= 0.5 ? 'minor' : 'ok', fmt: (d) => d.restingHr ?? '—' },
    { key: 'hrv', label: 'HRV', getState: (d) => d.zHrv == null ? 'na' : d.zHrv <= -1.0 ? 'major' : d.zHrv <= -0.5 ? 'minor' : 'ok', fmt: (d) => d.hrvRmssdMs ?? '—' },
    { key: 'resp', label: tr ? 'Solunum' : 'Resp', getState: (d) => d.zResp == null ? 'na' : d.zResp >= 1.0 ? 'major' : d.zResp >= 0.5 ? 'minor' : 'ok', fmt: (d) => d.respiratoryRate ?? '—' },
    { key: 'temp', label: 'ΔT (°C)', getState: (d) => d.tempDevC == null ? 'na' : d.tempDevC >= 0.5 ? 'major' : d.tempDevC >= 0.25 ? 'minor' : 'ok', fmt: (d) => d.tempDevC != null ? `${d.tempDevC >= 0 ? '+' : ''}${d.tempDevC}` : '—' },
    { key: 'spo2', label: 'SpO₂ %', getState: (d) => d.spo2Pct == null ? 'na' : d.spo2Pct < 94 ? 'major' : d.spo2Pct < 95.5 ? 'minor' : 'ok', fmt: (d) => d.spo2Pct ?? '—' }
  ];

  const cellCls = (st) =>
    st === 'major' ? 'bg-rose-500/25 border-rose-500/50 text-rose-600 dark:text-rose-300'
      : st === 'minor' ? 'bg-amber-500/20 border-amber-500/40 text-amber-700 dark:text-amber-300'
        : st === 'ok' ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
          : 'bg-[var(--vd-surface-alt)] border-[var(--vd-rule-faint)] text-[var(--vd-ink-muted)]';

  return (
    <div className="space-y-4">
      {/* Oura-style Symptom Radar Heatmap + Resilience Quadrant */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="vd-card p-3.5 sm:p-5 lg:col-span-2 min-w-0 overflow-hidden">
          <h2 className="font-display text-lg font-semibold leading-snug">{tr ? 'Semptom Radarı (7 Gün)' : 'Symptom Radar (7d)'}</h2>
          <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mb-2.5">
            {tr ? 'Yeşil: Bazal · Sarı: Hafif · Kırmızı: Belirgin sapma' : 'Green: Baseline · Amber: Minor · Rose: Major'}
          </p>
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full table-fixed font-mono text-[9px] sm:text-[10px] border-separate border-spacing-0.5 sm:border-spacing-1">
              <thead>
                <tr>
                  <th className="w-14 sm:w-16 text-left text-[var(--vd-ink-muted)] pr-1">Sinyal</th>
                  {recent7.map((d) => (
                    <th key={d.date} className="text-center text-[var(--vd-ink-muted)]">
                      <button type="button" onClick={() => onSelectDate(d.date)} className={d.date === selectedDay.date ? 'text-[var(--vd-accent)] font-bold underline' : ''}>
                        {d.date.slice(8)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {radarRows.map((row) => (
                  <tr key={row.key}>
                    <td className="font-semibold pr-1 truncate">{row.label}</td>
                    {recent7.map((d) => (
                      <td key={d.date} className={`rounded border px-0.5 py-1.5 sm:py-2 text-center tabular-nums truncate ${cellCls(row.getState(d))}`}>
                        {row.fmt(d)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="vd-card p-4 sm:p-5 min-w-0 overflow-hidden">
          <h3 className="font-display text-lg font-semibold mb-1">{tr ? 'Dayanıklılık Haritası' : 'Resilience Map'}</h3>
          <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mb-2">{tr ? 'Yük (ACWR) vs Toparlanma (z)' : 'Load (ACWR) vs Recovery (z)'}</p>
          <ResilienceQuadrant resilience={resilience} lang={lang} />
        </section>
      </div>

      {/* Zero Black-Box Formula Audit */}
      <section className="hw-deck p-5">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-3 border-b border-[#2a2825]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#ff5722]">{tr ? 'SIFIR KARA KUTU // FORMÜL DÖKÜMÜ' : 'ZERO BLACK BOX // FORMULA AUDIT'}</p>
            <h2 className="font-display text-2xl font-semibold text-[#f4f1ea]">
              {tr ? 'Toparlanma İndeksi:' : 'Recovery Index:'} <span className="font-mono tabular-nums">{selectedDay.recoveryScore != null ? `${selectedDay.recoveryScore}/100` : (tr ? 'Yetersiz Veri' : 'Insufficient')}</span>
            </h2>
          </div>
          <span className="font-mono text-[10px] text-[#9b958a]">{selectedDay.date} · normal-CDF(z)</span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs text-[#cfcac0]">
            <thead>
              <tr className="border-b border-[#2a2825] text-[10px] uppercase text-[#8f8a80]">
                <th className="py-2 pr-3">{tr ? 'Bileşen' : 'Component'}</th>
                <th className="py-2 pr-3">{tr ? 'Ölçüm' : 'Value'}</th>
                <th className="py-2 pr-3">{tr ? 'Bazal' : 'Baseline'}</th>
                <th className="py-2 pr-3">z</th>
                <th className="py-2 pr-3">{tr ? 'Skor' : 'Sub'}</th>
                <th className="py-2">{tr ? 'Ağırlık' : 'Wt'}</th>
              </tr>
            </thead>
            <tbody>
              {(selectedDay.recoveryComponents || []).map((c) => (
                <tr key={c.key} className="border-b border-[#201f1c]">
                  <td className="py-2 pr-3 text-[#f4f1ea]">{tr ? c.labelTr : c.labelEn}</td>
                  <td className="py-2 pr-3 tabular-nums">{c.raw}</td>
                  <td className="py-2 pr-3 text-[#9b958a]">{c.baseline}</td>
                  <td className="py-2 pr-3 tabular-nums">{c.z != null ? (c.z >= 0 ? `+${c.z}` : c.z) : '—'}</td>
                  <td className="py-2 pr-3 tabular-nums">{c.score}/100</td>
                  <td className="py-2 tabular-nums">{c.weight != null ? `%${Math.round(c.weight * 100)}` : '—'}</td>
                </tr>
              ))}
              {!selectedDay.recoveryComponents?.length && (
                <tr><td colSpan={6} className="py-3 text-[#9b958a]">{tr ? 'Bazal çizgi için en az 5 günlük veri gerekiyor.' : 'Minimum 5 baseline days required.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Guided Resonance Breathing Timer */}
      <BreathingTimer lang={lang} />

      {/* Biometric Charts Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5">
          <h3 className="font-display text-base font-semibold mb-1">{tr ? 'lnRMSSD, 7g Ort. & SWC Bandı' : 'lnRMSSD & SWC (±0.5 SD)'}</h3>
          <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mb-2">
            CV%: {selectedDay.lnRmssd7dCvPct ?? '—'} · <a href={CITATIONS.plews2013.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">Plews (2013)</a>
          </p>
          <TrendLineChart data={hrvData} color="#ff4d1c" secondaryColor="#10b981" height={165} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>

        <section className="vd-card p-5">
          <h3 className="font-display text-base font-semibold mb-1">{tr ? 'İstirahat Kalp Atım Hızı (bpm)' : 'Resting HR (bpm)'}</h3>
          <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mb-2">{selectedDay.restingHr ?? '—'} bpm</p>
          <TrendLineChart data={rhrData} color="#2563eb" height={165} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>

        <section className="vd-card p-5">
          <h3 className="font-display text-base font-semibold mb-1">{tr ? 'Solunum Hızı (nefes/dk)' : 'Respiratory Rate (rpm)'}</h3>
          <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mb-2">{selectedDay.respiratoryRate ?? '—'} rpm</p>
          <TrendLineChart data={respData} color="#0d9488" height={155} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>

        <section className="vd-card p-5">
          <h3 className="font-display text-base font-semibold mb-1">{tr ? 'Kan Oksijeni SpO₂ (%)' : 'Blood Oxygen SpO₂ (%)'}</h3>
          <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mb-2">{tr ? 'Referans eşik %95+' : 'Watch threshold <95%'}</p>
          <TrendLineChart data={spo2Data} color="#6366f1" targetValue={95} unit="%" height={155} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>

        <section className="vd-card p-5 lg:col-span-2">
          <h3 className="font-display text-base font-semibold mb-1">{tr ? 'Cilt Sıcaklık Sapması (ΔT °C)' : 'Skin Temp Deviation (ΔT °C)'}</h3>
          <TrendLineChart data={tempData} color="#d97706" unit="°" showZeroLine height={155} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>
      </div>
    </div>
  );
}
