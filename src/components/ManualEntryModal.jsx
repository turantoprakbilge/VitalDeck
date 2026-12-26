import React, { useEffect, useRef, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { localDateKey, MEAL_TAGS } from '../lib/schema.js';
import { AnimatedCollapse, CustomSelect, useAnimatedDialog, useSlidingIndicator } from './MotionPrimitives.jsx';

/**
 * Native <dialog> modal for manual entries:
 * Workout (with optional Strength sets/reps/weight), Sleep, Vitals/Body, Hydration (+add or set), and Meal timing.
 */
export function ManualEntryModal({ open, onClose, lang, defaultDate, onSaveEntry }) {
  const tr = lang === 'tr';
  const ref = useRef(null);
  const kindGroupRef = useRef(null);
  const hydGroupRef = useRef(null);
  const [kind, setKind] = useState('workout');
  const kindIndicator = useSlidingIndicator(kindGroupRef, `${kind}-${lang}-${open}`, '[aria-pressed="true"]');
  const [date, setDate] = useState(defaultDate || localDateKey(new Date()));

  // Workout
  const [wType, setWType] = useState('running');
  const [wTime, setWTime] = useState('18:00');
  const [wTitle, setWTitle] = useState('');
  const [wDur, setWDur] = useState('45');
  const [wHr, setWHr] = useState('');
  const [wKcal, setWKcal] = useState('');
  const [wRpe, setWRpe] = useState('6');
  const [exercises, setExercises] = useState([]);

  // Sleep
  const [sStart, setSStart] = useState('23:15');
  const [sEnd, setSEnd] = useState('07:00');

  // Vitals / Body
  const [weightKg, setWeightKg] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [rhr, setRhr] = useState('');
  const [hrvMs, setHrvMs] = useState('');
  const [spo2, setSpo2] = useState('');
  const [tempDelta, setTempDelta] = useState('');
  const [sysBp, setSysBp] = useState('');
  const [diaBp, setDiaBp] = useState('');

  // Hydration
  const [hydrationMl, setHydrationMl] = useState('250');
  const [hydrationMode, setHydrationMode] = useState('add'); // 'add' | 'set'
  const hydIndicator = useSlidingIndicator(hydGroupRef, `${hydrationMode}-${kind}-${lang}-${open}`, '[aria-pressed="true"]');

  // Meal
  const [mealTime, setMealTime] = useState('19:30');
  const [mealTag, setMealTag] = useState('balanced');
  const [mealLabel, setMealLabel] = useState('');

  useEffect(() => { if (defaultDate) setDate(defaultDate); }, [defaultDate]);

  const requestClose = useAnimatedDialog(ref, open, onClose);

  const addExercise = () => setExercises((prev) => [...prev, { name: '', sets: 3, reps: 10, weightKg: 40 }]);
  const updateExercise = (idx, patch) => setExercises((prev) => prev.map((ex, i) => (i === idx ? { ...ex, ...patch } : ex)));
  const removeExercise = (idx) => setExercises((prev) => prev.filter((_, i) => i !== idx));

  const submit = (e) => {
    e.preventDefault();
    const origin = 'manual-entry';
    if (kind === 'workout') {
      const dur = Math.max(1, Number(wDur) || 30);
      const start = new Date(`${date}T${wTime || '18:00'}:00`);
      const end = new Date(start.getTime() + dur * 60000);
      const cleanEx = exercises
        .filter((ex) => ex.name.trim() && Number(ex.sets) > 0 && Number(ex.reps) > 0)
        .map((ex) => ({ name: ex.name.trim(), sets: Number(ex.sets), reps: Number(ex.reps), weightKg: Number(ex.weightKg) || 0 }));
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
          exercises: cleanEx.length ? cleanEx : undefined,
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
      const amt = Math.max(0, Number(hydrationMl) || 0);
      onSaveEntry({ __hydrationDelta: hydrationMode === 'add' ? amt : undefined, dailyMetrics: hydrationMode === 'set' ? [{ date, hydrationMl: amt, origins: [origin] }] : [], __date: date });
    } else if (kind === 'meal') {
      onSaveEntry({
        meals: [{
          id: `meal-${Date.now()}`,
          date,
          time: mealTime,
          tag: mealTag,
          label: mealLabel.trim() || (tr ? 'Öğün' : 'Meal'),
          source: origin
        }]
      });
    } else if (kind === 'vitals') {
      const row = { date, origins: [origin] };
      if (rhr) row.restingHr = Number(rhr);
      if (hrvMs) row.hrvRmssdMs = Number(hrvMs);
      if (spo2) row.spo2Pct = Number(spo2);
      if (tempDelta !== '') row.skinTempDeltaC = Number(tempDelta);
      if (weightKg) row.weightKg = Number(weightKg);
      if (bodyFatPct) row.bodyFatPct = Number(bodyFatPct);
      if (sysBp && diaBp) { row.systolicMmHg = Number(sysBp); row.diastolicMmHg = Number(diaBp); }
      const hrvSamples = hrvMs ? [{ time: `${date}T05:00:00`, rmssdMs: Number(hrvMs), source: origin }] : [];
      onSaveEntry({ dailyMetrics: [row], hrvSamples });
    }
    requestClose();
  };

  const workoutTypeOptions = [
    { value: 'running', label: tr ? 'Koşu' : 'Running' },
    { value: 'strength', label: tr ? 'Güç / Ağırlık' : 'Strength' },
    { value: 'cycling', label: tr ? 'Bisiklet' : 'Cycling' },
    { value: 'walking', label: tr ? 'Yürüyüş' : 'Walking' },
    { value: 'hiit', label: 'HIIT' },
    { value: 'swimming', label: tr ? 'Yüzme' : 'Swimming' },
    { value: 'yoga', label: tr ? 'Yoga / Mobilite' : 'Yoga / Mobility' }
  ];

  const mealTagOptions = MEAL_TAGS.map((m) => ({ value: m.id, label: tr ? m.tr : m.en }));

  return (
    <dialog
      ref={ref}
      closedby="any"
      aria-labelledby="manual-entry-title"
      className="vd-dialog w-[min(94vw,520px)] rounded-2xl border border-[var(--vd-border-strong)] bg-[var(--vd-surface)] p-0 text-[var(--vd-ink)] shadow-2xl overflow-y-auto"
    >
      <form onSubmit={submit} className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--vd-border)] pb-3">
          <h2 id="manual-entry-title" tabIndex={-1} autoFocus className="text-lg font-semibold flex items-center gap-2 focus:outline-none">
            <Plus size={18} className="text-[var(--vd-accent)]" aria-hidden="true" />
            {tr ? 'Yeni Kayıt Ekle' : 'Add Entry'}
          </h2>
          <button type="button" onClick={requestClose} className="vd-btn-icon" aria-label={tr ? 'Kapat' : 'Close'}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div ref={kindGroupRef} className="relative grid grid-cols-5 gap-1 p-1 rounded-xl border border-[var(--vd-border)] bg-[var(--vd-surface-2)] text-xs">
          <span
            aria-hidden="true"
            className={`vd-tab-indicator${kindIndicator.visible ? ' is-visible' : ''}${kindIndicator.ready ? ' is-ready' : ''}`}
            style={{
              width: `${kindIndicator.w}px`,
              height: `${kindIndicator.h}px`,
              transform: `translate3d(${kindIndicator.x}px, ${kindIndicator.y}px, 0)`,
              borderRadius: '8px'
            }}
          />
          {[
            { id: 'workout', tr: 'Egzersiz', en: 'Workout' },
            { id: 'sleep', tr: 'Uyku', en: 'Sleep' },
            { id: 'vitals', tr: 'Ölçüm', en: 'Vitals' },
            { id: 'hydration', tr: 'Su', en: 'Water' },
            { id: 'meal', tr: 'Öğün', en: 'Meal' }
          ].map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={kind === k.id}
              onClick={() => setKind(k.id)}
              className={`relative z-10 rounded-lg py-1.5 px-1 font-medium transition-colors truncate active:scale-95 ${
                kind === k.id
                  ? 'text-[var(--vd-accent)] font-semibold'
                  : 'text-[var(--vd-ink-2)] hover:text-[var(--vd-ink)]'
              }`}
            >
              {tr ? k.tr : k.en}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="me-date" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Tarih' : 'Date'}</label>
          <input id="me-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="vd-input tabular-nums" />
        </div>

        <div key={kind} className="vd-subview-enter">
        {kind === 'workout' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="me-wtype" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Aktivite Türü' : 'Type'}</label>
                <CustomSelect
                  id="me-wtype"
                  name="workoutType"
                  ariaLabel={tr ? 'Aktivite Türü' : 'Workout Type'}
                  value={wType}
                  onChange={(val) => setWType(val)}
                  options={workoutTypeOptions}
                />
              </div>
              <div>
                <label htmlFor="me-wtime" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Başlangıç' : 'Start Time'}</label>
                <input id="me-wtime" type="time" value={wTime} onChange={(e) => setWTime(e.target.value)} className="vd-input tabular-nums" />
              </div>
              <div>
                <label htmlFor="me-wdur" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Süre (dk)' : 'Duration (min)'}</label>
                <input id="me-wdur" type="number" min="1" max="600" required value={wDur} onChange={(e) => setWDur(e.target.value)} className="vd-input tabular-nums" />
              </div>
              <div>
                <label htmlFor="me-wrpe" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Zorluk (0–10 RPE)' : 'Effort (0–10 RPE)'}</label>
                <input id="me-wrpe" type="number" min="0" max="10" value={wRpe} onChange={(e) => setWRpe(e.target.value)} className="vd-input tabular-nums" />
              </div>
              <div>
                <label htmlFor="me-whr" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Ort. Nabız (ops.)' : 'Avg HR (opt.)'}</label>
                <input id="me-whr" type="number" min="40" max="220" placeholder="145" value={wHr} onChange={(e) => setWHr(e.target.value)} className="vd-input tabular-nums" />
              </div>
              <div>
                <label htmlFor="me-wkcal" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Kalori (ops.)' : 'Calories (opt.)'}</label>
                <input id="me-wkcal" type="number" min="1" max="5000" placeholder="—" value={wKcal} onChange={(e) => setWKcal(e.target.value)} className="vd-input tabular-nums" />
              </div>
            </div>
            <div>
              <label htmlFor="me-wtitle" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Başlık (ops.)' : 'Title (opt.)'}</label>
              <input id="me-wtitle" type="text" value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder={tr ? 'Örn: Akşam koşusu' : 'e.g. Evening run'} className="vd-input" />
              <AnimatedCollapse show={wType === 'strength'} exitMs={210}>
                <div className="pt-3">
                  <div className="vd-well p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--vd-ink-2)]">{tr ? 'Egzersiz Setleri (Hacim Yükü)' : 'Strength Sets (Volume Load)'}</span>
                      <button type="button" onClick={addExercise} className="vd-btn text-xs py-1 px-2.5 min-h-[28px]">+ {tr ? 'Hareket' : 'Exercise'}</button>
                    </div>
                    {exercises.map((ex, idx) => (
                      <div key={idx} className="vd-subview-enter grid grid-cols-12 gap-1.5 items-center">
                        <input type="text" placeholder={tr ? 'Hareket' : 'Move'} value={ex.name} onChange={(e) => updateExercise(idx, { name: e.target.value })} className="vd-input col-span-5 text-xs min-h-[34px] px-2" />
                        <input type="number" min="1" max="20" placeholder="Set" value={ex.sets} onChange={(e) => updateExercise(idx, { sets: e.target.value })} className="vd-input col-span-2 text-xs min-h-[34px] px-1.5 tabular-nums" aria-label="Sets" />
                        <input type="number" min="1" max="100" placeholder="Tekr" value={ex.reps} onChange={(e) => updateExercise(idx, { reps: e.target.value })} className="vd-input col-span-2 text-xs min-h-[34px] px-1.5 tabular-nums" aria-label="Reps" />
                        <input type="number" min="0" step="0.5" placeholder="kg" value={ex.weightKg} onChange={(e) => updateExercise(idx, { weightKg: e.target.value })} className="vd-input col-span-2 text-xs min-h-[34px] px-1.5 tabular-nums" aria-label="Weight kg" />
                        <button type="button" onClick={() => removeExercise(idx)} className="col-span-1 flex justify-center text-[var(--vd-rose-text)] hover:opacity-80 active:scale-90 transition-transform" aria-label={tr ? 'Hareketi sil' : 'Remove exercise'}><Trash2 size={14} /></button>
                      </div>
                    ))}
                  </div>
                </div>
              </AnimatedCollapse>
            </div>
          </div>
        )}

        {kind === 'sleep' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="me-sstart" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Yatış Saati' : 'Bedtime'}</label>
              <input id="me-sstart" type="time" required value={sStart} onChange={(e) => setSStart(e.target.value)} className="vd-input tabular-nums" />
            </div>
            <div>
              <label htmlFor="me-send" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Uyanış Saati' : 'Wake Time'}</label>
              <input id="me-send" type="time" required value={sEnd} onChange={(e) => setSEnd(e.target.value)} className="vd-input tabular-nums" />
            </div>
          </div>
        )}

        {kind === 'hydration' && (
          <div className="space-y-3">
            <div ref={hydGroupRef} className="vd-seg-group is-block" role="group" aria-label={tr ? 'Su kayıt modu' : 'Hydration mode'}>
              <span
                aria-hidden="true"
                className={`vd-seg-indicator${hydIndicator.visible ? ' is-visible' : ''}${hydIndicator.ready ? ' is-ready' : ''}`}
                style={{
                  width: `${hydIndicator.w}px`,
                  height: `${hydIndicator.h}px`,
                  transform: `translate3d(${hydIndicator.x}px, ${hydIndicator.y}px, 0)`
                }}
              />
              <button type="button" aria-pressed={hydrationMode === 'add'} onClick={() => setHydrationMode('add')} className="vd-seg-btn py-1.5">
                {tr ? 'Mevcut Toplama Ekle' : 'Add to Total'}
              </button>
              <button type="button" aria-pressed={hydrationMode === 'set'} onClick={() => setHydrationMode('set')} className="vd-seg-btn py-1.5">
                {tr ? 'Günlük Toplamı Belirle' : 'Set Daily Total'}
              </button>
            </div>
            <div>
              <label htmlFor="me-hyd" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Miktar (mL)' : 'Amount (mL)'}</label>
              <input id="me-hyd" type="number" step="50" min="0" max="10000" value={hydrationMl} onChange={(e) => setHydrationMl(e.target.value)} className="vd-input tabular-nums" />
            </div>
          </div>
        )}

        {kind === 'meal' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="me-mtime" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Saat' : 'Time'}</label>
              <input id="me-mtime" type="time" required value={mealTime} onChange={(e) => setMealTime(e.target.value)} className="vd-input tabular-nums" />
            </div>
            <div>
              <label htmlFor="me-mtag" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'İçerik Türü' : 'Meal Type'}</label>
              <CustomSelect
                id="me-mtag"
                name="mealTag"
                ariaLabel={tr ? 'İçerik Türü' : 'Meal Type'}
                value={mealTag}
                onChange={(val) => setMealTag(val)}
                options={mealTagOptions}
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="me-mlabel" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Açıklama (ops.)' : 'Description (opt.)'}</label>
              <input id="me-mlabel" type="text" value={mealLabel} onChange={(e) => setMealLabel(e.target.value)} placeholder={tr ? 'Örn: Akşam yemeği' : 'e.g. Dinner'} className="vd-input" />
            </div>
          </div>
        )}

        {kind === 'vitals' && (
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="me-hrv" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">HRV (ms)</label><input id="me-hrv" type="number" step="0.1" placeholder="—" value={hrvMs} onChange={(e) => setHrvMs(e.target.value)} className="vd-input tabular-nums" /></div>
            <div><label htmlFor="me-rhr" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Dinlenme Nabzı' : 'Resting HR'}</label><input id="me-rhr" type="number" step="0.5" placeholder="—" value={rhr} onChange={(e) => setRhr(e.target.value)} className="vd-input tabular-nums" /></div>
            <div><label htmlFor="me-spo2" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">SpO₂ (%)</label><input id="me-spo2" type="number" step="0.1" placeholder="—" value={spo2} onChange={(e) => setSpo2(e.target.value)} className="vd-input tabular-nums" /></div>
            <div><label htmlFor="me-temp" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Cilt ΔT (°C)' : 'Skin ΔT (°C)'}</label><input id="me-temp" type="number" step="0.05" placeholder="0.0" value={tempDelta} onChange={(e) => setTempDelta(e.target.value)} className="vd-input tabular-nums" /></div>
            <div><label htmlFor="me-wt" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Kilo (kg)' : 'Weight (kg)'}</label><input id="me-wt" type="number" step="0.1" placeholder="—" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="vd-input tabular-nums" /></div>
            <div><label htmlFor="me-bf" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Yağ (%)' : 'Body Fat (%)'}</label><input id="me-bf" type="number" step="0.1" placeholder="—" value={bodyFatPct} onChange={(e) => setBodyFatPct(e.target.value)} className="vd-input tabular-nums" /></div>
            <div><label htmlFor="me-sys" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Büyük Tansiyon' : 'Systolic'}</label><input id="me-sys" type="number" placeholder="120" value={sysBp} onChange={(e) => setSysBp(e.target.value)} className="vd-input tabular-nums" /></div>
            <div><label htmlFor="me-dia" className="block text-xs font-medium text-[var(--vd-ink-muted)] mb-1">{tr ? 'Küçük Tansiyon' : 'Diastolic'}</label><input id="me-dia" type="number" placeholder="80" value={diaBp} onChange={(e) => setDiaBp(e.target.value)} className="vd-input tabular-nums" /></div>
          </div>
        )}

        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[var(--vd-border)]">
          <button type="button" onClick={requestClose} className="vd-btn">{tr ? 'İptal' : 'Cancel'}</button>
          <button type="submit" className="vd-btn-primary">{tr ? 'Kaydet' : 'Save'}</button>
        </div>
      </form>
    </dialog>
  );
}
