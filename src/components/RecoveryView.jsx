import React from 'react';
import { TrendLineChart } from './Charts.jsx';
import { CITATIONS } from '../lib/citations.js';

export function RecoveryView({ lang, latest, recent30 }) {
  const tr = lang === 'tr';

  if (!latest) {
    return (
      <div className="vd-card p-6 text-center text-sm text-[var(--vd-ink-muted)]">
        {tr ? 'Otonom analiz için henüz veri yok.' : 'No data available for autonomic analysis.'}
      </div>
    );
  }

  const hrvData = recent30.map((d) => ({
    label: d.date.slice(5),
    value: d.lnRmssd,
    secondary: d.lnRmssd7dMean,
    bandLow: d.swcLow,
    bandHigh: d.swcHigh,
    alert: d.strainAlert
  }));

  const rhrData = recent30.map((d) => ({ label: d.date.slice(5), value: d.restingHr }));
  const tempData = recent30.map((d) => ({ label: d.date.slice(5), value: d.tempDevC, alert: d.tempDevC != null && d.tempDevC >= 0.5 }));

  return (
    <div className="space-y-5">
      {/* Transparent Formula Audit */}
      <section className="hw-deck p-5">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-3 border-b border-[#2a2825]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#ff5722]">
              {tr ? 'SIFIR KARA KUTU // ŞEFFAF FORMÜL DÖKÜMÜ' : 'ZERO BLACK BOX // TRANSPARENT FORMULA AUDIT'}
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#f4f1ea]">
              {tr ? 'Toparlanma İndeksi:' : 'Recovery Index:'}{' '}
              <span className="font-mono tabular-nums">{latest.recoveryScore != null ? `${latest.recoveryScore}/100` : (tr ? 'Yetersiz Veri' : 'Insufficient')}</span>
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#9b958a]">
            {tr ? 'Ağırlıklı normal-CDF(z) özeti · ≥2 alan gerekli' : 'Weighted normal-CDF(z) · requires ≥2 domains'}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs text-[#cfcac0]">
            <thead>
              <tr className="border-b border-[#2a2825] text-[10px] uppercase text-[#8f8a80]">
                <th className="py-2 pr-3">{tr ? 'Bileşen' : 'Component'}</th>
                <th className="py-2 pr-3">{tr ? 'Ölçüm' : 'Value'}</th>
                <th className="py-2 pr-3">{tr ? 'Bazal' : 'Baseline'}</th>
                <th className="py-2 pr-3">z-skor</th>
                <th className="py-2 pr-3">{tr ? 'Alt Skor' : 'Sub-score'}</th>
                <th className="py-2">{tr ? 'Ağırlık' : 'Weight'}</th>
              </tr>
            </thead>
            <tbody>
              {(latest.recoveryComponents || []).map((c) => (
                <tr key={c.key} className="border-b border-[#201f1c]">
                  <td className="py-2 pr-3 font-medium text-[#f4f1ea]">{tr ? c.labelTr : c.labelEn}</td>
                  <td className="py-2 pr-3 tabular-nums">{c.raw}</td>
                  <td className="py-2 pr-3 text-[#9b958a]">{c.baseline}</td>
                  <td className="py-2 pr-3 tabular-nums">{c.z != null ? (c.z >= 0 ? `+${c.z}` : c.z) : '—'}</td>
                  <td className="py-2 pr-3 tabular-nums">{c.score}/100</td>
                  <td className="py-2 tabular-nums">{c.weight != null ? `%${Math.round(c.weight * 100)}` : '—'}</td>
                </tr>
              ))}
              {!latest.recoveryComponents?.length && (
                <tr>
                  <td colSpan={6} className="py-3 text-[#9b958a]">
                    {tr ? 'Henüz yeterli bazal gün (min 5 gün) oluşmadı.' : 'Not enough baseline days yet (minimum 5 days).'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-[#8f8a80]">
          {tr
            ? 'Whoop ve Oura’nın tescilli kapalı puanlarının aksine, VitalDeck her bir z-skoru, bazal pencereyi ve ağırlığı açıkça gösterir. Bu indeks klinik tanı değildir.'
            : 'Unlike proprietary Whoop/Oura scores, VitalDeck exposes every z-score, baseline window, and weight. Not a medical diagnosis.'}
        </p>
      </section>

      {/* HRV Trend */}
      <section className="vd-card p-5">
        <div className="flex flex-wrap justify-between gap-2 mb-2">
          <div>
            <h3 className="font-display text-lg font-semibold">
              {tr ? 'lnRMSSD, 7-Günlük Ortalama & SWC Bandı (±0.5 SD)' : 'lnRMSSD, 7-Day Rolling Mean & SWC (±0.5 SD)'}
            </h3>
            <p className="font-mono text-[11px] text-[var(--vd-ink-muted)]">
              7g CV%: {latest.lnRmssd7dCvPct != null ? `%${latest.lnRmssd7dCvPct}` : '—'} ·{' '}
              <a href={CITATIONS.plews2013.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">Plews (2013)</a> ·{' '}
              <a href={CITATIONS.shaffer2017.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">Shaffer &amp; Ginsberg (2017)</a>
            </p>
          </div>
        </div>
        <TrendLineChart data={hrvData} color="#ff4d1c" secondaryColor="#10b981" height={195} ariaLabel="30 day lnRMSSD" />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5">
          <h3 className="font-display text-lg font-semibold mb-1">{tr ? 'İstirahat Kalp Atım Hızı (bpm)' : 'Resting Heart Rate (bpm)'}</h3>
          <p className="font-mono text-[11px] text-[var(--vd-ink-muted)] mb-2">
            {tr ? 'Güncel:' : 'Latest:'} {latest.restingHr ?? '—'} bpm {latest.zRhr != null ? `(${latest.zRhr >= 0 ? '+' : ''}${latest.zRhr} SD)` : ''}
          </p>
          <TrendLineChart data={rhrData} color="#2563eb" height={165} ariaLabel="Resting HR trend" />
        </section>

        <section className="vd-card p-5">
          <h3 className="font-display text-lg font-semibold mb-1">{tr ? 'Cilt Sıcaklık Sapması (ΔT °C)' : 'Skin Temperature Deviation (ΔT °C)'}</h3>
          <p className="font-mono text-[11px] text-[var(--vd-ink-muted)] mb-2">
            {tr ? '30g kişisel medyana göre; ≥+0.5°C uyarı eşiği' : 'Relative to 30d personal median; ≥+0.5°C watch threshold'}
          </p>
          <TrendLineChart data={tempData} color="#d97706" unit="°" showZeroLine height={165} ariaLabel="Skin temperature deviation" />
        </section>
      </div>
    </div>
  );
}
