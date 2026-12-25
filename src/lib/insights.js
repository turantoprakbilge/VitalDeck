/**
 * Real Statistical Insights Engine — zero fabricated correlations, zero circular pairs!
 * Computes Pearson r, Spearman rho, exact Student-t two-tailed p-values,
 * Benjamini-Hochberg FDR q-values, and Welch's t / Cohen's d journal comparisons.
 */
import { mean, stdDev } from './science.js';
import { JOURNAL_TAGS, diffCalendarDays } from './schema.js';

function logGamma(z) {
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  z -= 1;
  let x = p[0];
  for (let i = 1; i < p.length; i++) x += p[i] / (z + i);
  const t = z + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a, b, x) {
  const MAXIT = 200;
  const EPS = 3e-7;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function betaInc(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function studentTTwoTailedP(tAbs, df) {
  if (!Number.isFinite(tAbs) || !Number.isFinite(df) || df <= 0) return null;
  const x = df / (df + tAbs * tAbs);
  return Math.max(0, Math.min(1, betaInc(df / 2, 0.5, x)));
}

function ranks(arr) {
  const indexed = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array(arr.length);
  for (let i = 0; i < indexed.length; ) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[indexed[k].i] = avgRank;
    i = j + 1;
  }
  return out;
}

export function pearsonCorrelation(xs, ys) {
  const pairs = [];
  for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
    if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) pairs.push([xs[i], ys[i]]);
  }
  const n = pairs.length;
  if (n < 7) return { n, r: null, p: null };
  const xVals = pairs.map((p) => p[0]);
  const yVals = pairs.map((p) => p[1]);
  const mx = mean(xVals);
  const my = mean(yVals);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const vx = xVals[i] - mx;
    const vy = yVals[i] - my;
    num += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  if (dx <= 1e-9 || dy <= 1e-9) return { n, r: null, p: null };
  const r = Math.max(-1, Math.min(1, num / Math.sqrt(dx * dy)));
  if (Math.abs(r) >= 0.999999) return { n, r: Number(r.toFixed(3)), p: 0 };
  const t = Math.abs(r) * Math.sqrt((n - 2) / (1 - r * r));
  const p = studentTTwoTailedP(t, n - 2);
  return { n, r: Number(r.toFixed(3)), p: Number(p.toFixed(4)) };
}

export function spearmanCorrelation(xs, ys) {
  const pairs = [];
  for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
    if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) pairs.push([xs[i], ys[i]]);
  }
  if (pairs.length < 7) return { n: pairs.length, rho: null, p: null };
  const res = pearsonCorrelation(ranks(pairs.map((p) => p[0])), ranks(pairs.map((p) => p[1])));
  return { n: res.n, rho: res.r, p: res.p };
}

function applyBenjaminiHochberg(items) {
  const valid = items.map((it, idx) => ({ idx, p: it.p })).filter((x) => Number.isFinite(x.p));
  const m = valid.length;
  if (!m) return items.map((it) => ({ ...it, q: null }));
  valid.sort((a, b) => a.p - b.p);
  const qVals = new Array(m);
  let minSoFar = 1;
  for (let i = m - 1; i >= 0; i--) {
    const q = Math.min(minSoFar, (valid[i].p * m) / (i + 1));
    minSoFar = q;
    qVals[i] = Number(Math.min(1, q).toFixed(4));
  }
  const out = items.map((it) => ({ ...it, q: null }));
  valid.forEach((v, i) => { out[v.idx].q = qVals[i]; });
  return out;
}

