/**
 * Universal Health Data Importer & Exporter.
 * Supports:
 *  1) VitalDeck native JSON snapshot (full round-trip incl. meals & strength sets)
 *  2) Oura Ring JSON/CSV exports (daily_readiness, daily_sleep, daily_activity, sleep, heartrate)
 *  3) WHOOP CSV exports (physiological_cycles.csv, sleeps.csv, workouts.csv)
 *  4) Health Connect Export JSON (records / arrays)
 *  5) Google Takeout (Fit / Daily Activity Metrics CSV)
 *  6) OHealth / HeyTap flexible CSV/JSON (auto column-alias detection + deep/rem/light stage reconstruction)
 */
import { createEmptyDataset, localDateKey } from './schema.js';

function parseCsvLine(line, delimiter = ',') {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseCsv(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { headers: [], rows: [] };
  const first = lines[0];
  const delimiter = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const headers = parseCsvLine(first, delimiter);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseCsvLine(lines[i], delimiter);
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = vals[idx] ?? ''; });
    rows.push(obj);
  }
  return { headers, rows };
}

function toNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).replace(',', '.').trim();
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function findCol(headers, patterns) {
  const lower = headers.map((h) => ({ raw: h, l: h.toLowerCase() }));
  for (const p of patterns) {
    const hit = lower.find((h) => p.test(h.l));
    if (hit) return hit.raw;
  }
  return null;
}

function buildReconstructedStages(startMs, { awakeMin = 0, lightMin = 0, deepMin = 0, remMin = 0 }) {
  const stages = [];
  let cursor = startMs;
  const push = (stage, mins) => {
    const dur = Math.max(0, Math.round(mins));
    if (dur <= 0) return;
    stages.push({
      startTime: new Date(cursor).toISOString(),
      endTime: new Date(cursor + dur * 60000).toISOString(),
      stage
    });
    cursor += dur * 60000;
  };
  // Approximate ordered summary block when raw epoch timeline isn't provided in CSV
  if (lightMin > 0) push('light', lightMin * 0.45);
  if (deepMin > 0) push('deep', deepMin);
  if (awakeMin > 0) push('awake', awakeMin);
  if (remMin > 0) push('rem', remMin);
  if (lightMin > 0) push('light', lightMin * 0.55);
  return stages;
}

function parseTimestampSafe(v) {
  if (!v) return null;
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return localDateKey(s);
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? null : localDateKey(dt);
}

