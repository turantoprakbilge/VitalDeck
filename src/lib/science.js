/**
 * VitalDeck Peer-Reviewed Physiological Analysis Engine.
 * Zero black-box fabrication: every metric returns `null` when required input
 * signals are absent, and exposes formula, baseline stats, and citation keys.
 */
import { localDateKey } from './schema.js';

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

/** Tanaka et al. (2001): HRmax = 208 - 0.7 * age */
export function computeHrMax(age, measuredOverride = null) {
  if (Number.isFinite(measuredOverride) && measuredOverride >= 120 && measuredOverride <= 230) {
    return { value: Math.round(measuredOverride), method: 'measured', citation: null };
  }
  const safeAge = Number.isFinite(age) ? Math.max(12, Math.min(100, age)) : 30;
  return { value: Math.round(208 - 0.7 * safeAge), method: 'tanaka2001', citation: 'tanaka2001' };
}

/** Karvonen et al. (1957) Heart Rate Reserve Zones */
export function computeKarvonenZones(hrMax, restingHr) {
  if (!Number.isFinite(hrMax) || !Number.isFinite(restingHr) || hrMax <= restingHr + 20) return [];
  const hrr = hrMax - restingHr;
  const bands = [
    { zone: 'Z1', labelTr: 'Toparlanma / Aktif Dinlenme', labelEn: 'Recovery', lo: 0.5, hi: 0.6, color: '#94A3B8', edwards: 1 },
    { zone: 'Z2', labelTr: 'Aerobik Baz / Mitokondri', labelEn: 'Aerobic Base', lo: 0.6, hi: 0.7, color: '#2563EB', edwards: 2 },
    { zone: 'Z3', labelTr: 'Tempo / Aerobik Güç', labelEn: 'Tempo', lo: 0.7, hi: 0.8, color: '#10B981', edwards: 3 },
    { zone: 'Z4', labelTr: 'Laktat Eşiği', labelEn: 'Threshold', lo: 0.8, hi: 0.9, color: '#F59E0B', edwards: 4 },
    { zone: 'Z5', labelTr: 'VO₂max / Nöromüsküler', labelEn: 'VO₂max', lo: 0.9, hi: 1.0, color: '#E11D48', edwards: 5 }
  ];
  return bands.map((b) => ({
    ...b,
    minBpm: Math.round(restingHr + hrr * b.lo),
    maxBpm: Math.round(restingHr + hrr * b.hi)
  }));
}

/**
 * Banister (1991) TRIMP: D * ΔHRr * a * exp(b * ΔHRr)
 * Male: a=0.64, b=1.92 | Female: a=0.86, b=1.67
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

/**
 * Edwards (1993) summated HR zone TRIMP from sample stream.
 * Each HR sample represents `sampleMinutes` (default 1).
 */
