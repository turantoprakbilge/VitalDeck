import React, { useEffect, useRef, useState } from 'react';
import { X, Plus } from 'lucide-react';
import { localDateKey } from '../lib/schema.js';

/**
 * Native <dialog> light-dismiss Manual Entry Modal (Fitbit/Oura/WHOOP parity):
 * Log Workout, Sleep, Weight/Body Fat, Hydration, Blood Pressure, SpO2, or RHR
 * whenever OHealth omits a metric from Health Connect.
 */
export function ManualEntryModal({ open, onClose, lang, defaultDate, onSaveEntry }) {
  const tr = lang === 'tr';
  const ref = useRef(null);
  const [kind, setKind] = useState('workout');
  const [date, setDate] = useState(defaultDate || localDateKey(new Date()));

  // Workout
  const [wType, setWType] = useState('running');
  const [wTitle, setWTitle] = useState('');
  const [wDur, setWDur] = useState('45');
  const [wHr, setWHr] = useState('145');
  const [wKcal, setWKcal] = useState('420');
  const [wRpe, setWRpe] = useState('6');

  // Sleep
  const [sStart, setSStart] = useState('23:15');
  const [sEnd, setSEnd] = useState('07:00');

  // Vitals / Body
  const [weightKg, setWeightKg] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [hydrationMl, setHydrationMl] = useState('500');
  const [rhr, setRhr] = useState('');
  const [hrvMs, setHrvMs] = useState('');
  const [spo2, setSpo2] = useState('');
  const [sysBp, setSysBp] = useState('');
  const [diaBp, setDiaBp] = useState('');

  useEffect(() => {
    if (defaultDate) setDate(defaultDate);
  }, [defaultDate]);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  const submit = (e) => {
    e.preventDefault();
    const origin = 'manual-entry';
    if (kind === 'workout') {
      const dur = Math.max(1, Number(wDur) || 30);
      const start = new Date(`${date}T18:00:00`);
      const end = new Date(start.getTime() + dur * 60000);
      onSaveEntry({
        workouts: [{
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          durationMin: dur,
          type: wType,
          title: wTitle.trim() || wType,
          avgHr: wHr ? Number(wHr) : null,
          calories: wKcal ? Number(wKcal) : null,
          rpe: wRpe !== '' ? Number(wRpe) : null,
          source: origin
        }]
      });
    } else if (kind === 'sleep') {
      const [sh, sm] = sStart.split(':').map(Number);
      const [eh, em] = sEnd.split(':').map(Number);
      const end = new Date(`${date}T${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}:00`);
      const start = new Date(end);
      start.setHours(sh, sm, 0, 0);
      if (start >= end) start.setDate(start.getDate() - 1);
      onSaveEntry({
        sleepSessions: [{ startTime: start.toISOString(), endTime: end.toISOString(), stages: [], source: origin }]
      });
    } else if (kind === 'hydration') {
      onSaveEntry({
        dailyMetrics: [{ date, hydrationMl: Math.max(0, Number(hydrationMl) || 0), origins: [origin] }]
      });
    } else if (kind === 'vitals') {
      const row = { date, origins: [origin] };
      if (rhr) row.restingHr = Number(rhr);
      if (hrvMs) row.hrvRmssdMs = Number(hrvMs);
      if (spo2) row.spo2Pct = Number(spo2);
      if (weightKg) row.weightKg = Number(weightKg);
      if (bodyFatPct) row.bodyFatPct = Number(bodyFatPct);
      if (sysBp && diaBp) { row.systolicMmHg = Number(sysBp); row.diastolicMmHg = Number(diaBp); }
      const hrvSamples = hrvMs ? [{ time: `${date}T05:00:00`, rmssdMs: Number(hrvMs), source: origin }] : [];
      onSaveEntry({ dailyMetrics: [row], hrvSamples });
    }
    onClose();
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="vd-dialog w-[min(92vw,480px)] rounded-xl border border-[var(--vd-rule)] bg-[var(--vd-surface)] p-0 text-[var(--vd-ink)] shadow-2xl"
    >
      <form onSubmit={submit} className="p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--vd-rule-faint)] pb-3">
          <h3 className="font-display text-xl font-semibold flex items-center gap-2">
            <Plus size={18} className="text-[var(--vd-accent)]" />
            {tr ? 'Manuel Kayıt Ekle' : 'Add Manual Entry'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-[var(--vd-surface-alt)]" aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
          {[
            { id: 'workout', tr: 'Antrenman', en: 'Workout' },
            { id: 'sleep', tr: 'Uyku', en: 'Sleep' },
            { id: 'vitals', tr: 'Vital/Kilo', en: 'Vitals' },
            { id: 'hydration', tr: 'Su (mL)', en: 'Water' }
          ].map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKind(k.id)}
              className={`rounded border py-1.5 font-semibold ${
                kind === k.id
                  ? 'border-[var(--vd-accent)] bg-[var(--vd-accent)] text-[#faf7f0]'
                  : 'border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)]'
              }`}
            >
              {tr ? k.tr : k.en}
            </button>
          ))}
        </div>

        <label className="block text-xs">
          <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Tarih' : 'Date'}</span>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-3 py-2 font-mono text-xs" />
        </label>

        {kind === 'workout' && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Tür' : 'Type'}</span>
              <select value={wType} onChange={(e) => setWType(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-2 font-mono">
                <option value="running">Running</option>
                <option value="strength">Strength</option>
                <option value="cycling">Cycling</option>
                <option value="walking">Walking</option>
                <option value="hiit">HIIT</option>
                <option value="swimming">Swimming</option>
                <option value="yoga">Yoga</option>
              </select>
            </label>
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Süre (dk)' : 'Duration (m)'}</span>
              <input type="number" min="1" max="600" required value={wDur} onChange={(e) => setWDur(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-2 font-mono" />
            </label>
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Ort. KAH (bpm)' : 'Avg HR'}</span>
              <input type="number" min="40" max="220" value={wHr} onChange={(e) => setWHr(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-2 font-mono" />
            </label>
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">RPE (0–10, Foster)</span>
              <input type="number" min="0" max="10" value={wRpe} onChange={(e) => setWRpe(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-2 font-mono" />
            </label>
            <label className="col-span-2">
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Başlık (ops.)' : 'Title (opt.)'}</span>
              <input type="text" value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder={tr ? 'Örn: Park koşusu' : 'e.g. Tempo run'} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-2 text-xs" />
            </label>
          </div>
        )}

        {kind === 'sleep' && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Yatış' : 'Bedtime'}</span>
              <input type="time" required value={sStart} onChange={(e) => setSStart(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-2 font-mono" />
            </label>
            <label>
              <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Uyanış' : 'Wake'}</span>
              <input type="time" required value={sEnd} onChange={(e) => setSEnd(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-2 font-mono" />
            </label>
          </div>
        )}

        {kind === 'hydration' && (
          <label className="block text-xs">
            <span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Toplam Su (mL)' : 'Water Intake (mL)'}</span>
            <input type="number" step="50" min="0" max="10000" value={hydrationMl} onChange={(e) => setHydrationMl(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-3 py-2 font-mono" />
          </label>
        )}

        {kind === 'vitals' && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">HRV RMSSD (ms)</span><input type="number" step="0.1" value={hrvMs} onChange={(e) => setHrvMs(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
            <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">RHR (bpm)</span><input type="number" step="0.5" value={rhr} onChange={(e) => setRhr(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
            <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">SpO₂ (%)</span><input type="number" step="0.1" value={spo2} onChange={(e) => setSpo2(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
            <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Kilo (kg)' : 'Weight (kg)'}</span><input type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
            <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? 'Yağ (%)' : 'Body Fat (%)'}</span><input type="number" step="0.1" value={bodyFatPct} onChange={(e) => setBodyFatPct(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2.5 py-1.5 font-mono" /></label>
            <div className="grid grid-cols-2 gap-1.5">
              <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">SYS</span><input type="number" placeholder="120" value={sysBp} onChange={(e) => setSysBp(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2 py-1.5 font-mono" /></label>
              <label><span className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">DIA</span><input type="number" placeholder="80" value={diaBp} onChange={(e) => setDiaBp(e.target.value)} className="mt-1 w-full rounded border border-[var(--vd-rule-soft)] bg-[var(--vd-surface-alt)] px-2 py-1.5 font-mono" /></label>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--vd-rule-faint)]">
          <button type="button" onClick={onClose} className="keycap-btn px-3 py-2 text-xs">{tr ? 'İptal' : 'Cancel'}</button>
          <button type="submit" className="keycap-orange px-4 py-2 text-xs font-semibold">{tr ? 'Kaydet' : 'Save'}</button>
        </div>
      </form>
    </dialog>
  );
}
