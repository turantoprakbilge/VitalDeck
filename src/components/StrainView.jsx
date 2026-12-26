import React, { useState } from 'react';
import { AlertTriangle, Plus, Trash2, ChevronDown, Dumbbell } from 'lucide-react';
import { TrendLineChart, MiniBarChart, IntradayHrChart } from './Charts.jsx';
import { AnimatedCollapse } from './MotionPrimitives.jsx';
import { fmtPct, fmtMin, fmtNum, resolveSemanticTextColor } from '../lib/format.js';
import {
  computeKarvonenZones, computeHrMax, estimateVo2MaxUth, computeBmrMifflin,
  computeVo2FitnessTier, classifyBloodPressure, analyzeWorkout
} from '../lib/science.js';

export function StrainView({
  lang, selectedDay, recent30, workouts, heartRateSamples, arousal, azm,
  profile, onSelectDate, onOpenManual, onDeleteWorkout
}) {
  const tr = lang === 'tr';
  const [expandedKey, setExpandedKey] = useState(null);

  const hrMaxInfo = computeHrMax(profile?.age, profile?.measuredHrMax);
  const rhr = selectedDay?.restingHr ?? null;
  const zones = rhr != null ? computeKarvonenZones(hrMaxInfo.value, rhr) : [];

  const directVo2 = [...(recent30 || [])].reverse().find((d) => d.vo2Max != null)?.vo2Max ?? null;
  const estVo2 = rhr ? estimateVo2MaxUth(hrMaxInfo.value, rhr) : null;
  const vo2Shown = directVo2 ?? estVo2;
  const vo2Tier = vo2Shown != null ? computeVo2FitnessTier(vo2Shown, profile?.age, profile?.sex) : null;

  const latestWeight = [...(recent30 || [])].reverse().find((d) => d.weightKg != null)?.weightKg ?? profile?.weightKg;
  const bmr = computeBmrMifflin({ weightKg: latestWeight, heightCm: profile?.heightCm, age: profile?.age, sex: profile?.sex });

  const latestBpDay = [...(recent30 || [])].reverse().find((d) => d.systolicMmHg != null && d.diastolicMmHg != null) ?? null;
  const bpClass = latestBpDay ? classifyBloodPressure(latestBpDay.systolicMmHg, latestBpDay.diastolicMmHg) : null;

  const trimpBars = (recent30 || []).slice(-14).map((d) => ({
    label: d.date, shortLabel: d.date.slice(8),
    value: d.totalTrimp,
    color: d.dayStrain >= 14 ? 'var(--vd-rose)' : d.dayStrain >= 10 ? 'var(--vd-strain)' : 'var(--vd-sleep)',
    selected: d.date === selectedDay?.date
  }));

  const acwrData = (recent30 || []).map((d) => ({
    label: d.date.slice(5), fullDate: d.date, value: d.acwr, bandLow: 0.8, bandHigh: 1.3,
    alert: d.acwr != null && (d.acwr > 1.5 || d.acwr < 0.7)
  }));

  const weightData = (recent30 || []).map((d) => ({ label: d.date.slice(5), fullDate: d.date, value: d.weightKg }));
  const recentWorkouts = [...(workouts || [])].sort((a, b) => new Date(b.startTime) - new Date(a.startTime)).slice(0, 30);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr ? 'Efor, Antrenman & Kondisyon' : 'Strain, Workouts & Fitness'}</h1>
        <p className="text-xs text-[var(--vd-ink-muted)] mt-0.5 tabular-nums">
          {selectedDay?.date || '—'} · {tr ? 'Haftalık yük değişimi:' : 'Weekly load change:'}{' '}
          {selectedDay?.weeklyLoadChangePct != null
            ? `${selectedDay.weeklyLoadChangePct >= 0 ? '+' : '−'}${fmtPct(Math.abs(selectedDay.weeklyLoadChangePct), lang)}`
            : '—'}
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="vd-card p-4">
          <div className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'Maksimum Nabız' : 'Max HR'} ({hrMaxInfo.method === 'measured' ? (tr ? 'Ölçülen' : 'Meas.') : (tr ? 'Tahmini' : 'Est.')})</div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">{hrMaxInfo.value} <span className="text-sm font-normal text-[var(--vd-ink-muted)]">bpm</span></div>
          <div className="mt-0.5 text-xs text-[var(--vd-ink-muted)]">{tr ? 'Yaş' : 'Age'} {profile.age}</div>
        </div>
        <div className="vd-card p-4">
          <div className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'Haftalık Aktif Dk' : 'Weekly Active Min'}</div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-[var(--vd-strain-text)]">{azm.weeklyAzm} / {azm.goal}</div>
          <div className="mt-0.5 text-xs text-[var(--vd-ink-muted)] tabular-nums">{fmtPct(azm.pct, lang)} {tr ? 'tamamlandı' : 'of goal'}</div>
        </div>
        <div className="vd-card p-4">
          <div className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'VO₂max (Aerobik Güç)' : 'VO₂max'}</div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums" style={{ color: vo2Tier ? resolveSemanticTextColor(vo2Tier.color) : undefined }}>
            {vo2Shown != null ? (directVo2 != null ? vo2Shown : `~${vo2Shown}`) : '—'}
            {vo2Shown != null && <span className="text-[11px] font-medium text-[var(--vd-ink-muted)] ml-1">mL/kg/min</span>}
          </div>
          <div className="mt-0.5 text-xs text-[var(--vd-ink-muted)]">
            {vo2Tier ? `${tr ? vo2Tier.tierTr : vo2Tier.tierEn}${directVo2 == null ? (tr ? ' (Tahmin)' : ' (Est.)') : ''}` : '—'}
          </div>
        </div>
        <div className="vd-card p-4">
          <div className="text-xs font-medium text-[var(--vd-ink-muted)]">{tr ? 'Bazal Metabolizma (BMR)' : 'BMR / Energy'}</div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">
            {bmr ?? '—'}
            {bmr != null && <span className="text-sm font-normal text-[var(--vd-ink-muted)] ml-1">kcal</span>}
          </div>
          <div className="mt-0.5 text-xs text-[var(--vd-ink-muted)]">
            {selectedDay?.totalKcal ? `${tr ? 'Günlük toplam:' : 'Total:'} ${fmtNum(selectedDay.totalKcal, lang)} kcal` : (tr ? 'Profilde boy/kilo gir' : 'Set height/weight in Sync')}
          </div>
        </div>
      </div>

      {/* Intraday 24h HR & Physiological Arousal */}
      <section className="vd-card p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold">{tr ? '24 Saatlik Nabız & Fizyolojik Aktivasyon' : '24-Hour Heart Rate & Arousal'}</h2>
          <p className="text-xs text-[var(--vd-ink-muted)]">
            {tr
              ? 'Optik nabız artışı egzersiz, kafein, sıcaklık veya stresi birbirinden ayıramaz; gün içi yoğunluğu takip etmek için kullanılır.'
              : 'Optical HR elevation reflects overall arousal and cannot isolate mental stress from movement, heat, or caffeine.'}
          </p>
        </div>
        <IntradayHrChart arousal={arousal} restingHr={rhr ?? 60} lang={lang} />
      </section>

      {/* TRIMP & Load Ratio */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="vd-card p-5 space-y-2.5">
          <div>
            <h2 className="text-base font-semibold">{tr ? '14 Günlük Yük (TRIMP)' : '14-Day Training Load (TRIMP)'}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)] tabular-nums">
              {selectedDay ? `${tr ? 'Antrenman:' : 'Workout:'} ${selectedDay.workoutTrimp} · ${tr ? 'Günlük adım katkısı:' : 'Steps NEAT:'} ${selectedDay.neatLoad}` : '—'}
            </p>
          </div>
          <MiniBarChart
            lang={lang}
            items={trimpBars}
            maxVal={180}
            height={166}
            onSelectItem={(it) => onSelectDate(it.label)}
            emptyLabel={tr ? 'Yeterli ölçüm yok' : 'No load data yet'}
            noDataLabel={tr ? 'veri yok' : 'no data'}
          />
        </section>

        <section className="vd-card p-5 space-y-2.5">
          <h2 className="text-base font-semibold">{tr ? 'Akut / Kronik Yük Oranı' : 'Acute:Chronic Load Ratio'}</h2>
          <TrendLineChart lang={lang} data={acwrData} color="var(--vd-strain)" height={144} onSelectPoint={(pt) => pt.fullDate && onSelectDate(pt.fullDate)} />
          <div className="vd-well p-3 flex items-start gap-2 text-xs text-[var(--vd-ink-2)]">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-[var(--vd-amber-text)]" />
            <span>
              {tr
                ? 'Akut yük kronik pencerenin içinde yer aldığı için oran tek başına yanıltıcı olabilir; yukarıdaki haftalık mutlak yük değişimiyle birlikte değerlendir.'
                : 'Because acute load is contained inside the chronic window, interpret this ratio alongside absolute weekly load change.'}
            </span>
          </div>
        </section>
      </div>

      {/* HR Zones + Weight + Blood Pressure */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="vd-card p-5 lg:col-span-3 space-y-3">
          <h2 className="text-base font-semibold">{tr ? 'Kişisel Nabız Bölgeleri (HRR)' : 'Heart Rate Reserve Zones'}</h2>
          {zones.length ? (
            <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-5">
              {zones.map((z) => (
                <div key={z.zone} className="vd-well overflow-hidden">
                  <div className="h-1 w-full" style={{ backgroundColor: z.color }} aria-hidden="true" />
                  <div className="p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold" style={{ color: resolveSemanticTextColor(z.color) }}>{z.zone}</span>
                      <span className="text-[10px] text-[var(--vd-ink-muted)] tabular-nums">×{z.edwards}</span>
                    </div>
                    <div className="text-sm font-bold tabular-nums">{z.minBpm}–{z.maxBpm}</div>
                    <div className="text-[11px] text-[var(--vd-ink-muted)] leading-snug">{tr ? z.labelTr : z.labelEn}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Nabız bölgeleri için dinlenme nabzı verisi gerekir.' : 'Resting heart rate data is required to calculate zones.'}</p>
          )}
        </section>

        <section className="vd-card p-5 lg:col-span-2 space-y-3">
          <h2 className="text-base font-semibold">{tr ? 'Kilo & Tansiyon' : 'Weight & Blood Pressure'}</h2>
          <TrendLineChart lang={lang} data={weightData} color="var(--vd-teal)" height={118} unit=" kg" />
          {latestBpDay && bpClass ? (
            <div className="vd-well px-3.5 py-2.5 flex items-center justify-between text-xs">
              <div>
                <div className="text-[var(--vd-ink-muted)]">{tr ? 'Son Tansiyon' : 'Latest BP'} ({latestBpDay.date})</div>
                <strong className="text-sm tabular-nums">{latestBpDay.systolicMmHg}/{latestBpDay.diastolicMmHg} mmHg</strong>
              </div>
              <span className="vd-pill" style={{ color: resolveSemanticTextColor(bpClass.color), border: `1px solid ${resolveSemanticTextColor(bpClass.color)}` }}>{tr ? bpClass.labelTr : bpClass.labelEn}</span>
            </div>
          ) : (
            <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Kayıtlı tansiyon ölçümü yok.' : 'No blood pressure readings logged.'}</p>
          )}
        </section>
      </div>

      {/* Expandable Workout & Strength Ledger */}
      <section className="vd-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{tr ? 'Antrenman & Kuvvet Kayıtları' : 'Workout & Strength Log'}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Bölge dağılımı, TRIMP ve set hacmi için satıra tıkla' : 'Click any workout for zone TRIMP & volume load'}</p>
          </div>
          <button type="button" onClick={onOpenManual} className="vd-btn-primary text-xs">
            <Plus size={14} /> {tr ? 'Ekle' : 'Log'}
          </button>
        </div>

        {!recentWorkouts.length ? (
          <p className="text-sm text-[var(--vd-ink-muted)]">{tr ? 'Henüz antrenman kaydı yok.' : 'No workouts logged yet.'}</p>
        ) : (
          <div className="space-y-2">
            {recentWorkouts.map((w, i) => {
              const key = `${w.startTime}-${i}`;
              const panelId = `workout-detail-${i}`;
              const expanded = expandedKey === key;
              const detail = expanded ? analyzeWorkout(w, { restingHr: rhr, hrMax: hrMaxInfo.value, sex: profile?.sex, globalHrSamples: heartRateSamples || [] }) : null;
              return (
                <div key={key} className="vd-well overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={expanded ? panelId : undefined}
                      onClick={() => setExpandedKey(expanded ? null : key)}
                      className="flex-1 flex flex-wrap items-center justify-between gap-2 text-left min-w-0 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {w.type === 'strength' && <Dumbbell size={15} className="text-[var(--vd-accent)] shrink-0" />}
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--vd-ink)] truncate">{w.title || w.type}</div>
                          <div className="text-xs text-[var(--vd-ink-muted)] tabular-nums">{String(w.startTime).slice(0, 10)} · {fmtMin(Math.round(w.durationMin), lang)}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        {w.avgHr && <span><strong>{Math.round(w.avgHr)}</strong> bpm</span>}
                        {w.calories && <span className="text-[var(--vd-ink-muted)]">{w.calories} kcal</span>}
                        <ChevronDown size={15} className={`vd-chevron text-[var(--vd-ink-muted)]${expanded ? ' is-open' : ''}`} aria-hidden="true" />
                      </div>
                    </button>
                    {w.source === 'manual-entry' && (
                      <button type="button" onClick={() => onDeleteWorkout(w.startTime)} className="p-1.5 rounded-lg text-[var(--vd-rose-text)] hover:bg-[var(--vd-rose-soft)] transition-colors active:scale-90" aria-label={tr ? 'Sil' : 'Delete'}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <AnimatedCollapse show={expanded && Boolean(detail)} exitMs={210}>
                    {detail && (
                      <div id={panelId} className="border-t border-[var(--vd-border)] px-4 py-3.5 space-y-3 text-xs bg-[var(--vd-surface)]">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <div className="vd-well p-2.5"><div className="text-[var(--vd-ink-muted)]">TRIMP</div><strong className="text-sm tabular-nums">{detail.trimp ?? '—'}</strong></div>
                          <div className="vd-well p-2.5"><div className="text-[var(--vd-ink-muted)]">{tr ? 'Bölge Yükü' : 'Zone Load'}</div><strong className="text-sm tabular-nums">{detail.edwards?.trimp ?? '—'}</strong></div>
                          <div className="vd-well p-2.5"><div className="text-[var(--vd-ink-muted)]">sRPE</div><strong className="text-sm tabular-nums">{detail.srpe ?? '—'}</strong></div>
                          <div className="vd-well p-2.5"><div className="text-[var(--vd-ink-muted)]">{tr ? 'Hacim Yükü' : 'Volume Load'}</div><strong className="text-sm tabular-nums">{detail.strength ? `${fmtNum(detail.strength.totalVolumeKg, lang)} kg` : '—'}</strong></div>
                        </div>
                        {detail.edwards && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-medium text-[var(--vd-ink-muted)]">{tr ? 'Nabız Bölgesi Süreleri (dk)' : 'HR Zone Minutes'}</div>
                            <div className="grid grid-cols-5 gap-1.5">
                              {detail.zones.map((z, zi) => (
                                <div key={z.zone} className="vd-well p-2 text-center tabular-nums">
                                  <span className="font-bold" style={{ color: resolveSemanticTextColor(z.color) }}>{z.zone}</span>
                                  <div className="font-semibold mt-0.5">{detail.edwards.zoneMinutes[zi]}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {w.exercises?.length > 0 && (
                          <div className="space-y-1">
                            <div className="text-[11px] font-medium text-[var(--vd-ink-muted)]">{tr ? 'Kuvvet Setleri' : 'Resistance Sets'}</div>
                            {w.exercises.map((ex, ei) => (
                              <div key={ei} className="flex justify-between py-1 border-b border-[var(--vd-border-faint)] last:border-0 tabular-nums">
                                <span className="font-medium">{ex.name}</span>
                                <span className="text-[var(--vd-ink-muted)]">{ex.sets} × {ex.reps} @ {ex.weightKg} kg</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </AnimatedCollapse>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
