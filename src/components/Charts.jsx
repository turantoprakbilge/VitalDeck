import React from 'react';

/**
 * Circular radial telemetry gauge for the Matte-Carbon Hardware Deck.
 * Renders crisp vector ring with tabular numerals — zero layout shift.
 */
export function RadialGauge({ value, max = 100, label, sublabel, color = '#ff4d1c', size = 132, unit = '', insufficientText = '—' }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const valid = Number.isFinite(value);
  const pct = valid ? Math.max(0, Math.min(1, value / max)) : 0;
  const dash = c * pct;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#292724" strokeWidth={stroke} />
          {valid && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${c}`}
              strokeLinecap="round"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-3xl font-bold tracking-tight text-[#f4f1ea] tabular-nums leading-none">
            {valid ? `${max === 21 ? value.toFixed(1) : Math.round(value)}${unit}` : insufficientText}
          </span>
          {sublabel && (
            <span className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[#9b958a] max-w-[92px] leading-tight">
              {sublabel}
            </span>
          )}
        </div>
      </div>
      <span className="font-mono text-[11px] uppercase tracking-[0.09em] text-[#cfcac0] font-semibold">{label}</span>
    </div>
  );
}

/** Trend line chart with optional shaded SWC/baseline band */
export function TrendLineChart({
  data = [],
  width = 640,
  height = 175,
  color = '#ff4d1c',
  secondaryColor = '#10b981',
  bandColor = 'rgba(16, 185, 129, 0.14)',
  unit = '',
  showZeroLine = false,
  ariaLabel = 'Trend chart'
}) {
  const pad = { top: 16, right: 16, bottom: 26, left: 42 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const vals = [];
  for (const d of data) {
    if (Number.isFinite(d.value)) vals.push(d.value);
    if (Number.isFinite(d.secondary)) vals.push(d.secondary);
    if (Number.isFinite(d.bandLow)) vals.push(d.bandLow);
    if (Number.isFinite(d.bandHigh)) vals.push(d.bandHigh);
  }
  if (!vals.length) {
    return (
      <div className="flex h-36 items-center justify-center rounded border border-dashed border-[var(--vd-rule-soft)] font-mono text-xs text-[var(--vd-ink-muted)]">
        Yetersiz veri / No data points
      </div>
    );
  }

  let minV = Math.min(...vals);
  let maxV = Math.max(...vals);
  if (showZeroLine) {
    minV = Math.min(minV, -0.5);
    maxV = Math.max(maxV, 0.5);
  }
  if (maxV - minV < 0.01) {
    minV -= 1;
    maxV += 1;
  } else {
    const margin = (maxV - minV) * 0.12;
    minV -= margin;
    maxV += margin;
  }

  const x = (i) => pad.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v) => pad.top + innerH - ((v - minV) / (maxV - minV)) * innerH;

  const buildPath = (key) => {
    let dStr = '';
    let started = false;
    data.forEach((pt, i) => {
      if (!Number.isFinite(pt[key])) {
        started = false;
        return;
      }
      dStr += `${started ? 'L' : 'M'}${x(i).toFixed(1)},${y(pt[key]).toFixed(1)} `;
      started = true;
    });
    return dStr.trim();
  };

  // Shaded SWC band polygon
  const bandPts = data
    .map((pt, i) => (Number.isFinite(pt.bandLow) && Number.isFinite(pt.bandHigh) ? { i, lo: pt.bandLow, hi: pt.bandHigh } : null))
    .filter(Boolean);
  let bandPath = '';
  if (bandPts.length >= 2) {
    const top = bandPts.map((p) => `${x(p.i).toFixed(1)},${y(p.hi).toFixed(1)}`).join(' L');
    const bot = [...bandPts].reverse().map((p) => `${x(p.i).toFixed(1)},${y(p.lo).toFixed(1)}`).join(' L');
    bandPath = `M${top} L${bot} Z`;
  }

  const ticks = [minV, (minV + maxV) / 2, maxV];
  const labelIndices = data.length <= 1 ? [0] : [0, Math.floor((data.length - 1) / 2), data.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto block"
      role="img"
      aria-label={ariaLabel}
    >
      {ticks.map((t, idx) => (
        <g key={idx}>
          <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="var(--vd-rule-faint)" strokeWidth="1" />
          <text x={pad.left - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="var(--vd-ink-muted)" fontFamily="JetBrains Mono, monospace">
            {Math.abs(t) < 10 ? t.toFixed(1) : Math.round(t)}{unit}
          </text>
        </g>
      ))}
      {showZeroLine && (
        <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} stroke="var(--vd-rule-soft)" strokeDasharray="4 3" strokeWidth="1.2" />
      )}
      {bandPath && <path d={bandPath} fill={bandColor} />}
      <path d={buildPath('secondary')} fill="none" stroke={secondaryColor} strokeWidth="2" strokeDasharray="4 2" />
      <path d={buildPath('value')} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
      {data.map((pt, i) =>
        Number.isFinite(pt.value) ? (
          <circle key={i} cx={x(i)} cy={y(pt.value)} r={pt.alert ? 4.2 : 2.5} fill={pt.alert ? '#e11d48' : color}>
            <title>{`${pt.label}: ${pt.value}${unit}`}</title>
          </circle>
        ) : null
      )}
      {labelIndices.map((idx) => (
        <text
          key={idx}
          x={x(idx)}
          y={height - 6}
          textAnchor={idx === 0 ? 'start' : idx === data.length - 1 ? 'end' : 'middle'}
          fontSize="10"
          fill="var(--vd-ink-muted)"
          fontFamily="JetBrains Mono, monospace"
        >
          {data[idx]?.label || ''}
        </text>
      ))}
    </svg>
  );
}

/** Interactive Sleep Hypnogram (Awake / REM / Light / Deep) + optional HR overlay */
export function HypnogramChart({ session, width = 720, height = 220, lang = 'tr' }) {
  const tr = lang === 'tr';
  const stages = session?.stages || [];
  if (!session?.startTime || !session?.endTime || !stages.length) {
    return (
      <div className="flex h-44 items-center justify-center rounded border border-dashed border-[var(--vd-rule-soft)] px-4 text-center font-mono text-xs text-[var(--vd-ink-muted)]">
        {tr
          ? 'Bu uyku kaydında evre verisi yok (OHealth Health Connect’e yalnızca toplam süre aktarmış olabilir).'
          : 'No sleep-stage breakdown in this session (OHealth may export duration only to Health Connect).'}
      </div>
    );
  }

  const startMs = new Date(session.startTime).getTime();
  const endMs = new Date(session.endTime).getTime();
  const spanMs = Math.max(60000, endMs - startMs);
  const pad = { top: 18, right: 16, bottom: 28, left: 54 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const levels = [
    { key: 'awake', y: 0, label: tr ? 'Uyanık' : 'Awake', color: '#f59e0b' },
    { key: 'rem', y: 1, label: 'REM', color: '#0d9488' },
    { key: 'light', y: 2, label: tr ? 'Hafif' : 'Light', color: '#60a5fa' },
    { key: 'deep', y: 3, label: tr ? 'Derin' : 'Deep', color: '#2563eb' }
  ];
  const rowH = innerH / 4;
  const stageMeta = (s) => {
    const t = String(s || '').toLowerCase();
    if (t.startsWith('awake') || t === 'out_of_bed') return levels[0];
    if (t === 'rem') return levels[1];
    if (t === 'deep') return levels[3];
    return levels[2];
  };

  const xAt = (ms) => pad.left + ((ms - startMs) / spanMs) * innerW;
  const fmtTime = (ms) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  // Optional HR curve overlay
  const hrPts = (session.hrSamples || []).filter((h) => Number.isFinite(h.bpm));
  let hrPath = '';
  if (hrPts.length >= 3) {
    const minB = Math.min(...hrPts.map((h) => h.bpm)) - 2;
    const maxB = Math.max(...hrPts.map((h) => h.bpm)) + 2;
    hrPath = hrPts
      .map((h, i) => {
        const px = xAt(new Date(h.time).getTime());
        const py = pad.top + innerH - ((h.bpm - minB) / Math.max(1, maxB - minB)) * (innerH * 0.9);
        return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(' ');
  }

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label={tr ? 'Uyku hipnogramı' : 'Sleep hypnogram'}>
      {levels.map((lv) => (
        <g key={lv.key}>
          <rect
            x={pad.left}
            y={pad.top + lv.y * rowH}
            width={innerW}
            height={rowH}
            fill={lv.y % 2 === 0 ? 'var(--vd-surface-alt)' : 'transparent'}
            opacity="0.45"
          />
          <text x={pad.left - 8} y={pad.top + lv.y * rowH + rowH / 2 + 4} textAnchor="end" fontSize="10" fill="var(--vd-ink-muted)" fontFamily="JetBrains Mono, monospace">
            {lv.label}
          </text>
        </g>
      ))}
      {stages.map((st, idx) => {
        const sm = stageMeta(st.stage);
        const sMs = Math.max(startMs, new Date(st.startTime).getTime());
        const eMs = Math.min(endMs, new Date(st.endTime).getTime());
        if (eMs <= sMs) return null;
        return (
          <rect
            key={idx}
            x={xAt(sMs)}
            y={pad.top + sm.y * rowH + 6}
            width={Math.max(1.5, xAt(eMs) - xAt(sMs))}
            height={rowH - 12}
            rx="2"
            fill={sm.color}
          >
            <title>{`${sm.label}: ${fmtTime(sMs)}–${fmtTime(eMs)} (${Math.round((eMs - sMs) / 60000)}m)`}</title>
          </rect>
        );
      })}
      {hrPath && (
        <path d={hrPath} fill="none" stroke="#ff4d1c" strokeWidth="1.6" strokeDasharray="3 2" opacity="0.9" />
      )}
      {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
        <text
          key={frac}
          x={pad.left + frac * innerW}
          y={height - 8}
          textAnchor={frac === 0 ? 'start' : frac === 1 ? 'end' : 'middle'}
          fontSize="10"
          fill="var(--vd-ink-muted)"
          fontFamily="JetBrains Mono, monospace"
        >
          {fmtTime(startMs + frac * spanMs)}
        </text>
      ))}
    </svg>
  );
}

/** Compact horizontal bar chart */
export function MiniBarChart({ items = [], maxVal = 100, unit = '', height = 140 }) {
  if (!items.length) return null;
  const max = Math.max(maxVal, ...items.map((x) => x.value || 0), 1);
  return (
    <div className="flex items-end gap-1.5 w-full" style={{ height }}>
      {items.map((it, i) => {
        const pct = Math.max(2, Math.min(100, ((it.value || 0) / max) * 100));
        return (
          <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-1 min-w-0">
            <div
              className="w-full rounded-t-sm transition-all"
              style={{
                height: it.value != null ? `${pct}%` : '4px',
                backgroundColor: it.value != null ? (it.color || '#ff4d1c') : 'var(--vd-rule-soft)'
              }}
              title={`${it.label}: ${it.value != null ? `${it.value}${unit}` : '—'}`}
            />
            <span className="font-mono text-[9px] text-[var(--vd-ink-muted)] truncate w-full text-center">
              {it.shortLabel || it.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
