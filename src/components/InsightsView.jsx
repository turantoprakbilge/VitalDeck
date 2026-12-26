import React, { useEffect, useRef, useState } from 'react';
import { Send, FlaskConical, AlertCircle, Sparkles, Square, TrendingUp, TrendingDown, Minus, Utensils, Trash2 } from 'lucide-react';
import { SafeMarkdown } from './SafeMarkdown.jsx';
import { AnimatedCollapse, usePrefersReducedMotion, useSlidingIndicator } from './MotionPrimitives.jsx';
import { askScientificCoach } from '../lib/aiCoach.js';
import { MEAL_TAGS } from '../lib/schema.js';
import { fmtNum, fmtPct, fmtUnit } from '../lib/format.js';

function fmtP(val) {
  if (val == null) return '—';
  if (val < 0.001) return '<0.001';
  return val.toFixed(3);
}

export function InsightsView({
  lang, correlations, journalImpacts, period7, period30, selectedDay,
  meals, telemetryContext, settings, isDemo, chat, onChatChange, onDeleteMeal, onOpenManual
}) {
  const tr = lang === 'tr';
  const [periodMode, setPeriodMode] = useState('7d');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const abortRef = useRef(null);
  const periodGroupRef = useRef(null);
  const chatScrollRef = useRef(null);
  const reduced = usePrefersReducedMotion();
  const periodIndicator = useSlidingIndicator(periodGroupRef, `${periodMode}-${lang}`, '[aria-pressed="true"]');

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el || !chat.length) return;
    el.scrollTo({ top: el.scrollHeight, behavior: reduced ? 'auto' : 'smooth' });
  }, [chat.length, busy, reduced]);

  const periodData = periodMode === '30d' ? period30 : period7;
  const mealTagLabel = (id) => {
    const m = MEAL_TAGS.find((t) => t.id === id);
    return m ? (tr ? m.tr : m.en) : id;
  };
  const recentMeals = [...(meals || [])].sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`)).slice(0, 12);

  const presets = tr
    ? [
        'Son 14 günde HRV ve uyku eğilimimi sade biçimde özetle.',
        'Bugün yoğun antrenman yapmaya uygun muyum?',
        'Verilerimde güvenilir hangi ilişkiler görünüyor?'
      ]
    : [
        'Summarize my 14-day HRV and sleep trends plainly.',
        'Am I ready for a hard workout today?',
        'Which reliable patterns appear in my data?'
      ];

  const handleAsk = async (textToAsk) => {
    const q = (textToAsk ?? question).trim();
    if (!q || busy) return;
    setErr('');
    setBusy(true);
    onChatChange((prev) => [...prev, { role: 'user', text: q }]);
    if (!textToAsk) setQuestion('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await askScientificCoach({ settings, question: q, context: telemetryContext, isDemo, signal: ctrl.signal });
      onChatChange((prev) => [...prev, { role: 'assistant', text: res.text, provider: res.provider }]);
    } catch (e) {
      if (!ctrl.signal.aborted) setErr(e.message || String(e));
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr ? 'İçgörüler & AI Koç' : 'Insights & AI Coach'}</h1>
        <p className="text-xs text-[var(--vd-ink-muted)] mt-0.5">{tr ? 'Yalnızca yeterli örneklemle desteklenen kişisel örüntüler öne çıkarılır.' : 'Only patterns supported by adequate sample size are highlighted.'}</p>
      </div>

      {/* Weekly / Monthly Performance Report Card */}
      <section className="vd-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{tr ? 'Dönemsel Performans Raporu' : 'Performance Report Card'}</h2>
            <p className="text-xs text-[var(--vd-ink-muted)]">
              {periodMode === '7d' ? (tr ? 'Son 7 gün vs önceki 7 gün' : 'Last 7 days vs prior 7 days') : (tr ? 'Son 30 gün vs önceki 30 gün' : 'Last 30 days vs prior 30 days')}
            </p>
          </div>
          <div ref={periodGroupRef} className="vd-seg-group" role="group" aria-label={tr ? 'Dönem seçimi' : 'Period range'}>
            <span
              aria-hidden="true"
              className={`vd-seg-indicator${periodIndicator.visible ? ' is-visible' : ''}${periodIndicator.ready ? ' is-ready' : ''}`}
              style={{
                width: `${periodIndicator.w}px`,
                height: `${periodIndicator.h}px`,
                transform: `translate3d(${periodIndicator.x}px, ${periodIndicator.y}px, 0)`
              }}
            />
            <button type="button" aria-pressed={periodMode === '7d'} onClick={() => setPeriodMode('7d')} className="vd-seg-btn">7 {tr ? 'Gün' : 'Days'}</button>
            <button type="button" aria-pressed={periodMode === '30d'} onClick={() => setPeriodMode('30d')} className="vd-seg-btn">30 {tr ? 'Gün' : 'Days'}</button>
          </div>
        </div>
        <div key={periodMode} className="vd-subview-enter grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {(periodData || []).map((m) => {
            const good = m.delta == null || m.higherBetter == null ? null : (m.higherBetter ? m.delta > 0 : m.delta < 0);
            const u = fmtUnit(m.unit, lang);
            const fmtPVal = (v) => {
              if (v == null) return '—';
              if (m.unit === '%') return fmtPct(v, lang);
              if (m.unit === '') return fmtNum(v, lang);
              return `${v} ${u}`;
            };
            const fmtPDelta = (v) => {
              const abs = Math.abs(v);
              const sign = v > 0 ? '+' : '−';
              if (m.unit === '%') return `${sign}${fmtPct(abs, lang)}`;
              if (m.unit === '') return `${sign}${fmtNum(abs, lang)}`;
              return `${sign}${abs} ${u}`;
            };
            return (
              <div key={m.key} className="vd-well p-3.5 space-y-1">
                <div className="text-xs text-[var(--vd-ink-muted)] truncate">{tr ? m.labelTr : m.labelEn}</div>
                <div className="text-lg font-bold tabular-nums">{fmtPVal(m.current)}</div>
                {m.delta != null ? (
                  m.delta === 0 ? (
                    <div className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-[var(--vd-ink-muted)]">
                      <Minus size={13} aria-hidden="true" /> {fmtPVal(0)}
                    </div>
                  ) : (
                    <div className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums ${good === true ? 'text-[var(--vd-green-text)]' : good === false ? 'text-[var(--vd-rose-text)]' : 'text-[var(--vd-ink-muted)]'}`}>
                      {m.delta > 0 ? <TrendingUp size={13} aria-hidden="true" /> : <TrendingDown size={13} aria-hidden="true" />}
                      {fmtPDelta(m.delta)}
                    </div>
                  )
                ) : (
                  <span className="text-[11px] text-[var(--vd-ink-muted)]">—</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Journal Habit Impacts (strict FDR transparency!) */}
      <section className="vd-card p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold">{tr ? 'Alışkanlık Etkileri (Ertesi Gün Değişimi)' : 'Habit Impact Analysis'}</h2>
          <p className="text-xs text-[var(--vd-ink-muted)]">
            {tr ? 'Çoklu test düzeltmesini (q < 0.05) geçen etkiler vurgulanır; küçük örneklemler kesin kanıt sayılmaz.' : 'Effects surviving multiple-testing control (q < 0.05) are highlighted; small samples are tentative.'}
          </p>
        </div>
        {!journalImpacts?.length ? (
          <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Karşılaştırma için her etikette en az 3 işaretli ve 3 işaretsiz ardışık gün gerekir.' : 'Requires ≥3 tagged & ≥3 untagged consecutive days per habit.'}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {journalImpacts.slice(0, 9).map((imp) => {
              const strong = imp.q != null && imp.q < 0.05;
              const suggestive = !strong && imp.p != null && imp.p < 0.05;
              const positive = imp.higherIsBetter ? imp.delta > 0 : imp.delta < 0;
              const valColor = !strong && !suggestive
                ? 'text-[var(--vd-ink-2)]'
                : positive ? 'text-[var(--vd-green-text)]' : 'text-[var(--vd-rose-text)]';
              return (
                <div key={imp.id} className="vd-well p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-medium text-[var(--vd-ink-2)] leading-snug">
                      {tr ? imp.tagTr : imp.tagEn} → {tr ? imp.outcomeTr : imp.outcomeEn}
                    </div>
                    {strong && <span className="vd-pill bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] border border-[var(--vd-accent)]/30 text-[10px]">{tr ? 'Güvenilir' : 'Reliable'}</span>}
                    {suggestive && <span className="vd-pill vd-warn text-[10px]">{tr ? 'Ön Sinyal' : 'Tentative'}</span>}
                    {!strong && !suggestive && <span className="vd-pill vd-muted text-[10px]">{tr ? 'Belirsiz' : 'Unclear'}</span>}
                  </div>
                  <div className={`text-xl font-bold tabular-nums ${valColor}`}>
                    {imp.unit === '%'
                      ? `${imp.delta > 0 ? '+' : imp.delta < 0 ? '−' : ''}${fmtPct(Math.abs(imp.delta), lang)}`
                      : `${imp.delta > 0 ? '+' : imp.delta < 0 ? '−' : ''}${Math.abs(imp.delta)} ${fmtUnit(imp.unit, lang)}`}
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--vd-surface)] overflow-hidden">
                    <div
                      className="vd-bar-fill-clip rounded-full"
                      style={{
                        clipPath: `inset(0 ${((1 - Math.min(1, Math.abs(imp.cohenD) * 0.45)) * 100).toFixed(2)}% 0 0 round 999px)`,
                        backgroundColor: !strong && !suggestive ? 'var(--vd-ink-muted)' : (positive ? 'var(--vd-green)' : 'var(--vd-rose)')
                      }}
                    />
                  </div>
                  <div className="text-[11px] text-[var(--vd-ink-muted)] tabular-nums">
                    {tr ? 'Etki' : 'd'} {imp.cohenD} · p={fmtP(imp.p)} · q={fmtP(imp.q)} · n={imp.nWith}/{imp.nWithout}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Statistical Correlations */}
      <section className="vd-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical size={18} className="text-[var(--vd-accent)]" />
            <h2 className="text-base font-semibold">{tr ? 'Sinyal İlişkileri' : 'Signal Correlations'}</h2>
          </div>
          <span className="vd-pill vd-muted">n ≥ 7 · FDR</span>
        </div>
        <p className="text-xs text-[var(--vd-ink-muted)]">
          {tr ? 'Aynı bileşenden türeyen döngüsel çiftler hariç tutulmuştur. İlişki tek başına nedensellik anlamına gelmez.' : 'Circular coupled pairs are excluded. Correlation does not prove causation.'}
        </p>

        <div className="vd-table-wrap" tabIndex={0} role="region" aria-label={tr ? 'İlişki tablosu' : 'Correlations table'}>
          <table className="vd-table">
            <thead>
              <tr>
                <th scope="col">{tr ? 'Sinyal Çifti' : 'Pair'}</th>
                <th scope="col">n</th>
                <th scope="col">r</th>
                <th scope="col">ρ</th>
                <th scope="col">p</th>
                <th scope="col">q</th>
                <th scope="col">{tr ? 'Güven' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {(correlations || []).map((c) => {
                const sig = c.sufficient && c.q != null && c.q < 0.05;
                const sug = c.sufficient && !sig && c.p != null && c.p < 0.05;
                return (
                  <tr key={c.id}>
                    <th scope="row">{tr ? c.labelTr : c.labelEn}</th>
                    <td data-label="n" className="tabular-nums">{c.n}</td>
                    <td data-label="r" className="tabular-nums font-semibold">
                      <div className="flex items-center gap-2">
                        <span>{c.r != null ? c.r.toFixed(2) : '—'}</span>
                        {c.r != null && (
                          <span className="h-1.5 w-12 rounded-full bg-[var(--vd-surface-2)] overflow-hidden hidden sm:inline-block">
                            <span
                              className="vd-bar-fill-clip block rounded-full"
                              style={{
                                clipPath: `inset(0 ${((1 - Math.min(1, Math.abs(c.r))) * 100).toFixed(2)}% 0 0 round 999px)`,
                                backgroundColor: c.r >= 0 ? 'var(--vd-green)' : 'var(--vd-rose)'
                              }}
                            />
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label="ρ" className="tabular-nums">{c.rho != null ? c.rho.toFixed(2) : '—'}</td>
                    <td data-label="p" className="tabular-nums">{fmtP(c.p)}</td>
                    <td data-label="q" className="tabular-nums">{fmtP(c.q)}</td>
                    <td data-label={tr ? 'Güven' : 'Status'}>
                      {!c.sufficient && <span className="vd-pill vd-muted">n &lt; 7</span>}
                      {sig && <span className="vd-pill bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] border border-[var(--vd-accent)]/30">{tr ? 'Anlamlı' : 'Significant'}</span>}
                      {sug && <span className="vd-pill vd-warn">{tr ? 'Ön Sinyal' : 'Suggestive'}</span>}
                      {c.sufficient && !sig && !sug && <span className="vd-pill vd-muted">{tr ? 'Zayıf' : 'Null'}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Meal Timing & Sleep Window */}
      <section className="vd-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Utensils size={17} className="text-[var(--vd-amber-text)]" />
            <div>
              <h2 className="text-base font-semibold">{tr ? 'Öğün Zamanlaması' : 'Meal Timing'}</h2>
              <p className="text-xs text-[var(--vd-ink-muted)] tabular-nums">
                {selectedDay?.lastMealHoursBeforeBed != null
                  ? (tr ? `Son öğün → Uyku arası: ${selectedDay.lastMealHoursBeforeBed} saat` : `Last meal → Bed gap: ${selectedDay.lastMealHoursBeforeBed} h`)
                  : (tr ? 'Gece nabzı ve uyku ile ilişkilendirmek için son öğün saatini kaydet.' : 'Log dinner times to track post-meal sleep gaps.')}
              </p>
            </div>
          </div>
          <button type="button" onClick={onOpenManual} className="vd-btn text-xs">+ {tr ? 'Öğün Ekle' : 'Log Meal'}</button>
        </div>
        {recentMeals.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {recentMeals.map((m) => (
              <div key={m.id || `${m.date}-${m.time}`} className="vd-well px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold truncate">{m.label}</div>
                  <div className="text-[var(--vd-ink-muted)] tabular-nums">{m.date} · {m.time} · {mealTagLabel(m.tag)}</div>
                </div>
                {m.source === 'manual-entry' && (
                  <button type="button" onClick={() => onDeleteMeal(m.id)} className="text-[var(--vd-rose-text)] p-1 rounded hover:bg-[var(--vd-rose-soft)]" aria-label={tr ? 'Sil' : 'Delete'}>
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Henüz öğün kaydı yok.' : 'No meals logged yet.'}</p>
        )}
      </section>

      {/* AI Physiology Coach */}
      <section className="vd-card-hero p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-[var(--vd-accent)]" />
            <h2 className="text-base font-semibold">{tr ? 'Kişisel Fizyoloji Koçu' : 'AI Physiology Coach'}</h2>
          </div>
          <span className="vd-pill vd-muted">
            {settings.aiProvider === 'local'
              ? (tr ? 'Yerel Özet Motoru' : 'Local Engine')
              : settings.aiProvider === 'gemini'
                ? `Gemini · ${settings.geminiModel || 'gemini-4-hydrogen'}`
                : settings.aiProvider === 'toprak-ai'
                  ? `Toprak AI · ${settings.aiModel}`
                  : settings.aiProvider === 'openai'
                    ? `OpenAI · ${settings.aiModel}`
                    : `${settings.aiProvider} · ${settings.aiModel}`}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {presets.map((p, i) => (
            <button key={i} type="button" onClick={() => handleAsk(p)} className="vd-btn text-xs text-left">
              {p}
            </button>
          ))}
        </div>

        <div ref={chatScrollRef} className="vd-well p-4 max-h-96 overflow-y-auto space-y-3">
          {!chat.length && (
            <p className="text-xs text-[var(--vd-ink-muted)]">{tr ? 'Bir soru yaz veya hazır seçeneklerden birine tıkla. Koç yalnızca ölçülen verilerini yorumlar.' : 'Type a question or pick a preset above. Coach uses only your measured data.'}</p>
          )}
          {chat.map((msg, i) => (
            <div key={i} className={`vd-msg-enter rounded-xl p-3.5 text-sm border ${msg.role === 'user' ? 'bg-[var(--vd-accent-soft)] border-[var(--vd-accent)]/30 ml-6' : 'bg-[var(--vd-surface)] border-[var(--vd-border)] mr-2'}`}>
              <div className="text-[11px] font-semibold text-[var(--vd-accent)] mb-1">
                {msg.role === 'user' ? (tr ? 'Sen' : 'You') : (tr ? 'VitalDeck Koç' : 'VitalDeck Coach')}
              </div>
              <SafeMarkdown text={msg.text} />
            </div>
          ))}
          <AnimatedCollapse show={busy} exitMs={210}>
            <div className="pt-1 inline-flex items-center gap-2 text-xs font-medium text-[var(--vd-accent)]">
              <span>{tr ? 'Yanıt hazırlanıyor' : 'Analyzing'}</span>
              <span className="vd-typing-dots" aria-hidden="true"><span /><span /><span /></span>
            </div>
          </AnimatedCollapse>
        </div>

        <div>
          <AnimatedCollapse show={Boolean(err)} exitMs={210}>
            <div role="alert" className="mb-3 rounded-xl border border-rose-500/35 bg-[var(--vd-rose-soft)] p-3 flex items-center gap-2 text-xs text-[var(--vd-rose-text)]">
              <AlertCircle size={15} className="shrink-0" /> {err}
            </div>
          </AnimatedCollapse>

          <form onSubmit={(e) => { e.preventDefault(); handleAsk(); }} className="flex gap-2">
          <input
            type="text"
            autoComplete="off"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={tr ? 'Örn: Dünkü antrenman bugünkü nabzımı nasıl etkiledi?' : 'Ask about your recovery, sleep, or workouts…'}
            aria-label={tr ? 'Koça soru sor' : 'Ask coach'}
            className="vd-input flex-1"
          />
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()} className="vd-btn text-[var(--vd-rose-text)]" aria-label={tr ? 'Durdur' : 'Stop'}>
              <Square size={15} />
            </button>
          ) : (
            <button type="submit" disabled={busy || !question.trim()} className="vd-btn-primary px-4" aria-label={tr ? 'Gönder' : 'Send'}>
              <Send size={15} />
            </button>
          )}
          </form>
        </div>
      </section>
    </div>
  );
}
