import React from 'react';
import { Award, ShieldCheck, AlertTriangle, CalendarHeart, CheckCircle2 } from 'lucide-react';
import { TrendLineChart, ResilienceQuadrant } from './Charts.jsx';
import { BreathingTimer } from './BreathingTimer.jsx';
import { computeHealthMonitor } from '../lib/science.js';
import { fmtPct } from '../lib/format.js';

function localizePctString(str, lang) {
  if (!str || lang === 'tr') return str;
  const s = String(str);
  if (s.startsWith('%')) {
    if (s.endsWith('+')) return `≥${s.slice(1, -1)}%`;
    return `${s.slice(1)}%`;
  }
  return s;
}

function getMonitorDotPosition(key, d) {
  if (!d) return 50;
  let z = 0;
  if (key === 'rhr' && d.zRhr != null) z = d.zRhr;
  else if (key === 'hrv' && d.zHrv != null) z = -d.zHrv;
  else if (key === 'resp' && d.zResp != null) z = d.zResp;
  else if (key === 'temp' && d.tempDevC != null) z = d.tempDevC * 2.2;
  else if (key === 'spo2' && d.spo2Pct != null) z = (97 - d.spo2Pct) * 0.55;
  else return 50;
  return Math.max(8, Math.min(92, 50 + z * 18));
}

