/**
 * Canonical data schema, defaults, and safe local persistence helpers.
 * Zero invented defaults — missing metrics remain strictly `null`.
 */

export const SCHEMA_VERSION = 2;

export const DEFAULT_PROFILE = {
  name: '',
  age: 29,
  sex: 'male', // 'male' | 'female'
  targetSleepHours: 7.5,
  targetWakeTime: '07:00',
  stepsGoal: 8500,
  azmWeeklyGoal: 150,
  hydrationGoalMl: 2500,
  measuredHrMax: null, // Optional user-measured override
  weightKg: null,
  heightCm: null,
  restMode: false,
  cycleTrackingEnabled: false, // Optional opt-in (hidden by default)
  cycleLengthDays: 28,
  isWorkdayFn: 'mon-fri'
};

export const DEFAULT_SETTINGS = {
  theme: 'dark', // 'dark' | 'light' (auto-migrates legacy 'carbon'/'broadsheet')
  lang: 'tr', // 'tr' | 'en'
  demoMode: false,
  aiProvider: 'local', // 'local' | 'toprak-ai' | 'gemini' | 'openai'
  aiBaseUrl: 'https://toprak.tail4c4803.ts.net:8443/v1',
  aiModel: 'gemini/gemini-helium',
  geminiModel: 'gemini-4-hydrogen',
  aiApiKey: '',
  syncDesktopUrl: '',
  syncToken: '',
  syncDays: 90,
  googleClientId: '',
  autoSyncOnResume: true
};

export const JOURNAL_TAGS = [
  { id: 'caffeine_late', tr: 'Geç Kafein (14:00+)', en: 'Late Caffeine (2 PM+)', polarity: 'watch' },
  { id: 'alcohol', tr: 'Alkol', en: 'Alcohol', polarity: 'watch' },
  { id: 'late_meal', tr: 'Geç Öğün (<3s)', en: 'Late Meal (<3h)', polarity: 'watch' },
  { id: 'screen_bed', tr: 'Yatakta Ekran', en: 'Screen in Bed', polarity: 'watch' },
  { id: 'stress_high', tr: 'Yüksek Stres', en: 'High Stress', polarity: 'watch' },
  { id: 'sick_symptoms', tr: 'Hastalık / Kırgınlık', en: 'Illness Symptoms', polarity: 'watch' },
  { id: 'magnesium', tr: 'Magnezyum', en: 'Magnesium', polarity: 'support' },
  { id: 'sauna', tr: 'Sauna / Sıcak', en: 'Sauna / Heat', polarity: 'support' },
  { id: 'cold_plunge', tr: 'Soğuk Duş', en: 'Cold Exposure', polarity: 'support' },
  { id: 'meditation', tr: 'Nefes / Meditasyon', en: 'Breathwork / Meditation', polarity: 'support' },
  { id: 'creatine', tr: 'Kreatin', en: 'Creatine', polarity: 'neutral' },
  { id: 'travel', tr: 'Seyahat / Saat Farkı', en: 'Travel / Time Zone', polarity: 'watch' },
  { id: 'strength_sore', tr: 'Kas Ağrısı', en: 'Muscle Soreness', polarity: 'watch' },
  { id: 'morning_sun', tr: 'Sabah Güneşi', en: 'Morning Sunlight', polarity: 'support' }
];

export const MEAL_TAGS = [
  { id: 'light', tr: 'Hafif', en: 'Light' },
  { id: 'balanced', tr: 'Dengeli', en: 'Balanced' },
  { id: 'heavy', tr: 'Ağır', en: 'Heavy' },
  { id: 'high_carb', tr: 'Karbonhidratlı', en: 'High Carb' },
  { id: 'high_protein', tr: 'Proteinli', en: 'High Protein' },
  { id: 'sugary', tr: 'Şekerli', en: 'Sugary' }
];

export function normalizeTheme(raw) {
  if (raw === 'light' || raw === 'broadsheet') return 'light';
  return 'dark';
}

export function createEmptyDataset() {
  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: null,
    sources: {},
    sleepSessions: [],
    dailyMetrics: [], // keyed by 'YYYY-MM-DD'
    workouts: [], // { startTime, endTime, durationMin, type, title, avgHr, maxHr, calories, rpe, exercises: [{ name, sets, reps, weightKg }], source }
    heartRateSamples: [], // { time: ISO, bpm: number, source }
    hrvSamples: [], // { time: ISO, rmssdMs: number, source }
    skinTempDeltas: [], // { time: ISO, deltaC: number, baselineC: number|null, source }
    journal: [], // { date, tags: string[], rpe, morningFeeling, hydrationMl, note, cycleStart?: boolean, cycleSymptoms?: string[] }
    meals: [] // { id, date, time: 'HH:MM', tag: string, label: string, source }
  };
}

