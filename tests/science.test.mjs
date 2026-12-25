import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHrMax,
  computeKarvonenZones,
  computeBanisterTrimp,
  computeEdwardsTrimp,
  computeFosterSrpe,
  estimateVo2MaxUth,
  analyzeSleepSession,
  computeSleepRegularityIndex,
  buildDailySeries,
  normalCdf,
  computeBmrMifflin,
  computeVo2FitnessTier,
  computeSleepPlanner,
  computeOptimalStrainTarget,
  computeChronotype,
  computeActiveZoneMinutes,
  computePeriodComparison,
  computeStreaksAndRecords,
  computeResilienceQuadrant,
  computeIntradayArousal,
  computeStrengthVolumeLoad,
  computeCycleSummary,
  classifyBloodPressure,
  computeHealthMonitor
} from '../src/lib/science.js';
import { pearsonCorrelation, spearmanCorrelation, studentTTwoTailedP, computeCorrelationInsights, computeJournalImpacts } from '../src/lib/insights.js';
import { parseImportedHealthFile, exportDatasetToCsv } from '../src/lib/importers.js';
import { buildTelemetryContext, askScientificCoach } from '../src/lib/aiCoach.js';
import { buildAcademicDemoDataset } from '../src/lib/demoData.js';
import { compareSemver, decideUpdateAction } from '../src/lib/otaUpdater.js';

test('Tanaka (2001) HRmax and measured override', () => {
  assert.equal(computeHrMax(30).value, 187); // 208 - 21
  assert.equal(computeHrMax(30, 196).value, 196);
  assert.equal(computeHrMax(30, 196).method, 'measured');
});

test('Karvonen (1957) HRR zones calculate accurately', () => {
  const zones = computeKarvonenZones(190, 50); // HRR = 140
  assert.equal(zones.length, 5);
  assert.equal(zones[0].minBpm, 120); // 50 + 0.5*140
  assert.equal(zones[1].minBpm, 134); // 50 + 0.6*140
  assert.equal(zones[4].maxBpm, 190);
});

test('Banister (1991) TRIMP differs accurately by sex', () => {
  const m = computeBanisterTrimp({ durationMin: 60, avgHr: 150, restingHr: 50, hrMax: 190, sex: 'male' });
  const f = computeBanisterTrimp({ durationMin: 60, avgHr: 150, restingHr: 50, hrMax: 190, sex: 'female' });
  assert.ok(m > 80 && m < 130, `Unexpected male TRIMP ${m}`);
  assert.ok(f > 80 && f < 140, `Unexpected female TRIMP ${f}`);
  assert.notEqual(m, f);
});

test('Edwards (1993) and Foster (2001) sRPE', () => {
  const zones = computeKarvonenZones(190, 50);
  const ed = computeEdwardsTrimp([125, 140, 155, 170, 185], zones, 50); // 10 min in each zone
  assert.equal(ed.trimp, 150); // 10*(1+2+3+4+5)
  assert.equal(computeFosterSrpe(45, 7), 315);
});

test('Uth (2004) VO2max ratio uses exact 15.3 coefficient', () => {
  const vo2 = estimateVo2MaxUth(190, 50);
  assert.equal(vo2, Number((15.3 * 190 / 50).toFixed(1)));
});

test('Normal CDF accuracy', () => {
  assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(normalCdf(1.96) - 0.975) < 1e-3);
  assert.ok(Math.abs(normalCdf(-1.96) - 0.025) < 1e-3);
});

test('Sleep analysis handles stages, SOL, WASO, NSF criteria', () => {
  const start = new Date('2026-12-20T23:00:00Z');
  const t = (m) => new Date(start.getTime() + m * 60000).toISOString();
  const s = analyzeSleepSession({
    startTime: t(0),
    endTime: t(480),
    stages: [
      { startTime: t(0), endTime: t(15), stage: 'awake' },   // SOL 15
      { startTime: t(15), endTime: t(200), stage: 'light' },  // 185
      { startTime: t(200), endTime: t(285), stage: 'deep' },  // 85
      { startTime: t(285), endTime: t(295), stage: 'awake' }, // WASO 10 (1 awakening)
      { startTime: t(295), endTime: t(400), stage: 'rem' },   // 105
      { startTime: t(400), endTime: t(480), stage: 'light' }  // 80
    ]
  }, 7.5);
  assert.equal(s.solMin, 15);
  assert.equal(s.awakeMin, 10);
  assert.equal(s.awakenings, 1);
  assert.equal(s.tstMin, 455);
  assert.equal(s.nsfFlags.durationOk, true);
  assert.equal(s.nsfFlags.efficiencyOk, true);
  assert.equal(s.nsfFlags.wasoOk, true);
  assert.equal(s.nsfFlags.awakeningsOk, true);
  assert.equal(s.stages.length, 6);
});

