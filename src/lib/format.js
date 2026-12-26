/**
 * Locale-aware formatting helpers for VitalDeck (TR vs EN).
 * Ensures zero Turkish-style "%93.7", "sa", "dk", or dot-thousands leaks in EN mode.
 */

export function fmtPct(val, lang = 'tr', decimals = null) {
  if (!Number.isFinite(val)) return '—';
  const num = decimals != null ? val.toFixed(decimals) : String(val);
  return lang === 'tr' ? `%${num}` : `${num}%`;
}

export function fmtDur(min, lang = 'tr') {
  if (!Number.isFinite(min)) return '—';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (lang === 'tr') return `${h} sa ${String(m).padStart(2, '0')} dk`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function fmtMin(val, lang = 'tr') {
  if (!Number.isFinite(val)) return '—';
  return lang === 'tr' ? `${val} dk` : `${val} min`;
}

export function fmtNum(val, lang = 'tr', opts = undefined) {
  if (!Number.isFinite(val)) return '—';
  try {
    return new Intl.NumberFormat(lang === 'tr' ? 'tr-TR' : 'en-US', opts).format(val);
  } catch {
    return String(val);
  }
}

export function fmtUnit(unit, lang = 'tr') {
  if (!unit) return '';
  if (lang === 'tr') return unit;
  if (unit === 'sa') return 'h';
  if (unit === 'dk') return 'min';
  if (unit === 'sn') return 's';
  if (unit === 'g') return 'd';
  return unit;
}

export function fmtShortDayLabel(dateStr, lang = 'tr') {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const wkTr = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const wkEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return { wk: (lang === 'tr' ? wkTr : wkEn)[dt.getDay()], day: String(d) };
}

export function fmtFullDate(dateStr, lang = 'tr') {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    }).format(dt);
  } catch {
    return dateStr;
  }
}

/**
 * Map semantic hex colors returned by science.js into theme-aware WCAG AA+ text CSS variables.
 * Prevents low-contrast bright colors (#10b981, #f59e0b, #38bdf8, #94a3b8) on white light-mode cards.
 */
export function resolveSemanticTextColor(hex) {
  switch (String(hex || '').toLowerCase()) {
    case '#10b981': return 'var(--vd-green-text)';
    case '#14b8a6': return 'var(--vd-teal-text)';
    case '#f59e0b': return 'var(--vd-amber-text)';
    case '#f97316': return 'var(--vd-strain-text)';
    case '#f43f5e': return 'var(--vd-rose-text)';
    case '#38bdf8': return 'var(--vd-accent)';
    case '#94a3b8': return 'var(--vd-ink-muted)';
    default: return hex || 'var(--vd-ink)';
  }
}