export function localDateKey(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const isoDateKey = localDateKey;

export function addCalendarDays(dateKey, deltaDays) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return localDateKey(dt);
}

export function diffCalendarDays(aKey, bKey) {
  const [ya, ma, da] = String(aKey).split('-').map(Number);
  const [yb, mb, db] = String(bKey).split('-').map(Number);
  const ua = Date.UTC(ya, (ma || 1) - 1, da || 1);
  const ub = Date.UTC(yb, (mb || 1) - 1, db || 1);
  return Math.round((ub - ua) / 86400000);
}

export function hasAnyRecords(ds) {
  if (!ds || typeof ds !== 'object') return false;
  return Boolean(
    ds.dailyMetrics?.length ||
    ds.sleepSessions?.length ||
    ds.workouts?.length ||
    ds.hrvSamples?.length ||
    ds.skinTempDeltas?.length ||
    ds.heartRateSamples?.length ||
    ds.journal?.length ||
    ds.meals?.length
  );
}

export function mergeDatasets(existing, incoming) {
  const base = existing ? { ...createEmptyDataset(), ...existing } : createEmptyDataset();
  const next = { ...base, schemaVersion: SCHEMA_VERSION, updatedAt: new Date().toISOString() };

  // Daily metrics merge by date (prefer non-null incoming fields)
  const dailyMap = new Map();
  for (const row of base.dailyMetrics || []) {
    if (row?.date) dailyMap.set(row.date, { ...row });
  }
  for (const row of incoming.dailyMetrics || []) {
    if (!row?.date) continue;
    const prev = dailyMap.get(row.date) || { date: row.date, origins: [] };
    const merged = { ...prev };
    for (const [k, v] of Object.entries(row)) {
      if (k === 'origins') continue;
      if (v !== null && v !== undefined && v !== '') merged[k] = v;
    }
    merged.origins = Array.from(new Set([...(prev.origins || []), ...(row.origins || (row.source ? [row.source] : []))]));
    dailyMap.set(row.date, merged);
  }
  next.dailyMetrics = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Sleep sessions deduplicate by startTime rounded to 5 min
  const sleepMap = new Map();
  const sleepKey = (s) => {
    const t = new Date(s.startTime).getTime();
    if (Number.isNaN(t)) return null;
    return `${Math.round(t / 300000)}`;
  };
  for (const s of [...(base.sleepSessions || []), ...(incoming.sleepSessions || [])]) {
    const k = sleepKey(s);
    if (!k) continue;
    const prev = sleepMap.get(k);
    if (!prev || (s.stages?.length || 0) >= (prev.stages?.length || 0)) {
      sleepMap.set(k, {
        ...prev,
        ...s,
        stages: (s.stages?.length || 0) >= (prev?.stages?.length || 0) ? (s.stages || []) : (prev?.stages || []),
        hrSamples: (s.hrSamples?.length || 0) >= (prev?.hrSamples?.length || 0) ? (s.hrSamples || []) : (prev?.hrSamples || [])
      });
    }
  }
  next.sleepSessions = Array.from(sleepMap.values()).sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  // Workouts deduplicate by startTime rounded to minute + type
  const wkMap = new Map();
  for (const w of [...(base.workouts || []), ...(incoming.workouts || [])]) {
    const t = new Date(w.startTime).getTime();
    if (Number.isNaN(t)) continue;
    const k = `${Math.round(t / 60000)}|${w.type || 'unknown'}`;
    const prev = wkMap.get(k) || {};
    wkMap.set(k, {
      ...prev,
      ...w,
      exercises: Array.isArray(w.exercises) && w.exercises.length ? w.exercises : (prev.exercises || undefined)
    });
  }
  next.workouts = Array.from(wkMap.values()).sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  // HRV samples deduplicate by timestamp minute
  const hrvMap = new Map();
  for (const r of [...(base.hrvSamples || []), ...(incoming.hrvSamples || [])]) {
    const t = new Date(r.time).getTime();
    if (Number.isNaN(t) || !Number.isFinite(r.rmssdMs)) continue;
    hrvMap.set(Math.round(t / 60000), r);
  }
  next.hrvSamples = Array.from(hrvMap.values()).sort((a, b) => new Date(a.time) - new Date(b.time));

  // Skin temp deltas deduplicate by timestamp hour
  const tempMap = new Map();
  for (const r of [...(base.skinTempDeltas || []), ...(incoming.skinTempDeltas || [])]) {
    const t = new Date(r.time).getTime();
    if (Number.isNaN(t) || !Number.isFinite(r.deltaC)) continue;
    tempMap.set(Math.round(t / 3600000), r);
  }
  next.skinTempDeltas = Array.from(tempMap.values()).sort((a, b) => new Date(a.time) - new Date(b.time));

  // HR samples bounded (~30,000 samples ≈ 3 weeks continuous 1-min)
  const hrMap = new Map();
  for (const r of [...(base.heartRateSamples || []), ...(incoming.heartRateSamples || [])]) {
    const t = new Date(r.time).getTime();
    if (Number.isNaN(t) || !Number.isFinite(r.bpm)) continue;
    hrMap.set(Math.round(t / 60000), r);
  }
  next.heartRateSamples = Array.from(hrMap.values())
    .sort((a, b) => new Date(a.time) - new Date(b.time))
    .slice(-30000);

  // Journal merge by date (preserving fields not overwritten)
  const jMap = new Map();
  for (const j of base.journal || []) if (j?.date) jMap.set(j.date, { ...j });
  for (const j of incoming.journal || []) {
    if (!j?.date) continue;
    const prev = jMap.get(j.date) || {};
    jMap.set(j.date, {
      ...prev,
      ...j,
      tags: Array.isArray(j.tags) ? Array.from(new Set([...(prev.tags || []), ...j.tags])) : (prev.tags || [])
    });
  }
  next.journal = Array.from(jMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Meals merge by id or (date + time + label)
  const mealMap = new Map();
  for (const m of [...(base.meals || []), ...(incoming.meals || [])]) {
    if (!m?.date || !m?.time) continue;
    const k = m.id || `${m.date}|${m.time}|${m.label || ''}`;
    mealMap.set(k, m);
  }
  next.meals = Array.from(mealMap.values()).sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));

  if (incoming.diagnostics) next.diagnostics = { ...(base.diagnostics || {}), ...incoming.diagnostics };
  next.sources = computeProvenanceAudit(next);
  return next;
}