test('Sleep Regularity Index (Phillips 2017) equals 100 for identical nightly schedule', () => {
  const sessions = [];
  for (let d = 1; d <= 5; d++) {
    sessions.push({
      startTime: `2026-12-0${d}T23:00:00`,
      endTime: `2026-12-0${d + 1}T07:00:00`,
      stages: []
    });
  }
  const sri = computeSleepRegularityIndex(sessions);
  assert.ok(sri && sri.sri >= 99, `Expected ~100 SRI, got ${JSON.stringify(sri)}`);
});

test('Pearson, Spearman and Student-t p-values work accurately and suppress n < 7', () => {
  assert.equal(pearsonCorrelation([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]).r, null);
  assert.equal(pearsonCorrelation([6.4, 6.4, 6.4, 6.4, 6.4, 6.4, 6.4, 6.4], [55, 56, 55, 57, 56, 55, 56, 55]).r, null);
  const pos = pearsonCorrelation([1, 2, 3, 4, 5, 6, 7, 8], [2, 4, 6, 8, 10, 12, 14, 16]);
  assert.equal(pos.r, 1);
  assert.equal(pos.p, 0);
  const sp = spearmanCorrelation([1, 2, 3, 4, 5, 6, 7], [10, 20, 40, 80, 160, 320, 640]);
  assert.equal(sp.rho, 1);
  assert.ok(Math.abs(studentTTwoTailedP(2.228, 10) - 0.05) < 0.002);
});

test('Academic demo dataset builds coherent series, flags immune spike, and finds real alcohol HRV delta', () => {
  const demo = buildAcademicDemoDataset();
  const series = buildDailySeries(demo, { age: 29, sex: 'male', targetSleepHours: 7.5 });
  assert.equal(series.length, 35);
  const alerts = series.filter((d) => d.strainAlert);
  assert.ok(alerts.length >= 1, 'Expected immune event multi-signal alert');
  const corrs = computeCorrelationInsights(series);
  assert.ok(corrs.some((c) => c.sufficient));
  const impacts = computeJournalImpacts(series);
  const alcHrv = impacts.find((i) => i.tagId === 'alcohol' && i.outcomeTr.includes('HRV'));
  assert.ok(alcHrv && alcHrv.delta < -5, `Expected negative alcohol→HRV delta, got ${JSON.stringify(alcHrv)}`);
});

test('CSV importer detects Google Takeout Fit columns cleanly', () => {
  const csv = [
    'Date,Step count,Calories (kcal),Average heart rate (bpm)',
    '2026-12-20,9420,2350,58',
    '2026-12-21,12110,2610,55'
  ].join('\n');
  const res = parseImportedHealthFile('Daily Activity Metrics.csv', csv);
  assert.equal(res.format, 'google-takeout-csv');
  assert.equal(res.dataset.dailyMetrics.length, 2);
  assert.equal(res.dataset.dailyMetrics[0].steps, 9420);
  assert.equal(res.dataset.dailyMetrics[1].restingHr, 55);
  assert.equal(res.dataset.dailyMetrics[0].totalKcal, 2350);
  assert.equal(res.dataset.dailyMetrics[0].activeKcal, undefined);
});

test('CSV importer ignores Inactive calories and export escapes quotes/formulas', () => {
  const csv = [
    'Date,Inactive calories (kcal),Calories (kcal)',
    '2026-12-22,1600,2200'
  ].join('\n');
  const res = parseImportedHealthFile('fit.csv', csv);
  assert.equal(res.dataset.dailyMetrics[0].activeKcal, undefined);
  assert.equal(res.dataset.dailyMetrics[0].totalKcal, 2200);
  const out = exportDatasetToCsv([{ date: '2026-12-22', journalTags: ['=HYPERLINK("x")'], origins: ['a"b'] }]);
  assert.ok(out.includes(`"'=HYPERLINK(""x"")"`), `Unexpected CSV escaping: ${out}`);
  assert.ok(out.includes(`"a""b"`), `Unexpected origin escaping: ${out}`);
});