// Strictly non-coupled physiological pairs (removed circular sleepEfficiency → recoveryScore!)
const CORRELATION_PAIRS = [
  {
    id: 'sleep_next_hrv',
    labelTr: 'Uyku Süresi → Ertesi Gün HRV (ln)',
    labelEn: 'Sleep Duration → Next-Day HRV (ln)',
    getX: (d) => (d.sleepMin != null ? d.sleepMin / 60 : null),
    getY: (_d, next) => (next ? next.lnRmssd : null),
    lag: 1
  },
  {
    id: 'sleep_next_rhr',
    labelTr: 'Uyku Süresi → Ertesi Gün Dinlenme Nabzı',
    labelEn: 'Sleep Duration → Next-Day Resting HR',
    getX: (d) => (d.sleepMin != null ? d.sleepMin / 60 : null),
    getY: (_d, next) => (next ? next.restingHr : null),
    lag: 1
  },
  {
    id: 'trimp_next_hrv',
    labelTr: 'Günlük Efor → Ertesi Gün HRV (ln)',
    labelEn: 'Daily Load → Next-Day HRV (ln)',
    getX: (d) => (d.hasLoadData ? d.totalTrimp : null),
    getY: (_d, next) => (next ? next.lnRmssd : null),
    lag: 1
  },
  {
    id: 'trimp_next_rhr',
    labelTr: 'Günlük Efor → Ertesi Gün Dinlenme Nabzı',
    labelEn: 'Daily Load → Next-Day Resting HR',
    getX: (d) => (d.hasLoadData ? d.totalTrimp : null),
    getY: (_d, next) => (next ? next.restingHr : null),
    lag: 1
  },
  {
    id: 'steps_deep',
    labelTr: 'Günlük Adım → O Gece Derin Uyku %',
    labelEn: 'Daily Steps → Deep Sleep % That Night',
    getX: (d) => d.steps,
    getY: (_d, next) => (next ? next.deepPct : null),
    lag: 1
  },
  {
    id: 'meal_gap_rhr',
    labelTr: 'Son Öğün-Uyku Aralığı → Dinlenme Nabzı',
    labelEn: 'Last Meal-to-Bed Gap → Resting HR',
    getX: (d) => d.lastMealHoursBeforeBed,
    getY: (_d, next) => (next ? next.restingHr : null),
    lag: 1
  },
  {
    id: 'bedtime_rhr',
    labelTr: 'Yatış Saati → Dinlenme Nabzı',
    labelEn: 'Bedtime Hour → Resting HR',
    getX: (d) => {
      const h = d.sleep?.bedtimeHour;
      if (!Number.isFinite(h)) return null;
      return h < 12 ? h + 24 : h;
    },
    getY: (d) => d.restingHr,
    lag: 0
  },
  {
    id: 'temp_hrv',
    labelTr: 'Cilt Sıcaklık Sapması → HRV (ln)',
    labelEn: 'Skin Temp Deviation → HRV (ln)',
    getX: (d) => d.tempDevC,
    getY: (d) => d.lnRmssd,
    lag: 0
  },
  {
    id: 'rhr_hrv',
    labelTr: 'Dinlenme Nabzı → HRV (ln)',
    labelEn: 'Resting HR → HRV (ln)',
    getX: (d) => d.restingHr,
    getY: (d) => d.lnRmssd,
    lag: 0
  },
  {
    id: 'resp_rhr',
    labelTr: 'Solunum Hızı → Dinlenme Nabzı',
    labelEn: 'Respiratory Rate → Resting HR',
    getX: (d) => d.respiratoryRate,
    getY: (d) => d.restingHr,
    lag: 0
  }
];

export function computeCorrelationInsights(dailySeries) {
  if (!dailySeries?.length) return [];
  const raw = CORRELATION_PAIRS.map((spec) => {
    const xs = [];
    const ys = [];
    for (let i = 0; i < dailySeries.length; i++) {
      const d = dailySeries[i];
      const next = spec.lag === 1 ? dailySeries[i + 1] : d;
      if (!next) continue;
      if (spec.lag === 1 && diffCalendarDays(d.date, next.date) !== 1) continue;
      const x = spec.getX(d, next);
      const y = spec.getY(d, next);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        xs.push(x);
        ys.push(y);
      }
    }
    const pear = pearsonCorrelation(xs, ys);
    const spear = spearmanCorrelation(xs, ys);
    return {
      id: spec.id,
      labelTr: spec.labelTr,
      labelEn: spec.labelEn,
      n: pear.n,
      r: pear.r,
      rho: spear.rho,
      p: pear.p,
      sufficient: pear.n >= 7 && pear.r != null
    };
  });

  return applyBenjaminiHochberg(raw).sort((a, b) => {
    if (a.sufficient !== b.sufficient) return a.sufficient ? -1 : 1;
    return Math.abs(b.r || 0) - Math.abs(a.r || 0);
  });
}

