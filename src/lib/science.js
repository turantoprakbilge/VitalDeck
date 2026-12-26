/**
 * VitalDeck Evidence-Based Physiological Analysis Engine.
 * Zero fabrication: missing signals remain strictly `null`.
 * All formulas are grounded in peer-reviewed sports & sleep physiology literature
 * (kept strictly internal — never surface paper names or citations in the UI).
 */
import { localDateKey, diffCalendarDays } from './schema.js';

export function mean(arr) {
  const vals = arr.filter((x) => Number.isFinite(x));
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function median(arr) {
  const vals = arr.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!vals.length) return null;
  const mid = Math.floor(vals.length / 2);
  return vals.length % 2 === 0 ? (vals[mid - 1] + vals[mid]) / 2 : vals[mid];
}

export function stdDev(arr) {
  const vals = arr.filter((x) => Number.isFinite(x));
  if (vals.length < 2) return null;
  const m = mean(vals);
  const v = vals.reduce((acc, x) => acc + (x - m) ** 2, 0) / (vals.length - 1);
  return Math.sqrt(v);
}

/** Standard normal CDF (Abramowitz & Stegun 7.1.26, error < 1.5e-7) */
export function normalCdf(z) {
  if (!Number.isFinite(z)) return null;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

/** Age-predicted maximal heart rate: 208 - 0.7 * age (with measured override) */
export function computeHrMax(age, measuredOverride = null) {
  if (Number.isFinite(measuredOverride) && measuredOverride >= 120 && measuredOverride <= 230) {
    return { value: Math.round(measuredOverride), method: 'measured' };
  }
  const safeAge = Number.isFinite(age) ? Math.max(12, Math.min(100, age)) : 30;
  return { value: Math.round(208 - 0.7 * safeAge), method: 'estimated' };
}

/** Heart Rate Reserve (HRR) Zones (50–100% HRR) */
export function computeKarvonenZones(hrMax, restingHr) {
  if (!Number.isFinite(hrMax) || !Number.isFinite(restingHr) || hrMax <= restingHr + 20) return [];
  const hrr = hrMax - restingHr;
  const bands = [
    { zone: 'Z1', labelTr: 'Aktif Toparlanma', labelEn: 'Recovery', lo: 0.5, hi: 0.6, color: '#94A3B8', edwards: 1 },
    { zone: 'Z2', labelTr: 'Aerobik Temel', labelEn: 'Aerobic Base', lo: 0.6, hi: 0.7, color: '#38BDF8', edwards: 2 },
    { zone: 'Z3', labelTr: 'Tempo / Dayanıklılık', labelEn: 'Tempo', lo: 0.7, hi: 0.8, color: '#10B981', edwards: 3 },
    { zone: 'Z4', labelTr: 'Laktat Eşiği', labelEn: 'Threshold', lo: 0.8, hi: 0.9, color: '#F59E0B', edwards: 4 },
    { zone: 'Z5', labelTr: 'Maksimum Güç', labelEn: 'VO₂max / Peak', lo: 0.9, hi: 1.0, color: '#F43F5E', edwards: 5 }
  ];
  return bands.map((b) => ({
    ...b,
    minBpm: Math.round(restingHr + hrr * b.lo),
    maxBpm: Math.round(restingHr + hrr * b.hi)
  }));
}

/**
 * Exponential HR-reserve training impulse (TRIMP):
 * D * ΔHRr * a * exp(b * ΔHRr) (male: 0.64, 1.92; female: 0.86, 1.67)
 */
export function computeBanisterTrimp({ durationMin, avgHr, restingHr, hrMax, sex = 'male' }) {
  if (
    !Number.isFinite(durationMin) || durationMin <= 0 ||
    !Number.isFinite(avgHr) || !Number.isFinite(restingHr) || !Number.isFinite(hrMax) ||
    hrMax <= restingHr + 20
  ) {
    return null;
  }
  const dhr = Math.max(0, Math.min(1.05, (avgHr - restingHr) / (hrMax - restingHr)));
  const a = sex === 'female' ? 0.86 : 0.64;
  const b = sex === 'female' ? 1.67 : 1.92;
  return Number((durationMin * dhr * a * Math.exp(b * dhr)).toFixed(1));
}

/** Summated HR Zone TRIMP (weights 1..5 for Z1..Z5) from workout HR samples */
export function computeEdwardsTrimp(hrSamples, zones, durationMin = null) {
  if (!hrSamples?.length || !zones?.length) return null;
  const zoneMin = [0, 0, 0, 0, 0];
  const validSamples = hrSamples
    .map((s) => (typeof s === 'number' ? s : s?.bpm))
    .filter((b) => Number.isFinite(b));
  if (!validSamples.length) return null;
  const totalSpanMin = durationMin || validSamples.length;
  const perSample = totalSpanMin / validSamples.length;
  for (const bpm of validSamples) {
    for (let i = zones.length - 1; i >= 0; i--) {
      if (bpm >= zones[i].minBpm) {
        zoneMin[i] += perSample;
        break;
      }
    }
  }
  const trimp = zoneMin.reduce((sum, mins, i) => sum + mins * (i + 1), 0);
  return {
    trimp: Number(trimp.toFixed(1)),
    zoneMinutes: zoneMin.map((m) => Number(m.toFixed(1)))
  };
}

/** Session RPE load (duration × 0–10 perceived exertion) */
export function computeFosterSrpe(durationMin, rpe0to10) {
  if (!Number.isFinite(durationMin) || !Number.isFinite(rpe0to10)) return null;
  if (durationMin <= 0 || rpe0to10 < 0 || rpe0to10 > 10) return null;
  return Number((durationMin * rpe0to10).toFixed(1));
}

/** Resistance training mechanical volume load: Σ (sets × reps × weightKg) */
export function computeStrengthVolumeLoad(exercises) {
  if (!Array.isArray(exercises) || !exercises.length) return null;
  let totalKg = 0;
  let totalSets = 0;
  for (const ex of exercises) {
    const sets = Number(ex.sets);
    const reps = Number(ex.reps);
    const kg = Number(ex.weightKg);
    if (Number.isFinite(sets) && sets > 0 && Number.isFinite(reps) && reps > 0 && Number.isFinite(kg) && kg >= 0) {
      totalSets += sets;
      totalKg += sets * reps * kg;
    }
  }
  if (totalSets === 0) return null;
  return { totalSets, totalVolumeKg: Math.round(totalKg) };
}

/**
 * Logarithmic 0–21 display scale of daily cardiovascular load.
 * Formula: min(21, 5.2 * ln(1 + load / 7.5))
 */
export function trimpToDisplayStrain(load) {
  if (!Number.isFinite(load) || load < 0) return null;
  if (load === 0) return 0;
  return Number(Math.min(21, 5.2 * Math.log(1 + load / 7.5)).toFixed(1));
}

/** Coarse VO₂max estimate from HR ratio (15.3 × HRmax / HRrest); only used when direct VO₂max is absent */
export function estimateVo2MaxUth(hrMax, restingHr) {
  if (!Number.isFinite(hrMax) || !Number.isFinite(restingHr) || restingHr < 30 || restingHr > 120) return null;
  return Number((15.3 * (hrMax / restingHr)).toFixed(1));
}

/**
 * Analyze a single sleep session against adult sleep duration & quality thresholds.
 * Trims trailing post-wake awake blocks so waking up and lying in bed after sleep ends
 * does NOT falsely inflate WASO or awakening count.
 */
export function analyzeSleepSession(session, targetSleepHours = 7.5) {
  if (!session?.startTime || !session?.endTime) return null;
  const startMs = new Date(session.startTime).getTime();
  const endMs = new Date(session.endTime).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) return null;

  const tibMin = (endMs - startMs) / 60000;
  const rawStages = Array.isArray(session.stages) ? session.stages : [];
  const isAwakeType = (t) => t === 'awake' || t === 'awake_in_bed' || t === 'out_of_bed';

  let deepMin = 0;
  let remMin = 0;
  let lightMin = 0;
  let awakeMin = 0;
  let trailingAwakeMin = 0;
  let unknownSleepMin = 0;
  let awakenings = 0;
  let solMin = null;
  let sortedStages = [];

  if (rawStages.length > 0) {
    sortedStages = [...rawStages]
      .filter((st) => st?.startTime && st?.endTime)
      .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

    // Find last non-awake stage index so post-wake time isn't counted as nocturnal WASO
    let lastSleepIdx = -1;
    for (let i = sortedStages.length - 1; i >= 0; i--) {
      if (!isAwakeType(String(sortedStages[i].stage || '').toLowerCase())) {
        lastSleepIdx = i;
        break;
      }
    }

    let seenSleep = false;
    let prevStage = null;
    for (let i = 0; i < sortedStages.length; i++) {
      const st = sortedStages[i];
      const sMs = Math.max(startMs, new Date(st.startTime).getTime());
      const eMs = Math.min(endMs, new Date(st.endTime).getTime());
      const dur = (eMs - sMs) / 60000;
      if (!Number.isFinite(dur) || dur <= 0) continue;
      const type = String(st.stage || 'unknown').toLowerCase();
      if (type === 'deep') {
        deepMin += dur;
        seenSleep = true;
      } else if (type === 'rem') {
        remMin += dur;
        seenSleep = true;
      } else if (type === 'light') {
        lightMin += dur;
        seenSleep = true;
      } else if (type === 'sleeping') {
        unknownSleepMin += dur;
        seenSleep = true;
      } else if (isAwakeType(type)) {
        if (!seenSleep) {
          solMin = (solMin || 0) + dur;
        } else if (lastSleepIdx >= 0 && i > lastSleepIdx) {
          trailingAwakeMin += dur;
        } else {
          awakeMin += dur;
          if (prevStage && !isAwakeType(prevStage)) {
            awakenings += 1;
          }
        }
      } else {
        unknownSleepMin += dur;
        seenSleep = true;
      }
      prevStage = type;
    }
  } else {
    unknownSleepMin = tibMin;
  }

  const hasStageBreakdown = (deepMin + remMin + lightMin) > 0;
  const hasAwakeStageData = sortedStages.some((st) => {
    const type = String(st.stage || '').toLowerCase();
    return type === 'deep' || type === 'rem' || type === 'light' || isAwakeType(type);
  });

  const tstMin = hasStageBreakdown
    ? deepMin + remMin + lightMin + unknownSleepMin
    : Math.max(0, tibMin - (solMin || 0) - awakeMin - trailingAwakeMin);

  // Never fabricate 100% efficiency when stage/awake records are absent
  const efficiencyPct = hasAwakeStageData && tibMin > 0 ? Math.min(100, (tstMin / tibMin) * 100) : null;
  const deepPct = hasStageBreakdown && tstMin > 0 ? (deepMin / tstMin) * 100 : null;
  const remPct = hasStageBreakdown && tstMin > 0 ? (remMin / tstMin) * 100 : null;
  const lightPct = hasStageBreakdown && tstMin > 0 ? (lightMin / tstMin) * 100 : null;

  const startDate = new Date(startMs);
  const midDate = new Date(startMs + (endMs - startMs) / 2);
  let midHour = midDate.getHours() + midDate.getMinutes() / 60;
  if (midHour < 12) midHour += 24;

  // Transparent Sleep Quality Score (0–100)
  const targetMin = Math.max(360, Math.min(600, targetSleepHours * 60));
  const durScore = Math.max(0, Math.min(100, (tstMin / targetMin) * 100));
  const effScore = efficiencyPct != null ? Math.max(0, Math.min(100, ((efficiencyPct - 65) / 30) * 100)) : null;
  const wasoScore = hasAwakeStageData ? Math.max(0, Math.min(100, 100 - Math.max(0, awakeMin - 10) * 1.6)) : null;
  let stageScore = null;
  if (hasStageBreakdown && deepPct != null && remPct != null) {
    const dPart = Math.min(100, (deepPct / 16) * 100);
    const rPart = Math.min(100, (remPct / 21) * 100);
    stageScore = dPart * 0.5 + rPart * 0.5;
  }

  const parts = [
    { key: 'duration', value: durScore, weight: 0.45 },
    ...(effScore != null ? [{ key: 'efficiency', value: effScore, weight: 0.25 }] : []),
    ...(wasoScore != null ? [{ key: 'waso', value: wasoScore, weight: 0.15 }] : []),
    ...(stageScore != null ? [{ key: 'stages', value: stageScore, weight: 0.15 }] : [])
  ];
  const wSum = parts.reduce((a, p) => a + p.weight, 0);
  const score = wSum > 0 ? Math.round(parts.reduce((a, p) => a + p.value * (p.weight / wSum), 0)) : null;

  // Nocturnal HR nadir & average
  let hrNadirBpm = null;
  let hrNadirPct = null;
  let hrAvgSleep = null;
  const hrPts = Array.isArray(session.hrSamples)
    ? session.hrSamples.filter((h) => Number.isFinite(h?.bpm))
    : [];
  if (hrPts.length >= 4) {
    let minSample = null;
    let sum = 0;
    for (const h of hrPts) {
      sum += h.bpm;
      if (!minSample || h.bpm < minSample.bpm) minSample = h;
    }
    hrAvgSleep = Math.round(sum / hrPts.length);
    if (minSample) {
      hrNadirBpm = Math.round(minSample.bpm);
      const tMs = new Date(minSample.time).getTime();
      if (!Number.isNaN(tMs) && endMs > startMs) {
        hrNadirPct = Math.round(Math.max(0, Math.min(100, ((tMs - startMs) / (endMs - startMs)) * 100)));
      }
    }
  }

  return {
    startTime: session.startTime,
    endTime: session.endTime,
    bedtimeHour: startDate.getHours() + startDate.getMinutes() / 60,
    wakeHour: new Date(endMs).getHours() + new Date(endMs).getMinutes() / 60,
    midHour,
    tibMin: Math.round(tibMin),
    tstMin: Math.round(tstMin),
    deepMin: Math.round(deepMin),
    remMin: Math.round(remMin),
    lightMin: Math.round(lightMin),
    awakeMin: Math.round(awakeMin),
    trailingAwakeMin: Math.round(trailingAwakeMin),
    unknownSleepMin: Math.round(unknownSleepMin),
    hasStageBreakdown,
    hasAwakeStageData,
    efficiencyPct: efficiencyPct != null ? Number(efficiencyPct.toFixed(1)) : null,
    deepPct: deepPct != null ? Number(deepPct.toFixed(1)) : null,
    remPct: remPct != null ? Number(remPct.toFixed(1)) : null,
    lightPct: lightPct != null ? Number(lightPct.toFixed(1)) : null,
    solMin: solMin != null ? Math.round(solMin) : null,
    awakenings,
    hrNadirBpm,
    hrNadirPct,
    hrAvgSleep,
    stages: sortedStages,
    hrSamples: hrPts,
    score,
    scoreParts: parts.map((p) => ({ ...p, normalizedWeight: Number((p.weight / wSum).toFixed(3)) })),
    source: session.source || 'unknown',
    isWeekend: [0, 6].includes(new Date(endMs).getDay()),
    qualityFlags: {
      durationOk: tstMin >= 420,
      efficiencyOk: efficiencyPct != null ? efficiencyPct >= 85 : null,
      wasoOk: hasAwakeStageData ? awakeMin <= 20 : null,
      solOk: solMin != null ? solMin <= 30 : null,
      awakeningsOk: hasAwakeStageData ? awakenings <= 1 : null
    },
    // Backwards-compatible alias for unit tests
    get nsfFlags() { return this.qualityFlags; }
  };
}

