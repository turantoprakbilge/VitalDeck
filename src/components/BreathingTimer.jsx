import React, { useEffect, useState } from 'react';
import { Wind, Play, Pause, RotateCcw } from 'lucide-react';
import { CITATIONS } from '../lib/citations.js';

const PROTOCOLS = [
  {
    id: 'resonance',
    labelTr: 'Rezonans (0.1 Hz)',
    labelEn: 'Resonance (0.1 Hz)',
    phases: [
      { key: 'in', sec: 4.5, tr: 'Nefes Al', en: 'Inhale' },
      { key: 'out', sec: 5.5, tr: 'Nefes Ver', en: 'Exhale' }
    ]
  },
  {
    id: 'box',
    labelTr: 'Kutu (4-4-4-4)',
    labelEn: 'Box (4-4-4-4)',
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
    phases: [
      { key: 'in', sec: 4, tr: 'Nefes Al', en: 'Inhale' },
      { key: 'hold1', sec: 7, tr: 'Tut', en: 'Hold' },
      { key: 'out', sec: 8, tr: 'Nefes Ver', en: 'Exhale' }
    ]
  }
];

export function BreathingTimer({ lang = 'tr' }) {
  const tr = lang === 'tr';
  const [protoId, setProtoId] = useState('resonance');
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const proto = PROTOCOLS.find((p) => p.id === protoId) || PROTOCOLS[0];
  const cycleSec = proto.phases.reduce((a, p) => a + p.sec, 0);

  useEffect(() => {
    if (!running) return undefined;
    const t0 = Date.now() - elapsed * 1000;
    const id = setInterval(() => setElapsed((Date.now() - t0) / 1000), 100);
    return () => clearInterval(id);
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
  const scale =
    activePhase.key === 'in'
      ? 0.65 + phaseFrac * 0.35
      : activePhase.key === 'out'
        ? 1.0 - phaseFrac * 0.35
        : activePhase.key === 'hold1' ? 1.0 : 0.65;

  return (
    <section className="vd-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Wind size={18} className="text-[var(--vd-accent)]" />
          <div>
            <h3 className="font-display text-lg font-semibold">
              {tr ? 'Vagal / HRV Nefes Egzersizi' : 'Guided Vagal / HRV Breathwork'}
            </h3>
            <p className="font-mono text-[10px] text-[var(--vd-ink-muted)]">
              <a href={CITATIONS.zaccaro2018.url} target="_blank" rel="noreferrer" className="text-[var(--vd-accent)] underline">
                Zaccaro et al. (2018)
              </a>{' '}
              · {tr ? 'Dakikada ~6 nefes (0.1 Hz) vagal tonusu artırır' : '~6 breaths/min (0.1 Hz) enhances RSA & HRV'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PROTOCOLS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { setProtoId(p.id); setRunning(false); setElapsed(0); }}
              className={`rounded border px-2.5 py-1 font-mono text-[10px] ${
                protoId === p.id
                  ? 'border-[var(--vd-accent)] bg-[var(--vd-accent)] text-[#faf7f0]'
                  : 'border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] text-[var(--vd-ink-secondary)]'
              }`}
            >
              {tr ? p.labelTr : p.labelEn}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
        <div className="relative h-28 w-28 flex items-center justify-center shrink-0">
          <div
            className="rounded-full bg-[var(--vd-accent)]/20 border-2 border-[var(--vd-accent)] transition-transform duration-150"
            style={{ width: 100, height: 100, transform: `scale(${scale.toFixed(3)})` }}
          />
          <div className="absolute text-center">
            <div className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--vd-ink)]">
              {running ? (tr ? activePhase.tr : activePhase.en) : (tr ? 'Hazır' : 'Ready')}
            </div>
            <div className="font-mono text-[10px] text-[var(--vd-ink-muted)] tabular-nums">
              {running ? `${Math.max(0.1, activePhase.sec * (1 - phaseFrac)).toFixed(1)}s` : `${cycleSec}s/${tr ? 'tur' : 'cycle'}`}
            </div>
          </div>
        </div>

        <div className="space-y-3 text-center sm:text-left">
          <div className="font-mono text-xs text-[var(--vd-ink-muted)] tabular-nums">
            {tr ? 'Süre:' : 'Elapsed:'} <strong>{Math.floor(elapsed / 60)}:{String(Math.floor(elapsed % 60)).padStart(2, '0')}</strong> ·{' '}
            {tr ? 'Döngü:' : 'Cycles:'} <strong>{cyclesDone}</strong>
          </div>
          <div className="flex flex-wrap justify-center sm:justify-start gap-2">
            <button type="button" onClick={() => setRunning((r) => !r)} className="keycap-orange px-4 py-2 text-xs font-semibold">
              {running ? <Pause size={14} /> : <Play size={14} />}
              {running ? (tr ? 'Duraklat' : 'Pause') : (tr ? 'Başlat (3–5 dk)' : 'Start (3–5 min)')}
            </button>
            <button type="button" onClick={() => { setRunning(false); setElapsed(0); }} className="keycap-btn px-3 py-2 text-xs">
              <RotateCcw size={14} /> {tr ? 'Sıfırla' : 'Reset'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
