/**
 * Canonical data schema, defaults, and safe local persistence helpers.
 * Zero invented defaults — missing metrics remain strictly `null`.
 */

export const SCHEMA_VERSION = 1;

export const DEFAULT_PROFILE = {
  name: '',
  age: 29,
  sex: 'male', // 'male' | 'female'
  targetSleepHours: 7.5,
  targetWakeTime: '07:00',
  stepsGoal: 8500,
  azmWeeklyGoal: 150, // WHO 2020
  hydrationGoalMl: 2500,
  measuredHrMax: null, // Optional user-measured override (Tanaka used when null)
  weightKg: null,
  heightCm: null,
  restMode: false, // Oura-style Rest Mode: relaxes strain target during illness/recovery
  isWorkdayFn: 'mon-fri'
};

export const DEFAULT_SETTINGS = {
  theme: 'broadsheet', // 'broadsheet' | 'carbon'
  lang: 'tr', // 'tr' | 'en'
  demoMode: false, // STRICTLY OFF by default so real users never confuse demo with real sensor data
  aiProvider: 'local', // 'local' | 'toprak-ai' | 'gemini' | 'openai'
  aiBaseUrl: 'https://toprak.tail4c4803.ts.net:8443/v1',
  aiModel: 'gemini/gemini-helium',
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
  { id: 'cold_plunge', tr: 'Soğuk Duş / Buz', en: 'Cold Exposure', polarity: 'support' },
  { id: 'meditation', tr: 'Nefes / Meditasyon', en: 'Breathwork / Meditation', polarity: 'support' },
  { id: 'creatine', tr: 'Kreatin', en: 'Creatine', polarity: 'neutral' },
  { id: 'travel', tr: 'Seyahat / Zaman Farkı', en: 'Travel / Time Zone', polarity: 'watch' }
];

/**
 * Empty dataset structure. Every array holds timestamped ISO entries
 * carrying a `source` string (e.g. 'com.heytap.health', 'takeout-csv', 'demo-synthetic').
 */
export function createEmptyDataset() {
  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: null,
    sources: {}, // { metricKey: { origins: string[], count: number, lastSeen: string } }
    sleepSessions: [],
    dailyMetrics: [], // keyed by date 'YYYY-MM-DD'
    workouts: [],
    heartRateSamples: [], // { time: ISO, bpm: number, source }
    hrvSamples: [], // { time: ISO, rmssdMs: number, source }
    skinTempDeltas: [], // { time: ISO, deltaC: number, baselineC: number|null, source }
    journal: [] // { date: 'YYYY-MM-DD', tags: string[], rpe: number|null, note: string }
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
    // Keep session with richer stage data if duplicate
    if (!prev || (s.stages?.length || 0) >= (prev.stages?.length || 0)) {
      sleepMap.set(k, s);
    }
  }
  next.sleepSessions = Array.from(sleepMap.values()).sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  // Workouts deduplicate by startTime rounded to minute + type
  const wkMap = new Map();
  for (const w of [...(base.workouts || []), ...(incoming.workouts || [])]) {
    const t = new Date(w.startTime).getTime();
    if (Number.isNaN(t)) continue;
    const k = `${Math.round(t / 60000)}|${w.type || 'unknown'}`;
    wkMap.set(k, { ...(wkMap.get(k) || {}), ...w });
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

  // HR samples keep bounded (last ~25,000 samples ≈ 2–3 weeks continuous 1-min)
  const hrMap = new Map();
  for (const r of [...(base.heartRateSamples || []), ...(incoming.heartRateSamples || [])]) {
    const t = new Date(r.time).getTime();
    if (Number.isNaN(t) || !Number.isFinite(r.bpm)) continue;
    hrMap.set(Math.round(t / 60000), r);
  }
  const hrSorted = Array.from(hrMap.values()).sort((a, b) => new Date(a.time) - new Date(b.time));
  next.heartRateSamples = hrSorted.slice(-25000);

  // Journal merge by date
  const jMap = new Map();
  for (const j of base.journal || []) if (j?.date) jMap.set(j.date, j);
  for (const j of incoming.journal || []) if (j?.date) jMap.set(j.date, j);
  next.journal = Array.from(jMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Recompute source provenance audit map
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