export function computeProvenanceAudit(dataset) {
  const ds = dataset || createEmptyDataset();
  const audit = {};
  const touch = (key, origins, dateStr, countInc = 1) => {
    if (!audit[key]) audit[key] = { count: 0, origins: new Set(), lastSeen: null };
    audit[key].count += countInc;
    for (const o of origins || []) if (o) audit[key].origins.add(o);
    if (dateStr && (!audit[key].lastSeen || dateStr > audit[key].lastSeen)) audit[key].lastSeen = dateStr;
  };

  for (const s of ds.sleepSessions || []) {
    const d = isoDateKey(s.endTime || s.startTime);
    touch('sleepSessions', [s.source], d);
    if (s.stages?.length > 0) touch('sleepStages', [s.source], d);
  }
  for (const r of ds.hrvSamples || []) touch('hrv', [r.source], isoDateKey(r.time));
  for (const r of ds.skinTempDeltas || []) touch('skinTemp', [r.source], isoDateKey(r.time));
  for (const r of ds.heartRateSamples || []) touch('heartRate', [r.source], isoDateKey(r.time));
  for (const w of ds.workouts || []) touch('workouts', [w.source], isoDateKey(w.startTime));
  for (const row of ds.dailyMetrics || []) {
    const orig = row.origins || (row.source ? [row.source] : []);
    if (row.restingHr != null) touch('restingHr', orig, row.date);
    if (row.hrvRmssdMs != null) touch('hrv', orig, row.date);
    if (row.spo2Pct != null) touch('spo2', orig, row.date);
    if (row.respiratoryRate != null) touch('respiratoryRate', orig, row.date);
    if (row.skinTempDeltaC != null) touch('skinTemp', orig, row.date);
    if (row.steps != null) touch('steps', orig, row.date);
    if (row.activeKcal != null) touch('activeKcal', orig, row.date);
    if (row.totalKcal != null) touch('totalKcal', orig, row.date);
    if (row.vo2Max != null) touch('vo2Max', orig, row.date);
    if (row.weightKg != null) touch('weight', orig, row.date);
    if (row.bodyFatPct != null) touch('bodyFat', orig, row.date);
    if (row.distanceMeters != null) touch('distance', orig, row.date);
    if (row.elevationMeters != null) touch('elevation', orig, row.date);
    if (row.floors != null) touch('floors', orig, row.date);
    if (row.hydrationMl != null) touch('hydration', orig, row.date);
    if (row.systolicMmHg != null) touch('bloodPressure', orig, row.date);
  }

  const out = {};
  for (const [k, v] of Object.entries(audit)) {
    out[k] = { count: v.count, origins: Array.from(v.origins), lastSeen: v.lastSeen };
  }
  return out;
}