/** Sleep Regularity Index (SRI, −100 to +100): probability of identical sleep/wake state 24h apart */
export function computeSleepRegularityIndex(sleepSessions) {
  if (!sleepSessions || sleepSessions.length < 3) return null;
  const EPOCH_MS = 5 * 60000;
  const DAY_EPOCHS = 288;

  const sorted = [...sleepSessions]
    .filter((s) => s.startTime && s.endTime)
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  if (sorted.length < 3) return null;

  const firstMs = new Date(sorted[0].startTime).getTime();
  const lastMs = new Date(sorted[sorted.length - 1].endTime).getTime();
  if (!Number.isFinite(firstMs) || !Number.isFinite(lastMs) || lastMs - firstMs < 2 * 86400000) return null;

  const spanEpochs = Math.min(90 * DAY_EPOCHS, Math.ceil((lastMs - firstMs) / EPOCH_MS));
  const epochs = new Uint8Array(spanEpochs);
  for (const s of sorted) {
    const sIdx = Math.max(0, Math.floor((new Date(s.startTime).getTime() - firstMs) / EPOCH_MS));
    const eIdx = Math.min(spanEpochs, Math.floor((new Date(s.endTime).getTime() - firstMs) / EPOCH_MS));
    for (let i = sIdx; i < eIdx; i++) epochs[i] = 1;
  }

  let matches = 0;
  let comparisons = 0;
  for (let i = 0; i + DAY_EPOCHS < spanEpochs; i++) {
    if (epochs[i] === epochs[i + DAY_EPOCHS]) matches++;
    comparisons++;
  }
  if (comparisons < DAY_EPOCHS) return null;
  return {
    sri: Number((-100 + 200 * (matches / comparisons)).toFixed(1)),
    pairsDays: Number((comparisons / DAY_EPOCHS).toFixed(1))
  };
}

