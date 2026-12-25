import React, { useState } from 'react';

/** Theme-aware circular radial gauge (works cleanly on dark & light surfaces). */
export function RadialGauge({ value, max = 100, label, sublabel, color = '#38bdf8', size = 124, unit = '', emptyText = '—' }) {
  const stroke = Math.max(8, Math.round(size * 0.085));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const valid = Number.isFinite(value);
  const pct = valid ? Math.max(0, Math.min(1, value / max)) : 0;
  const dash = c * pct;
  const fontSize = size <= 98 ? 'text-xl' : size <= 116 ? 'text-2xl' : 'text-3xl';

  return (
    <div className="flex flex-col items-center gap-2 min-w-0 w-full">
      <div className="relative flex items-center justify-center w-full max-w-[116px] aspect-square">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--vd-ring-track)" strokeWidth={stroke} />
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
              style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span className={`${fontSize} font-bold tracking-tight text-[var(--vd-ink)] tabular-nums leading-none`}>
            {valid ? `${max === 21 ? value.toFixed(1) : Math.round(value)}${unit}` : emptyText}
          </span>
          {sublabel && (
            <span className="mt-1 text-[10px] font-medium text-[var(--vd-ink-muted)] leading-tight truncate max-w-full">
              {sublabel}
            </span>
          )}
        </div>
      </div>
      <span className="text-xs font-semibold text-[var(--vd-ink-2)] whitespace-nowrap">{label}</span>
    </div>
  );
}