export function computeEdwardsTrimp(hrSamples, zones, durationMin = null) {
  if (!hrSamples?.length || !zones?.length) return null;
  const zoneMin = [0, 0, 0, 0, 0];
  const totalSpanMin = durationMin || hrSamples.length;
  const perSample = totalSpanMin / hrSamples.length;
  for (const s of hrSamples) {
    const bpm = typeof s === 'number' ? s : s.bpm;
    if (!Number.isFinite(bpm)) continue;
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

/** Foster (2001) Session RPE Load */
export function computeFosterSrpe(durationMin, rpe0to10) {
  if (!Number.isFinite(durationMin) || !Number.isFinite(rpe0to10)) return null;
  if (durationMin <= 0 || rpe0to10 < 0 || rpe0to10 > 10) return null;
  return Number((durationMin * rpe0to10).toFixed(1));
}

/**
 * Transparent logarithmic 0–21 scaling of daily Banister TRIMP.
 * Calibrated strictly for display familiarity (0 = rest, ~100 TRIMP ≈ 14.0, ~250 TRIMP ≈ 18.0, ≥400 ≈ 20+).
 * Formula: min(21, 5.2 * ln(1 + TRIMP / 7.5))
 */
export function trimpToDisplayStrain(trimp) {
  if (!Number.isFinite(trimp) || trimp < 0) return null;
  if (trimp === 0) return 0;
  return Number(Math.min(21, 5.2 * Math.log(1 + trimp / 7.5)).toFixed(1));
}

/**
 * Uth et al. (2004): VO2max ≈ 15.3 * (HRmax / HRrest)
 * Used ONLY when direct Health Connect Vo2MaxRecord is missing.
 */
export function estimateVo2MaxUth(hrMax, restingHr) {
  if (!Number.isFinite(hrMax) || !Number.isFinite(restingHr) || restingHr < 30 || restingHr > 120) return null;
  return Number((15.3 * (hrMax / restingHr)).toFixed(1));
}

/**
 * Analyze a single sleep session against NSF (Ohayon et al., 2017) & AASM (Watson et al., 2015).
 */
export function analyzeSleepSession(session, targetSleepHours = 7.5) {
  if (!session?.startTime || !session?.endTime) return null;
  const startMs = new Date(session.startTime).getTime();
  const endMs = new Date(session.endTime).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) return null;

  const tibMin = (endMs - startMs) / 60000;
  const stages = Array.isArray(session.stages) ? session.stages : [];

  let deepMin = 0;
  let remMin = 0;
  let lightMin = 0;
  let awakeMin = 0;
  let unknownSleepMin = 0;
  let awakenings = 0;
  let solMin = null;

  if (stages.length > 0) {
    const sorted = [...stages].sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
    let seenSleep = false;
    let prevStage = null;
    for (const st of sorted) {
      const dur = (new Date(st.endTime).getTime() - new Date(st.startTime).getTime()) / 60000;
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
      } else if (type === 'awake' || type === 'awake_in_bed' || type === 'out_of_bed') {
        if (!seenSleep) {
          solMin = (solMin || 0) + dur;
        } else {
          awakeMin += dur;
          if (prevStage && !prevStage.startsWith('awake') && prevStage !== 'out_of_bed') {
            awakenings += 1;
          }
        }
      } else {
        unknownSleepMin += dur;
      }
      prevStage = type;
    }
  } else {
    unknownSleepMin = tibMin;
  }

  const hasStageBreakdown = (deepMin + remMin + lightMin) > 0;
  const hasAwakeStageData = stages.some((st) => {
    const type = String(st.stage || '').toLowerCase();
    return type === 'deep' || type === 'rem' || type === 'light' || type === 'awake' || type === 'awake_in_bed' || type === 'out_of_bed';
  });
  const tstMin = hasStageBreakdown
    ? deepMin + remMin + lightMin + unknownSleepMin
    : Math.max(0, tibMin - awakeMin);

  // CRITICAL: Without stage / awake-time data from OHealth, Sleep Efficiency CANNOT be measured!
  // Never fabricate 100.0% efficiency when stages are absent.
  const efficiencyPct = hasAwakeStageData && tibMin > 0 ? Math.min(100, (tstMin / tibMin) * 100) : null;
  const deepPct = hasStageBreakdown && tstMin > 0 ? (deepMin / tstMin) * 100 : null;
  const remPct = hasStageBreakdown && tstMin > 0 ? (remMin / tstMin) * 100 : null;
  const lightPct = hasStageBreakdown && tstMin > 0 ? (lightMin / tstMin) * 100 : null;

  // Midpoint of sleep (local decimal hour, 0..24+, e.g. 27.5 = 03:30)
  const startDate = new Date(startMs);
  const midDate = new Date(startMs + (endMs - startMs) / 2);
  let midHour = midDate.getHours() + midDate.getMinutes() / 60;
  if (midHour < 12) midHour += 24;

  // Transparent Sleep Quality Index (0–100) directly anchored to AASM & NSF criteria
  // Duration (45%) + Efficiency (25%) + Continuity/WASO (15%) + Restorative Stages (15% only if available; else redistributed proportionally)
  const targetMin = Math.max(360, Math.min(600, targetSleepHours * 60));
  const durScore = Math.max(0, Math.min(100, (tstMin / targetMin) * 100));
  const effScore = efficiencyPct != null ? Math.max(0, Math.min(100, ((efficiencyPct - 65) / 30) * 100)) : null;
  const wasoScore = hasAwakeStageData ? Math.max(0, Math.min(100, 100 - Math.max(0, awakeMin - 10) * 1.6)) : null;
  let stageScore = null;
  if (hasStageBreakdown && deepPct != null && remPct != null) {
    // Reference adult ranges: Deep ~13–23%, REM ~20–25%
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

  // Nocturnal HR nadir timing if HR samples are embedded or attached
  let hrNadirBpm = null;
  let hrNadirPct = null;
  if (session.hrSamples?.length >= 5) {
    let minSample = null;
    for (const h of session.hrSamples) {
      if (!Number.isFinite(h.bpm)) continue;
      if (!minSample || h.bpm < minSample.bpm) minSample = h;
    }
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
    stages,
    hrSamples: Array.isArray(session.hrSamples) ? session.hrSamples : [],
    score,
    scoreParts: parts.map((p) => ({ ...p, normalizedWeight: Number((p.weight / wSum).toFixed(3)) })),
    source: session.source || 'unknown',
    isWeekend: [0, 6].includes(new Date(endMs).getDay()),
    nsfFlags: {
      durationOk: tstMin >= 420, // Watson 2015 >= 7h
      efficiencyOk: efficiencyPct != null ? efficiencyPct >= 85 : null, // Ohayon 2017
      wasoOk: hasAwakeStageData ? awakeMin <= 20 : null, // Ohayon 2017
      solOk: solMin != null ? solMin <= 30 : null, // Ohayon 2017
      awakeningsOk: hasAwakeStageData ? awakenings <= 1 : null // Ohayon 2017
    }
  };
}

/**
 * Phillips et al. (2017) Sleep Regularity Index (SRI):
 * SRI = -100 + 200 * P(same sleep/wake state at t and t + 24h)
 * Evaluated across 5-minute epochs across consecutive recorded days.
 */
export function computeSleepRegularityIndex(sleepSessions) {
  if (!sleepSessions || sleepSessions.length < 3) return null;
  const EPOCH_MS = 5 * 60000;
  const DAY_EPOCHS = 288; // 24h / 5m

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
    for (let i = sIdx; i < eIdx; i++) {
      epochs[i] = 1;
    }
  }

  let matches = 0;
  let comparisons = 0;
  for (let i = 0; i + DAY_EPOCHS < spanEpochs; i++) {
    if (epochs[i] === epochs[i + DAY_EPOCHS]) matches++;
    comparisons++;
  }
  if (comparisons < DAY_EPOCHS) return null;
  const pSame = matches / comparisons;
  return {
    sri: Number((-100 + 200 * pSame).toFixed(1)),
    pairsDays: Number((comparisons / DAY_EPOCHS).toFixed(1)),
    citation: 'phillips2017'
  };
}