/** Social Jetlag (|MSF − MSW|) and debt-corrected free-day midpoint (MSFsc) */
export function computeSocialJetlag(analyzedSleeps) {
  if (!analyzedSleeps?.length) return null;
  const work = analyzedSleeps.filter((s) => !s.isWeekend && Number.isFinite(s.midHour));
  const free = analyzedSleeps.filter((s) => s.isWeekend && Number.isFinite(s.midHour));
  if (work.length < 2 || free.length < 1) return null;

  const msw = mean(work.map((s) => s.midHour));
  const msf = mean(free.map((s) => s.midHour));
  const sdWork = mean(work.map((s) => s.tstMin / 60));
  const sdFree = mean(free.map((s) => s.tstMin / 60));
  const sdWeek = (sdWork * 5 + sdFree * 2) / 7;
  const msfSc = sdFree > sdWork ? msf - (sdFree - sdWeek) / 2 : msf;

  const fmtHour = (h) => {
    const norm = ((h % 24) + 24) % 24;
    const hh = Math.floor(norm);
    const mm = Math.round((norm - hh) * 60) % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  return {
    socialJetlagMin: Math.round(Math.abs(msf - msw) * 60),
    mswFormatted: fmtHour(msw),
    msfFormatted: fmtHour(msf),
    msfScFormatted: fmtHour(msfSc),
    workNights: work.length,
    freeNights: free.length
  };
}

/** Rolling calendar-window Sleep Debt (respects real date gaps, not array slice count) */
export function computeSleepDebt14d(dailySeries, targetSleepHours = 7.5, refDate = null) {
  if (!dailySeries?.length) return null;
  const anchor = refDate || dailySeries[dailySeries.length - 1].date;
  const recent = dailySeries.filter((d) => {
    if (d.sleepMin == null) return false;
    const diff = diffCalendarDays(d.date, anchor);
    return diff >= 0 && diff < 14;
  });
  if (!recent.length) return null;
  const targetMin = targetSleepHours * 60;
  let netDeficit = 0;
  let grossDeficit = 0;
  for (const d of recent) {
    const delta = targetMin - d.sleepMin;
    netDeficit += delta;
    if (delta > 0) grossDeficit += delta;
  }
  return {
    debtMinutes: Math.round(Math.max(0, netDeficit)),
    grossDeficitMinutes: Math.round(grossDeficit),
    netBalanceMinutes: Math.round(-netDeficit),
    nightsSampled: recent.length,
    targetMin
  };
}

/**
 * Evenly downsample an ordered array to at most `maxPoints` elements while preserving
 * start, end, and local peaks across the entire 24-hour span.
 */
function downsampleEvenly(items, maxPoints = 180) {
  if (items.length <= maxPoints) return items;
  const step = items.length / maxPoints;
  const out = [];
  for (let i = 0; i < maxPoints; i++) {
    const lo = Math.floor(i * step);
    const hi = Math.min(items.length, Math.max(lo + 1, Math.floor((i + 1) * step)));
    // Preserve extreme point vs bucket midpoint to keep workout peaks sharp
    const slice = items.slice(lo, hi);
    if (slice.length === 1) out.push(slice[0]);
    else {
      const avg = slice.reduce((a, p) => a + p.bpm, 0) / slice.length;
      let chosen = slice[0];
      let maxDiff = Math.abs(chosen.bpm - avg);
      for (const p of slice) {
        const diff = Math.abs(p.bpm - avg);
        if (diff > maxDiff) { maxDiff = diff; chosen = p; }
      }
      out.push(chosen);
    }
  }
  return out;
}

/**
 * Build unified daily physiological series combining all imported / synced streams.
 * Matches global `heartRateSamples` into sleep sessions and workouts whenever embedded
 * samples are absent (so CSV/JSON imports also unlock hypnogram HR nadir & Edwards zones!).
 */
export function buildDailySeries(dataset, profile) {
  if (!dataset) return [];
  const hrMaxInfo = computeHrMax(profile?.age, profile?.measuredHrMax);
  const targetSleep = profile?.targetSleepHours || 7.5;
  const map = new Map();

  const ensureDay = (date) => {
    if (!map.has(date)) {
      map.set(date, {
        date,
        restingHr: null,
        hrvRmssdMs: null,
        lnRmssd: null,
        spo2Pct: null,
        respiratoryRate: null,
        skinTempDeltaC: null,
        steps: null,
        activeKcal: null,
        totalKcal: null,
        distanceMeters: null,
        elevationMeters: null,
        floors: null,
        hydrationMl: null,
        systolicMmHg: null,
        diastolicMmHg: null,
        vo2Max: null,
        weightKg: null,
        bodyFatPct: null,
        sleep: null,
        naps: [],
        napMin: 0,
        sleepMin: null,
        sleepEfficiencyPct: null,
        sleepScore: null,
        deepPct: null,
        remPct: null,
        workoutTrimp: 0,
        neatLoad: 0,
        trimp: 0, // backwards compat alias for workoutTrimp
        edwardsTrimp: null,
        srpeLoad: null,
        strengthVolumeKg: 0,
        workoutMinutes: 0,
        workoutCount: 0,
        azm: 0,
        dayStrain: null,
        hasLoadData: false,
        lastMealHoursBeforeBed: null,
        meals: [],
        cycleStart: false,
        cycleSymptoms: [],
        origins: new Set(),
        journalTags: [],
        rpe: null,
        morningFeeling: null,
        note: ''
      });
    }
    return map.get(date);
  };

  for (const row of dataset.dailyMetrics || []) {
    if (!row?.date) continue;
    const d = ensureDay(row.date);
    for (const field of [
      'restingHr', 'hrvRmssdMs', 'spo2Pct', 'respiratoryRate', 'skinTempDeltaC',
      'steps', 'activeKcal', 'totalKcal', 'distanceMeters', 'elevationMeters',
      'floors', 'hydrationMl', 'systolicMmHg', 'diastolicMmHg',
      'vo2Max', 'weightKg', 'bodyFatPct'
    ]) {
      if (row[field] != null && Number.isFinite(Number(row[field]))) {
        d[field] = Number(row[field]);
      }
    }
    for (const o of row.origins || (row.source ? [row.source] : [])) if (o) d.origins.add(o);
  }

  // Sort global HR samples once for fast window matching into sleeps & workouts
  const globalHr = (dataset.heartRateSamples || [])
    .map((h) => ({ time: h.time, ms: new Date(h.time).getTime(), bpm: Number(h.bpm) }))
    .filter((h) => Number.isFinite(h.ms) && Number.isFinite(h.bpm) && h.bpm >= 30 && h.bpm <= 230)
    .sort((a, b) => a.ms - b.ms);

  const sliceHrWindow = (sMs, eMs) => {
    if (!globalHr.length || !Number.isFinite(sMs) || !Number.isFinite(eMs)) return [];
    // Binary search start
    let lo = 0; let hi = globalHr.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (globalHr[mid].ms < sMs) lo = mid + 1;
      else hi = mid;
    }
    const out = [];
    for (let i = lo; i < globalHr.length && globalHr[i].ms <= eMs; i++) out.push(globalHr[i]);
    return out;
  };

  // HRV samples by local day (prefer overnight 00:00–10:00 readings)
  const hrvByDay = new Map();
  for (const s of dataset.hrvSamples || []) {
    const dt = new Date(s.time);
    if (Number.isNaN(dt.getTime()) || !Number.isFinite(s.rmssdMs) || s.rmssdMs <= 5 || s.rmssdMs > 300) continue;
    const key = localDateKey(dt);
    if (!key) continue;
    if (!hrvByDay.has(key)) hrvByDay.set(key, []);
    hrvByDay.get(key).push({ rmssdMs: s.rmssdMs, hour: dt.getHours(), source: s.source });
  }
  for (const [date, list] of hrvByDay.entries()) {
    const d = ensureDay(date);
    if (d.hrvRmssdMs == null) {
      const overnight = list.filter((x) => x.hour >= 0 && x.hour < 10);
      const chosen = overnight.length ? overnight : list;
      d.hrvRmssdMs = Number(mean(chosen.map((x) => x.rmssdMs)).toFixed(1));
    }
    for (const x of list) if (x.source) d.origins.add(x.source);
  }

  // Skin temp deltas by local day
  const tempByDay = new Map();
  for (const s of dataset.skinTempDeltas || []) {
    if (!Number.isFinite(s.deltaC)) continue;
    const key = localDateKey(s.time);
    if (!key) continue;
    if (!tempByDay.has(key)) tempByDay.set(key, []);
    tempByDay.get(key).push({ deltaC: s.deltaC, source: s.source });
  }
  for (const [date, list] of tempByDay.entries()) {
    const d = ensureDay(date);
    if (d.skinTempDeltaC == null) {
      d.skinTempDeltaC = Number(median(list.map((x) => x.deltaC)).toFixed(2));
    }
    for (const x of list) if (x.source) d.origins.add(x.source);
  }

  // Sleep sessions: attach matched global HR when session lacks embedded hrSamples
  const sleepCandidatesByDate = new Map();
  for (const raw of dataset.sleepSessions || []) {
    const sMs = new Date(raw.startTime).getTime();
    const eMs = new Date(raw.endTime).getTime();
    if (Number.isNaN(sMs) || Number.isNaN(eMs) || eMs <= sMs) continue;
    const enriched = (!raw.hrSamples?.length && globalHr.length)
      ? { ...raw, hrSamples: downsampleEvenly(sliceHrWindow(sMs, eMs), 48).map((p) => ({ time: p.time, bpm: p.bpm })) }
      : raw;
    const analyzed = analyzeSleepSession(enriched, targetSleep);
    if (!analyzed) continue;
    const wakeKey = localDateKey(new Date(eMs));
    if (!wakeKey) continue;
    if (!sleepCandidatesByDate.has(wakeKey)) sleepCandidatesByDate.set(wakeKey, []);
    sleepCandidatesByDate.get(wakeKey).push({ analyzed, startHour: new Date(sMs).getHours() });
  }

  for (const [date, items] of sleepCandidatesByDate.entries()) {
    const d = ensureDay(date);
    const daytime = items.filter((it) => it.analyzed.tstMin < 180 && it.startHour >= 9 && it.startHour < 20);
    const nocturnal = items.filter((it) => !daytime.includes(it)).sort((a, b) => b.analyzed.tstMin - a.analyzed.tstMin);
    if (nocturnal.length) {
      d.sleep = nocturnal[0].analyzed;
      // Preserve secondary split-sleep chunks as naps so total 24h sleep isn't silently dropped
      const extra = nocturnal.slice(1).map((x) => x.analyzed);
      d.naps = [...daytime.map((x) => x.analyzed), ...extra];
      d.napMin = d.naps.reduce((a, n) => a + n.tstMin, 0);
      d.sleepMin = d.sleep.tstMin;
      d.sleepEfficiencyPct = d.sleep.efficiencyPct;
      d.sleepScore = d.sleep.score;
      d.deepPct = d.sleep.deepPct;
      d.remPct = d.sleep.remPct;
      if (d.sleep.source) d.origins.add(d.sleep.source);
    } else if (daytime.length) {
      d.naps = daytime.map((x) => x.analyzed);
      d.napMin = d.naps.reduce((a, n) => a + n.tstMin, 0);
      if (daytime[0].analyzed.source) d.origins.add(daytime[0].analyzed.source);
    }
  }

  // Journal entries
  for (const j of dataset.journal || []) {
    if (!j?.date) continue;
    const d = ensureDay(j.date);
    d.journalTags = Array.isArray(j.tags) ? j.tags : [];
    d.rpe = j.rpe != null ? Number(j.rpe) : null;
    d.morningFeeling = j.morningFeeling != null ? Number(j.morningFeeling) : null;
    if (d.hydrationMl == null && j.hydrationMl != null) d.hydrationMl = Number(j.hydrationMl);
    d.note = j.note || '';
    d.cycleStart = Boolean(j.cycleStart);
    d.cycleSymptoms = Array.isArray(j.cycleSymptoms) ? j.cycleSymptoms : [];
  }

  // Meals → attach to day & compute last meal → bedtime gap if next morning sleep exists
  for (const meal of dataset.meals || []) {
    if (!meal?.date) continue;
    const d = ensureDay(meal.date);
    d.meals.push(meal);
  }

  // Reference fallback RHR (never invent 60 if real measurements exist)
  const observedRhrMedian = median(Array.from(map.values()).map((x) => x.restingHr).filter(Number.isFinite));

  // Workouts → Banister TRIMP, Edwards Zone TRIMP (when HR samples exist), Foster sRPE, Strength Volume Load
  for (const w of dataset.workouts || []) {
    if (!w?.startTime) continue;
    const date = localDateKey(w.startTime);
    if (!date) continue;
    const d = ensureDay(date);
    const sMs = new Date(w.startTime).getTime();
    const eMs = w.endTime ? new Date(w.endTime).getTime() : NaN;
    const durMin = w.durationMin || (!Number.isNaN(eMs) && !Number.isNaN(sMs) ? (eMs - sMs) / 60000 : 0);
    if (durMin <= 0) continue;

    const rhr = d.restingHr ?? observedRhrMedian ?? null;
    const wkHrPts = (!Number.isNaN(sMs) && !Number.isNaN(eMs) && globalHr.length) ? sliceHrWindow(sMs, eMs) : [];
    const avgHr = w.avgHr ?? (wkHrPts.length ? Math.round(mean(wkHrPts.map((p) => p.bpm))) : null);

    let trimp = null;
    if (avgHr != null && rhr != null) {
      trimp = computeBanisterTrimp({ durationMin: durMin, avgHr, restingHr: rhr, hrMax: hrMaxInfo.value, sex: profile?.sex });
    }
    if (trimp != null) {
      d.workoutTrimp += trimp;
    } else if (w.rpe != null) {
      // Proxy from session RPE scaled gently when HR is absent
      d.workoutTrimp += Number((durMin * (Number(w.rpe) / 7) * 0.85).toFixed(1));
    } else {
      d.workoutTrimp += Number((durMin * 0.65).toFixed(1));
    }

    if (wkHrPts.length >= 3 && rhr != null) {
      const zones = computeKarvonenZones(hrMaxInfo.value, rhr);
      const ed = computeEdwardsTrimp(wkHrPts, zones, durMin);
      if (ed) d.edwardsTrimp = Number(((d.edwardsTrimp || 0) + ed.trimp).toFixed(1));
    }

    d.workoutMinutes += durMin;
    d.workoutCount += 1;

    if (avgHr != null && rhr != null && hrMaxInfo.value > rhr + 20) {
      const hrrPct = (avgHr - rhr) / (hrMaxInfo.value - rhr);
      const mult = hrrPct >= 0.70 ? 2 : hrrPct >= 0.50 ? 1 : 0.5;
      d.azm += Math.round(durMin * mult);
    } else if (/hiit|run|swim|row|cycl/i.test(w.type || '')) {
      d.azm += Math.round(durMin * 1.5);
    } else {
      d.azm += Math.round(durMin * 1.0);
    }

    if (w.rpe != null) {
      d.srpeLoad = (d.srpeLoad || 0) + (computeFosterSrpe(durMin, Number(w.rpe)) || 0);
    }
    const vol = computeStrengthVolumeLoad(w.exercises);
    if (vol) d.strengthVolumeKg += vol.totalVolumeKg;
    if (w.source) d.origins.add(w.source);
  }

  const days = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Compute last-meal-to-bedtime gap (hours) using next calendar day's main sleep startTime
  for (let i = 0; i < days.length - 1; i++) {
    const d = days[i];
    const next = days[i + 1];
    if (d.meals.length && next.sleep?.startTime && diffCalendarDays(d.date, next.date) === 1) {
      const sortedMeals = [...d.meals].sort((a, b) => a.time.localeCompare(b.time));
      const last = sortedMeals[sortedMeals.length - 1];
      const mealDt = new Date(`${d.date}T${last.time}:00`);
      const bedDt = new Date(next.sleep.startTime);
      const gapHours = (bedDt.getTime() - mealDt.getTime()) / 3600000;
      if (Number.isFinite(gapHours) && gapHours >= -1 && gapHours <= 14) {
        d.lastMealHoursBeforeBed = Number(gapHours.toFixed(1));
      }
    }
  }

  // Calendar-aware rolling baselines, z-scores, Recovery Index, EWMA load & ACWR
  let ewmaAcute = 0;
  let ewmaChronic = 0;
  let prevDate = null;

  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    d.origins = Array.from(d.origins);
    d.trimp = Number(d.workoutTrimp.toFixed(1));
    d.workoutTrimp = d.trimp;
    d.lnRmssd = d.hrvRmssdMs != null && d.hrvRmssdMs > 0 ? Number(Math.log(d.hrvRmssdMs).toFixed(3)) : null;

    // Separate NEAT step load from HR-based Workout TRIMP for full transparency
    d.neatLoad = d.steps != null ? Number(Math.min(28, d.steps / 550).toFixed(1)) : 0;
    const totalLoad = d.workoutTrimp + d.neatLoad;
    d.totalTrimp = Number(totalLoad.toFixed(1));
    d.hasLoadData = d.workoutCount > 0 || d.steps != null;
    d.dayStrain = d.hasLoadData ? trimpToDisplayStrain(totalLoad) : null;

    // 7-calendar-day rolling lnRMSSD & CV%
    const hrv7 = days.filter((x) => {
      const diff = diffCalendarDays(x.date, d.date);
      return diff >= 0 && diff < 7 && Number.isFinite(x.lnRmssd);
    }).map((x) => x.lnRmssd);
    d.lnRmssd7dMean = hrv7.length >= 3 ? Number(mean(hrv7).toFixed(3)) : null;
    const sd7 = hrv7.length >= 3 ? stdDev(hrv7) : null;
    d.lnRmssd7dCvPct = sd7 != null && d.lnRmssd7dMean ? Number(((sd7 / d.lnRmssd7dMean) * 100).toFixed(2)) : null;

    // Strictly prior rolling baselines (28–30 calendar days, zero self-leakage)
    const prior28 = days.slice(0, i).filter((x) => diffCalendarDays(x.date, d.date) <= 28);
    const prior30 = days.slice(0, i).filter((x) => diffCalendarDays(x.date, d.date) <= 30);

    const baseHrv = prior28.map((x) => x.lnRmssd).filter(Number.isFinite);
    const baseRhr = prior28.map((x) => x.restingHr).filter(Number.isFinite);
    const baseResp = prior28.map((x) => x.respiratoryRate).filter(Number.isFinite);
    const baseSpo2 = prior28.map((x) => x.spo2Pct).filter(Number.isFinite);
    const baseTemp = prior30.map((x) => x.skinTempDeltaC).filter(Number.isFinite);

    const hrvMean = baseHrv.length >= 5 ? mean(baseHrv) : null;
    const hrvSd = baseHrv.length >= 5 ? Math.max(0.05, stdDev(baseHrv) || 0.05) : null;
    const rhrMean = baseRhr.length >= 5 ? mean(baseRhr) : null;
    const rhrSd = baseRhr.length >= 5 ? Math.max(1.5, stdDev(baseRhr) || 1.5) : null;
    const respMean = baseResp.length >= 5 ? mean(baseResp) : null;
    const respSd = baseResp.length >= 5 ? Math.max(0.4, stdDev(baseResp) || 0.4) : null;
    const spo2Mean = baseSpo2.length >= 5 ? mean(baseSpo2) : null;
    const tempMed = baseTemp.length >= 5 ? median(baseTemp) : null;

    d.baselines = {
      hrvMs: hrvMean != null ? Number(Math.exp(hrvMean).toFixed(1)) : null,
      hrvSd: hrvSd != null ? Number(hrvSd.toFixed(3)) : null,
      rhr: rhrMean != null ? Number(rhrMean.toFixed(1)) : null,
      rhrSd: rhrSd != null ? Number(rhrSd.toFixed(1)) : null,
      resp: respMean != null ? Number(respMean.toFixed(1)) : null,
      spo2: spo2Mean != null ? Number(spo2Mean.toFixed(1)) : null,
      tempMed: tempMed != null ? Number(tempMed.toFixed(2)) : null
    };

    d.swcLow = hrvMean != null && hrvSd != null ? Number((hrvMean - 0.5 * hrvSd).toFixed(3)) : null;
    d.swcHigh = hrvMean != null && hrvSd != null ? Number((hrvMean + 0.5 * hrvSd).toFixed(3)) : null;

    d.zHrv = d.lnRmssd != null && hrvMean != null && hrvSd != null ? Number(((d.lnRmssd - hrvMean) / hrvSd).toFixed(2)) : null;
    d.zRhr = d.restingHr != null && rhrMean != null && rhrSd != null ? Number(((d.restingHr - rhrMean) / rhrSd).toFixed(2)) : null;
    d.zResp = d.respiratoryRate != null && respMean != null && respSd != null ? Number(((d.respiratoryRate - respMean) / respSd).toFixed(2)) : null;
    d.tempDevC = d.skinTempDeltaC != null
      ? (tempMed != null ? Number((d.skinTempDeltaC - tempMed).toFixed(2)) : Number(d.skinTempDeltaC.toFixed(2)))
      : null;

    // Transparent Recovery Score (0–100); requires ≥2 physiological domains
    const components = [];
    if (d.zHrv != null) {
      components.push({
        key: 'hrv',
        labelTr: 'Kalp Hızı Değişkenliği (HRV)',
        labelEn: 'Heart Rate Variability (HRV)',
        raw: `${d.hrvRmssdMs} ms`,
        baseline: `${Math.exp(hrvMean).toFixed(1)} ms (n=${baseHrv.length})`,
        z: d.zHrv,
        score: Math.round(normalCdf(d.zHrv) * 100),
        baseWeight: 0.40
      });
    }
    if (d.zRhr != null) {
      components.push({
        key: 'rhr',
        labelTr: 'Dinlenme Nabzı (RHR)',
        labelEn: 'Resting Heart Rate (RHR)',
        raw: `${d.restingHr} bpm`,
        baseline: `${rhrMean.toFixed(1)} bpm (n=${baseRhr.length})`,
        z: -d.zRhr,
        score: Math.round(normalCdf(-d.zRhr) * 100),
        baseWeight: 0.25
      });
    }
    if (d.sleepScore != null) {
      components.push({
        key: 'sleep',
        labelTr: 'Uyku Kalitesi',
        labelEn: 'Sleep Quality',
        raw: `${d.sleepScore}/100`,
        baseline: `Hedef ${targetSleep} sa`,
        baselineEn: `Target ${targetSleep} h`,
        z: null,
        score: d.sleepScore,
        baseWeight: 0.25
      });
    }
    if (d.tempDevC != null || d.zResp != null) {
      let penaltyScore = 88;
      if (d.tempDevC != null && d.tempDevC > 0.3) penaltyScore -= Math.min(55, (d.tempDevC - 0.3) * 55);
      if (d.zResp != null && d.zResp > 0.7) penaltyScore -= Math.min(40, (d.zResp - 0.7) * 28);
      components.push({
        key: 'thermoResp',
        labelTr: 'Cilt Sıcaklığı & Solunum',
        labelEn: 'Skin Temp & Breathing',
        raw: `${d.tempDevC != null ? `${d.tempDevC >= 0 ? '+' : ''}${d.tempDevC}°C` : '—'} · ${d.respiratoryRate != null ? `${d.respiratoryRate} rpm` : '—'}`,
        baseline: 'Kişisel bazal',
        baselineEn: 'Personal baseline',
        z: d.zResp != null ? -d.zResp : null,
        score: Math.max(0, Math.round(penaltyScore)),
        baseWeight: 0.10
      });
    }

    if (components.length >= 2) {
      const wSum = components.reduce((a, c) => a + c.baseWeight, 0);
      const weighted = components.map((c) => ({ ...c, weight: Number((c.baseWeight / wSum).toFixed(3)) }));
      d.recoveryScore = Math.max(1, Math.min(99, Math.round(weighted.reduce((a, c) => a + c.score * c.weight, 0))));
      d.recoveryComponents = weighted;
      d.recoveryZone = d.recoveryScore >= 67 ? 'green' : d.recoveryScore >= 34 ? 'yellow' : 'red';
    } else {
      d.recoveryScore = null;
      d.recoveryComponents = components;
      d.recoveryZone = 'insufficient';
    }

    // Multi-signal physiological deviation notice (NOT medical diagnosis)
    const flags = [];
    if (d.zRhr != null && d.zRhr >= 1.0) flags.push({ key: 'rhr', tr: `Nabız +${d.zRhr} SD`, en: `RHR +${d.zRhr} SD` });
    if (d.zHrv != null && d.zHrv <= -1.0) flags.push({ key: 'hrv', tr: `HRV ${d.zHrv} SD`, en: `HRV ${d.zHrv} SD` });
    if (d.tempDevC != null && d.tempDevC >= 0.5) flags.push({ key: 'temp', tr: `Sıcaklık +${d.tempDevC}°C`, en: `Temp +${d.tempDevC}°C` });
    if (d.zResp != null && d.zResp >= 1.0) flags.push({ key: 'resp', tr: `Solunum +${d.zResp} SD`, en: `Resp +${d.zResp} SD` });
    d.anomalyFlags = flags;
    d.strainAlert = flags.length >= 2;

    // Calendar-gap-aware EWMA Acute (7d) & Chronic (28d) Load decay
    const loadVal = d.hasLoadData ? totalLoad : 0;
    const decayA = 1 - 2 / 8;
    const decayC = 1 - 2 / 29;
    if (prevDate === null) {
      ewmaAcute = loadVal;
      ewmaChronic = loadVal;
    } else {
      const gapDays = Math.max(1, diffCalendarDays(prevDate, d.date));
      for (let g = 1; g < gapDays; g++) {
        ewmaAcute *= decayA;
        ewmaChronic *= decayC;
      }
      ewmaAcute = loadVal * (2 / 8) + ewmaAcute * decayA;
      ewmaChronic = loadVal * (2 / 29) + ewmaChronic * decayC;
    }
    prevDate = d.date;

    const spanDaysFromStart = diffCalendarDays(days[0].date, d.date);
    d.ewmaAcute = Number(ewmaAcute.toFixed(1));
    d.ewmaChronic = Number(ewmaChronic.toFixed(1));
    d.acwr = spanDaysFromStart >= 13 && ewmaChronic > 5 ? Number((ewmaAcute / ewmaChronic).toFixed(2)) : null;

    // Calendar-window 7d vs prior 7d absolute load change %
    if (spanDaysFromStart >= 13) {
      const wNow = days.filter((x) => { const df = diffCalendarDays(x.date, d.date); return df >= 0 && df < 7; }).reduce((a, x) => a + (x.totalTrimp || 0), 0);
      const wPrev = days.filter((x) => { const df = diffCalendarDays(x.date, d.date); return df >= 7 && df < 14; }).reduce((a, x) => a + (x.totalTrimp || 0), 0);
      d.weeklyLoadChangePct = wPrev > 5 ? Math.round(((wNow - wPrev) / wPrev) * 100) : null;
    } else {
      d.weeklyLoadChangePct = null;
    }
  }

  return days;
}

