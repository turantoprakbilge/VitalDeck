import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, HeartPulse, Moon, Flame, Activity, Sparkles } from 'lucide-react';
import { RadialGauge, TrendLineChart, MiniBarChart } from './Charts.jsx';
import { SafeMarkdown } from './SafeMarkdown.jsx';
import { JOURNAL_TAGS } from '../lib/schema.js';

export function TodayView({
  t,
  lang,
  latest,
  recent14,
  sleepDebt,
  sri,
  briefing,
  hasData,
  onNavigate,
  onToggleJournalTag,
  onEnableDemo
}) {
  const tr = lang === 'tr';
  const [showNote, setShowNote] = useState(false);

  if (!hasData) {
    return (
      <div className="mx-auto max-w-3xl space-y-5 py-6">
        <section className="hw-deck p-6 sm:p-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff5722] font-semibold">
            {tr ? 'VITALDECK // TELEMETRİ HAZIR' : 'VITALDECK // TELEMETRY READY'}
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#f4f1ea]">
            {t.noDataTitle}
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#cfcac0]">
            {t.noDataBody}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => onNavigate('connect')} className="keycap-orange px-4 py-2.5 text-sm font-semibold">
              {t.goConnect} <ArrowRight size={16} />
            </button>
            <button type="button" onClick={onEnableDemo} className="hw-key px-4 py-2.5 text-sm font-medium">
              {t.demoEnable}
            </button>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          {[
            {
              title: tr ? 'Oppo Watch X3 → Health Connect' : 'Oppo Watch X3 → Health Connect',
              body: tr
                ? 'OHealth uygulamasındaki Profil → Veri Paylaşımı → Health Connect köprüsüyle Android’de yerel, şifreli okuma.'
                : 'Read natively on Android via OHealth → Profile → Data Sharing → Health Connect.'
            },
            {
              title: tr ? 'Akademik & Şeffaf Hesaplama' : 'Peer-Reviewed & Transparent',
              body: tr
                ? 'lnRMSSD (Plews 2013), SRI (Phillips 2017), NSF (Ohayon 2017), Banister TRIMP & Impellizzeri (2020) eleştirisiyle birlikte.'
                : 'lnRMSSD (Plews 2013), SRI (Phillips 2017), NSF (Ohayon 2017), Banister TRIMP with Impellizzeri (2020) critique.'
            },
            {
              title: tr ? 'Telefon ↔ Masaüstü Senkronizasyon' : 'Phone ↔ Desktop Sync',
              body: tr
                ? 'Bulut yok, abonelik yok. Tailscale veya ev Wi-Fi ağı üzerinden tek tıkla eşleştirmeli yerel aktarım.'
                : 'No cloud, no subscription. One-tap paired LAN/Tailscale transfer to your Windows desktop app.'
            }
          ].map((item, i) => (
            <div key={i} className="vd-card p-4">
              <div className="font-mono text-[10px] text-[var(--vd-accent)] uppercase tracking-widest mb-1">0{i + 1}</div>
              <h3 className="font-display text-base font-semibold">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--vd-ink-muted)]">{item.body}</p>
            </div>
          ))}
        </section>
      </div>
    );
  }

  const recoveryColor =
    latest.recoveryZone === 'green'
      ? '#10b981'
      : latest.recoveryZone === 'yellow'
        ? '#f59e0b'
        : latest.recoveryZone === 'red'
          ? '#e11d48'
          : '#6b7280';

  const recoveryLabel =
    latest.recoveryZone === 'green'
      ? (tr ? 'YÜKSEK HAZIRLIK' : 'HIGH READINESS')
      : latest.recoveryZone === 'yellow'
        ? (tr ? 'ORTA / DENGELİ' : 'MODERATE')
        : latest.recoveryZone === 'red'
          ? (tr ? 'DÜŞÜK / DİNLEN' : 'LOW / RECOVER')
          : t.insufficient;

  const hrvTrend = recent14.map((d) => ({
    label: d.date.slice(5),
    value: d.lnRmssd,
    secondary: d.lnRmssd7dMean,
    bandLow: d.swcLow,
    bandHigh: d.swcHigh,
    alert: d.strainAlert
  }));

  const sleepBars = recent14.map((d) => ({
    label: d.date,
    shortLabel: d.date.slice(8),
    value: d.sleepMin != null ? Number((d.sleepMin / 60).toFixed(1)) : null,
    color: d.sleepMin >= 420 ? '#2563eb' : '#f59e0b'
  }));

  return (
    <div className="space-y-5">
      {/* Multi-signal physiological deviation notice */}
      {latest.strainAlert && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="text-rose-500 shrink-0 mt-0.5" size={18} />
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-rose-500">
              {tr ? 'Çoklu Fizyolojik Sapma Uyarısı' : 'Multi-Signal Physiological Deviation'}
            </p>
            <p className="mt-1 text-sm text-[var(--vd-ink-secondary)]">
              {latest.anomalyFlags.map((f) => (tr ? f.tr : f.en)).join(' · ')} —{' '}
              {tr
                ? 'Aynı anda ≥2 sinyalde bazal dışı sapma var. Ağır antrenmanı azaltıp dinlenme/sıvı alımını gözden geçirin. (Klinik tanı değildir.)'
                : '≥2 concurrent deviations from personal baseline detected. Consider prioritizing rest/hydration. (Not a medical diagnosis.)'}
            </p>
          </div>
        </div>
      )}

      {/* Recessed Matte-Carbon Telemetry Deck */}
      <section className="hw-deck p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#2a2825]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#ff5722] font-semibold">
              {tr ? 'CANLI FİZYOLOJİK KONSOL' : 'LIVE PHYSIOLOGY DECK'} · {latest.date}
            </p>
            <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#f4f1ea]">
              {tr ? 'Günlük Hazırlık & Yük Özeti' : 'Daily Readiness & Load'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#9b958a]">
            <span className="inline-flex items-center gap-1.5 rounded bg-[#1d1c1a] border border-[#2e2c28] px-2.5 py-1">
              <span className="h-2 w-2 rounded-full bg-[#10b981]" />
              {latest.origins.join(', ') || '—'}
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-6 justify-items-center">
          <button type="button" onClick={() => onNavigate('recovery')} className="hover:opacity-90 transition-opacity">
            <RadialGauge
              value={latest.recoveryScore}
              max={100}
              label={t.recovery}
              sublabel={recoveryLabel}
              color={recoveryColor}
              unit="%"
            />
          </button>
          <button type="button" onClick={() => onNavigate('sleep')} className="hover:opacity-90 transition-opacity">
            <RadialGauge
              value={latest.sleepScore}
              max={100}
              label={t.sleepScore}
              sublabel={latest.sleepMin != null ? `${(latest.sleepMin / 60).toFixed(1)} sa` : t.insufficient}
              color="#60a5fa"
              unit=""
            />
          </button>
          <button type="button" onClick={() => onNavigate('strain')} className="hover:opacity-90 transition-opacity">
            <RadialGauge
              value={latest.dayStrain}
              max={21}
              label={t.dayStrain}
              sublabel={latest.hasLoadData ? `TRIMP ${latest.totalTrimp}` : t.insufficient}
              color="#ff5722"
            />
          </button>
        </div>

        {/* Recessed telemetry well strip */}
        <div className="mt-6 hw-well p-3 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {[
            { icon: HeartPulse, label: t.rhr, val: latest.restingHr != null ? `${latest.restingHr} bpm` : '—', meta: latest.zRhr != null ? `${latest.zRhr >= 0 ? '+' : ''}${latest.zRhr} SD` : '' },
            { icon: Activity, label: t.hrv, val: latest.hrvRmssdMs != null ? `${latest.hrvRmssdMs} ms` : '—', meta: latest.lnRmssd != null ? `ln ${latest.lnRmssd}` : '' },
            { icon: Moon, label: tr ? 'Uyku Süresi' : 'Sleep', val: latest.sleepMin != null ? `${(latest.sleepMin / 60).toFixed(1)} sa` : '—', meta: latest.sleepEfficiencyPct != null ? `%${latest.sleepEfficiencyPct}` : '' },
            { icon: Flame, label: t.skinTemp, val: latest.tempDevC != null ? `${latest.tempDevC >= 0 ? '+' : ''}${latest.tempDevC}°C` : '—', meta: tr ? 'medyan ΔT' : 'vs median' },
            { icon: Activity, label: t.spo2, val: latest.spo2Pct != null ? `${latest.spo2Pct}%` : '—', meta: latest.respiratoryRate != null ? `${latest.respiratoryRate} rpm` : '' },
            { icon: CheckCircle2, label: t.steps, val: latest.steps != null ? latest.steps.toLocaleString('tr-TR') : '—', meta: latest.activeKcal != null ? `${latest.activeKcal} kcal` : '' }
          ].map((m, idx) => (
            <div key={idx} className="min-w-0 px-1.5">
              <div className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#9b958a]">
                <m.icon size={11} className="text-[#ff5722] shrink-0" />
                <span className="truncate">{m.label}</span>
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#f4f1ea] tabular-nums">{m.val}</div>
              {m.meta && <div className="font-mono text-[10px] text-[#8f8a80]">{m.meta}</div>}
            </div>
          ))}
        </div>
      </section>

      {/* 14-day Trend Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="font-display text-base font-semibold">{tr ? 'lnRMSSD & 7g Ortalama + SWC Bandı' : 'lnRMSSD & 7d Rolling + SWC Band'}</h3>
              <p className="font-mono text-[10px] text-[var(--vd-ink-muted)]">Plews et al. (2013) · SWC = ±0.5 SD</p>
            </div>
            <button type="button" onClick={() => onNavigate('recovery')} className="font-mono text-[11px] text-[var(--vd-accent)] hover:underline">
              {tr ? 'Detay →' : 'Detail →'}
            </button>
          </div>
          <TrendLineChart data={hrvTrend} color="#ff4d1c" secondaryColor="#10b981" ariaLabel="lnRMSSD 14 day trend" />
        </section>

        <section className="vd-card p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="font-display text-base font-semibold">{tr ? 'Son 14 Gece Uyku Süresi (saat)' : 'Last 14 Nights Sleep (hours)'}</h3>
              <p className="font-mono text-[10px] text-[var(--vd-ink-muted)]">
                AASM ≥7.0 sa (Watson 2015) · {sleepDebt ? `${tr ? 'Borç' : 'Debt'}: ${(sleepDebt.debtMinutes / 60).toFixed(1)} sa` : '—'}
                {sri ? ` · SRI: ${sri.sri}` : ''}
              </p>
            </div>
            <button type="button" onClick={() => onNavigate('sleep')} className="font-mono text-[11px] text-[var(--vd-accent)] hover:underline">
              {tr ? 'Uyku Lab →' : 'Sleep Lab →'}
            </button>
          </div>
          <MiniBarChart items={sleepBars} maxVal={10} unit="h" height={152} />
        </section>
      </div>

      {/* Scientific Briefing & Quick Daily Journal */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="vd-card p-5 lg:col-span-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-[var(--vd-accent)]" />
              <h3 className="font-display text-lg font-semibold">{tr ? 'Kanıta Dayalı Sabah Özeti' : 'Evidence-Based Morning Briefing'}</h3>
            </div>
            <button type="button" onClick={() => onNavigate('insights')} className="font-mono text-[11px] text-[var(--vd-accent)] hover:underline">
              {tr ? 'AI Koça Sor →' : 'Ask AI Coach →'}
            </button>
          </div>
          <SafeMarkdown text={briefing} />
          <p className="mt-3 pt-2 border-t border-[var(--vd-rule-faint)] font-mono text-[10px] text-[var(--vd-ink-muted)]">
            {t.notDiagnosis}
          </p>
        </section>

        <section className="vd-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-display text-lg font-semibold">{tr ? 'Günlük Davranış Etiketleri' : 'Daily Behavior Journal'}</h3>
            <span className="font-mono text-[10px] text-[var(--vd-ink-muted)]">{latest.date}</span>
          </div>
          <p className="text-xs text-[var(--vd-ink-muted)] mb-3">
            {tr
              ? 'İşaretlediğin etiketler gerçek Welch t / Cohen d analiziyle ertesi gün HRV ve uykunla karşılaştırılır.'
              : 'Logged tags are tested against next-day HRV & sleep via within-person Welch t / Cohen d.'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {JOURNAL_TAGS.map((tag) => {
              const active = latest.journalTags?.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => onToggleJournalTag(latest.date, tag.id)}
                  className={`rounded border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    active
                      ? 'border-[var(--vd-accent)] bg-[var(--vd-accent)] text-[#faf7f0]'
                      : 'border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] text-[var(--vd-ink-secondary)] hover:border-[var(--vd-rule)]'
                  }`}
                >
                  {tr ? tag.tr : tag.en}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowNote((v) => !v)}
            className="mt-3 font-mono text-[11px] text-[var(--vd-ink-muted)] hover:text-[var(--vd-ink)]"
          >
            {showNote ? (tr ? 'Not ipucunu gizle' : 'Hide note hint') : (tr ? 'İpucu: ≥3 etiketli & ≥3 etiketsiz gün gerekir' : 'Note: requires ≥3 tagged & ≥3 untagged days')}
          </button>
          {showNote && (
            <p className="mt-1 text-[11px] text-[var(--vd-ink-muted)]">
              {tr
                ? 'İstatistiksel güvenilirlik için İçgörüler sekmesinde yetersiz örneklemli davranış etkileri otomatik olarak gizlenir.'
                : 'To avoid noise, underpowered tag comparisons are automatically withheld in the Insights tab.'}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