test('AI Coach context suppresses statistically non-significant correlations and local briefing runs zero-key', async () => {
  const ctx = buildTelemetryContext({
    latest: { date: '2026-12-22', recoveryScore: 78, recoveryZone: 'green', recoveryComponents: [{ key: 'rhr' }], hrvRmssdMs: 55, lnRmssd: 4.0, restingHr: 54, sleepMin: 450, sleepEfficiencyPct: 90, anomalyFlags: [] },
    recentDays: [],
    correlations: [
      { id: 'noise', labelTr: 'Gürültü', labelEn: 'Noise', r: 0.42, n: 8, p: 0.31, sufficient: true },
      { id: 'real', labelTr: 'Gerçek', labelEn: 'Real', r: 0.72, n: 20, p: 0.002, sufficient: true }
    ]
  });
  assert.equal(ctx.significantCorrelations.length, 1);
  assert.equal(ctx.significantCorrelations[0].id, 'real');
  const reply = await askScientificCoach({ settings: { lang: 'en', aiProvider: 'local' }, question: 'How am I?', context: ctx });
  assert.equal(reply.provider, 'local-engine');
  assert.ok(reply.text.includes('78/100') && reply.text.includes('Real'));
});

test('Mifflin-St Jeor (1990) BMR & FRIEND VO2max tier', () => {
  assert.equal(computeBmrMifflin({ weightKg: 76, heightCm: 180, age: 29, sex: 'male' }), 1745);
  assert.equal(computeBmrMifflin({ weightKg: 60, heightCm: 165, age: 29, sex: 'female' }), 1325);
  const tier = computeVo2FitnessTier(55, 29, 'male');
  assert.ok(tier && tier.tierEn.includes('Superior'));
});

test('WHOOP Sleep Planner, Optimal Strain, Rest Mode & Chronotype', () => {
  const planner = computeSleepPlanner({ day: { totalTrimp: 100, napMin: 0 }, sleepDebt: { debtMinutes: 120 }, targetSleepHours: 7.5, targetWakeTime: '07:00' });
  assert.ok(planner.peakMin > 450 && planner.performMin < planner.peakMin);
  assert.equal(computeOptimalStrainTarget('green', false).high, 17.5);
  assert.equal(computeOptimalStrainTarget('green', true).high, 6.5);
  const ct = computeChronotype({ msfScFormatted: '04:00' });
  assert.ok(ct && ct.caffeineCutoff && ct.morningLight);
});

test('Oppo Watch X3 real-world dataset WITHOUT HRV or sleep stages computes Recovery, AZM, Period Report & Intraday Arousal', () => {
  const dailyMetrics = [];
  const sleepSessions = [];
  const heartRateSamples = [];
  for (let i = 15; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    const date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    dailyMetrics.push({ date, restingHr: 54 + (i % 3), respiratoryRate: 14.5, steps: 9200, origins: ['com.heytap.health.international'] });
    sleepSessions.push({ startTime: `${date}T00:00:00`, endTime: `${date}T07:30:00`, stages: [], source: 'com.heytap.health.international' });
    if (i === 0) {
      for (let h = 0; h < 24; h++) {
        heartRateSamples.push({ time: `${date}T${String(h).padStart(2, '0')}:15:00`, bpm: h < 7 ? 52 : (h === 18 ? 142 : 74), source: 'com.heytap.health.international' });
      }
    }
  }
  const ds = { dailyMetrics, sleepSessions, workouts: [], hrvSamples: [], skinTempDeltas: [], heartRateSamples, journal: [] };
  const series = buildDailySeries(ds, { age: 29, sex: 'male', targetSleepHours: 7.5, stepsGoal: 8500 });
  const latest = series[series.length - 1];
  assert.ok(latest.recoveryScore != null && latest.recoveryScore > 0, `Expected valid recovery without HRV, got ${latest.recoveryScore}`);
  assert.equal(latest.recoveryComponents.length, 3); // RHR + Sleep + Resp
  const arousal = computeIntradayArousal(heartRateSamples, latest.date, latest.restingHr);
  assert.ok(arousal && arousal.points.length === 24 && arousal.maxBpm === 142);
  const p7 = computePeriodComparison(series, 7);
  assert.equal(p7.length, 8);
  const sr = computeStreaksAndRecords(series, { stepsGoal: 8500 });
  assert.ok(sr.streaks.sleepStreak >= 15 && sr.streaks.stepsStreak >= 15);
  assert.ok(computeActiveZoneMinutes(series).weeklyAzm >= 0);
  const rq = computeResilienceQuadrant(latest);
  assert.ok(rq && rq.labelEn);
  // CRITICAL: Without sleep stages / awake intervals, efficiency MUST be null (never fabricated 100%!)
  assert.equal(latest.sleepEfficiencyPct, null);
  assert.equal(latest.sleep.nsfFlags.efficiencyOk, null);
});