export function RecoveryView({
  lang, selectedDay, recent7, recent30, resilience, streaksRecords,
  cycleSummary, profile, onToggleCycleStart, onSelectDate
}) {
  const tr = lang === 'tr';

  if (!selectedDay) {
    return (
      <div className="vd-card p-8 text-center text-sm text-[var(--vd-ink-muted)]">
        {tr ? 'Toparlanma ve sağlık analizi için henüz veri yok.' : 'No data available for recovery analysis yet.'}
      </div>
    );
  }

  const healthMonitor = computeHealthMonitor(selectedDay);
  const hrvData = recent30.map((d) => ({
    label: d.date.slice(5), fullDate: d.date,
    value: d.lnRmssd, secondary: d.lnRmssd7dMean, bandLow: d.swcLow, bandHigh: d.swcHigh, alert: d.strainAlert
  }));
  const rhrData = recent30.map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.restingHr }));
  const respData = recent30.map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.respiratoryRate }));
  const spo2Data = recent30.map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.spo2Pct, alert: d.spo2Pct != null && d.spo2Pct < 94 }));
  const tempData = recent30.map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.tempDevC, alert: d.tempDevC != null && d.tempDevC >= 0.5 }));

  const radarRows = [
    { key: 'rhr', label: tr ? 'Nabız' : 'RHR', getState: (d) => d.zRhr == null ? 'na' : d.zRhr >= 1.0 ? 'major' : d.zRhr >= 0.5 ? 'minor' : 'ok', fmt: (d) => d.restingHr ?? '—' },
    { key: 'hrv', label: 'HRV', getState: (d) => d.zHrv == null ? 'na' : d.zHrv <= -1.0 ? 'major' : d.zHrv <= -0.5 ? 'minor' : 'ok', fmt: (d) => d.hrvRmssdMs ?? '—' },
    { key: 'resp', label: tr ? 'Solunum' : 'Resp', getState: (d) => d.zResp == null ? 'na' : d.zResp >= 1.0 ? 'major' : d.zResp >= 0.5 ? 'minor' : 'ok', fmt: (d) => d.respiratoryRate ?? '—' },
    { key: 'temp', label: 'ΔT °C', getState: (d) => d.tempDevC == null ? 'na' : d.tempDevC >= 0.5 ? 'major' : d.tempDevC >= 0.25 ? 'minor' : 'ok', fmt: (d) => d.tempDevC != null ? `${d.tempDevC >= 0 ? '+' : ''}${d.tempDevC}` : '—' },
    { key: 'spo2', label: 'SpO₂', getState: (d) => d.spo2Pct == null ? 'na' : d.spo2Pct < 94 ? 'major' : d.spo2Pct < 95.5 ? 'minor' : 'ok', fmt: (d) => d.spo2Pct ?? '—' }
  ];

  const cellCls = (st) =>
    st === 'major' ? 'vd-bad' : st === 'minor' ? 'vd-warn' : st === 'ok' ? 'vd-ok' : 'vd-muted';

  const statusBadge = (st) => {
    if (st === 'ok') return <span className="vd-pill vd-ok"><CheckCircle2 size={11} aria-hidden="true" /> {tr ? 'Normal' : 'In Range'}</span>;
    if (st === 'watch') return <span className="vd-pill vd-warn"><AlertTriangle size={11} aria-hidden="true" /> {tr ? 'Hafif Sapma' : 'Minor'}</span>;
    if (st === 'alert') return <span className="vd-pill vd-bad"><AlertTriangle size={11} aria-hidden="true" /> {tr ? 'Belirgin' : 'Elevated'}</span>;
    return <span className="vd-pill vd-muted">{tr ? 'Veri Yok' : 'No Data'}</span>;
  };

  const dotColor = (st) =>
    st === 'ok' ? 'var(--vd-green)' : st === 'watch' ? 'var(--vd-amber)' : st === 'alert' ? 'var(--vd-rose)' : 'var(--vd-ink-muted)';

  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr ? 'Denge & Sağlık İzleme' : 'Recovery & Health Monitor'}</h1>
        <p className="text-xs text-[var(--vd-ink-muted)] mt-0.5 tabular-nums">{selectedDay.date}</p>
      </div>

      {/* Health Monitor 5-signal Baseline Range Strip */}
      <section className="vd-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-[var(--vd-green-text)]" aria-hidden="true" />
            <h2 className="text-base font-semibold">{tr ? 'Sağlık İzleyici (Kişisel Bazal Karşılaştırması)' : 'Health Monitor (Baseline Check)'}</h2>
          </div>
          <span className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Son 28–30 günlük normal aralığına göre' : 'Compared against rolling 28–30d range'}</span>
        </div>
        <div className="vd-metric-strip grid sm:grid-cols-2 lg:grid-cols-5">
          {healthMonitor.map((m) => (
            <div key={m.key} className="vd-metric-cell p-4 space-y-2.5 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? m.labelTr : m.labelEn}</div>
                <div className="text-xl font-bold tabular-nums text-[var(--vd-ink)]">{localizePctString(m.value, lang)}</div>
              </div>
              <div className="vd-range-track" aria-hidden="true">
                <div className="vd-range-band" />
                {m.status !== 'na' && (
                  <div
                    className="vd-range-dot"
                    style={{ left: `${getMonitorDotPosition(m.key, selectedDay)}%`, backgroundColor: dotColor(m.status) }}
                  />
                )}
              </div>
              <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--vd-ink-muted)] tabular-nums">
                <span className="truncate">{m.baseline ? `${tr ? 'Bazal:' : 'Base:'} ${localizePctString(m.baseline, lang)}` : '—'}</span>
                {m.delta && <span className="shrink-0 font-medium">{m.delta}</span>}
              </div>
              <div>{statusBadge(m.status)}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Symptom Radar + Resilience Quadrant */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="vd-card p-4 sm:p-5 lg:col-span-2 min-w-0 space-y-3">
          <div>
            <h2 className="text-base font-semibold">{tr ? 'Semptom Radarı (7 Gün)' : 'Symptom Radar (7 Days)'}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)]">
              {tr ? 'Yeşil: normal · Sarı: hafif sapma · Kırmızı: belirgin sapma (tıbbi tanı değildir).' : 'Green: baseline · Amber: minor · Rose: major deviation (not a diagnosis).'}
            </p>
          </div>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={tr ? '7 günlük semptom radarı tablosu' : '7-day symptom radar table'}>
            <table className="w-full min-w-[364px] text-xs border-separate border-spacing-1">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-[var(--vd-surface)] shadow-[-6px_0_0_0_var(--vd-surface)] pr-2 w-14 sm:w-16 text-left text-[11px] font-medium text-[var(--vd-ink-muted)]">{tr ? 'Sinyal' : 'Metric'}</th>
                  {recent7.map((d) => (
                    <th key={d.date} className="text-center text-[11px] font-medium text-[var(--vd-ink-muted)]">
                      <button
                        type="button"
                        onClick={() => onSelectDate(d.date)}
                        className={`vd-chip px-1.5 py-0.5 rounded-md tabular-nums ${d.date === selectedDay.date ? 'bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] font-bold ring-1 ring-[var(--vd-accent)]/40' : 'hover:bg-[var(--vd-surface-2)]'}`}
                      >
                        {d.date.slice(8)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {radarRows.map((row) => (
                  <tr key={row.key}>
                    <td className="sticky left-0 z-10 bg-[var(--vd-surface)] shadow-[-6px_0_0_0_var(--vd-surface)] pr-2 font-medium text-[var(--vd-ink-2)] whitespace-nowrap text-[11px] sm:text-xs">{row.label}</td>
                    {recent7.map((d) => {
                      const isSel = d.date === selectedDay.date;
                      return (
                        <td
                          key={d.date}
                          className={`rounded-lg py-2 px-1 text-center tabular-nums text-[11px] font-medium whitespace-nowrap transition-colors duration-200 ${cellCls(row.getState(d))} ${isSel ? 'ring-1 ring-[var(--vd-accent)]/60 font-semibold' : ''}`}
                        >
                          {row.fmt(d)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="vd-card p-5 space-y-2.5 min-w-0">
          <div>
            <h2 className="text-base font-semibold">{tr ? 'Dayanıklılık Haritası' : 'Resilience Map'}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Yük dengesi vs toparlanma durumu' : 'Load balance vs recovery state'}</p>
          </div>
          <ResilienceQuadrant resilience={resilience} lang={lang} />
        </section>
      </div>

      {/* Transparent Recovery Breakdown */}
      <section className="vd-card p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold">
            {tr ? 'Toparlanma Skoru Dökümü:' : 'Recovery Breakdown:'}{' '}
            <span className="tabular-nums text-[var(--vd-accent)]">
              {selectedDay.recoveryScore != null ? `${selectedDay.recoveryScore}/100` : (tr ? 'Yetersiz Veri' : 'Insufficient')}
            </span>
          </h2>
          <p className="text-xs text-[var(--vd-ink-muted)]">
            {tr ? 'Skor gizli bir algoritma değildir; mevcut her sensörün kişisel bazalına göre ağırlıklı ortalamasıdır.' : 'Fully transparent weighted average across each sensor’s personal baseline.'}
          </p>
        </div>
        <div className="vd-table-wrap" tabIndex={0} role="region" aria-label={tr ? 'Skor dökümü' : 'Score breakdown'}>
          <table className="vd-table">
            <thead>
              <tr>
                <th scope="col">{tr ? 'Bileşen' : 'Component'}</th>
                <th scope="col">{tr ? 'Ölçüm' : 'Value'}</th>
                <th scope="col">{tr ? 'Kişisel Bazal' : 'Baseline'}</th>
                <th scope="col">{tr ? 'Sapma (z)' : 'z-score'}</th>
                <th scope="col">{tr ? 'Alt Skor' : 'Sub-score'}</th>
                <th scope="col">{tr ? 'Ağırlık' : 'Weight'}</th>
              </tr>
            </thead>
            <tbody>
              {(selectedDay.recoveryComponents || []).map((c) => (
                <tr key={c.key}>
                  <th scope="row">{tr ? c.labelTr : c.labelEn}</th>
                  <td data-label={tr ? 'Ölçüm' : 'Value'} className="tabular-nums">{localizePctString(c.raw, lang)}</td>
                  <td data-label={tr ? 'Bazal' : 'Baseline'} className="text-[var(--vd-ink-muted)] tabular-nums">{localizePctString(tr ? c.baseline : (c.baselineEn || c.baseline), lang)}</td>
                  <td data-label="z" className="tabular-nums">{c.z != null ? (c.z >= 0 ? `+${c.z}` : c.z) : '—'}</td>
                  <td data-label={tr ? 'Alt Skor' : 'Sub'} className="tabular-nums font-semibold">{c.score}/100</td>
                  <td data-label={tr ? 'Ağırlık' : 'Weight'} className="tabular-nums">{c.weight != null ? fmtPct(Math.round(c.weight * 100), lang) : '—'}</td>
                </tr>
              ))}
              {!selectedDay.recoveryComponents?.length && (
                <tr><td colSpan={6} className="text-[var(--vd-ink-muted)]">{tr ? 'Bazal aralık oluşturmak için en az 5 günlük veri gerekiyor.' : 'At least 5 baseline days required.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Optional Cycle Insights (strictly opt-in via Profile!) */}
      {profile?.cycleTrackingEnabled && (
        <section className="vd-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarHeart size={18} className="text-[var(--vd-rose-text)]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold">{tr ? 'Döngü & Cilt Sıcaklığı Takibi' : 'Cycle & Temperature Insights'}</h2>
                <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Yalnızca farkındalık amaçlıdır; doğum kontrolü veya tıbbi tanı için kullanılmaz.' : 'Awareness tracking only; not for contraception or clinical diagnosis.'}</p>
              </div>
            </div>
            <button
              type="button"
              aria-pressed={Boolean(selectedDay.cycleStart)}
              onClick={() => onToggleCycleStart(selectedDay.date)}
              className={selectedDay.cycleStart ? 'vd-btn-primary text-xs' : 'vd-btn text-xs'}
            >
              {selectedDay.cycleStart ? (tr ? 'Döngü 1. Gün İşaretli' : 'Day 1 Logged') : (tr ? 'Bugünü 1. Gün İşaretle' : 'Log Period Day 1')}
            </button>
          </div>
          {cycleSummary ? (
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="vd-well p-3"><div className="text-[var(--vd-ink-muted)]">{tr ? 'Tahmini Gün' : 'Cycle Day'}</div><strong className="text-lg tabular-nums block mt-0.5">{cycleSummary.cycleDay ?? '—'}</strong></div>
              <div className="vd-well p-3"><div className="text-[var(--vd-ink-muted)]">{tr ? 'Evre Eğilimi' : 'Phase Trend'}</div><strong className="text-sm block mt-1">{tr ? cycleSummary.phase.tr : cycleSummary.phase.en}</strong></div>
              <div className="vd-well p-3"><div className="text-[var(--vd-ink-muted)]">{tr ? 'Tahmini Sonraki Başlangıç' : 'Est. Next Start'}</div><strong className="text-sm tabular-nums block mt-1">{cycleSummary.nextExpectedDate} ({cycleSummary.estimatedLengthDays}{tr ? 'g' : 'd'})</strong></div>
            </div>
          ) : (
            <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'İlk döngü başlangıç gününü işaretleyerek cilt sıcaklığı ve döngü takibini başlatabilirsin.' : 'Log your first cycle start day to enable temperature phase tracking.'}</p>
          )}
        </section>
      )}

      {/* Streaks & Records + Breathwork */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award size={18} className="text-[var(--vd-accent)]" aria-hidden="true" />
            <h2 className="text-base font-semibold">{tr ? 'Seriler & Kişisel Rekorlar' : 'Streaks & Personal Records'}</h2>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { label: tr ? '≥7 sa Uyku' : '≥7h Sleep', val: `${streaksRecords.streaks.sleepStreak}${tr ? 'g' : 'd'}` },
              { label: tr ? 'Adım Hedefi' : 'Steps Goal', val: `${streaksRecords.streaks.stepsStreak}${tr ? 'g' : 'd'}` },
              { label: tr ? 'Günlük Kayıt' : 'Journal', val: `${streaksRecords.streaks.journalStreak}${tr ? 'g' : 'd'}` }
            ].map((s, i) => (
              <div key={i} className="vd-well p-3 text-center">
                <div className="text-2xl font-bold tabular-nums text-[var(--vd-accent)]">{s.val}</div>
                <div className="text-[11px] text-[var(--vd-ink-muted)] mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="vd-well px-3 py-2 flex justify-between gap-2"><span className="text-[var(--vd-ink-muted)]">{tr ? 'En İyi HRV' : 'Best HRV'}</span><strong className="tabular-nums">{streaksRecords.records.bestHrv ? `${streaksRecords.records.bestHrv.value} ms` : '—'}</strong></div>
            <div className="vd-well px-3 py-2 flex justify-between gap-2"><span className="text-[var(--vd-ink-muted)]">{tr ? 'En Düşük Nabız' : 'Lowest RHR'}</span><strong className="tabular-nums">{streaksRecords.records.lowRhr ? `${streaksRecords.records.lowRhr.value} bpm` : '—'}</strong></div>
            <div className="vd-well px-3 py-2 flex justify-between gap-2"><span className="text-[var(--vd-ink-muted)]">{tr ? 'En Uzun Uyku' : 'Longest Sleep'}</span><strong className="tabular-nums">{streaksRecords.records.bestSleep ? `${streaksRecords.records.bestSleep.value} ${tr ? 'sa' : 'h'}` : '—'}</strong></div>
            <div className="vd-well px-3 py-2 flex justify-between gap-2"><span className="text-[var(--vd-ink-muted)]">{tr ? 'En Yüksek Yük' : 'Peak Load'}</span><strong className="tabular-nums">{streaksRecords.records.maxTrimp ? `${streaksRecords.records.maxTrimp.value}` : '—'}</strong></div>
          </div>
        </section>

        <BreathingTimer lang={lang} />
      </div>

      {/* 30-Day Biometric Trends */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5 space-y-2">
          <div className="flex justify-between items-baseline">
            <h2 className="text-base font-semibold">{tr ? 'HRV (lnRMSSD, 30 Gün)' : 'HRV (lnRMSSD, 30 Days)'}</h2>
            <span className="text-xs text-[var(--vd-ink-muted)] tabular-nums">CV: {fmtPct(selectedDay.lnRmssd7dCvPct, lang)}</span>
          </div>
          <TrendLineChart lang={lang} data={hrvData} color="var(--vd-accent)" secondaryColor="var(--vd-green)" height={168} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>

        <section className="vd-card p-5 space-y-2">
          <div className="flex justify-between items-baseline">
            <h2 className="text-base font-semibold">{tr ? 'Dinlenme Nabzı (30 Gün)' : 'Resting HR (30 Days)'}</h2>
            <span className="text-xs text-[var(--vd-ink-muted)] tabular-nums">{selectedDay.restingHr != null ? `${selectedDay.restingHr} bpm` : '—'}</span>
          </div>
          <TrendLineChart lang={lang} data={rhrData} color="var(--vd-sleep)" height={168} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>

        <section className="vd-card p-5 space-y-2">
          <h2 className="text-base font-semibold">{tr ? 'Solunum Hızı (nefes/dk)' : 'Respiratory Rate (rpm)'}</h2>
          <TrendLineChart lang={lang} data={respData} color="var(--vd-teal)" height={158} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>

        <section className="vd-card p-5 space-y-2">
          <h2 className="text-base font-semibold">{tr ? 'Kan Oksijeni SpO₂ (%)' : 'Blood Oxygen SpO₂ (%)'}</h2>
          <TrendLineChart lang={lang} data={spo2Data} color="var(--vd-indigo)" targetValue={95} unit="%" height={158} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>

        <section className="vd-card p-5 lg:col-span-2 space-y-2">
          <h2 className="text-base font-semibold">{tr ? 'Cilt Sıcaklık Sapması (ΔT °C)' : 'Skin Temperature Deviation (ΔT °C)'}</h2>
          <TrendLineChart lang={lang} data={tempData} color="var(--vd-amber)" unit="°" showZeroLine height={158} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
        </section>
      </div>
    </div>
  );
}