/** Basal Metabolic Rate (kcal/day) */
export function computeBmrMifflin({ weightKg, heightCm, age, sex = 'male' }) {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || !Number.isFinite(age)) return null;
  if (weightKg < 30 || weightKg > 250 || heightCm < 120 || heightCm > 230) return null;
  const s = sex === 'female' ? -161 : 5;
  return Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + s);
}

/** Age- & sex-stratified cardiorespiratory fitness tier from VO₂max */
export function computeVo2FitnessTier(vo2Max, age = 30, sex = 'male') {
  if (!Number.isFinite(vo2Max)) return null;
  const maleBins = [
    { maxAge: 29, poor: 36, fair: 42, good: 47, exc: 54 },
    { maxAge: 39, poor: 34, fair: 39, good: 44, exc: 50 },
    { maxAge: 49, poor: 31, fair: 36, good: 41, exc: 47 },
    { maxAge: 59, poor: 28, fair: 33, good: 37, exc: 43 },
    { maxAge: 120, poor: 25, fair: 29, good: 34, exc: 39 }
  ];
  const femaleBins = [
    { maxAge: 29, poor: 29, fair: 34, good: 39, exc: 45 },
    { maxAge: 39, poor: 27, fair: 32, good: 36, exc: 42 },
    { maxAge: 49, poor: 25, fair: 29, good: 33, exc: 39 },
    { maxAge: 59, poor: 22, fair: 26, good: 30, exc: 35 },
    { maxAge: 120, poor: 20, fair: 23, good: 27, exc: 32 }
  ];
  const bin = (sex === 'female' ? femaleBins : maleBins).find((b) => age <= b.maxAge) || maleBins[1];
  if (vo2Max >= bin.exc) return { tierTr: 'Üstün', tierEn: 'Superior', color: '#10b981', pctLabel: 'Üst %20' };
  if (vo2Max >= bin.good) return { tierTr: 'İyi', tierEn: 'Good', color: '#14b8a6', pctLabel: '%65–84' };
  if (vo2Max >= bin.fair) return { tierTr: 'Orta', tierEn: 'Fair', color: '#f59e0b', pctLabel: '%40–64' };
  if (vo2Max >= bin.poor) return { tierTr: 'Orta Altı', tierEn: 'Below Average', color: '#f97316', pctLabel: '%20–39' };
  return { tierTr: 'Düşük', tierEn: 'Low', color: '#f43f5e', pctLabel: '<%20' };
}