test('Trailing post-wake awake stage does not inflate WASO or awakening count', () => {
  const start = new Date('2026-12-20T23:00:00Z');
  const t = (m) => new Date(start.getTime() + m * 60000).toISOString();
  const s = analyzeSleepSession({
    startTime: t(0),
    endTime: t(480),
    stages: [
      { startTime: t(0), endTime: t(10), stage: 'awake' },
      { startTime: t(10), endTime: t(450), stage: 'light' },
      { startTime: t(450), endTime: t(480), stage: 'awake_in_bed' }
    ]
  }, 7.5);
  assert.equal(s.solMin, 10);
  assert.equal(s.awakeMin, 0);
  assert.equal(s.trailingAwakeMin, 30);
  assert.equal(s.awakenings, 0);
});

test('Strength volume load, Cycle tracking, BP classification & Health Monitor', () => {
  const vol = computeStrengthVolumeLoad([
    { name: 'Squat', sets: 4, reps: 5, weightKg: 100 },
    { name: 'Row', sets: 3, reps: 10, weightKg: 60 }
  ]);
  assert.equal(vol.totalSets, 7);
  assert.equal(vol.totalVolumeKg, 3800);
  assert.equal(classifyBloodPressure(118, 76).labelEn, 'Normal');
  assert.equal(classifyBloodPressure(135, 85).labelEn, 'High Stage 1');
  const cyc = computeCycleSummary([
    { date: '2026-11-20', cycleStart: true, tempDevC: -0.1 },
    { date: '2026-12-18', cycleStart: true, tempDevC: -0.2 },
    { date: '2026-12-24', cycleStart: false, tempDevC: 0.3 }
  ]);
  assert.equal(cyc.estimatedLengthDays, 28);
  assert.equal(cyc.cycleDay, 7);
  const hm = computeHealthMonitor({ restingHr: 54, zRhr: 0.2, baselines: { rhr: 53 } });
  assert.equal(hm.length, 5);
  assert.equal(hm[0].status, 'ok');
});

test('Intraday arousal keeps full 24h span when downsampling >180 points', () => {
  const pts = [];
  for (let m = 0; m < 1440; m += 5) {
    const h = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    pts.push({ time: `2026-12-20T${h}:${mm}:00`, bpm: m < 400 ? 52 : (m === 1080 ? 155 : 70) });
  }
  const arousal = computeIntradayArousal(pts, '2026-12-20', 55);
  assert.equal(arousal.points.length, 180);
  assert.equal(arousal.sampleCount, 288);
  assert.ok(new Date(arousal.points[0].time).getHours() === 0);
  assert.ok(new Date(arousal.points[arousal.points.length - 1].time).getHours() === 23);
  assert.equal(arousal.maxBpm, 155);
});

test('WHOOP CSV & Oura JSON importers parse cleanly including sleep stages', () => {
  const whoopCsv = [
    'Cycle start time,Recovery score %,Resting heart rate (bpm),Heart rate variability (ms),Asleep duration (min),Deep (SWS) duration (min),REM duration (min),Light sleep duration (min)',
    '2026-12-20 00:10:00,82,53,71,440,85,105,250'
  ].join('\n');
  const wr = parseImportedHealthFile('physiological_cycles.csv', whoopCsv);
  assert.equal(wr.format, 'whoop-csv');
  assert.equal(wr.dataset.dailyMetrics[0].restingHr, 53);
  assert.equal(wr.dataset.dailyMetrics[0].hrvRmssdMs, 71);
  assert.equal(wr.dataset.sleepSessions.length, 1);
  assert.ok(wr.dataset.sleepSessions[0].stages.length >= 3);

  const ouraJson = JSON.stringify({
    daily_activity: [{ day: '2026-12-21', steps: 9800, active_calories: 420 }],
    daily_readiness: [{ day: '2026-12-21', temperature_deviation: 0.15 }],
    sleep: [{
      day: '2026-12-21',
      bedtime_start: '2026-12-20T23:30:00+01:00',
      bedtime_end: '2026-12-21T07:15:00+01:00',
      deep_sleep_duration: 5400,
      rem_sleep_duration: 6300,
      light_sleep_duration: 14400,
      awake_time: 900,
      lowest_heart_rate: 51,
      average_hrv: 68,
      average_breath: 14.2
    }]
  });
  const or = parseImportedHealthFile('oura-export.json', ouraJson);
  assert.equal(or.format, 'oura-json');
  assert.equal(or.dataset.dailyMetrics[0].steps, 9800);
  assert.equal(or.dataset.dailyMetrics[0].restingHr, 51);
  assert.equal(or.dataset.sleepSessions[0].stages.length, 5);
});

