import React, { useState } from 'react';

/**
 * Circular radial telemetry gauge for the Matte-Carbon Hardware Deck.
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
              strokeDasharray={`${c}`}
              strokeDashoffset={`${c - dash}`}
              strokeLinecap="round"
              style={{ transition: 'stroke-dashoffset 680ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-3xl font-bold tracking-tight text-[#f4f1ea] tabular-nums leading-none">
            {valid ? `${max === 21 ? value.toFixed(1) : Math.round(value)}${unit}` : insufficientText}
          </span>
          {sublabel && (
            <span className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[#a59f94] max-w-[96px] leading-tight">
              {sublabel}
            </span>
          )}
        </div>
      </div>
      <span className="font-mono text-[11px] uppercase tracking-[0.09em] text-[#cfcac0] font-semibold">{label}</span>
    </div>
  );
}

/**
 * Interactive touch & mouse scrubbable Trend Line Chart with crosshair tooltip
 * (replaces hover-only SVG <title> which doesn't work on Android touch screens!).
 */
export function TrendLineChart({
  data = [],
  width = 640,
  height = 178,
  color = '#ff4d1c',
  secondaryColor = '#10b981',
  bandColor = 'rgba(16, 185, 129, 0.14)',
  unit = '',
  showZeroLine = false,
  targetValue = null,
  onSelectPoint = null,
  ariaLabel = 'Trend chart'
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const pad = { top: 20, right: 16, bottom: 26, left: 42 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const vals = [];
  for (const d of data) {
    if (Number.isFinite(d.value)) vals.push(d.value);
    if (Number.isFinite(d.secondary)) vals.push(d.secondary);
    if (Number.isFinite(d.bandLow)) vals.push(d.bandLow);
    if (Number.isFinite(d.bandHigh)) vals.push(d.bandHigh);
  }
  if (Number.isFinite(targetValue)) vals.push(targetValue);

  if (!vals.length) {
    return (
      <div className="flex h-36 items-center justify-center rounded border border-dashed border-[var(--vd-rule-soft)] font-mono text-xs text-[var(--vd-ink-muted)]">
        Yetersiz veri / No data points
      </div>
    );
  }

  let minV = Math.min(...vals);
  let maxV = Math.max(...vals);
  if (showZeroLine) { minV = Math.min(minV, -0.5); maxV = Math.max(maxV, 0.5); }
  if (maxV - minV < 0.01) { minV -= 1; maxV += 1; }
  else {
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
      if (!Number.isFinite(pt[key])) { started = false; return; }
      dStr += `${started ? 'L' : 'M'}${x(i).toFixed(1)},${y(pt[key]).toFixed(1)} `;
      started = true;
    });
    return dStr.trim();
  };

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

  const handlePointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width;
    const clamped = Math.max(0, Math.min(innerW, relX - pad.left));
    const idx = data.length <= 1 ? 0 : Math.round((clamped / innerW) * (data.length - 1));
    setHoverIdx(idx);
  };

  const activePt = hoverIdx != null && data[hoverIdx] ? data[hoverIdx] : null;

  return (
    <div className="relative">
      {activePt && (
        <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-[var(--vd-ink-muted)] px-1">
          <span>{activePt.fullDate || activePt.label}</span>
          <span className="font-semibold text-[var(--vd-ink)] tabular-nums">
            {activePt.value != null ? `${activePt.value}${unit}` : '—'}
            {activePt.secondary != null ? ` · 7g: ${activePt.secondary}${unit}` : ''}
          </span>
        </div>
      )}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block touch-pan-y select-none cursor-crosshair"
        role="img"
        aria-label={ariaLabel}
        onPointerMove={handlePointer}
        onPointerDown={handlePointer}
        onPointerLeave={() => setHoverIdx(null)}
        onClick={() => { if (activePt && onSelectPoint) onSelectPoint(activePt); }}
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
        {Number.isFinite(targetValue) && (
          <line x1={pad.left} x2={width - pad.right} y1={y(targetValue)} y2={y(targetValue)} stroke="#10b981" strokeDasharray="5 3" strokeWidth="1.2" />
        )}
        {bandPath && <path d={bandPath} fill={bandColor} />}
        <path d={buildPath('secondary')} fill="none" stroke={secondaryColor} strokeWidth="2" strokeDasharray="4 2" />
        <path d={buildPath('value')} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
        {data.map((pt, i) =>
          Number.isFinite(pt.value) ? (
            <circle
              key={i}
              cx={x(i)}
              cy={y(pt.value)}
              r={hoverIdx === i ? 5.2 : (pt.alert ? 4.2 : 2.5)}
              fill={pt.alert ? '#e11d48' : color}
              stroke={hoverIdx === i ? 'var(--vd-surface)' : 'none'}
              strokeWidth="1.5"
            />
          ) : null
        )}
        {hoverIdx != null && data[hoverIdx] && (
          <line x1={x(hoverIdx)} x2={x(hoverIdx)} y1={pad.top} y2={height - pad.bottom} stroke="var(--vd-accent)" strokeDasharray="2 2" strokeWidth="1" opacity="0.8" />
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
    </div>
  );
}

/** Interactive touch-ready Sleep Hypnogram with HR overlay */
export function HypnogramChart({ session, width = 720, height = 224, lang = 'tr' }) {
  const tr = lang === 'tr';
  const [selectedStage, setSelectedStage] = useState(null);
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
    <div>
      {selectedStage && (
        <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] rounded bg-[var(--vd-surface-alt)] px-2.5 py-1">
          <span className="font-semibold" style={{ color: selectedStage.color }}>{selectedStage.label}</span>
          <span className="tabular-nums">{selectedStage.range} ({selectedStage.dur} dk)</span>
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block select-none" role="img" aria-label={tr ? 'Uyku hipnogramı' : 'Sleep hypnogram'}>
        {levels.map((lv) => (
          <g key={lv.key}>
            <rect x={pad.left} y={pad.top + lv.y * rowH} width={innerW} height={rowH} fill={lv.y % 2 === 0 ? 'var(--vd-surface-alt)' : 'transparent'} opacity="0.45" />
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
          const dur = Math.round((eMs - sMs) / 60000);
          return (
            <rect
              key={idx}
              x={xAt(sMs)}
              y={pad.top + sm.y * rowH + 6}
              width={Math.max(2, xAt(eMs) - xAt(sMs))}
              height={rowH - 12}
              rx="2"
              fill={sm.color}
              className="cursor-pointer hover:opacity-80"
              onClick={() => setSelectedStage({ label: sm.label, color: sm.color, range: `${fmtTime(sMs)}–${fmtTime(eMs)}`, dur })}
            />
          );
        })}
        {hrPath && <path d={hrPath} fill="none" stroke="#ff4d1c" strokeWidth="1.6" strokeDasharray="3 2" opacity="0.9" />}
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
          <text key={frac} x={pad.left + frac * innerW} y={height - 8} textAnchor={frac === 0 ? 'start' : frac === 1 ? 'end' : 'middle'} fontSize="10" fill="var(--vd-ink-muted)" fontFamily="JetBrains Mono, monospace">
            {fmtTime(startMs + frac * spanMs)}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** Interactive Mini Bar Chart with reference target line & click-to-select-day */
export function MiniBarChart({ items = [], maxVal = 100, unit = '', height = 148, targetLine = null, onSelectItem = null }) {
  if (!items.length) return null;
  const max = Math.max(maxVal, targetLine || 0, ...items.map((x) => x.value || 0), 1);
  const targetPct = targetLine != null ? Math.min(98, (targetLine / max) * 100) : null;

  return (
    <div className="relative w-full" style={{ height }}>
      {targetPct != null && (
        <div
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-emerald-500/70 z-10"
          style={{ bottom: `calc(${targetPct}% + 14px)` }}
        >
          <span className="absolute right-0 -top-4 font-mono text-[9px] text-emerald-600 dark:text-emerald-400">
            {targetLine}{unit}
          </span>
        </div>
      )}
      <div className="flex items-end gap-1.5 w-full h-full">
        {items.map((it, i) => {
          const pct = Math.max(2, Math.min(100, ((it.value || 0) / max) * 100));
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSelectItem && onSelectItem(it)}
              className="flex-1 flex flex-col items-center justify-end h-full gap-1 min-w-0 group focus:outline-none"
              title={`${it.label}: ${it.value != null ? `${it.value}${unit}` : '—'}`}
            >
              <span className="font-mono text-[8px] text-[var(--vd-ink-muted)] opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                {it.value != null ? it.value : ''}
              </span>
              <div
                className={`w-full rounded-t-sm transition-all ${it.selected ? 'ring-2 ring-[var(--vd-accent)] ring-offset-1 ring-offset-[var(--vd-surface)]' : ''}`}
                style={{
                  height: it.value != null ? `${pct}%` : '4px',
                  backgroundColor: it.value != null ? (it.color || '#ff4d1c') : 'var(--vd-rule-soft)'
                }}
              />
              <span className={`font-mono text-[9px] truncate w-full text-center ${it.selected ? 'text-[var(--vd-accent)] font-bold' : 'text-[var(--vd-ink-muted)]'}`}>
                {it.shortLabel || it.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Oura-style Horizontal Contributor Progress Bar */
export function ContributorBar({ label, valueLabel, pct = 0, status = 'good', sub = '' }) {
  const color = status === 'optimal' ? '#10b981' : status === 'fair' ? '#f59e0b' : status === 'watch' ? '#e11d48' : '#64748b';
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium truncate">{label}</span>
        <span className="font-mono text-[11px] font-semibold tabular-nums shrink-0" style={{ color }}>
          {valueLabel}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-[var(--vd-surface-alt)] overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(4, Math.min(100, pct))}%`, backgroundColor: color }} />
      </div>
      {sub && <div className="font-mono text-[10px] text-[var(--vd-ink-muted)]">{sub}</div>}
    </div>
  );
}

/** Intraday 24h Heart Rate & Arousal Timeline SVG */
export function IntradayHrChart({ arousal, restingHr = 60, lang = 'tr' }) {
  const tr = lang === 'tr';
  if (!arousal?.points?.length) {
    return (
      <div className="flex h-32 items-center justify-center rounded border border-dashed border-[var(--vd-rule-soft)] font-mono text-xs text-[var(--vd-ink-muted)] px-4 text-center">
        {tr ? 'Bugün için gün içi sürekli nabız örneği yok.' : 'No intraday continuous HR samples for this day.'}
      </div>
    );
  }
  const width = 680;
  const height = 160;
  const pad = { top: 14, right: 14, bottom: 24, left: 38 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const minB = Math.min(restingHr - 5, arousal.minBpm - 3);
  const maxB = Math.max(restingHr + 40, arousal.maxBpm + 6);
  const pts = arousal.points;
  const x = (i) => pad.left + (i / Math.max(1, pts.length - 1)) * innerW;
  const y = (b) => pad.top + innerH - ((b - minB) / Math.max(1, maxB - minB)) * innerH;
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.bpm).toFixed(1)}`).join(' ');

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label="Intraday heart rate">
        {/* Arousal zones */}
        <rect x={pad.left} y={pad.top} width={innerW} height={Math.max(0, y(restingHr + 28) - pad.top)} fill="rgba(225,29,72,0.08)" />
        <rect x={pad.left} y={y(restingHr + 28)} width={innerW} height={Math.max(0, y(restingHr + 12) - y(restingHr + 28))} fill="rgba(245,158,11,0.08)" />
        <line x1={pad.left} x2={width - pad.right} y1={y(restingHr)} y2={y(restingHr)} stroke="#10b981" strokeDasharray="4 3" strokeWidth="1" />
        <path d={path} fill="none" stroke="#ff4d1c" strokeWidth="2" strokeLinejoin="round" />
        <text x={pad.left - 5} y={y(maxB) + 8} textAnchor="end" fontSize="9" fill="var(--vd-ink-muted)" fontFamily="JetBrains Mono, monospace">{maxB}</text>
        <text x={pad.left - 5} y={y(restingHr) + 3} textAnchor="end" fontSize="9" fill="#10b981" fontFamily="JetBrains Mono, monospace">{restingHr}</text>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const pt = pts[Math.min(pts.length - 1, Math.round(f * (pts.length - 1)))];
          const dt = new Date(pt.time);
          return (
            <text key={f} x={pad.left + f * innerW} y={height - 6} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'} fontSize="9" fill="var(--vd-ink-muted)" fontFamily="JetBrains Mono, monospace">
              {`${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`}
            </text>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-3 font-mono text-[10px]">
        <span className="text-emerald-600 dark:text-emerald-400">{tr ? 'Sakin' : 'Restored'}: %{arousal.lowPct}</span>
        <span className="text-amber-600 dark:text-amber-400">{tr ? 'Orta Aktivasyon' : 'Moderate'}: %{arousal.modPct}</span>
        <span className="text-rose-500">{tr ? 'Yüksek Aktivasyon' : 'Elevated'}: %{arousal.highPct}</span>
        <span className="text-[var(--vd-ink-muted)] ml-auto">{arousal.minBpm}–{arousal.maxBpm} bpm (ort. {arousal.avgBpm})</span>
      </div>
    </div>
  );
}

/** Oura-style 2D Autonomic Resilience Quadrant SVG */
export function ResilienceQuadrant({ resilience, lang = 'tr' }) {
  const tr = lang === 'tr';
  if (!resilience) {
    return (
      <div className="flex h-40 items-center justify-center rounded border border-dashed border-[var(--vd-rule-soft)] font-mono text-xs text-[var(--vd-ink-muted)] px-4 text-center">
        {tr ? 'Dayanıklılık haritası için ≥14 günlük yük ve HRV/RHR verisi gerekir.' : 'Requires ≥14 days of load + HRV/RHR history.'}
      </div>
    );
  }
  const w = 340; const h = 210;
  const pad = 28;
  const px = pad + ((resilience.recZ + 2.2) / 4.4) * (w - 2 * pad);
  const py = pad + ((1.9 - resilience.loadRatio) / 1.5) * (h - 2 * pad);
  const cx = pad + (w - 2 * pad) / 2;
  const cy = pad + ((1.9 - 1.15) / 1.5) * (h - 2 * pad);

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block rounded bg-[var(--vd-surface-alt)] border border-[var(--vd-rule-soft)]">
        <line x1={cx} x2={cx} y1={pad} y2={h - pad} stroke="var(--vd-rule-soft)" strokeDasharray="3 3" />
        <line x1={pad} x2={w - pad} y1={cy} y2={cy} stroke="var(--vd-rule-soft)" strokeDasharray="3 3" />
        <text x={w - pad} y={pad - 8} textAnchor="end" fontSize="9" fill="var(--vd-ink-muted)" fontFamily="JetBrains Mono, monospace">{tr ? 'Yüksek Yük ↑' : 'High Load ↑'}</text>
        <text x={w - pad} y={h - 10} textAnchor="end" fontSize="9" fill="var(--vd-ink-muted)" fontFamily="JetBrains Mono, monospace">{tr ? 'Yüksek Toparlanma →' : 'Recovered →'}</text>
        <text x={pad} y={h - 10} textAnchor="start" fontSize="9" fill="var(--vd-ink-muted)" fontFamily="JetBrains Mono, monospace">{tr ? '← Yorgun' : '← Strained'}</text>
        <circle cx={px} cy={py} r="10" fill={resilience.color} opacity="0.22" />
        <circle cx={px} cy={py} r="5.5" fill={resilience.color} stroke="#faf7f0" strokeWidth="1.5" />
      </svg>
      <div className="flex items-center justify-between font-mono text-xs">
        <span className="font-semibold" style={{ color: resilience.color }}>{tr ? resilience.labelTr : resilience.labelEn}</span>
        <span className="text-[var(--vd-ink-muted)]">z={resilience.recZ} · ACWR={resilience.loadRatio}</span>
      </div>
    </div>
  );
}