/** Blood pressure reference category (non-diagnostic awareness bands) */
export function classifyBloodPressure(sys, dia) {
  if (!Number.isFinite(sys) || !Number.isFinite(dia)) return null;
  if (sys < 120 && dia < 80) return { labelTr: 'Normal', labelEn: 'Normal', color: '#10b981' };
  if (sys < 130 && dia < 80) return { labelTr: 'Yüksek-Normal', labelEn: 'Elevated', color: '#f59e0b' };
  if (sys < 140 || dia < 90) return { labelTr: 'Yüksek (Takip)', labelEn: 'High Stage 1', color: '#f97316' };
  return { labelTr: 'Belirgin Yüksek', labelEn: 'High Stage 2', color: '#f43f5e' };
}

/** Dynamic Sleep Planner: base + strain add-on + capped debt payback − nap credit + 15m onset */
export function computeSleepPlanner({ day, sleepDebt, targetSleepHours = 7.5, targetWakeTime = '07:00' }) {
  const baseMin = Math.max(420, Math.min(540, targetSleepHours * 60));
  const strainAdd = day?.totalTrimp ? Math.min(45, Math.round(day.totalTrimp * 0.22)) : 0;
  const debtAdd = sleepDebt?.debtMinutes ? Math.min(60, Math.round(sleepDebt.debtMinutes * 0.18)) : 0;
  const napCredit = day?.napMin ? Math.min(60, Math.round(day.napMin * 0.75)) : 0;
  const peakMin = Math.max(420, Math.min(600, baseMin + strainAdd + debtAdd - napCredit));
  const performMin = Math.max(420, Math.round(peakMin - 30));
  const minNeedMin = Math.max(390, Math.round(peakMin - 65));

  const [wh, wm] = String(targetWakeTime || '07:00').split(':').map(Number);
  const wakeMinOfDay = ((Number.isFinite(wh) ? wh : 7) * 60) + (Number.isFinite(wm) ? wm : 0);
  const fmtClock = (totalMin) => {
    const norm = ((totalMin % 1440) + 1440) % 1440;
    return `${String(Math.floor(norm / 60)).padStart(2, '0')}:${String(Math.round(norm % 60)).padStart(2, '0')}`;
  };

  return {
    baseMin: Math.round(baseMin),
    strainAdd,
    debtAdd,
    napCredit,
    peakMin: Math.round(peakMin),
    performMin,
    minNeedMin,
    peakBedtime: fmtClock(wakeMinOfDay - peakMin - 15),
    performBedtime: fmtClock(wakeMinOfDay - performMin - 15),
    minBedtime: fmtClock(wakeMinOfDay - minNeedMin - 15),
    targetWakeTime: fmtClock(wakeMinOfDay)
  };
}

