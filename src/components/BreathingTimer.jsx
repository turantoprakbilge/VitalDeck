import React, { useEffect, useRef, useState } from 'react';
import { Wind, Play, Pause, RotateCcw } from 'lucide-react';

const PROTOCOLS = [
  {
    id: 'resonance',
    labelTr: 'Rezonans (0.1 Hz)',
    labelEn: 'Resonance (0.1 Hz)',
    descTr: 'Dakikada ~6 yavaş nefes — otonom dengeyi ve sakinleşmeyi destekler.',
    descEn: '~6 slow breaths/min to support autonomic calm.',
    phases: [
      { key: 'in', sec: 4.5, tr: 'Nefes Al', en: 'Inhale' },
      { key: 'out', sec: 5.5, tr: 'Nefes Ver', en: 'Exhale' }
    ]
  },
  {
    id: 'sigh',
    labelTr: 'Fizyolojik İç Çekiş',
    labelEn: 'Physiological Sigh',
    descTr: 'Çift kısa burundan alış + uzun yavaş veriş — hızlı stres gevşetme.',
    descEn: 'Double nasal inhale + long slow exhale for rapid calming.',
    phases: [
      { key: 'in', sec: 2.0, tr: 'Burundan Al', en: 'Inhale' },
      { key: 'in2', sec: 1.0, tr: 'Biraz Daha Al', en: 'Top-up' },
      { key: 'out', sec: 6.0, tr: 'Yavaşça Ver', en: 'Long Exhale' }
    ]
  },
  {
    id: 'box',
    labelTr: 'Kutu (4-4-4-4)',
    labelEn: 'Box (4-4-4-4)',
    descTr: 'Eşit süreli ritim — odaklanma ve denge için.',
    descEn: 'Equal intervals for steady focus and balance.',
    phases: [
      { key: 'in', sec: 4, tr: 'Nefes Al', en: 'Inhale' },
      { key: 'hold1', sec: 4, tr: 'Tut', en: 'Hold' },
      { key: 'out', sec: 4, tr: 'Nefes Ver', en: 'Exhale' },
      { key: 'hold2', sec: 4, tr: 'Tut', en: 'Hold' }
    ]
  },
  {
    id: '478',
    labelTr: '4-7-8 Gevşeme',
    labelEn: '4-7-8 Wind-Down',
    descTr: 'Uyku öncesi uzun nefes verişle gevşeme.',
    descEn: 'Extended exhale wind-down before sleep.',
    phases: [
      { key: 'in', sec: 4, tr: 'Nefes Al', en: 'Inhale' },
      { key: 'hold1', sec: 7, tr: 'Tut', en: 'Hold' },
      { key: 'out', sec: 8, tr: 'Nefes Ver', en: 'Exhale' }
    ]
  }
];

export function BreathingTimer({ lang = 'tr', active = true }) {
  const tr = lang === 'tr';
  const [protoId, setProtoId] = useState('resonance');
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startTimeRef = useRef(0);
  const rafRef = useRef(null);

  const proto = PROTOCOLS.find((p) => p.id === protoId) || PROTOCOLS[0];
  const cycleSec = proto.phases.reduce((a, p) => a + p.sec, 0);

  // Stop timer automatically when hidden/modal closed
  useEffect(() => {
    if (!active && running) setRunning(false);
  }, [active, running]);

  useEffect(() => {
    if (!running) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return undefined;
    }
    startTimeRef.current = performance.now() - elapsed * 1000;
    const tick = (now) => {
      setElapsed((now - startTimeRef.current) / 1000);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const pos = elapsed % cycleSec;
  let acc = 0;
  let activePhase = proto.phases[0];
  let phaseFrac = 0;
  for (const ph of proto.phases) {
    if (pos < acc + ph.sec) {
      activePhase = ph;
      phaseFrac = (pos - acc) / ph.sec;
      break;
    }
    acc += ph.sec;
  }

  const cyclesDone = Math.floor(elapsed / cycleSec);
  const ease = (t) => t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
  const scale =
    activePhase.key === 'in'
      ? 0.62 + ease(phaseFrac) * 0.28
      : activePhase.key === 'in2'
        ? 0.90 + phaseFrac * 0.12
        : activePhase.key === 'out'
          ? 1.0 - ease(phaseFrac) * 0.38
          : activePhase.key === 'hold1' ? 1.0 : 0.62;

  return (
    <section className="vd-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[var(--vd-green-soft)] flex items-center justify-center shrink-0">
            <Wind size={18} className="text-[var(--vd-green-text)]" />
          </div>
          <div>
            <h3 className="text-base font-semibold leading-tight">{tr ? 'Nefes Egzersizi' : 'Guided Breathwork'}</h3>
            <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? proto.descTr : proto.descEn}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PROTOCOLS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { setProtoId(p.id); setRunning(false); setElapsed(0); }}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                protoId === p.id
                  ? 'border-[var(--vd-accent)] bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] font-semibold'
                  : 'border-[var(--vd-border)] bg-[var(--vd-surface-2)] text-[var(--vd-ink-2)] hover:bg-[var(--vd-surface-hover)]'
              }`}
            >
              {tr ? p.labelTr : p.labelEn}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
        <div className="relative h-32 w-32 flex items-center justify-center shrink-0">
          <div
            className="rounded-full bg-[var(--vd-accent-soft)] border-2 border-[var(--vd-accent)]"
            style={{ width: 112, height: 112, transform: `scale(${scale.toFixed(3)})`, willChange: 'transform' }}
          />
          <div className="absolute text-center pointer-events-none">
            <div className="text-xs font-bold text-[var(--vd-ink)]">
              {running ? (tr ? activePhase.tr : activePhase.en) : (tr ? 'Hazır' : 'Ready')}
            </div>
            <div className="text-xs text-[var(--vd-ink-muted)] tabular-nums mt-0.5">
              {running ? `${Math.max(0.1, activePhase.sec * (1 - phaseFrac)).toFixed(1)} sn` : `${cycleSec} sn`}
            </div>
          </div>
        </div>

        <div className="space-y-3 text-center sm:text-left">
          <div className="text-sm text-[var(--vd-ink-2)] tabular-nums">
            {tr ? 'Süre:' : 'Elapsed:'} <strong className="text-[var(--vd-ink)]">{Math.floor(elapsed / 60)}:{String(Math.floor(elapsed % 60)).padStart(2, '0')}</strong>
            <span className="mx-2 text-[var(--vd-ink-muted)]">·</span>
            {tr ? 'Döngü:' : 'Cycles:'} <strong className="text-[var(--vd-ink)]">{cyclesDone}</strong>
          </div>
          <div className="flex flex-wrap justify-center sm:justify-start gap-2">
            <button type="button" onClick={() => setRunning((r) => !r)} className="vd-btn-primary">
              {running ? <Pause size={15} /> : <Play size={15} />}
              {running ? (tr ? 'Duraklat' : 'Pause') : (tr ? 'Başlat' : 'Start')}
            </button>
            <button type="button" onClick={() => { setRunning(false); setElapsed(0); }} className="vd-btn">
              <RotateCcw size={14} /> {tr ? 'Sıfırla' : 'Reset'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