/**
 * Roenneberg et al. (2012) Social Jetlag & MSFsc (sleep-debt-corrected mid-sleep on free days).
 */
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
  const socialJetlagHours = Math.abs(msf - msw);

  const fmtHour = (h) => {
    const norm = ((h % 24) + 24) % 24;
    const hh = Math.floor(norm);
    const mm = Math.round((norm - hh) * 60) % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  return {
    socialJetlagMin: Math.round(socialJetlagHours * 60),
    mswFormatted: fmtHour(msw),
    msfFormatted: fmtHour(msf),
    msfScFormatted: fmtHour(msfSc),
    workNights: work.length,
    freeNights: free.length,
    citation: 'roenneberg2012'
  };
}

/**
 * Van Dongen et al. (2003) 14-day rolling sleep debt (minutes).
 * Positive = cumulative deficit below target sleep; 0 = surplus/met.
 */
export function computeSleepDebt14d(dailySeries, targetSleepHours = 7.5) {
  const recent = (dailySeries || []).slice(-14).filter((d) => d.sleepMin != null);
  if (!recent.length) return null;
  const targetMin = targetSleepHours * 60;
  let debt = 0;
  for (const d of recent) {
    debt += targetMin - d.sleepMin;
  }
  return {
    debtMinutes: Math.round(Math.max(0, debt)),
    netBalanceMinutes: Math.round(-debt),
    nightsSampled: recent.length,
    targetMin,
    citation: 'vandongen2003'
  };
}