/** Optimal Daily Strain Target scaled to Recovery Zone (respects Rest Mode) */
export function computeOptimalStrainTarget(recoveryZone, restMode = false) {
  if (restMode) {
    return { low: 0, high: 6.5, labelTr: 'Dinlenme Modu — Hafif hareket', labelEn: 'Rest Mode — Gentle movement', color: '#38bdf8' };
  }
  if (recoveryZone === 'green') {
    return { low: 13.0, high: 17.5, labelTr: 'Yüksek hazırlık — Zorlayıcı seans uygun', labelEn: 'High readiness — Push day', color: '#10b981' };
  }
  if (recoveryZone === 'yellow') {
    return { low: 9.0, high: 13.5, labelTr: 'Dengeli — Orta tempo & koruma', labelEn: 'Balanced — Moderate load', color: '#f59e0b' };
  }
  if (recoveryZone === 'red') {
    return { low: 4.0, high: 8.5, labelTr: 'Düşük hazırlık — Aktif toparlanma', labelEn: 'Low readiness — Active recovery', color: '#f43f5e' };
  }
  return { low: 8.0, high: 12.5, labelTr: 'Bazal veri bekleniyor', labelEn: 'Awaiting baseline', color: '#94a3b8' };
}

/** Chronotype & Circadian Schedule from debt-corrected free-day mid-sleep */
export function computeChronotype(jetlag) {
  if (!jetlag?.msfScFormatted) return null;
  const [h, m] = jetlag.msfScFormatted.split(':').map(Number);
  let dec = h + m / 60;
  if (dec < 12) dec += 24;
  const fmt = (val) => {
    const norm = ((val % 24) + 24) % 24;
    return `${String(Math.floor(norm)).padStart(2, '0')}:${String(Math.round((norm - Math.floor(norm)) * 60) % 60).padStart(2, '0')}`;
  };
  let typeTr = 'Ara Tip';
  let typeEn = 'Intermediate';
  if (dec <= 26.75) { typeTr = 'Sabahçı Tip'; typeEn = 'Early Type'; }
  else if (dec >= 28.75) { typeTr = 'Akşamcı Tip'; typeEn = 'Late Type'; }

  const wake = dec + 3.75;
  const bed = dec - 3.75;
  return {
    typeTr,
    typeEn,
    msfSc: jetlag.msfScFormatted,
    morningLight: `${fmt(wake + 0.25)}–${fmt(wake + 1.0)}`,
    peakFocus: `${fmt(wake + 2.5)}–${fmt(wake + 6.0)}`,
    caffeineCutoff: fmt(bed - 8.5),
    windDown: fmt(bed - 1.0),
    idealSleepWindow: `${fmt(bed)}–${fmt(wake)}`
  };
}

