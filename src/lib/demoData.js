/**
 * Deterministic 35-day SYNTHETIC physiological dataset strictly for UI preview
 * and algorithmic verification. OFF by default — requires explicit user opt-in
 * and renders a clear demo notice banner.
 */
import { computeProvenanceAudit } from './schema.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildAcademicDemoDataset() {
  const rng = mulberry32(20261224);
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const dailyMetrics = [];
  const sleepSessions = [];
  const workouts = [];
  const hrvSamples = [];
  const skinTempDeltas = [];
  const heartRateSamples = [];
  const journal = [];
  const meals = [];
  const ORIGIN = 'demo-synthetic';

  for (let i = 34; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;

    const immuneEvent = i === 8 || i === 9;
    const hardDay = !immuneEvent && (i % 4 === 1 || i % 7 === 3);
    const alcoholTag = (i === 5 || i === 12 || i === 19 || i === 26 || i === 33);
    const lateCaffeine = (i % 5 === 0 && !isWeekend);
    const magnesium = (i % 3 === 0 || i % 5 === 2);
    const lateMeal = (i % 4 === 2);

    const tags = [];
    if (alcoholTag) tags.push('alcohol');
    if (lateCaffeine) tags.push('caffeine_late');
    if (magnesium) tags.push('magnesium');
    if (lateMeal) tags.push('late_meal');
    if (immuneEvent) tags.push('sick_symptoms');
    if (hardDay && i % 8 === 1) tags.push('sauna');

    const prevAlcohol = ((i + 1) === 5 || (i + 1) === 12 || (i + 1) === 19 || (i + 1) === 26 || (i + 1) === 33);
    const prevLateMeal = ((i + 1) % 4 === 2);

    const baseRhr = 52 + (rng() - 0.5) * 3.0;
    const restingHr = Number((baseRhr + (prevAlcohol ? 4.8 : 0) + (prevLateMeal ? 1.6 : 0) + (immuneEvent ? 7.2 : 0) + (hardDay ? 1.4 : 0)).toFixed(1));

    const baseHrv = 68 + (rng() - 0.5) * 14;
    const hrvRmssdMs = Number(Math.max(24, baseHrv - (prevAlcohol ? 17 : 0) - (immuneEvent ? 23 : 0) - (hardDay ? 5 : 0) + (magnesium ? 3 : 0)).toFixed(1));

    const spo2Pct = Number((97.4 + (rng() - 0.5) * 1.4 - (immuneEvent ? 0.9 : 0)).toFixed(1));
    const respiratoryRate = Number((14.1 + (rng() - 0.5) * 0.9 + (immuneEvent ? 1.8 : 0) + (prevAlcohol ? 0.6 : 0)).toFixed(1));
    const skinTempDeltaC = Number(((rng() - 0.5) * 0.36 + (immuneEvent ? 0.85 : 0) + (prevAlcohol ? 0.28 : 0)).toFixed(2));

    const steps = Math.round(immuneEvent ? 3200 + rng() * 1400 : (hardDay ? 11500 + rng() * 3800 : 6800 + rng() * 3200));
    const activeKcal = Math.round(steps * 0.042 + (hardDay ? 380 : 0));
    const totalKcal = 1850 + activeKcal;
    const vo2Max = Number((49.5 + (34 - i) * 0.03 + (rng() - 0.5) * 0.4).toFixed(1));

    dailyMetrics.push({
      date: dateStr,
      restingHr,
      hrvRmssdMs,
      spo2Pct,
      respiratoryRate,
      skinTempDeltaC,
      steps,
      activeKcal,
      totalKcal,
      distanceMeters: Math.round(steps * 0.76),
      elevationMeters: Math.round(hardDay ? 90 + rng() * 120 : 20 + rng() * 35),
      vo2Max: i % 7 === 0 ? vo2Max : null,
      weightKg: i % 3 === 0 ? Number((76.8 + (rng() - 0.5) * 0.8).toFixed(1)) : null,
      bodyFatPct: i % 7 === 0 ? Number((16.2 + (rng() - 0.5) * 0.6).toFixed(1)) : null,
      floors: Math.round(hardDay ? 14 + rng() * 10 : 5 + rng() * 7),
      hydrationMl: Math.round(1800 + rng() * 1100),
      systolicMmHg: i % 5 === 0 ? Math.round(116 + rng() * 8) : null,
      diastolicMmHg: i % 5 === 0 ? Math.round(74 + rng() * 6) : null,
      origins: [ORIGIN]
    });

    // Intraday 24h HR curve for last 5 days
    if (i <= 4) {
      for (let hr = 0; hr < 24; hr++) {
        for (const min of [0, 20, 40]) {
          const dt = new Date(d.getTime() + (hr * 60 + min) * 60000);
          let bpm = restingHr + 6;
          if (hr < 7) bpm = restingHr + 1 + Math.sin(hr) * 2;
          else if (hr >= 18 && hr < 19 && hardDay) bpm = restingHr + 86 + (rng() - 0.5) * 18;
          else if (hr >= 9 && hr <= 17) bpm = restingHr + 14 + (rng() * 14) + (lateCaffeine && hr >= 14 ? 9 : 0);
          else bpm = restingHr + 10 + rng() * 8;
          heartRateSamples.push({ time: dt.toISOString(), bpm: Math.round(bpm), source: ORIGIN });
        }
      }
    }

    // Afternoon naps
    if (i === 1 || i === 10) {
      const napStart = new Date(d.getTime() + 14 * 3600000);
      const napEnd = new Date(napStart.getTime() + 35 * 60000);
      sleepSessions.push({
        startTime: napStart.toISOString(),
        endTime: napEnd.toISOString(),
        stages: [
          { startTime: napStart.toISOString(), endTime: new Date(napStart.getTime() + 30 * 60000).toISOString(), stage: 'light' },
          { startTime: new Date(napStart.getTime() + 30 * 60000).toISOString(), endTime: napEnd.toISOString(), stage: 'awake' }
        ],
        source: ORIGIN
      });
    }

    hrvSamples.push({ time: `${dateStr}T04:15:00`, rmssdMs: hrvRmssdMs, source: ORIGIN });
    skinTempDeltas.push({ time: `${dateStr}T03:30:00`, deltaC: skinTempDeltaC, baselineC: 36.1, source: ORIGIN });

    const bedDelayMin = (isWeekend ? 65 : 0) + (prevAlcohol ? 35 : 0) + Math.round((rng() - 0.5) * 40);
    const sleepStart = new Date(d.getTime() - 60 * 60000 + bedDelayMin * 60000);
    const tibMin = Math.round((isWeekend ? 495 : 445) + (rng() - 0.5) * 55 - (prevAlcohol ? 28 : 0));
    const sleepEnd = new Date(sleepStart.getTime() + tibMin * 60000);

    const stages = [];
    let cursor = sleepStart.getTime();
    const sol = 11 + Math.round(rng() * 14);
    stages.push({ startTime: new Date(cursor).toISOString(), endTime: new Date(cursor + sol * 60000).toISOString(), stage: 'awake' });
    cursor += sol * 60000;

    let cycle = 0;
    while (cursor < sleepEnd.getTime() - 10 * 60000) {
      const remain = (sleepEnd.getTime() - cursor) / 60000;
      const push = (stage, mins) => {
        const take = Math.max(4, Math.min(remain, Math.round(mins)));
        if (cursor + take * 60000 > sleepEnd.getTime()) return false;
        stages.push({ startTime: new Date(cursor).toISOString(), endTime: new Date(cursor + take * 60000).toISOString(), stage });
        cursor += take * 60000;
        return true;
      };
      if (!push('light', 26 + rng() * 14)) break;
      const deepRatio = cycle < 2 ? 1 : 0.35;
      if (cycle < 3 && !push('deep', (24 + rng() * 12) * deepRatio)) break;
      if (!push('light', 18 + rng() * 10)) break;
      const remDur = (16 + cycle * 6 + rng() * 8) * (prevAlcohol && cycle < 2 ? 0.55 : 1);
      if (!push('rem', remDur)) break;
      if (cycle >= 1 && rng() > (prevAlcohol ? 0.35 : 0.65)) {
        if (!push('awake', 5 + rng() * 9)) break;
      }
      cycle++;
    }
    if (cursor < sleepEnd.getTime()) {
      stages.push({ startTime: new Date(cursor).toISOString(), endTime: sleepEnd.toISOString(), stage: 'light' });
    }

    const hrSamples = [];
    const totalPoints = 30;
    for (let k = 0; k < totalPoints; k++) {
      const frac = k / (totalPoints - 1);
      const t = new Date(sleepStart.getTime() + frac * (sleepEnd.getTime() - sleepStart.getTime()));
      const nadirPos = prevAlcohol ? 0.78 : 0.56;
      const curve = restingHr + 9 * Math.abs(frac - nadirPos) ** 1.4 - 2.5 + (rng() - 0.5) * 2.2;
      hrSamples.push({ time: t.toISOString(), bpm: Math.round(curve), source: ORIGIN });
    }

    sleepSessions.push({
      startTime: sleepStart.toISOString(),
      endTime: sleepEnd.toISOString(),
      stages,
      hrSamples,
      source: ORIGIN
    });

    if (hardDay) {
      const wkType = i % 8 === 1 ? 'running' : 'strength';
      const dur = wkType === 'running' ? 42 + Math.round(rng() * 25) : 52 + Math.round(rng() * 18);
      const avgHr = wkType === 'running' ? 148 + Math.round(rng() * 14) : 121 + Math.round(rng() * 10);
      const wkStart = new Date(d.getTime() + 18 * 3600000);
      workouts.push({
        startTime: wkStart.toISOString(),
        endTime: new Date(wkStart.getTime() + dur * 60000).toISOString(),
        durationMin: dur,
        type: wkType,
        title: wkType === 'running' ? 'Tempo Koşu' : 'Güç Antrenmanı',
        avgHr,
        maxHr: avgHr + 24,
        calories: Math.round(dur * (wkType === 'running' ? 11.2 : 6.8)),
        rpe: wkType === 'running' ? 7 : 6,
        exercises: wkType === 'strength' ? [
          { name: 'Squat', sets: 4, reps: 6, weightKg: 80 + Math.round((34 - i) / 7) * 2.5 },
          { name: 'Bench Press', sets: 4, reps: 8, weightKg: 65 },
          { name: 'Barbell Row', sets: 3, reps: 10, weightKg: 55 }
        ] : undefined,
        source: ORIGIN
      });
    }

    // Meal logs for postprandial correlation preview
    meals.push({
      id: `demo-meal-${dateStr}-dinner`,
      date: dateStr,
      time: lateMeal ? '21:45' : '19:00',
      tag: lateMeal ? 'heavy' : 'balanced',
      label: lateMeal ? 'Geç Akşam Yemeği' : 'Akşam Yemeği',
      source: ORIGIN
    });

    journal.push({
      date: dateStr,
      tags,
      rpe: hardDay ? 7 : (immuneEvent ? 8 : 3),
      morningFeeling: immuneEvent ? 2 : (prevAlcohol ? 3 : 4),
      note: immuneEvent ? 'Hafif kırgınlık / boğaz ağrısı (örnek senaryo)' : ''
    });
  }

  const ds = {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    sleepSessions,
    dailyMetrics,
    workouts,
    heartRateSamples,
    hrvSamples,
    skinTempDeltas,
    journal,
    meals
  };
  ds.sources = computeProvenanceAudit(ds);
  return ds;
}