/** Touch & mouse scrubbable Trend Line Chart with live crosshair readout */
export function TrendLineChart({
  data = [],
  width = 640,
  height = 186,
  color = '#38bdf8',
  secondaryColor = '#10b981',
  bandColor = 'rgba(16, 185, 129, 0.14)',
  unit = '',
  showZeroLine = false,
  targetValue = null,
  onSelectPoint = null,
  emptyLabel = 'Yeterli ölçüm yok',
  ariaLabel = 'Eğilim grafiği'
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const pad = { top: 18, right: 16, bottom: 26, left: 44 };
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
      <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[var(--vd-border-strong)] bg-[var(--vd-surface-2)] px-4 text-center text-xs text-[var(--vd-ink-muted)]">
        {emptyLabel}
      </div>
    );
  }

  let minV = Math.min(...vals);
  let maxV = Math.max(...vals);
  if (showZeroLine) { minV = Math.min(minV, -0.4); maxV = Math.max(maxV, 0.4); }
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
    <div className="space-y-1">
      <div className="min-h-[18px] flex items-center justify-between text-[11px] px-1">
        {activePt ? (
          <>
            <span className="text-[var(--vd-ink-muted)] font-medium">{activePt.fullDate || activePt.label}</span>
            <span className="font-semibold text-[var(--vd-ink)] tabular-nums">
              {activePt.value != null ? `${activePt.value}${unit}` : '—'}
              {activePt.secondary != null ? ` · 7g: ${activePt.secondary}${unit}` : ''}
            </span>
          </>
        ) : (
          <span className="text-[var(--vd-ink-muted)] opacity-70" />
        )}
      </div>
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
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="var(--vd-border-faint)" strokeWidth="1" />
            <text x={pad.left - 7} y={y(t) + 3.5} textAnchor="end" fontSize="10.5" fill="var(--vd-ink-muted)">
              {Math.abs(t) < 10 ? t.toFixed(1) : Math.round(t)}{unit}
            </text>
          </g>
        ))}
        {showZeroLine && (
          <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} stroke="var(--vd-border-strong)" strokeDasharray="4 3" strokeWidth="1.2" />
        )}
        {Number.isFinite(targetValue) && (
          <line x1={pad.left} x2={width - pad.right} y1={y(targetValue)} y2={y(targetValue)} stroke="var(--vd-green)" strokeDasharray="5 3" strokeWidth="1.2" />
        )}
        {bandPath && <path d={bandPath} fill={bandColor} />}
        <path d={buildPath('secondary')} fill="none" stroke={secondaryColor} strokeWidth="2" strokeDasharray="4 3" />
        <path d={buildPath('value')} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {data.map((pt, i) =>
          Number.isFinite(pt.value) ? (
            <circle
              key={i}
              cx={x(i)}
              cy={y(pt.value)}
              r={hoverIdx === i ? 5.2 : (pt.alert ? 4.4 : 2.6)}
              fill={pt.alert ? 'var(--vd-rose)' : color}
              stroke={hoverIdx === i ? 'var(--vd-surface)' : 'none'}
              strokeWidth="1.8"
            />
          ) : null
        )}
        {hoverIdx != null && data[hoverIdx] && (
          <line x1={x(hoverIdx)} x2={x(hoverIdx)} y1={pad.top} y2={height - pad.bottom} stroke="var(--vd-accent)" strokeDasharray="3 2" strokeWidth="1" opacity="0.75" />
        )}
        {labelIndices.map((idx) => (
          <text
            key={idx}
            x={x(idx)}
            y={height - 6}
            textAnchor={idx === 0 ? 'start' : idx === data.length - 1 ? 'end' : 'middle'}
            fontSize="10.5"
            fill="var(--vd-ink-muted)"
          >
            {data[idx]?.label || ''}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** Interactive Sleep Hypnogram with HR overlay */
export function HypnogramChart({ session, width = 720, height = 230, lang = 'tr' }) {
  const tr = lang === 'tr';
  const [selectedStage, setSelectedStage] = useState(null);
  const stages = session?.stages || [];
  if (!session?.startTime || !session?.endTime || !stages.length) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-[var(--vd-border-strong)] bg-[var(--vd-surface-2)] px-5 text-center text-xs leading-relaxed text-[var(--vd-ink-muted)]">
        {tr
          ? 'Bu uyku kaydında evre verisi bulunmuyor (bazı saat uygulamaları yalnızca toplam uyku süresini aktarır).'
          : 'No sleep-stage breakdown is available for this session (some watch apps export duration only).'}
      </div>
    );
  }

  const startMs = new Date(session.startTime).getTime();
  const endMs = new Date(session.endTime).getTime();
  const spanMs = Math.max(60000, endMs - startMs);
  const pad = { top: 18, right: 16, bottom: 28, left: 56 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const levels = [
    { key: 'awake', y: 0, label: tr ? 'Uyanık' : 'Awake', color: '#f59e0b' },
    { key: 'rem', y: 1, label: 'REM', color: '#14b8a6' },
    { key: 'light', y: 2, label: tr ? 'Hafif' : 'Light', color: '#38bdf8' },
    { key: 'deep', y: 3, label: tr ? 'Derin' : 'Deep', color: '#6366f1' }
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
    <div className="space-y-2">
      {selectedStage && (
        <div className="flex items-center justify-between text-xs rounded-lg bg-[var(--vd-surface-2)] border border-[var(--vd-border)] px-3 py-1.5">
          <span className="font-semibold" style={{ color: selectedStage.color }}>{selectedStage.label}</span>
          <span className="tabular-nums text-[var(--vd-ink-2)]">{selectedStage.range} · {selectedStage.dur} dk</span>
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block select-none" role="img" aria-label={tr ? 'Uyku evre grafiği' : 'Sleep hypnogram'}>
        {levels.map((lv) => (
          <g key={lv.key}>
            <rect x={pad.left} y={pad.top + lv.y * rowH} width={innerW} height={rowH} fill={lv.y % 2 === 0 ? 'var(--vd-surface-2)' : 'transparent'} opacity="0.6" />
            <text x={pad.left - 8} y={pad.top + lv.y * rowH + rowH / 2 + 4} textAnchor="end" fontSize="11" fill="var(--vd-ink-muted)">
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
              width={Math.max(2.5, xAt(eMs) - xAt(sMs))}
              height={rowH - 12}
              rx="4"
              fill={sm.color}
              className="cursor-pointer hover:opacity-80"
              onClick={() => setSelectedStage({ label: sm.label, color: sm.color, range: `${fmtTime(sMs)}–${fmtTime(eMs)}`, dur })}
            />
          );
        })}
        {hrPath && <path d={hrPath} fill="none" stroke="var(--vd-strain)" strokeWidth="2" strokeDasharray="3 2" opacity="0.9" />}
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
          <text key={frac} x={pad.left + frac * innerW} y={height - 8} textAnchor={frac === 0 ? 'start' : frac === 1 ? 'end' : 'middle'} fontSize="10.5" fill="var(--vd-ink-muted)">
            {fmtTime(startMs + frac * spanMs)}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** Accurate Mini Bar Chart with exact target line aligned to bar area */
export function MiniBarChart({ items = [], maxVal = 100, unit = '', height = 152, targetLine = null, onSelectItem = null }) {
  if (!items.some((x) => x.value != null)) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[var(--vd-border-strong)] bg-[var(--vd-surface-2)] px-4 text-center text-xs text-[var(--vd-ink-muted)]">
        Yeterli ölçüm yok
      </div>
    );
  }
  const max = Math.max(maxVal, targetLine || 0, ...items.map((x) => x.value || 0), 1);
  const targetPct = targetLine != null ? Math.min(98, (targetLine / max) * 100) : null;
  const plotH = Math.max(88, height - 28);

  return (
    <div className="w-full space-y-1.5">
      <div className="relative flex items-end gap-1.5 w-full" style={{ height: plotH }}>
        {targetPct != null && (
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-emerald-500/70 z-10"
            style={{ bottom: `${targetPct}%` }}
          >
            <span className="absolute right-0 -top-4 rounded bg-[var(--vd-surface)] px-1 text-[10px] font-semibold text-[var(--vd-green-text)] tabular-nums">
              {targetLine}{unit}
            </span>
          </div>
        )}
        {items.map((it, i) => {
          const pct = Math.max(3, Math.min(100, ((it.value || 0) / max) * 100));
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSelectItem && onSelectItem(it)}
              className="flex-1 flex flex-col items-center justify-end h-full min-w-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vd-accent)] rounded-t"
              title={`${it.label}: ${it.value != null ? `${it.value}${unit}` : '—'}`}
              aria-label={`${it.label}: ${it.value != null ? `${it.value}${unit}` : 'veri yok'}`}
            >
              <div
                className={`w-full rounded-t-md transition-all ${it.selected ? 'ring-2 ring-[var(--vd-accent)] ring-offset-1 ring-offset-[var(--vd-surface)]' : 'opacity-90 group-hover:opacity-100'}`}
                style={{
                  height: it.value != null ? `${pct}%` : '4px',
                  backgroundColor: it.value != null ? (it.color || 'var(--vd-accent)') : 'var(--vd-border)'
                }}
              />
            </button>
          );
        })}
      </div>
      <div className="flex gap-1.5 w-full">
        {items.map((it, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onSelectItem && onSelectItem(it)}
            className={`flex-1 min-w-0 text-center text-[10px] truncate ${it.selected ? 'text-[var(--vd-accent)] font-bold' : 'text-[var(--vd-ink-muted)]'}`}
          >
            {it.shortLabel || it.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Horizontal Contributor Progress Bar */
export function ContributorBar({ label, valueLabel, pct = 0, status = 'muted', sub = '' }) {
  const color =
    status === 'optimal' ? 'var(--vd-green)'
      : status === 'fair' ? 'var(--vd-amber)'
        : status === 'watch' ? 'var(--vd-rose)'
          : 'var(--vd-ink-muted)';
  const textColor =
    status === 'optimal' ? 'var(--vd-green-text)'
      : status === 'fair' ? 'var(--vd-amber-text)'
        : status === 'watch' ? 'var(--vd-rose-text)'
          : 'var(--vd-ink-muted)';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[var(--vd-ink-2)] truncate">{label}</span>
        <span className="font-semibold tabular-nums shrink-0" style={{ color: textColor }}>
          {valueLabel}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-[var(--vd-surface-2)] overflow-hidden">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.max(valueLabel === '—' ? 0 : 4, Math.min(100, pct))}%`, backgroundColor: color }} />
      </div>
      {sub && <div className="text-[11px] text-[var(--vd-ink-muted)]">{sub}</div>}
    </div>
  );
}

/** Full 24h Intraday HR & Physiological Arousal Timeline */
export function IntradayHrChart({ arousal, restingHr = 60, lang = 'tr' }) {
  const tr = lang === 'tr';
  if (!arousal?.points?.length) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[var(--vd-border-strong)] bg-[var(--vd-surface-2)] text-xs text-[var(--vd-ink-muted)] px-4 text-center">
        {tr ? 'Bu gün için gün içi sürekli nabız örneği bulunmuyor.' : 'No intraday continuous heart rate samples for this day.'}
      </div>
    );
  }
  const width = 680;
  const height = 168;
  const pad = { top: 14, right: 14, bottom: 26, left: 40 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const minB = Math.min(restingHr - 5, arousal.minBpm - 3);
  const maxB = Math.max(restingHr + 40, arousal.maxBpm + 6);
  const pts = arousal.points;
  const x = (i) => pad.left + (i / Math.max(1, pts.length - 1)) * innerW;
  const y = (b) => pad.top + innerH - ((b - minB) / Math.max(1, maxB - minB)) * innerH;
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.bpm).toFixed(1)}`).join(' ');

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label={tr ? '24 saatlik nabız grafiği' : '24-hour heart rate'}>
        <rect x={pad.left} y={pad.top} width={innerW} height={Math.max(0, y(restingHr + 28) - pad.top)} fill="rgba(244,63,94,0.09)" />
        <rect x={pad.left} y={y(restingHr + 28)} width={innerW} height={Math.max(0, y(restingHr + 12) - y(restingHr + 28))} fill="rgba(245,158,11,0.09)" />
        <line x1={pad.left} x2={width - pad.right} y1={y(restingHr)} y2={y(restingHr)} stroke="var(--vd-green)" strokeDasharray="4 3" strokeWidth="1.2" />
        <path d={path} fill="none" stroke="var(--vd-strain)" strokeWidth="2.1" strokeLinejoin="round" />
        <text x={pad.left - 6} y={y(maxB) + 10} textAnchor="end" fontSize="10.5" fill="var(--vd-ink-muted)">{maxB}</text>
        <text x={pad.left - 6} y={y(restingHr) + 4} textAnchor="end" fontSize="10.5" fill="var(--vd-green-text)">{restingHr}</text>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const pt = pts[Math.min(pts.length - 1, Math.round(f * (pts.length - 1)))];
          const dt = new Date(pt.time);
          return (
            <text key={f} x={pad.left + f * innerW} y={height - 6} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'} fontSize="10.5" fill="var(--vd-ink-muted)">
              {`${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`}
            </text>
          );
        })}
      </svg>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="vd-well px-3 py-2 flex items-center justify-between"><span className="text-[var(--vd-green-text)] font-medium">{tr ? 'Sakin' : 'Restored'}</span><strong className="tabular-nums">%{arousal.lowPct}</strong></div>
        <div className="vd-well px-3 py-2 flex items-center justify-between"><span className="text-[var(--vd-amber-text)] font-medium">{tr ? 'Orta' : 'Moderate'}</span><strong className="tabular-nums">%{arousal.modPct}</strong></div>
        <div className="vd-well px-3 py-2 flex items-center justify-between"><span className="text-[var(--vd-rose-text)] font-medium">{tr ? 'Yüksek' : 'Elevated'}</span><strong className="tabular-nums">%{arousal.highPct}</strong></div>
        <div className="vd-well px-3 py-2 flex items-center justify-between"><span className="text-[var(--vd-ink-muted)]">{tr ? 'Ort / Max' : 'Avg / Max'}</span><strong className="tabular-nums">{arousal.avgBpm}/{arousal.maxBpm}</strong></div>
      </div>
    </div>
  );
}

/** 2D Resilience Quadrant (Load Ratio vs Recovery Balance) */
export function ResilienceQuadrant({ resilience, lang = 'tr' }) {
  const tr = lang === 'tr';
  if (!resilience) {
    return (
      <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-[var(--vd-border-strong)] bg-[var(--vd-surface-2)] text-xs text-[var(--vd-ink-muted)] px-4 text-center">
        {tr ? 'Dayanıklılık haritası için en az 14 günlük yük ve nabız/HRV geçmişi gerekir.' : 'Needs at least 14 days of load + RHR/HRV history.'}
      </div>
    );
  }
  const w = 340; const h = 212;
  const pad = 28;
  const px = pad + ((resilience.recZ + 2.2) / 4.4) * (w - 2 * pad);
  const py = pad + ((1.9 - resilience.loadRatio) / 1.5) * (h - 2 * pad);
  const cx = pad + (w - 2 * pad) / 2;
  const cy = pad + ((1.9 - 1.15) / 1.5) * (h - 2 * pad);

  return (
    <div className="space-y-2.5">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block rounded-xl bg-[var(--vd-surface-2)] border border-[var(--vd-border)]" role="img" aria-label={tr ? 'Dayanıklılık haritası' : 'Resilience map'}>
        <rect x={cx} y={cy} width={w - pad - cx} height={h - pad - cy} fill="rgba(16,185,129,0.07)" />
        <rect x={pad} y={pad} width={cx - pad} height={cy - pad} fill="rgba(244,63,94,0.08)" />
        <line x1={cx} x2={cx} y1={pad} y2={h - pad} stroke="var(--vd-border-strong)" strokeDasharray="3 3" />
        <line x1={pad} x2={w - pad} y1={cy} y2={cy} stroke="var(--vd-border-strong)" strokeDasharray="3 3" />
        <text x={w - pad} y={pad - 8} textAnchor="end" fontSize="10" fill="var(--vd-ink-muted)">{tr ? 'Yüksek Yük ↑' : 'High Load ↑'}</text>
        <text x={pad} y={pad - 8} textAnchor="start" fontSize="10" fill="var(--vd-rose-text)">{tr ? 'Aşırı Yük' : 'Overreach'}</text>
        <text x={w - pad} y={h - 9} textAnchor="end" fontSize="10" fill="var(--vd-green-text)">{tr ? 'Dinlenmiş →' : 'Recovered →'}</text>
        <text x={pad} y={h - 9} textAnchor="start" fontSize="10" fill="var(--vd-ink-muted)">{tr ? '← Yorgun' : '← Strained'}</text>
        <circle cx={px} cy={py} r="11" fill={resilience.color} opacity="0.24" />
        <circle cx={px} cy={py} r="5.5" fill={resilience.color} stroke="var(--vd-surface)" strokeWidth="2" />
      </svg>
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold" style={{ color: resilience.color }}>{tr ? resilience.labelTr : resilience.labelEn}</span>
        <span className="text-[var(--vd-ink-muted)] tabular-nums">z {resilience.recZ.toFixed(2)} · Oran {resilience.loadRatio.toFixed(2)}</span>
      </div>
    </div>
  );
}