export function parseImportedHealthFile(fileName, content) {
  const nameLower = String(fileName || '').toLowerCase();
  const ext = nameLower.split('.').pop();
  const trimmed = String(content || '').trim();
  if (!trimmed) throw new Error('Dosya boş / Empty file');

  if (ext === 'json' || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const data = JSON.parse(trimmed);

    // 1. VitalDeck native snapshot
    if (data && typeof data === 'object' && !Array.isArray(data) && (Array.isArray(data.dailyMetrics) || Array.isArray(data.sleepSessions) || Array.isArray(data.meals))) {
      return {
        format: 'vitaldeck-json',
        dataset: {
          ...createEmptyDataset(),
          ...data,
          dailyMetrics: data.dailyMetrics || [],
          sleepSessions: data.sleepSessions || [],
          workouts: data.workouts || [],
          hrvSamples: data.hrvSamples || [],
          skinTempDeltas: data.skinTempDeltas || [],
          heartRateSamples: data.heartRateSamples || [],
          journal: data.journal || [],
          meals: data.meals || []
        },
        summary: {
          daily: (data.dailyMetrics || []).length,
          sleep: (data.sleepSessions || []).length,
          workouts: (data.workouts || []).length,
          hrv: (data.hrvSamples || []).length
        }
      };
    }

    // 2. Oura Ring export JSON ({ sleep: [...], daily_activity: [...], daily_readiness: [...], heartrate: [...] })
    if (data && typeof data === 'object' && !Array.isArray(data) && (data.sleep || data.daily_activity || data.daily_readiness || data.heartrate)) {
      const ds = createEmptyDataset();
      const origin = 'oura-json';
      const byDate = new Map();
      const ensure = (d) => {
        if (!byDate.has(d)) byDate.set(d, { date: d, source: origin });
        return byDate.get(d);
      };
      for (const act of data.daily_activity || []) {
        const d = parseTimestampSafe(act.day);
        if (!d) continue;
        const row = ensure(d);
        if (act.steps != null) row.steps = Math.round(act.steps);
        if (act.active_calories != null) row.activeKcal = Math.round(act.active_calories);
        if (act.total_calories != null) row.totalKcal = Math.round(act.total_calories);
        if (act.equivalent_walking_distance != null) row.distanceMeters = Math.round(act.equivalent_walking_distance);
      }
      for (const rd of data.daily_readiness || []) {
        const d = parseTimestampSafe(rd.day);
        if (!d) continue;
        const row = ensure(d);
        if (rd.temperature_deviation != null) row.skinTempDeltaC = Number(rd.temperature_deviation);
      }
      for (const sl of data.sleep || []) {
        if (sl.bedtime_start && sl.bedtime_end) {
          const sMs = new Date(sl.bedtime_start).getTime();
          const deepMin = (sl.deep_sleep_duration || 0) / 60;
          const remMin = (sl.rem_sleep_duration || 0) / 60;
          const lightMin = (sl.light_sleep_duration || 0) / 60;
          const awakeMin = (sl.awake_time || 0) / 60;
          const stages = (deepMin + remMin + lightMin) > 0
            ? buildReconstructedStages(sMs, { awakeMin, lightMin, deepMin, remMin })
            : [];
          ds.sleepSessions.push({ startTime: sl.bedtime_start, endTime: sl.bedtime_end, stages, source: origin });
        }
        const d = parseTimestampSafe(sl.day || sl.bedtime_end);
        if (d) {
          const row = ensure(d);
          if (sl.lowest_heart_rate != null) row.restingHr = Number(sl.lowest_heart_rate);
          if (sl.average_hrv != null) {
            row.hrvRmssdMs = Number(sl.average_hrv);
            ds.hrvSamples.push({ time: sl.bedtime_end || `${d}T05:00:00`, rmssdMs: Number(sl.average_hrv), source: origin });
          }
          if (sl.average_breath != null) row.respiratoryRate = Number(sl.average_breath);
        }
      }
      for (const hr of data.heartrate || []) {
        if (hr.timestamp && Number.isFinite(hr.bpm)) {
          ds.heartRateSamples.push({ time: hr.timestamp, bpm: Math.round(hr.bpm), source: origin });
        }
      }
      ds.dailyMetrics = Array.from(byDate.values());
      return {
        format: origin,
        dataset: ds,
        summary: { daily: ds.dailyMetrics.length, sleep: ds.sleepSessions.length, workouts: ds.workouts.length, hrv: ds.hrvSamples.length }
      };
    }

    // 3. Health Connect Export JSON / Generic array of records
    const arr = Array.isArray(data) ? data : (data.records || data.data || data['Data Points'] || []);
    if (Array.isArray(arr) && arr.length > 0) {
      const ds = createEmptyDataset();
      const origin = nameLower.includes('ohealth') ? 'ohealth-json' : 'json-import';
      for (const rec of arr) {
        const date = parseTimestampSafe(rec.date || rec.day || rec.time || rec.startTime || rec.timestamp);
        if (!date) continue;
        if (rec.heartRateVariabilityMillis != null || rec.rmssdMs != null) {
          ds.hrvSamples.push({ time: rec.time || `${date}T05:00:00`, rmssdMs: Number(rec.heartRateVariabilityMillis ?? rec.rmssdMs), source: origin });
        } else if (rec.stages || rec.sleepStages || (rec.endTime && rec.type === 'sleep')) {
          ds.sleepSessions.push({
            startTime: rec.startTime,
            endTime: rec.endTime,
            stages: rec.stages || rec.sleepStages || [],
            source: origin
          });
        } else if (rec.bpm != null && rec.time) {
          ds.heartRateSamples.push({ time: rec.time, bpm: Number(rec.bpm), source: origin });
        } else {
          const row = { date, source: origin };
          if (rec.steps != null) row.steps = Number(rec.steps);
          if (rec.restingHr != null || rec.bpm != null) row.restingHr = Number(rec.restingHr ?? rec.bpm);
          if (rec.spo2Pct != null || rec.percentage != null) row.spo2Pct = Number(rec.spo2Pct ?? rec.percentage);
          if (rec.respiratoryRate != null) row.respiratoryRate = Number(rec.respiratoryRate);
          if (rec.skinTempDeltaC != null) row.skinTempDeltaC = Number(rec.skinTempDeltaC);
          if (rec.vo2Max != null) row.vo2Max = Number(rec.vo2Max);
          if (rec.activeKcal != null) row.activeKcal = Number(rec.activeKcal);
          ds.dailyMetrics.push(row);
        }
      }
      return {
        format: origin,
        dataset: ds,
        summary: { daily: ds.dailyMetrics.length, sleep: ds.sleepSessions.length, workouts: ds.workouts.length, hrv: ds.hrvSamples.length }
      };
    }
    throw new Error('Tanınmayan JSON şeması / Unrecognized JSON schema');
  }

  // CSV parser (WHOOP, Oura, Google Takeout Fit, OHealth, Health Connect CSV)
  const { headers, rows } = parseCsv(trimmed);
  if (!headers.length || !rows.length) throw new Error('CSV satır bulunamadı / No CSV rows found');

  const hJoined = headers.join(' ');
  const isWhoop = /cycle start time|heart rate variability \(ms\)|resting heart rate \(bpm\)|asleep duration \(min\)|workout start time/i.test(hJoined);
  const isOura = /temperature_deviation|readiness score|total sleep duration|average_hrv|bedtime_start/i.test(hJoined);
  const isTakeout = /step count|average heart rate/i.test(hJoined);

  // Special WHOOP Workouts CSV handling
  if (isWhoop && /workout start time/i.test(hJoined)) {
    const ds = createEmptyDataset();
    const sCol = findCol(headers, [/workout start time/]);
    const eCol = findCol(headers, [/workout end time/]);
    const tCol = findCol(headers, [/activity name/, /sport/]);
    const dCol = findCol(headers, [/duration \(min\)/]);
    const avgCol = findCol(headers, [/average hr/]);
    const maxCol = findCol(headers, [/max hr/]);
    const calCol = findCol(headers, [/energy burned/]);
    for (const r of rows) {
      if (!r[sCol]) continue;
      const start = new Date(r[sCol]);
      if (Number.isNaN(start.getTime())) continue;
      const end = eCol && r[eCol] ? new Date(r[eCol]) : null;
      const dur = dCol ? toNum(r[dCol]) : (end ? (end - start) / 60000 : null);
      if (!dur || dur <= 0) continue;
      ds.workouts.push({
        startTime: start.toISOString(),
        endTime: end && !Number.isNaN(end.getTime()) ? end.toISOString() : new Date(start.getTime() + dur * 60000).toISOString(),
        durationMin: Math.round(dur),
        type: (r[tCol] || 'workout').toLowerCase(),
        title: r[tCol] || 'Workout',
        avgHr: avgCol ? toNum(r[avgCol]) : null,
        maxHr: maxCol ? toNum(r[maxCol]) : null,
        calories: calCol ? Math.round(toNum(r[calCol]) || 0) || null : null,
        source: 'whoop-csv'
      });
    }
    return {
      format: 'whoop-workouts-csv',
      dataset: ds,
      summary: { daily: 0, sleep: 0, workouts: ds.workouts.length, hrv: 0 }
    };
  }

  const dateCol = findCol(headers, [/^cycle start time$/, /^wake onset$/, /^date$/, /^day$/, /tarih/, /datum/, /bedtime_start/, /time/, /timestamp/]);
  if (!dateCol) throw new Error('Tarih sütunu bulunamadı / Date column not found');

  const cols = {
    steps: findCol(headers, [/step count/, /^steps?$/, /adım/, /schritte/]),
    activeKcal: findCol(headers, [/\bactive\b.*cal/, /aktif.*kcal/]),
    totalKcal: findCol(headers, [/energy burned \(cal\)/, /total.*cal/, /^(?!.*inactive).*calories \(kcal\)/, /^calories$/i, /kalori/]),
    distance: findCol(headers, [/distance \(m\)/, /^distance$/, /mesafe/]),
    restingHr: findCol(headers, [/resting heart rate/, /resting.*heart/, /average heart rate/, /lowest.*heart/, /^rhr$/, /istirahat/]),
    hrv: findCol(headers, [/heart rate variability/, /average_hrv/, /hrv/, /rmssd/]),
    spo2: findCol(headers, [/blood oxygen/, /spo2/, /oxygen/, /oksijen/]),
    resp: findCol(headers, [/respiratory rate/, /average_breath/, /respirat/, /solunum/]),
    temp: findCol(headers, [/skin temp/, /temperature_deviation/, /wrist.*temp/, /delta.*t/, /sıcaklık/]),
    weight: findCol(headers, [/weight/, /kilo/]),
    vo2: findCol(headers, [/vo2/]),
    sleepMin: findCol(headers, [/asleep duration \(min\)/, /total sleep duration/, /sleep.*duration/, /asleep.*min/, /total sleep/, /uyku/]),
    deepMin: findCol(headers, [/deep.*duration/, /deep.*sleep/, /derin/]),
    remMin: findCol(headers, [/rem.*duration/, /rem.*sleep/, /\brem\b/]),
    lightMin: findCol(headers, [/light.*duration/, /light.*sleep/, /hafif/]),
    awakeMin: findCol(headers, [/awake.*duration/, /awake_time/, /waso/]),
    sleepOnset: findCol(headers, [/sleep onset/, /bedtime_start/]),
    wakeOnset: findCol(headers, [/wake onset/, /bedtime_end/])
  };

  const origin = isWhoop ? 'whoop-csv' : isOura ? 'oura-csv' : isTakeout ? 'google-takeout-csv' : (nameLower.includes('ohealth') ? 'ohealth-csv' : 'csv-import');
  const ds = createEmptyDataset();

  for (const r of rows) {
    const date = parseTimestampSafe(r[dateCol]);
    if (!date) continue;
    const entry = { date, source: origin };
    let hasField = false;
    const mapField = (k, col, transform = (x) => x) => {
      if (!col) return;
      const n = toNum(r[col]);
      if (n != null) { entry[k] = transform(n); hasField = true; }
    };
    mapField('steps', cols.steps, Math.round);
    mapField('activeKcal', cols.activeKcal, Math.round);
    mapField('totalKcal', cols.totalKcal, Math.round);
    mapField('distanceMeters', cols.distance, Math.round);
    mapField('restingHr', cols.restingHr, (n) => Number(n.toFixed(1)));
    mapField('hrvRmssdMs', cols.hrv, (n) => Number(n.toFixed(1)));
    mapField('spo2Pct', cols.spo2, (n) => Number(n.toFixed(1)));
    mapField('respiratoryRate', cols.resp, (n) => Number(n.toFixed(1)));
    mapField('skinTempDeltaC', cols.temp, (n) => Number(n.toFixed(2)));
    mapField('weightKg', cols.weight, (n) => Number(n.toFixed(1)));
    mapField('vo2Max', cols.vo2, (n) => Number(n.toFixed(1)));
    if (entry.hrvRmssdMs != null) {
      ds.hrvSamples.push({ time: `${date}T05:00:00`, rmssdMs: entry.hrvRmssdMs, source: origin });
    }
    if (hasField) ds.dailyMetrics.push(entry);

    // Reconstruct sleep session + stages (fixes previously unused deep/rem/light columns!)
    const sleepVal = cols.sleepMin ? toNum(r[cols.sleepMin]) : null;
    const rawOnset = cols.sleepOnset && r[cols.sleepOnset] ? new Date(r[cols.sleepOnset]) : null;
    const rawWake = cols.wakeOnset && r[cols.wakeOnset] ? new Date(r[cols.wakeOnset]) : null;
    const toMins = (v) => {
      if (v == null || v <= 0) return 0;
      if (v > 100000) return v / 60000; // ms
      if (v > 600 && /duration/i.test(cols.sleepMin || '')) return v / 60; // seconds (Oura)
      if (v <= 16) return v * 60; // hours
      return v; // minutes
    };
    const deepMin = cols.deepMin ? toMins(toNum(r[cols.deepMin])) : 0;
    const remMin = cols.remMin ? toMins(toNum(r[cols.remMin])) : 0;
    const lightMin = cols.lightMin ? toMins(toNum(r[cols.lightMin])) : 0;
    const awakeMin = cols.awakeMin ? toMins(toNum(r[cols.awakeMin])) : 0;
    const totalMin = sleepVal != null ? toMins(sleepVal) : (deepMin + remMin + lightMin);

    if (totalMin > 30 || (rawOnset && rawWake && !Number.isNaN(rawOnset.getTime()) && !Number.isNaN(rawWake.getTime()))) {
      const end = rawWake && !Number.isNaN(rawWake.getTime()) ? rawWake : new Date(`${date}T07:00:00`);
      const start = rawOnset && !Number.isNaN(rawOnset.getTime()) ? rawOnset : new Date(end.getTime() - (totalMin + awakeMin) * 60000);
      if (end > start) {
        const stages = (deepMin + remMin + lightMin) > 0
          ? buildReconstructedStages(start.getTime(), { awakeMin, lightMin, deepMin, remMin })
          : [];
        ds.sleepSessions.push({ startTime: start.toISOString(), endTime: end.toISOString(), stages, source: origin });
      }
    }
  }

  return {
    format: origin,
    detectedColumns: Object.entries(cols).filter(([, v]) => v).map(([k, v]) => `${k}←${v}`),
    dataset: ds,
    summary: { daily: ds.dailyMetrics.length, sleep: ds.sleepSessions.length, workouts: ds.workouts.length, hrv: ds.hrvSamples.length }
  };
}