/** Rolling 7-calendar-day Active Zone Minutes vs weekly goal */
export function computeActiveZoneMinutes(dailySeries, refDate = null, goal = 150) {
  if (!dailySeries?.length) return { weeklyAzm: 0, goal, pct: 0, days: 0 };
  const anchor = refDate || dailySeries[dailySeries.length - 1].date;
  const slice = dailySeries.filter((d) => {
    const diff = diffCalendarDays(d.date, anchor);
    return diff >= 0 && diff < 7;
  });
  const weeklyAzm = slice.reduce((a, d) => a + (d.azm || 0), 0);
  return {
    weeklyAzm: Math.round(weeklyAzm),
    goal,
    pct: Math.min(100, Math.round((weeklyAzm / goal) * 100)),
    days: slice.length
  };
}

/** Calendar-window Period Comparison (7d vs prev 7d, 30d vs prev 30d) */
export function computePeriodComparison(dailySeries, windowDays = 7, refIdx = null) {
  if (!dailySeries?.length) return [];
  const anchor = (refIdx != null && dailySeries[refIdx]) ? dailySeries[refIdx].date : dailySeries[dailySeries.length - 1].date;
  const cur = dailySeries.filter((d) => {
    const diff = diffCalendarDays(d.date, anchor);
    return diff >= 0 && diff < windowDays;
  });
  const prev = dailySeries.filter((d) => {
    const diff = diffCalendarDays(d.date, anchor);
    return diff >= windowDays && diff < windowDays * 2;
  });
  const metrics = [
    { key: 'recoveryScore', labelTr: 'Toparlanma', labelEn: 'Recovery', unit: '%', higherBetter: true, dec: 0 },
    { key: 'sleepMin', labelTr: 'Uyku Süresi', labelEn: 'Sleep', unit: 'sa', higherBetter: true, scale: 1 / 60, dec: 1 },
    { key: 'sleepEfficiencyPct', labelTr: 'Verimlilik', labelEn: 'Efficiency', unit: '%', higherBetter: true, dec: 1 },
    { key: 'hrvRmssdMs', labelTr: 'HRV', labelEn: 'HRV', unit: 'ms', higherBetter: true, dec: 1 },
    { key: 'restingHr', labelTr: 'Dinlenme Nabzı', labelEn: 'Resting HR', unit: 'bpm', higherBetter: false, dec: 1 },
    { key: 'steps', labelTr: 'Adım', labelEn: 'Steps', unit: '', higherBetter: true, dec: 0 },
    { key: 'totalTrimp', labelTr: 'Yük (TRIMP)', labelEn: 'Load', unit: '', higherBetter: null, dec: 0 },
    { key: 'spo2Pct', labelTr: 'SpO₂', labelEn: 'SpO₂', unit: '%', higherBetter: true, dec: 1 }
  ];
  return metrics.map((m) => {
    const scale = m.scale || 1;
    const cVal = mean(cur.map((d) => (d[m.key] != null ? d[m.key] * scale : null)));
    const pVal = prev.length >= 2 ? mean(prev.map((d) => (d[m.key] != null ? d[m.key] * scale : null))) : null;
    const delta = cVal != null && pVal != null ? Number((cVal - pVal).toFixed(m.dec)) : null;
    return {
      ...m,
      current: cVal != null ? Number(cVal.toFixed(m.dec)) : null,
      previous: pVal != null ? Number(pVal.toFixed(m.dec)) : null,
      delta
    };
  });
}

/** Streaks (strictly consecutive calendar days) & Personal Records */
export function computeStreaksAndRecords(dailySeries, profile) {
  const stepsGoal = profile?.stepsGoal || 8500;
  const calcStreak = (pred) => {
    let count = 0;
    let prevDate = null;
    for (let i = dailySeries.length - 1; i >= 0; i--) {
      const d = dailySeries[i];
      if (prevDate && diffCalendarDays(d.date, prevDate) !== 1) break;
      if (pred(d)) { count++; prevDate = d.date; }
      else break;
    }
    return count;
  };
  const hrvVals = dailySeries.filter((d) => d.hrvRmssdMs != null);
  const rhrVals = dailySeries.filter((d) => d.restingHr != null);
  const sleepVals = dailySeries.filter((d) => d.sleepMin != null);
  const trimpVals = dailySeries.filter((d) => d.totalTrimp > 0);
  const bestHrv = hrvVals.length ? hrvVals.reduce((a, b) => (b.hrvRmssdMs > a.hrvRmssdMs ? b : a)) : null;
  const lowRhr = rhrVals.length ? rhrVals.reduce((a, b) => (b.restingHr < a.restingHr ? b : a)) : null;
  const bestSleep = sleepVals.length ? sleepVals.reduce((a, b) => (b.sleepMin > a.sleepMin ? b : a)) : null;
  const maxTrimp = trimpVals.length ? trimpVals.reduce((a, b) => (b.totalTrimp > a.totalTrimp ? b : a)) : null;
  return {
    streaks: {
      sleepStreak: calcStreak((d) => d.sleepMin >= 420),
      stepsStreak: calcStreak((d) => d.steps >= stepsGoal),
      journalStreak: calcStreak((d) => d.journalTags?.length > 0)
    },
    records: {
      bestHrv: bestHrv ? { value: bestHrv.hrvRmssdMs, date: bestHrv.date } : null,
      lowRhr: lowRhr ? { value: lowRhr.restingHr, date: lowRhr.date } : null,
      bestSleep: bestSleep ? { value: Number((bestSleep.sleepMin / 60).toFixed(1)), date: bestSleep.date } : null,
      maxTrimp: maxTrimp ? { value: maxTrimp.totalTrimp, date: maxTrimp.date } : null
    }
  };
}

/** 2D Resilience Quadrant (Recovery z-balance vs Acute:Chronic load ratio) */
export function computeResilienceQuadrant(day) {
  if (!day) return null;
  const recZ = mean([day.zHrv, day.zRhr != null ? -day.zRhr : null].filter(Number.isFinite));
  const loadRatio = day.acwr;
  if (recZ == null || loadRatio == null) return null;
  const x = Math.max(-2.2, Math.min(2.2, recZ));
  const y = Math.max(0.4, Math.min(1.9, loadRatio));
  let labelTr = 'Dengeli';
  let labelEn = 'Balanced';
  let color = '#10b981';
  if (x >= 0.25 && y >= 0.9 && y <= 1.35) { labelTr = 'Güçlü Adaptasyon'; labelEn = 'Strong Adaptation'; color = '#10b981'; }
  else if (x < -0.5 && y > 1.3) { labelTr = 'Aşırı Yüklenme Riski'; labelEn = 'Overreaching Risk'; color = '#f43f5e'; }
  else if (x < -0.5) { labelTr = 'Sınırlı Toparlanma'; labelEn = 'Limited Recovery'; color = '#f59e0b'; }
  else if (y < 0.75) { labelTr = 'Düşük Yük / Dinlenme'; labelEn = 'Deload / Recovery'; color = '#38bdf8'; }
  return { recZ: Number(x.toFixed(2)), loadRatio: Number(y.toFixed(2)), labelTr, labelEn, color };
}

/**
 * Full-day 24h Intraday HR & Physiological Arousal Proxy (relative to personal RHR).
 * Properly downsamples across ALL 24 hours instead of truncating the morning/afternoon!
 */
