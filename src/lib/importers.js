/**
 * Universal Health Data Importer & Exporter.
 * Supports:
 * 1) VitalDeck native JSON snapshot (full round-trip)
 * 2) Health Connect Export JSON (records / arrays)
 * 3) Google Takeout (Fit / Daily Activity Metrics CSV)
 * 4) OHealth / HeyTap flexible CSV/JSON (auto column-alias detection)
 */
import { createEmptyDataset, isoDateKey } from './schema.js';

function parseCsvLine(line, delimiter = ',') {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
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
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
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

export function parseImportedHealthFile(fileName, content) {
  const ext = String(fileName || '').toLowerCase().split('.').pop();
  const trimmed = String(content || '').trim();
  if (!trimmed) throw new Error('Dosya boş / Empty file');

  if (ext === 'json' || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const data = JSON.parse(trimmed);
    // 1. VitalDeck snapshot format
    if (data && typeof data === 'object' && (Array.isArray(data.dailyMetrics) || Array.isArray(data.sleepSessions))) {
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
          journal: data.journal || []
        },
        summary: {
          daily: (data.dailyMetrics || []).length,
          sleep: (data.sleepSessions || []).length,
          workouts: (data.workouts || []).length,
          hrv: (data.hrvSamples || []).length
        }
      };
    }

    // 2. Google Takeout Fit JSON or array of records
    const arr = Array.isArray(data) ? data : (data.records || data.data || data['Data Points'] || []);
    if (Array.isArray(arr) && arr.length > 0) {
      const ds = createEmptyDataset();
      const origin = fileName.toLowerCase().includes('ohealth') ? 'ohealth-json' : 'json-import';
      for (const rec of arr) {
        const date = isoDateKey(rec.date || rec.time || rec.startTime || rec.timestamp);
        if (!date) continue;
        if (rec.heartRateVariabilityMillis != null || rec.rmssdMs != null) {
          ds.hrvSamples.push({ time: rec.time || `${date}T05:00:00Z`, rmssdMs: Number(rec.heartRateVariabilityMillis ?? rec.rmssdMs), source: origin });
        } else if (rec.stages || rec.sleepStages || (rec.endTime && rec.type === 'sleep')) {
          ds.sleepSessions.push({
            startTime: rec.startTime,
            endTime: rec.endTime,
            stages: rec.stages || rec.sleepStages || [],
            source: origin
          });
        } else {
          const row = { date, source: origin };
          if (rec.steps != null) row.steps = Number(rec.steps);
          if (rec.restingHr != null || rec.bpm != null) row.restingHr = Number(rec.restingHr ?? rec.bpm);
          if (rec.spo2Pct != null || rec.percentage != null) row.spo2Pct = Number(rec.spo2Pct ?? rec.percentage);
          if (rec.vo2Max != null) row.vo2Max = Number(rec.vo2Max);
          if (rec.activeKcal != null) row.activeKcal = Number(rec.activeKcal);
          ds.dailyMetrics.push(row);
        }
      }
      return {
        format: origin,
        dataset: ds,
        summary: {
          daily: ds.dailyMetrics.length,
          sleep: ds.sleepSessions.length,
          workouts: ds.workouts.length,
          hrv: ds.hrvSamples.length
        }
      };
    }
    throw new Error('Tanınmayan JSON şeması / Unrecognized JSON schema');
  }

  // CSV parser (Google Takeout Fit Daily Activity Metrics / OHealth / Health Connect CSV)
  const { headers, rows } = parseCsv(trimmed);
  if (!headers.length || !rows.length) throw new Error('CSV satır bulunamadı / No CSV rows found');

  const dateCol = findCol(headers, [/^date$/, /tarih/, /datum/, /^day$/, /time/, /timestamp/]);
  if (!dateCol) throw new Error('Tarih sütunu bulunamadı / Date column not found');

  const cols = {
    steps: findCol(headers, [/step count/, /^steps?$/, /adım/, /schritte/]),
    activeKcal: findCol(headers, [/\bactive\b.*cal/, /aktif.*kcal/]),
    totalKcal: findCol(headers, [/total.*cal/, /^(?!.*inactive).*calories \(kcal\)/, /^calories$/i, /kalori/]),
    distance: findCol(headers, [/distance \(m\)/, /^distance$/, /mesafe/]),
    restingHr: findCol(headers, [/resting.*heart/, /average heart rate/, /^rhr$/, /istirahat/]),
    hrv: findCol(headers, [/hrv/, /rmssd/]),
    spo2: findCol(headers, [/spo2/, /oxygen/, /oksijen/]),
    resp: findCol(headers, [/respirat/, /solunum/]),
    temp: findCol(headers, [/skin.*temp/, /wrist.*temp/, /delta.*t/, /sıcaklık/]),
    weight: findCol(headers, [/weight/, /kilo/]),
    vo2: findCol(headers, [/vo2/]),
    sleepMin: findCol(headers, [/sleep.*duration/, /asleep.*min/, /total sleep/, /uyku/]),
    deepMin: findCol(headers, [/deep.*sleep/, /derin/]),
    remMin: findCol(headers, [/rem.*sleep/, /\brem\b/]),
    lightMin: findCol(headers, [/light.*sleep/, /hafif/])
  };

  const isTakeout = /step count|average heart rate/i.test(headers.join(' '));
  const origin = isTakeout ? 'google-takeout-csv' : (fileName.toLowerCase().includes('ohealth') ? 'ohealth-csv' : 'csv-import');
  const ds = createEmptyDataset();

  for (const r of rows) {
    const date = isoDateKey(r[dateCol]);
    if (!date) continue;
    const entry = { date, source: origin };
    let hasField = false;
    const mapField = (k, col, transform = (x) => x) => {
      if (!col) return;
      const n = toNum(r[col]);
      if (n != null) {
        entry[k] = transform(n);
        hasField = true;
      }
    };
    mapField('steps', cols.steps, Math.round);
    mapField('activeKcal', cols.activeKcal, (n) => Math.round(n));
    mapField('totalKcal', cols.totalKcal, (n) => Math.round(n));
    mapField('distanceMeters', cols.distance, (n) => Math.round(n));
    mapField('restingHr', cols.restingHr, (n) => Number(n.toFixed(1)));
    mapField('hrvRmssdMs', cols.hrv, (n) => Number(n.toFixed(1)));
    mapField('spo2Pct', cols.spo2, (n) => Number(n.toFixed(1)));
    mapField('respiratoryRate', cols.resp, (n) => Number(n.toFixed(1)));
    mapField('skinTempDeltaC', cols.temp, (n) => Number(n.toFixed(2)));
    mapField('weightKg', cols.weight, (n) => Number(n.toFixed(1)));
    mapField('vo2Max', cols.vo2, (n) => Number(n.toFixed(1)));
    if (hasField) ds.dailyMetrics.push(entry);

    // Optional sleep session reconstruction from CSV duration columns
    const sleepVal = cols.sleepMin ? toNum(r[cols.sleepMin]) : null;
    if (sleepVal != null && sleepVal > 0) {
      // Detect ms vs min vs hours heuristically
      let mins = sleepVal;
      if (sleepVal > 100000) mins = sleepVal / 60000;
      else if (sleepVal <= 16) mins = sleepVal * 60;
      const end = new Date(`${date}T07:00:00`);
      const start = new Date(end.getTime() - mins * 60000);
      ds.sleepSessions.push({ startTime: start.toISOString(), endTime: end.toISOString(), stages: [], source: origin });
    }
  }

  return {
    format: origin,
    detectedColumns: Object.entries(cols).filter(([, v]) => v).map(([k, v]) => `${k}←${v}`),
    dataset: ds,
    summary: {
      daily: ds.dailyMetrics.length,
      sleep: ds.sleepSessions.length,
      workouts: ds.workouts.length,
      hrv: ds.hrvSamples.length
    }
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
    'steps', 'active_kcal', 'total_trimp', 'day_strain', 'acwr', 'vo2_max', 'journal_tags', 'origins'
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
      d.totalTrimp ?? '',
      d.dayStrain ?? '',
      d.acwr ?? '',
      d.vo2Max ?? '',
      escCsv((d.journalTags || []).join(';')),
      escCsv((d.origins || []).join(';'))
    ].join(','));
  }
  return lines.join('\n');
}