export function exportDatasetToCsv(dailySeries) {
  const escCsv = (val) => {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const header = [
    'date', 'recovery_score', 'sleep_hours', 'sleep_efficiency_pct', 'deep_pct', 'rem_pct',
    'hrv_rmssd_ms', 'ln_rmssd', 'resting_hr', 'spo2_pct', 'resp_rate', 'skin_temp_dev_c',
    'steps', 'active_kcal', 'workout_trimp', 'total_trimp', 'day_strain', 'acwr', 'vo2_max',
    'hydration_ml', 'last_meal_gap_h', 'journal_tags', 'origins'
  ];
  const lines = [header.join(',')];
  for (const d of dailySeries || []) {
    lines.push([
      d.date,
      d.recoveryScore ?? '',
      d.sleepMin != null ? (d.sleepMin / 60).toFixed(2) : '',
      d.sleepEfficiencyPct ?? '',
      d.deepPct ?? '',
      d.remPct ?? '',
      d.hrvRmssdMs ?? '',
      d.lnRmssd ?? '',
      d.restingHr ?? '',
      d.spo2Pct ?? '',
      d.respiratoryRate ?? '',
      d.tempDevC ?? '',
      d.steps ?? '',
      d.activeKcal ?? '',
      d.workoutTrimp ?? '',
      d.totalTrimp ?? '',
      d.dayStrain ?? '',
      d.acwr ?? '',
      d.vo2Max ?? '',
      d.hydrationMl ?? '',
      d.lastMealHoursBeforeBed ?? '',
      escCsv((d.journalTags || []).join(';')),
      escCsv((d.origins || []).join(';'))
    ].join(','));
  }
  return lines.join('\n');
}
