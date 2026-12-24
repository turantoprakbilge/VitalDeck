import React, { useMemo, useState } from 'react';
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
  const wakeH = parseHHMM(sleepPlanner?.targetWakeTime, 7.5);
  const bedH = parseHHMM(sleepPlanner?.performBedtime, 23.0);

  const bedOffset = useMemo(() => {
    const raw = ((bedH - wakeH) + 24) % 24;
    return Math.max(13, Math.min(19, raw));
  }, [wakeH, bedH]);

  const phases = useMemo(() => {
    const at = (off) => (wakeH + off) % 24;
    const windStart = Math.max(11.5, bedOffset - 1.5);
    const cutoffEnd = Math.min(7.5, Math.max(6.0, bedOffset - 9));
    return [
      {
        id: 'light',
        startOff: 0,
        endOff: 1.5,
        start: at(0),
        end: at(1.5),
        label: tr ? 'Gün Işığı & Kortizol' : 'Sunlight & Cortisol',
        short: tr ? 'Işık' : 'Light',
        color: '#f59e0b',
        icon: Sunrise,
        tip: tr
          ? 'Uyanıştan sonraki 30–60 dk içinde 10 dk gün ışığı al; gece melatonin zamanlayıcısını kalibre eder.'
          : 'Get 10 min of outdoor daylight within 30–60 min of waking to anchor your melatonin timer.',
      },
      {
        id: 'focus',
        startOff: 1.5,
        endOff: 5.5,
        start: at(1.5),
        end: at(5.5),
        label: tr ? 'Bilişsel Zirve' : 'Cognitive Peak',
        short: tr ? 'Odak' : 'Focus',
        color: '#3b82f6',
        icon: Brain,
        tip: tr
          ? 'Kortizol + vücut sıcaklığı yükselişte: en zor analitik işleri ve derin odak bloklarını buraya koy.'
          : 'Alertness and prefrontal drive peak here — reserve this window for deep analytical work.',
      },
      {
        id: 'caffeine',
        startOff: 5.5,
        endOff: cutoffEnd,
        start: at(5.5),
        end: at(cutoffEnd),
        label: tr ? 'Kafein Kesme' : 'Caffeine Cutoff',
        short: tr ? 'Kafein' : 'Cutoff',
        color: '#ff5722',
        icon: Coffee,
        tip: tr
          ? `Yarılanma ömrü ~6 saat: derin uykuyu korumak için son kafeini ${fmtHour(at(cutoffEnd))} civarında bırak.`
          : `With ~6h half-life, stop caffeine around ${fmtHour(at(cutoffEnd))} to protect slow-wave sleep.`,
      },
      {
        id: 'train',
        startOff: cutoffEnd,
        endOff: windStart,
        start: at(cutoffEnd),
        end: at(windStart),
        label: tr ? 'Performans & Antrenman' : 'Prime Training',
        short: tr ? 'Efor' : 'Train',
        color: '#10b981',
        icon: Dumbbell,
        tip: tr
          ? 'Çekirdek vücut sıcaklığı ve nöromusküler reaksiyon en yüksek seviyede — kuvvet & HIIT için ideal.'
          : 'Core body temperature and power output peak in the afternoon/evening — ideal for strength/HIIT.',
      },
      {
        id: 'wind',
        startOff: windStart,
        endOff: bedOffset,
        start: at(windStart),
        end: at(bedOffset),
        label: tr ? 'Melatonin Hazırlık' : 'Wind-Down',
        short: tr ? 'Sakin' : 'Calm',
        color: '#8b5cf6',
        icon: Moon,
        tip: tr
          ? 'Parlak ekranları kıs, oda sıcaklığını ~18°C tut ve 4–6 dk rezonans nefesle vagal tonusu artır.'
          : 'Dim overhead lighting, cool the room (~18°C), and do 4–6 min resonance breathing.',
      },
      {
        id: 'sleep',
        startOff: bedOffset,
        endOff: 24,
        start: at(bedOffset),
        end: at(0),
        label: tr ? 'Hedef Uyku' : 'Target Sleep',
        short: tr ? 'Uyku' : 'Sleep',
        color: '#1e3a8a',
        icon: BedDouble,
        tip: tr
          ? `Önerilen yatış: ${sleepPlanner?.performBedtime || fmtHour(bedH)} · Uyanış: ${sleepPlanner?.targetWakeTime || fmtHour(wakeH)}.`
          : `Recommended bedtime: ${sleepPlanner?.performBedtime || fmtHour(bedH)} · Wake: ${sleepPlanner?.targetWakeTime || fmtHour(wakeH)}.`,
      },
    ];
  }, [wakeH, bedH, bedOffset, sleepPlanner, tr]);

  const now = new Date();
  const nowH = now.getHours() + now.getMinutes() / 60;
  const nowOffset = ((nowH - wakeH) + 24) % 24;
  const nowPct = (nowOffset / 24) * 100;
  const currentPhaseId = phases.find((p) => nowOffset >= p.startOff && nowOffset < p.endOff)?.id || 'focus';

  const [activeId, setActiveId] = useState(currentPhaseId);
  const active = phases.find((p) => p.id === activeId) || phases[0];
  const ActiveIcon = active.icon;
  const ticks = [0, 6, 12, 18, 24].map((o) => fmtHour(wakeH + o));

  return (
    <section className="vd-card p-4 space-y-3" aria-label={tr ? '24 Saatlik Sirkadiyen Ritim' : '24-Hour Circadian Rhythm'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sun size={16} className="text-[#ff5722]" />
          <div>
            <h3 className="font-display text-base font-semibold leading-none">
              {tr ? '24 Saatlik Sirkadiyen Pencere' : '24-Hour Circadian Windows'}
            </h3>
            <p className="font-mono text-[10px] text-[var(--vd-ink-muted)] mt-0.5">
              {chronotype?.labelTr || chronotype?.labelEn ? `${tr ? (chronotype.labelTr || chronotype.label) : (chronotype.labelEn || chronotype.label)} · ` : ''}
              {tr ? `Uyanış ${fmtHour(wakeH)} → Yatış ${fmtHour(bedH)}` : `Wake ${fmtHour(wakeH)} → Bed ${fmtHour(bedH)}`}
            </p>
          </div>
        </div>
        <span className="font-mono text-[10px] font-bold rounded-full px-2.5 py-0.5 bg-[var(--vd-accent-soft)] text-[var(--vd-accent)]">
          {tr ? 'ŞU AN' : 'NOW'} {fmtHour(nowH)}
        </span>
      </div>

      {/* Interactive 24h bar anchored at wake time with live time needle */}
      <div className="vd-circadian-track" role="tablist" aria-label={tr ? 'Biyolojik pencereler' : 'Biological windows'}>
        {phases.map((ph) => {
          const span = Math.max(0.5, ph.endOff - ph.startOff);
          const isSelected = ph.id === active.id;
          return (
            <button
              key={ph.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveId(ph.id)}
              className={`vd-circ-seg${isSelected ? ' is-active' : ''}`}
              style={{ flex: `${span} 0 0%`, '--ph-c': ph.color }}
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

      <div className="vd-circ-hours font-mono">
        {ticks.map((lbl, idx) => <span key={idx}>{lbl}</span>)}
      </div>

      <div className="vd-circ-tip">
        <span className="vd-circ-tip-ico" style={{ background: active.color }}>
          <ActiveIcon size={14} color="#faf7f0" />
        </span>
        <div className="min-w-0">
          <div className="font-mono text-[10.5px] font-bold">
            {active.label} <span className="text-[var(--vd-ink-muted)] font-normal">· {fmtHour(active.start)} – {fmtHour(active.end)}</span>
          </div>
          <p className="text-xs text-[var(--vd-ink-secondary)] mt-0.5 leading-snug">{active.tip}</p>
        </div>
      </div>
    </section>
  );
}
