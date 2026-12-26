import React, { useEffect, useMemo, useState } from 'react';
import { Sun, Sunrise, Brain, Dumbbell, Coffee, Moon, BedDouble } from 'lucide-react';

function parseHHMM(str, fallbackH) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || ''));
  if (!m) return fallbackH;
  return Number(m[1]) + Number(m[2]) / 60;
}

function fmtHour(h) {
  const norm = ((h % 24) + 24) % 24;
  const hh = Math.floor(norm);
  const mm = Math.round((norm - hh) * 60);
  return `${String(mm === 60 ? (hh + 1) % 24 : hh).padStart(2, '0')}:${String(mm === 60 ? 0 : mm).padStart(2, '0')}`;
}

export function CircadianRibbon({ lang = 'tr', sleepPlanner, chronotype }) {
  const tr = lang === 'tr';
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [userPickedId, setUserPickedId] = useState(null);

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  const wakeH = parseHHMM(sleepPlanner?.targetWakeTime, 7.0);
  const bedH = parseHHMM(sleepPlanner?.performBedtime, 23.0);

  const bedOffset = useMemo(() => {
    const raw = ((bedH - wakeH) + 24) % 24;
    return Math.max(13, Math.min(19, raw));
  }, [wakeH, bedH]);

  const phases = useMemo(() => {
    const at = (off) => (wakeH + off) % 24;
    const windStart = Math.max(11.5, bedOffset - 1.5);
    const cutoffEnd = Math.min(7.5, Math.max(5.5, bedOffset - 9));
    return [
      {
        id: 'light', startOff: 0, endOff: 1.5, start: at(0), end: at(1.5),
        label: tr ? 'Gün Işığı' : 'Morning Light', short: tr ? 'Işık' : 'Light',
        color: '#f59e0b', activeBg: '#b45309', icon: Sunrise,
        tip: tr
          ? 'Uyanıştan sonraki ilk saat içinde 10–15 dk gün ışığı almak biyolojik saati ve akşam uyku sinyalini dengeler.'
          : '10–15 min of daylight in the first hour after waking anchors your circadian clock and evening melatonin timing.'
      },
      {
        id: 'focus', startOff: 1.5, endOff: 5.5, start: at(1.5), end: at(5.5),
        label: tr ? 'Odak Penceresi' : 'Focus Window', short: tr ? 'Odak' : 'Focus',
        color: '#38bdf8', activeBg: '#0369a1', icon: Brain,
        tip: tr
          ? 'Uyanıklık düzeyinin yüksek olduğu bu aralık zor ve derin odak gerektiren işler için uygundur.'
          : 'Alertness typically peaks here — ideal for deep, demanding mental work.'
      },
      {
        id: 'caffeine', startOff: 5.5, endOff: cutoffEnd, start: at(5.5), end: at(cutoffEnd),
        label: tr ? 'Kafein Sınırı' : 'Caffeine Cutoff', short: tr ? 'Kafein' : 'Cutoff',
        color: '#f97316', activeBg: '#c2410c', icon: Coffee,
        tip: tr
          ? `Derin uykuyu korumak için son kafeini ${fmtHour(at(cutoffEnd))} civarında kesmek yararlıdır.`
          : `Stop caffeine around ${fmtHour(at(cutoffEnd))} to help protect slow-wave sleep depth.`
      },
      {
        id: 'train', startOff: cutoffEnd, endOff: windStart, start: at(cutoffEnd), end: at(windStart),
        label: tr ? 'Antrenman Penceresi' : 'Training Window', short: tr ? 'Efor' : 'Train',
        color: '#10b981', activeBg: '#047857', icon: Dumbbell,
        tip: tr
          ? 'Vücut sıcaklığı ve kas koordinasyonu genellikle öğleden sonra/erken akşam zirve yapar.'
          : 'Body temperature and coordination typically peak in the afternoon/early evening.'
      },
      {
        id: 'wind', startOff: windStart, endOff: bedOffset, start: at(windStart), end: at(bedOffset),
        label: tr ? 'Geceye Hazırlık' : 'Wind-Down', short: tr ? 'Sakin' : 'Calm',
        color: '#818cf8', activeBg: '#4f46e5', icon: Moon,
        tip: tr
          ? 'Işıkları kıs, ağır öğünlerden kaçın ve birkaç dakika yavaş nefes egzersizi yap.'
          : 'Dim lights, avoid heavy meals, and try a few minutes of slow-paced breathing.'
      },
      {
        id: 'sleep', startOff: bedOffset, endOff: 24, start: at(bedOffset), end: at(0),
        label: tr ? 'Hedef Uyku' : 'Sleep Window', short: tr ? 'Uyku' : 'Sleep',
        color: '#4f46e5', activeBg: '#4338ca', icon: BedDouble,
        tip: tr
          ? `Planlanan yatış: ${sleepPlanner?.performBedtime || fmtHour(bedH)} · Uyanış: ${sleepPlanner?.targetWakeTime || fmtHour(wakeH)}.`
          : `Target bedtime: ${sleepPlanner?.performBedtime || fmtHour(bedH)} · Wake: ${sleepPlanner?.targetWakeTime || fmtHour(wakeH)}.`
      }
    ];
  }, [wakeH, bedH, bedOffset, sleepPlanner, tr]);

  const now = new Date(nowTick);
  const nowH = now.getHours() + now.getMinutes() / 60;
  const nowOffset = ((nowH - wakeH) + 24) % 24;
  const nowPct = (nowOffset / 24) * 100;
  const currentPhaseId = phases.find((p) => nowOffset >= p.startOff && nowOffset < p.endOff)?.id || 'focus';

  const active = phases.find((p) => p.id === (userPickedId || currentPhaseId)) || phases[0];
  const ActiveIcon = active.icon;
  const ticks = [0, 6, 12, 18, 24].map((o) => fmtHour(wakeH + o));
  const chronoLabel = chronotype ? (tr ? chronotype.typeTr : chronotype.typeEn) : null;

  return (
    <section className="vd-card p-5 space-y-3.5" aria-label={tr ? '24 Saatlik Günlük Ritim' : '24-Hour Circadian Rhythm'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[var(--vd-accent-soft)] flex items-center justify-center shrink-0">
            <Sun size={18} className="text-[var(--vd-accent)]" />
          </div>
          <div>
            <h3 className="text-base font-semibold leading-tight">{tr ? 'Günlük Sirkadiyen Ritim' : 'Daily Circadian Schedule'}</h3>
            <p className="text-xs text-[var(--vd-ink-muted)]">
              {chronoLabel ? `${chronoLabel} · ` : ''}
              {tr ? `Uyanış ${fmtHour(wakeH)} → Yatış ${fmtHour(bedH)}` : `Wake ${fmtHour(wakeH)} → Bed ${fmtHour(bedH)}`}
            </p>
          </div>
        </div>
        <span className="vd-pill bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] tabular-nums">
          {tr ? 'Şu an' : 'Now'} {fmtHour(nowH)}
        </span>
      </div>

      <div className="vd-circadian-track" role="tablist" aria-label={tr ? 'Günlük pencereler' : 'Daily windows'}>
        {phases.map((ph) => {
          const span = Math.max(0.5, ph.endOff - ph.startOff);
          const isSelected = ph.id === active.id;
          return (
            <button
              key={ph.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setUserPickedId(ph.id)}
              className={`vd-circ-seg${isSelected ? ' is-active' : ''}`}
              style={{ flex: `${span} 0 0%`, '--ph-c': ph.color, '--ph-active': ph.activeBg }}
              title={`${ph.label} (${fmtHour(ph.start)}–${fmtHour(ph.end)})`}
            >
              <span className="vd-circ-seg-lbl">{ph.short}</span>
            </button>
          );
        })}
        <div className="vd-circ-needle" style={{ left: `${nowPct.toFixed(2)}%` }} aria-hidden="true">
          <span className="vd-circ-needle-dot" />
        </div>
      </div>

      <div className="flex justify-between text-[11px] text-[var(--vd-ink-muted)] tabular-nums -mt-1.5">
        {ticks.map((lbl, idx) => <span key={idx}>{lbl}</span>)}
      </div>

      <div key={active.id} className="vd-subview-enter vd-well p-3 flex items-start gap-3">
        <span className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors duration-200" style={{ backgroundColor: active.activeBg }}>
          <ActiveIcon size={15} color="#ffffff" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[var(--vd-ink)]">
            {active.label} <span className="font-normal text-[var(--vd-ink-muted)] tabular-nums">· {fmtHour(active.start)} – {fmtHour(active.end)}</span>
          </div>
          <p className="text-xs text-[var(--vd-ink-2)] mt-0.5 leading-relaxed">{active.tip}</p>
        </div>
      </div>
    </section>
  );
}