test('Calendar gaps break streaks properly', () => {
  const sr = computeStreaksAndRecords([
    { date: '2026-12-10', sleepMin: 460, steps: 9000, journalTags: ['magnesium'] },
    { date: '2026-12-15', sleepMin: 460, steps: 9000, journalTags: ['magnesium'] }
  ], { stepsGoal: 8500 });
  assert.equal(sr.streaks.sleepStreak, 1);
  assert.equal(sr.streaks.stepsStreak, 1);
  assert.equal(sr.streaks.journalStreak, 1);
});

test('Local AI briefing contains zero paper names, author citations, or DOIs', async () => {
  const demo = buildAcademicDemoDataset();
  const series = buildDailySeries(demo, { age: 29, sex: 'male', targetSleepHours: 7.5 });
  const ctx = buildTelemetryContext({ latest: series[series.length - 1], recentDays: series, sleepDebt: { debtMinutes: 90, nightsSampled: 14 }, sri: { sri: 81 }, correlations: [], journalImpacts: [] });
  const reply = await askScientificCoach({ settings: { lang: 'tr', aiProvider: 'local' }, question: 'Durumum nasıl?', context: ctx });
  const forbidden = /(et al|doi:|Plews|Shaffer|Ginsberg|Watson|Ohayon|Van Dongen|Phillips|Roenneberg|Chinoy|Zambotti|Tanaka|Karvonen|Banister|Edwards|Foster|Gabbett|Impellizzeri|Uth|Mifflin|Kaminsky|Zaccaro|FRIEND)/i;
  assert.ok(!forbidden.test(reply.text), `Unexpected paper/citation found in local briefing: ${reply.text}`);
});

test('Hybrid OTA semver compare and update routing enforce SHA-256 & minNativeVersionCode', () => {
  assert.equal(compareSemver('1.3.0', '1.2.9'), 1);
  assert.equal(compareSemver('v1.3.0', '1.3.0'), 0);
  const validSha = 'a'.repeat(64);
  const webDec = decideUpdateAction({
    currentWebVersion: '1.3.0',
    nativeVersionCode: 10300,
    apkInfo: { version: '1.3.0', versionCode: 10300 },
    webOtaInfo: { webVersion: '1.3.1', webBundleUrl: 'https://github.com/x/y.zip', webBundleSha256: validSha, minNativeVersionCode: 10300 }
  });
  assert.equal(webDec.action, 'web-ota');

  // Missing SHA-256 MUST NOT permit Web OTA
  const noSha = decideUpdateAction({
    currentWebVersion: '1.3.0',
    nativeVersionCode: 10300,
    apkInfo: { version: '1.3.0', versionCode: 10300 },
    webOtaInfo: { webVersion: '1.3.1', webBundleUrl: 'https://github.com/x/y.zip', webBundleSha256: 'bad' }
  });
  assert.equal(noSha.action, 'up-to-date');

  // Higher minNativeVersionCode MUST route to APK update
  const apkReq = decideUpdateAction({
    currentWebVersion: '1.3.0',
    nativeVersionCode: 10300,
    apkInfo: { version: '1.4.0', versionCode: 10400, apkUrl: 'https://github.com/x/app.apk' },
    webOtaInfo: { webVersion: '1.4.0', webBundleUrl: 'https://github.com/x/y.zip', webBundleSha256: validSha, minNativeVersionCode: 10400 }
  });
  assert.equal(apkReq.action, 'apk-required');
});