export function computeIntradayArousal(heartRateSamples, dateStr, restingHr = 60) {
  if (!heartRateSamples?.length || !dateStr) return null;
  const dayPts = heartRateSamples
    .filter((s) => localDateKey(s.time) === dateStr && Number.isFinite(Number(s.bpm)))
    .map((s) => ({ time: s.time, bpm: Number(s.bpm) }))
    .sort((a, b) => new Date(a.time) - new Date(b.time));
  if (dayPts.length < 4) return null;

  let low = 0; let mod = 0; let high = 0;
  let minBpm = Infinity; let maxBpm = -Infinity; let sum = 0;
  for (const p of dayPts) {
    const delta = p.bpm - restingHr;
    if (delta < 12) low++;
    else if (delta < 28) mod++;
    else high++;
    if (p.bpm < minBpm) minBpm = p.bpm;
    if (p.bpm > maxBpm) maxBpm = p.bpm;
    sum += p.bpm;
  }
  const tot = dayPts.length;
  return {
    points: downsampleEvenly(dayPts, 180),
    sampleCount: tot,
    lowPct: Math.round((low / tot) * 100),
    modPct: Math.round((mod / tot) * 100),
    highPct: Math.round((high / tot) * 100),
    minBpm: Math.round(minBpm),
    maxBpm: Math.round(maxBpm),
    avgBpm: Math.round(sum / tot)
  };
}

/**
 * Optional Cycle Insights (evidence-based basal skin temperature shift tracking only).
 * Clearly NOT for contraception or clinical fertility diagnosis.
 */
export function computeCycleSummary(dailySeries, avgCycleDays = 28) {
  if (!dailySeries?.length) return null;
  const starts = dailySeries.filter((d) => d.cycleStart).map((d) => d.date).sort();
  if (!starts.length) return null;
  const lengths = [];
  for (let i = 1; i < starts.length; i++) {
    const len = diffCalendarDays(starts[i - 1], starts[i]);
    if (len >= 18 && len <= 45) lengths.push(len);
  }
  const estLen = lengths.length ? Math.round(mean(lengths)) : avgCycleDays;
  const lastStart = starts[starts.length - 1];
  const latest = dailySeries[dailySeries.length - 1].date;
  const cycleDay = diffCalendarDays(lastStart, latest) + 1;
  const recentTemps = dailySeries
    .filter((d) => d.tempDevC != null && diffCalendarDays(lastStart, d.date) >= 0)
    .map((d) => ({ date: d.date, day: diffCalendarDays(lastStart, d.date) + 1, tempDevC: d.tempDevC }));
  const phase = cycleDay <= 5
    ? { key: 'menstrual', tr: 'Menstrüasyon', en: 'Menstrual' }
    : cycleDay <= Math.max(10, Math.round(estLen * 0.48))
      ? { key: 'follicular', tr: 'Foliküler (Düşük sıcaklık eğilimi)', en: 'Follicular (Lower temp trend)' }
      : { key: 'luteal', tr: 'Luteal (Yüksek sıcaklık eğilimi)', en: 'Luteal (Elevated temp trend)' };
  return {
    lastStart,
    cycleDay: cycleDay > 0 ? cycleDay : null,
    estimatedLengthDays: estLen,
    nextExpectedDate: (() => {
      const [y, m, d] = lastStart.split('-').map(Number);
      const dt = new Date(y, m - 1, d + estLen);
      return localDateKey(dt);
    })(),
    phase,
    cyclesLogged: starts.length,
    recentTemps
  };
}

/** Health Monitor 5-signal summary comparing current reading to rolling baseline */
export function computeHealthMonitor(day) {
  if (!day) return [];
  const evalZ = (val, z, invert = false) => {
    if (val == null) return 'na';
    if (z == null) return 'ok';
    const eff = invert ? -z : z;
    if (eff >= 1.0) return 'alert';
    if (eff >= 0.5) return 'watch';
    return 'ok';
  };
  return [
    {
      key: 'rhr',
      labelTr: 'Dinlenme Nabzı',
      labelEn: 'Resting HR',
      value: day.restingHr != null ? `${day.restingHr} bpm` : '—',
      baseline: day.baselines?.rhr != null ? `${day.baselines.rhr} bpm` : null,
      delta: day.restingHr != null && day.baselines?.rhr != null ? `${(day.restingHr - day.baselines.rhr) >= 0 ? '+' : ''}${(day.restingHr - day.baselines.rhr).toFixed(1)}` : null,
      status: evalZ(day.restingHr, day.zRhr, false)
    },
    {
      key: 'hrv',
      labelTr: 'HRV (RMSSD)',
      labelEn: 'HRV (RMSSD)',
      value: day.hrvRmssdMs != null ? `${day.hrvRmssdMs} ms` : '—',
      baseline: day.baselines?.hrvMs != null ? `${day.baselines.hrvMs} ms` : null,
      delta: day.hrvRmssdMs != null && day.baselines?.hrvMs != null ? `${(day.hrvRmssdMs - day.baselines.hrvMs) >= 0 ? '+' : ''}${(day.hrvRmssdMs - day.baselines.hrvMs).toFixed(1)}` : null,
      status: evalZ(day.hrvRmssdMs, day.zHrv, true)
    },
    {
      key: 'resp',
      labelTr: 'Solunum Hızı',
      labelEn: 'Respiratory Rate',
      value: day.respiratoryRate != null ? `${day.respiratoryRate} rpm` : '—',
      baseline: day.baselines?.resp != null ? `${day.baselines.resp} rpm` : null,
      delta: day.respiratoryRate != null && day.baselines?.resp != null ? `${(day.respiratoryRate - day.baselines.resp) >= 0 ? '+' : ''}${(day.respiratoryRate - day.baselines.resp).toFixed(1)}` : null,
      status: evalZ(day.respiratoryRate, day.zResp, false)
    },
    {
      key: 'spo2',
      labelTr: 'Kan Oksijeni (SpO₂)',
      labelEn: 'Blood Oxygen (SpO₂)',
      value: day.spo2Pct != null ? `%${day.spo2Pct}` : '—',
      baseline: day.baselines?.spo2 != null ? `%${day.baselines.spo2}` : '%95+',
      delta: null,
      status: day.spo2Pct == null ? 'na' : day.spo2Pct < 94 ? 'alert' : day.spo2Pct < 95.5 ? 'watch' : 'ok'
    },
    {
      key: 'temp',
      labelTr: 'Cilt Sıcaklık Sapması',
      labelEn: 'Skin Temp Deviation',
      value: day.tempDevC != null ? `${day.tempDevC >= 0 ? '+' : ''}${day.tempDevC}°C` : '—',
      baseline: '0.0°C',
      delta: null,
      status: day.tempDevC == null ? 'na' : day.tempDevC >= 0.5 ? 'alert' : Math.abs(day.tempDevC) >= 0.3 ? 'watch' : 'ok'
    }
  ];
}

/** Detail metrics for a single workout session (Banister + Edwards Zone TRIMP + Foster sRPE + Volume Load) */
export function analyzeWorkout(workout, { restingHr, hrMax, sex = 'male', globalHrSamples = [] }) {
  const sMs = new Date(workout.startTime).getTime();
  const eMs = workout.endTime ? new Date(workout.endTime).getTime() : NaN;
  const durMin = Math.round(workout.durationMin || (!Number.isNaN(eMs) ? (eMs - sMs) / 60000 : 0));
  const hrPts = (!Number.isNaN(sMs) && !Number.isNaN(eMs) && globalHrSamples.length)
    ? globalHrSamples.filter((h) => {
        const ms = new Date(h.time).getTime();
        return ms >= sMs && ms <= eMs && Number.isFinite(Number(h.bpm));
      }).map((h) => ({ time: h.time, bpm: Number(h.bpm) }))
    : [];
  const avgHr = workout.avgHr ?? (hrPts.length ? Math.round(mean(hrPts.map((p) => p.bpm))) : null);
  const maxHr = workout.maxHr ?? (hrPts.length ? Math.max(...hrPts.map((p) => p.bpm)) : null);
  const zones = restingHr != null ? computeKarvonenZones(hrMax, restingHr) : [];
  const trimp = (avgHr != null && restingHr != null)
    ? computeBanisterTrimp({ durationMin: durMin, avgHr, restingHr, hrMax, sex })
    : null;
  const edwards = (hrPts.length >= 3 && zones.length) ? computeEdwardsTrimp(hrPts, zones, durMin) : null;
  const srpe = workout.rpe != null ? computeFosterSrpe(durMin, Number(workout.rpe)) : null;
  const strength = computeStrengthVolumeLoad(workout.exercises);
  return { durMin, avgHr, maxHr, trimp, edwards, srpe, strength, zones, hrPts };
}