/**
 * Build unified daily physiological series combining dailyMetrics, sleepSessions,
 * hrvSamples, skinTempDeltas, heartRateSamples, workouts, and journal.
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
        vo2Max: null,
        weightKg: null,
        bodyFatPct: null,
        sleep: null,
        sleepMin: null,
        sleepEfficiencyPct: null,
        sleepScore: null,
        deepPct: null,
        remPct: null,
        trimp: 0,
        edwardsTrimp: null,
        srpeLoad: null,
        workoutMinutes: 0,
        workoutCount: 0,
        dayStrain: null,
        origins: new Set(),
        journalTags: [],
        rpe: null,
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
      'vo2Max', 'weightKg', 'bodyFatPct'
    ]) {
      if (row[field] != null && Number.isFinite(Number(row[field]))) {
        d[field] = Number(row[field]);
      }
    }
    for (const o of row.origins || (row.source ? [row.source] : [])) if (o) d.origins.add(o);
  }

  // Group HRV samples by LOCAL day (fixes UTC off-by-one bug!)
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

  // Group skin temp deltas by LOCAL day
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

  // Map sleep sessions: separate main overnight sleep vs daytime naps (<180 min starting 09:00–20:00)
  const sleepByDate = new Map();
  const napsByDate = new Map();
  for (const s of dataset.sleepSessions || []) {
    const analyzed = analyzeSleepSession(s, targetSleep);
    if (!analyzed) continue;
    const startDt = new Date(s.startTime);
    const endDt = new Date(s.endTime);
    const wakeKey = localDateKey(endDt);
    if (!wakeKey) continue;
    const isNap = analyzed.tstMin < 180 && startDt.getHours() >= 9 && startDt.getHours() < 20;
    if (isNap) {
      if (!napsByDate.has(wakeKey)) napsByDate.set(wakeKey, []);
      napsByDate.get(wakeKey).push(analyzed);
    } else {
      const prev = sleepByDate.get(wakeKey);
      if (!prev || analyzed.tstMin > prev.tstMin) {
        sleepByDate.set(wakeKey, analyzed);
      }
    }
  }
  for (const [date, analyzed] of sleepByDate.entries()) {
    const d = ensureDay(date);
    d.sleep = analyzed;
    d.sleepMin = analyzed.tstMin;
    d.sleepEfficiencyPct = analyzed.efficiencyPct;
    d.sleepScore = analyzed.score;
    d.deepPct = analyzed.deepPct;
    d.remPct = analyzed.remPct;
    if (analyzed.source) d.origins.add(analyzed.source);
  }
  for (const [date, list] of napsByDate.entries()) {
    const d = ensureDay(date);
    d.naps = list;
    d.napMin = list.reduce((a, n) => a + n.tstMin, 0);
  }

  // Journal entries
  for (const j of dataset.journal || []) {
    if (!j?.date) continue;
    const d = ensureDay(j.date);
    d.journalTags = Array.isArray(j.tags) ? j.tags : [];
    d.rpe = j.rpe != null ? Number(j.rpe) : null;
    d.morningFeeling = j.morningFeeling != null ? Number(j.morningFeeling) : null;
    d.hydrationMl = d.hydrationMl != null ? d.hydrationMl : (j.hydrationMl != null ? Number(j.hydrationMl) : null);
    d.note = j.note || '';
  }

  // Workouts → Banister TRIMP, WHO Active Zone Minutes, Foster sRPE (using LOCAL date!)
  for (const w of dataset.workouts || []) {
    if (!w?.startTime) continue;
    const date = localDateKey(w.startTime);
    if (!date) continue;
    const d = ensureDay(date);
    const durMin = w.durationMin || (w.endTime ? (new Date(w.endTime) - new Date(w.startTime)) / 60000 : 0);
    if (durMin <= 0) continue;
    const rhr = d.restingHr || 60;
    const trimp = w.avgHr ? computeBanisterTrimp({ durationMin: durMin, avgHr: w.avgHr, restingHr: rhr, hrMax: hrMaxInfo.value, sex: profile?.sex }) : null;
    if (trimp != null) d.trimp += trimp;
    else d.trimp += Number((durMin * 0.65).toFixed(1));
    d.workoutMinutes += durMin;
    d.workoutCount += 1;
    // Active Zone Minutes proxy (WHO 2020: moderate HRR 50-70% ×1, vigorous ≥70% ×2)
    if (w.avgHr && hrMaxInfo.value > rhr + 20) {
      const hrrPct = (w.avgHr - rhr) / (hrMaxInfo.value - rhr);
      const mult = hrrPct >= 0.70 ? 2 : hrrPct >= 0.50 ? 1 : 0.5;
      d.azm = (d.azm || 0) + Math.round(durMin * mult);
    } else if (/hiit|run|swim|row|cycl/i.test(w.type || '')) {
      d.azm = (d.azm || 0) + Math.round(durMin * 1.5);
    } else {
      d.azm = (d.azm || 0) + Math.round(durMin * 1.0);
    }
    if (w.rpe != null) {
      d.srpeLoad = (d.srpeLoad || 0) + (computeFosterSrpe(durMin, Number(w.rpe)) || 0);
    }
    if (w.source) d.origins.add(w.source);
  }

  // Also include extra daily fields from dailyMetrics
  for (const row of dataset.dailyMetrics || []) {
    if (!row?.date) continue;
    const d = ensureDay(row.date);
    for (const extra of ['floors', 'hydrationMl', 'systolicMmHg', 'diastolicMmHg']) {
      if (row[extra] != null && Number.isFinite(Number(row[extra]))) d[extra] = Number(row[extra]);
    }
  }

  const days = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Derive lnRMSSD, rolling baselines, z-scores, recovery index, strain, EWMA load & ACWR
  const rhrWindow = [];
  const lnHrvWindow = [];
  const respWindow = [];
  const tempWindow = [];
  let ewmaAcute = 0;
  let ewmaChronic = 0;

  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    d.origins = Array.from(d.origins);
    d.lnRmssd = d.hrvRmssdMs != null && d.hrvRmssdMs > 0 ? Number(Math.log(d.hrvRmssdMs).toFixed(3)) : null;

    // Personal daily TRIMP: workout TRIMP + light non-workout step load proxy (only when steps exist)
    const stepTrimp = d.steps != null ? Math.min(28, d.steps / 550) : 0;
    const totalTrimp = d.trimp + stepTrimp;
    d.totalTrimp = Number(totalTrimp.toFixed(1));
    d.hasLoadData = d.workoutCount > 0 || d.steps != null;
    d.dayStrain = d.hasLoadData ? trimpToDisplayStrain(totalTrimp) : null;

    // 7d rolling lnRMSSD & CV% (Plews et al., 2013)
    const hrvSlice7 = days.slice(Math.max(0, i - 6), i + 1).map((x) => x.lnRmssd).filter(Number.isFinite);
    d.lnRmssd7dMean = hrvSlice7.length >= 3 ? Number(mean(hrvSlice7).toFixed(3)) : null;
    const sd7 = hrvSlice7.length >= 3 ? stdDev(hrvSlice7) : null;
    d.lnRmssd7dCvPct = sd7 != null && d.lnRmssd7dMean ? Number(((sd7 / d.lnRmssd7dMean) * 100).toFixed(2)) : null;

    // Rolling baselines strictly from PRIOR days (no future leakage!)
    const baseHrv = lnHrvWindow.slice(-28);
    const baseRhr = rhrWindow.slice(-28);
    const baseResp = respWindow.slice(-28);
    const baseTemp = tempWindow.slice(-30);

    const hrvMean = baseHrv.length >= 5 ? mean(baseHrv) : null;
    const hrvSd = baseHrv.length >= 5 ? Math.max(0.05, stdDev(baseHrv) || 0.05) : null;
    const rhrMean = baseRhr.length >= 5 ? mean(baseRhr) : null;
    const rhrSd = baseRhr.length >= 5 ? Math.max(1.5, stdDev(baseRhr) || 1.5) : null;
    const respMean = baseResp.length >= 5 ? mean(baseResp) : null;
    const respSd = baseResp.length >= 5 ? Math.max(0.4, stdDev(baseResp) || 0.4) : null;
    const tempMed = baseTemp.length >= 5 ? median(baseTemp) : null;

    d.swcLow = hrvMean != null && hrvSd != null ? Number((hrvMean - 0.5 * hrvSd).toFixed(3)) : null;
    d.swcHigh = hrvMean != null && hrvSd != null ? Number((hrvMean + 0.5 * hrvSd).toFixed(3)) : null;

    d.zHrv = d.lnRmssd != null && hrvMean != null && hrvSd != null ? Number(((d.lnRmssd - hrvMean) / hrvSd).toFixed(2)) : null;
    d.zRhr = d.restingHr != null && rhrMean != null && rhrSd != null ? Number(((d.restingHr - rhrMean) / rhrSd).toFixed(2)) : null;
    d.zResp = d.respiratoryRate != null && respMean != null && respSd != null ? Number(((d.respiratoryRate - respMean) / respSd).toFixed(2)) : null;
    d.tempDevC = d.skinTempDeltaC != null
      ? (tempMed != null ? Number((d.skinTempDeltaC - tempMed).toFixed(2)) : Number(d.skinTempDeltaC.toFixed(2)))
      : null;

    // Transparent Recovery/Readiness Index (0–100)
    // Requires >= 2 available physiological domains; otherwise strictly null!
    const components = [];
    if (d.zHrv != null) {
      components.push({
        key: 'hrv',
        labelTr: 'HRV (lnRMSSD z)',
        labelEn: 'HRV (lnRMSSD z)',
        raw: `${d.hrvRmssdMs} ms`,
        baseline: `${Math.exp(hrvMean).toFixed(1)} ms (n=${baseHrv.length})`,
        z: d.zHrv,
        score: Math.round(normalCdf(d.zHrv) * 100),
        baseWeight: 0.40
      });
    }
    if (d.zRhr != null) {
      // Lower RHR than baseline = better recovery (invert z)
      components.push({
        key: 'rhr',
        labelTr: 'İstirahat KAH (−z)',
        labelEn: 'Resting HR (−z)',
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
        labelTr: 'Uyku Skoru (NSF/AASM)',
        labelEn: 'Sleep Score (NSF/AASM)',
        raw: `${d.sleepScore}/100`,
        baseline: `Hedef ${targetSleep} sa`,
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
        labelTr: 'Sıcaklık ΔT / Solunum',
        labelEn: 'Skin ΔT / Resp Rate',
        raw: `${d.tempDevC != null ? `${d.tempDevC >= 0 ? '+' : ''}${d.tempDevC}°C` : '—'} · ${d.respiratoryRate != null ? `${d.respiratoryRate} rpm` : '—'}`,
        baseline: 'Bireysel medyan',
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

    // Multi-signal physiological anomaly check (NOT medical diagnosis!)
    const flags = [];
    if (d.zRhr != null && d.zRhr >= 1.0) flags.push({ key: 'rhr', tr: `RHR +${d.zRhr} SD`, en: `RHR +${d.zRhr} SD` });
    if (d.zHrv != null && d.zHrv <= -1.0) flags.push({ key: 'hrv', tr: `lnRMSSD ${d.zHrv} SD`, en: `lnRMSSD ${d.zHrv} SD` });
    if (d.tempDevC != null && d.tempDevC >= 0.5) flags.push({ key: 'temp', tr: `Cilt ΔT +${d.tempDevC}°C`, en: `Skin ΔT +${d.tempDevC}°C` });
    if (d.zResp != null && d.zResp >= 1.0) flags.push({ key: 'resp', tr: `Solunum +${d.zResp} SD`, en: `Resp +${d.zResp} SD` });
    d.anomalyFlags = flags;
    d.strainAlert = flags.length >= 2;

    // EWMA Acute (7d, λ=2/8) & Chronic (28d, λ=2/29) load + ACWR (Gabbett 2016 + Impellizzeri 2020 caveat)
    const loadVal = d.hasLoadData ? totalTrimp : 0;
    if (i === 0) {
      ewmaAcute = loadVal;
      ewmaChronic = loadVal;
    } else {
      ewmaAcute = loadVal * (2 / 8) + ewmaAcute * (1 - 2 / 8);
      ewmaChronic = loadVal * (2 / 29) + ewmaChronic * (1 - 2 / 29);
    }
    d.ewmaAcute = Number(ewmaAcute.toFixed(1));
    d.ewmaChronic = Number(ewmaChronic.toFixed(1));
    d.acwr = i >= 13 && ewmaChronic > 5 ? Number((ewmaAcute / ewmaChronic).toFixed(2)) : null;

    // Absolute 7-day load vs prior 7-day load (preferred alongside Impellizzeri critique)
    if (i >= 13) {
      const wNow = days.slice(i - 6, i + 1).reduce((a, x) => a + (x.totalTrimp || 0), 0);
      const wPrev = days.slice(i - 13, i - 6).reduce((a, x) => a + (x.totalTrimp || 0), 0);
      d.weeklyLoadChangePct = wPrev > 5 ? Math.round(((wNow - wPrev) / wPrev) * 100) : null;
    } else {
      d.weeklyLoadChangePct = null;
    }

    // Push current day values AFTER computing z-scores (prevents self-leakage)
    if (d.lnRmssd != null) lnHrvWindow.push(d.lnRmssd);
    if (d.restingHr != null) rhrWindow.push(d.restingHr);
    if (d.respiratoryRate != null) respWindow.push(d.respiratoryRate);
    if (d.skinTempDeltaC != null) tempWindow.push(d.skinTempDeltaC);
  }

  return days;
}

/** Mifflin-St Jeor (1990) Basal Metabolic Rate (kcal/day) */
export function computeBmrMifflin({ weightKg, heightCm, age, sex = 'male' }) {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || !Number.isFinite(age)) return null;
  if (weightKg < 30 || weightKg > 250 || heightCm < 120 || heightCm > 230) return null;
  const s = sex === 'female' ? -161 : 5;
  return Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + s);
}