/**
 * Within-person Journal Tag Impact Analysis (Welch's t, Cohen's d, Benjamini-Hochberg FDR q).
 * Enforces consecutive calendar days and n >= 3 per group.
 */
export function computeJournalImpacts(dailySeries) {
  if (!dailySeries || dailySeries.length < 7) return [];
  const outcomes = [
    { key: 'hrvRmssdMs', labelTr: 'HRV', labelEn: 'HRV', unit: 'ms', higherIsBetter: true },
    { key: 'restingHr', labelTr: 'Dinlenme Nabzı', labelEn: 'Resting HR', unit: 'bpm', higherIsBetter: false },
    { key: 'sleepMin', labelTr: 'Uyku Süresi', labelEn: 'Sleep Duration', unit: 'dk', higherIsBetter: true },
    { key: 'sleepEfficiencyPct', labelTr: 'Uyku Verimliliği', labelEn: 'Sleep Efficiency', unit: '%', higherIsBetter: true }
  ];

  const results = [];
  for (const tag of JOURNAL_TAGS) {
    for (const out of outcomes) {
      const withTag = [];
      const withoutTag = [];
      for (let i = 0; i < dailySeries.length - 1; i++) {
        const d = dailySeries[i];
        const next = dailySeries[i + 1];
        if (diffCalendarDays(d.date, next.date) !== 1) continue;
        const val = next[out.key];
        if (!Number.isFinite(val)) continue;
        if (d.journalTags?.includes(tag.id)) withTag.push(val);
        else withoutTag.push(val);
      }
      if (withTag.length < 3 || withoutTag.length < 3) continue;
      const m1 = mean(withTag);
      const m2 = mean(withoutTag);
      const s1 = stdDev(withTag);
      const s2 = stdDev(withoutTag);
      const v1 = (s1 * s1) / withTag.length;
      const v2 = (s2 * s2) / withoutTag.length;
      const se = Math.sqrt(v1 + v2);
      const pooledSd = Math.sqrt(((withTag.length - 1) * s1 * s1 + (withoutTag.length - 1) * s2 * s2) / (withTag.length + withoutTag.length - 2));
      const dCohen = pooledSd > 0 ? (m1 - m2) / pooledSd : 0;
      let p = null;
      if (se > 0) {
        const t = Math.abs(m1 - m2) / se;
        const df = ((v1 + v2) ** 2) / (((v1 * v1) / (withTag.length - 1)) + ((v2 * v2) / (withoutTag.length - 1)));
        p = studentTTwoTailedP(t, df);
      }
      results.push({
        id: `${tag.id}:${out.key}`,
        tagId: tag.id,
        tagTr: tag.tr,
        tagEn: tag.en,
        outcomeTr: out.labelTr,
        outcomeEn: out.labelEn,
        unit: out.unit,
        higherIsBetter: out.higherIsBetter,
        nWith: withTag.length,
        nWithout: withoutTag.length,
        meanWith: Number(m1.toFixed(1)),
        meanWithout: Number(m2.toFixed(1)),
        delta: Number((m1 - m2).toFixed(1)),
        cohenD: Number(dCohen.toFixed(2)),
        p: p != null ? Number(p.toFixed(4)) : null
      });
    }
  }
  return applyBenjaminiHochberg(results).sort((a, b) => {
    const aSig = a.q != null && a.q < 0.05 ? 2 : (a.p != null && a.p < 0.05 ? 1 : 0);
    const bSig = b.q != null && b.q < 0.05 ? 2 : (b.p != null && b.p < 0.05 ? 1 : 0);
    if (aSig !== bSig) return bSig - aSig;
    return Math.abs(b.cohenD) - Math.abs(a.cohenD);
  });
}