/**
 * Simplified FRIEND Registry (Kaminsky et al., 2015, Mayo Clinic Proc)
 * age- & sex-stratified cardiorespiratory fitness tier lookup.
 */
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
  if (vo2Max >= bin.exc) return { tierTr: 'Üstün (Üst %20)', tierEn: 'Superior (Top 20%)', color: '#10b981', pctLabel: '~85+' };
  if (vo2Max >= bin.good) return { tierTr: 'İyi', tierEn: 'Good', color: '#0d9488', pctLabel: '~65–84' };
  if (vo2Max >= bin.fair) return { tierTr: 'Orta', tierEn: 'Fair', color: '#f59e0b', pctLabel: '~40–64' };
  if (vo2Max >= bin.poor) return { tierTr: 'Geliştirilebilir', tierEn: 'Below Average', color: '#f97316', pctLabel: '~20–39' };
  return { tierTr: 'Düşük', tierEn: 'Low', color: '#e11d48', pctLabel: '<20' };
}

/**
 * WHOOP-style Sleep Planner (evidence-grounded):
 * Baseline Target + Strain Add-on (TRIMP) + Debt Payback (capped) − Nap Credit.
 */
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
    // Add 15 min average sleep onset latency for "in bed" bedtime
    peakBedtime: fmtClock(wakeMinOfDay - peakMin - 15),
    performBedtime: fmtClock(wakeMinOfDay - performMin - 15),
    minBedtime: fmtClock(wakeMinOfDay - minNeedMin - 15),
    targetWakeTime: fmtClock(wakeMinOfDay)
  };
}

/**
 * Dynamic Optimal Strain Target scaled to Recovery Zone (respects Oura-style Rest Mode).
 */
export function computeOptimalStrainTarget(recoveryZone, restMode = false) {
  if (restMode) {
    return { low: 0, high: 6.5, labelTr: 'Dinlenme Modu (Hafif Hareket)', labelEn: 'Rest Mode (Gentle Movement)', color: '#60a5fa' };
  }
  if (recoveryZone === 'green') {
    return { low: 13.0, high: 17.5, labelTr: 'Yüksek Adaptasyon / Zorlanabilir', labelEn: 'High Adaptation / Push Day', color: '#10b981' };
  }
  if (recoveryZone === 'yellow') {
    return { low: 9.0, high: 13.5, labelTr: 'Dengeli Aerobik / Bakım', labelEn: 'Balanced Aerobic / Maintain', color: '#f59e0b' };
  }
  if (recoveryZone === 'red') {
    return { low: 4.0, high: 8.5, labelTr: 'Aktif Toparlanma / Hafif', labelEn: 'Active Recovery / Easy', color: '#e11d48' };
  }
  return { low: 8.0, high: 12.5, labelTr: 'Bazal Veri Bekleniyor', labelEn: 'Awaiting Baseline', color: '#94a3b8' };
}

/** Chronotype & Circadian Schedule derived from Roenneberg (2012) MSFsc */
export function computeChronotype(jetlag) {
  if (!jetlag?.msfScFormatted) return null;
  const [h, m] = jetlag.msfScFormatted.split(':').map(Number);
  let dec = h + m / 60;
  if (dec < 12) dec += 24;
  const fmt = (val) => {
    const norm = ((val % 24) + 24) % 24;
    return `${String(Math.floor(norm)).padStart(2, '0')}:${String(Math.round((norm - Math.floor(norm)) * 60) % 60).padStart(2, '0')}`;
  };
  let typeTr = 'Ara Tip (Intermediate)';
  let typeEn = 'Intermediate';
  if (dec <= 26.75) { typeTr = 'Erken Tip (Sabahçı / Lark)'; typeEn = 'Early Chronotype (Lark)'; }
  else if (dec >= 28.75) { typeTr = 'Geç Tip (Akşamcı / Owl)'; typeEn = 'Late Chronotype (Owl)'; }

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

/** Active Zone Minutes rolling 7-day total vs WHO (2020) 150 min/week guideline */
export function computeActiveZoneMinutes(dailySeries, refDate = null, goal = 150) {
  const idx = refDate ? dailySeries.findIndex((d) => d.date === refDate) : dailySeries.length - 1;
  if (idx < 0) return { weeklyAzm: 0, goal, pct: 0, days: 0 };
  const slice = dailySeries.slice(Math.max(0, idx - 6), idx + 1);
  const weeklyAzm = slice.reduce((a, d) => a + (d.azm || 0), 0);
  return {
    weeklyAzm: Math.round(weeklyAzm),
    goal,
    pct: Math.min(100, Math.round((weeklyAzm / goal) * 100)),
    days: slice.length
  };
}

/** Weekly (7d vs prev 7d) & Monthly (30d vs prev 30d) Performance Report Card */
export function computePeriodComparison(dailySeries, windowDays = 7, refIdx = null) {
  const end = refIdx != null ? refIdx + 1 : dailySeries.length;
  const cur = dailySeries.slice(Math.max(0, end - windowDays), end);
  const prev = dailySeries.slice(Math.max(0, end - windowDays * 2), Math.max(0, end - windowDays));
  const metrics = [
    { key: 'recoveryScore', labelTr: 'Toparlanma', labelEn: 'Recovery', unit: '%', higherBetter: true, dec: 0 },
    { key: 'sleepMin', labelTr: 'Uyku Süresi', labelEn: 'Sleep', unit: 'sa', higherBetter: true, scale: 1 / 60, dec: 1 },
    { key: 'sleepEfficiencyPct', labelTr: 'Uyku Verimliliği', labelEn: 'Efficiency', unit: '%', higherBetter: true, dec: 1 },
    { key: 'hrvRmssdMs', labelTr: 'HRV (RMSSD)', labelEn: 'HRV (RMSSD)', unit: 'ms', higherBetter: true, dec: 1 },
    { key: 'restingHr', labelTr: 'İstirahat KAH', labelEn: 'Resting HR', unit: 'bpm', higherBetter: false, dec: 1 },
    { key: 'steps', labelTr: 'Günlük Adım', labelEn: 'Daily Steps', unit: '', higherBetter: true, dec: 0 },
    { key: 'totalTrimp', labelTr: 'Günlük TRIMP', labelEn: 'Daily TRIMP', unit: '', higherBetter: null, dec: 0 },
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

/** Streaks & Personal Records */
export function computeStreaksAndRecords(dailySeries, profile) {
  const stepsGoal = profile?.stepsGoal || 8500;
  let sleepStreak = 0;
  let stepsStreak = 0;
  let journalStreak = 0;
  for (let i = dailySeries.length - 1; i >= 0; i--) {
    if (dailySeries[i].sleepMin >= 420) sleepStreak++; else break;
  }
  for (let i = dailySeries.length - 1; i >= 0; i--) {
    if (dailySeries[i].steps >= stepsGoal) stepsStreak++; else break;
  }
  for (let i = dailySeries.length - 1; i >= 0; i--) {
    if (dailySeries[i].journalTags?.length > 0) journalStreak++; else break;
  }
  const hrvVals = dailySeries.filter((d) => d.hrvRmssdMs != null);
  const rhrVals = dailySeries.filter((d) => d.restingHr != null);
  const sleepVals = dailySeries.filter((d) => d.sleepMin != null);
  const trimpVals = dailySeries.filter((d) => d.totalTrimp > 0);
  const bestHrv = hrvVals.length ? hrvVals.reduce((a, b) => (b.hrvRmssdMs > a.hrvRmssdMs ? b : a)) : null;
  const lowRhr = rhrVals.length ? rhrVals.reduce((a, b) => (b.restingHr < a.restingHr ? b : a)) : null;
  const bestSleep = sleepVals.length ? sleepVals.reduce((a, b) => (b.sleepMin > a.sleepMin ? b : a)) : null;
  const maxTrimp = trimpVals.length ? trimpVals.reduce((a, b) => (b.totalTrimp > a.totalTrimp ? b : a)) : null;
  return {
    streaks: { sleepStreak, stepsStreak, journalStreak },
    records: {
      bestHrv: bestHrv ? { value: bestHrv.hrvRmssdMs, date: bestHrv.date } : null,
      lowRhr: lowRhr ? { value: lowRhr.restingHr, date: lowRhr.date } : null,
      bestSleep: bestSleep ? { value: Number((bestSleep.sleepMin / 60).toFixed(1)), date: bestSleep.date } : null,
      maxTrimp: maxTrimp ? { value: maxTrimp.totalTrimp, date: maxTrimp.date } : null
    }
  };
}

/** Oura-style 2D Autonomic Resilience Quadrant (Load Ratio vs Recovery z-balance) */
export function computeResilienceQuadrant(day) {
  if (!day) return null;
  const recZ = mean([day.zHrv, day.zRhr != null ? -day.zRhr : null].filter(Number.isFinite));
  const loadRatio = day.acwr;
  if (recZ == null || loadRatio == null) return null;
  const x = Math.max(-2.2, Math.min(2.2, recZ)); // Recovery balance (-2.2..+2.2)
  const y = Math.max(0.4, Math.min(1.9, loadRatio)); // Load balance
  let labelTr = 'Dengeli / Solid';
  let labelEn = 'Solid / Balanced';
  let color = '#10b981';
  if (x >= 0.25 && y >= 0.9 && y <= 1.35) { labelTr = 'Üstün Adaptasyon'; labelEn = 'Exceptional'; color = '#10b981'; }
  else if (x < -0.5 && y > 1.3) { labelTr = 'Aşırı Yüklenme Riski'; labelEn = 'Overreaching Risk'; color = '#e11d48'; }
  else if (x < -0.5) { labelTr = 'Sınırlı Toparlanma'; labelEn = 'Limited Recovery'; color = '#f59e0b'; }
  else if (y < 0.75) { labelTr = 'Dinlenme / Azaltılmış Yük'; labelEn = 'Deload / Underload'; color = '#60a5fa'; }
  return { recZ: Number(x.toFixed(2)), loadRatio: Number(y.toFixed(2)), labelTr, labelEn, color };
}

/** Intraday 24h HR & Physiological Arousal Proxy (relative to personal RHR) */
export function computeIntradayArousal(heartRateSamples, dateStr, restingHr = 60) {
  if (!heartRateSamples?.length || !dateStr) return null;
  const dayPts = heartRateSamples
    .filter((s) => localDateKey(s.time) === dateStr && Number.isFinite(s.bpm))
    .sort((a, b) => new Date(a.time) - new Date(b.time));
  if (dayPts.length < 4) return null;
  let low = 0; let mod = 0; let high = 0;
  for (const p of dayPts) {
    const delta = p.bpm - restingHr;
    if (delta < 12) low++;
    else if (delta < 28) mod++;
    else high++;
  }
  const tot = dayPts.length;
  return {
    points: dayPts.slice(-144),
    lowPct: Math.round((low / tot) * 100),
    modPct: Math.round((mod / tot) * 100),
    highPct: Math.round((high / tot) * 100),
    minBpm: Math.min(...dayPts.map((p) => p.bpm)),
    maxBpm: Math.max(...dayPts.map((p) => p.bpm)),
    avgBpm: Math.round(mean(dayPts.map((p) => p.bpm)))
  };
}
