import React, { useRef, useState } from 'react';
import { Send, FlaskConical, AlertCircle, Sparkles, Square } from 'lucide-react';
import { SafeMarkdown } from './SafeMarkdown.jsx';
import { askScientificCoach } from '../lib/aiCoach.js';
import { CITATION_LIST } from '../lib/citations.js';

export function InsightsView({ lang, correlations, journalImpacts, telemetryContext, settings, isDemo, chat, onChatChange }) {
  const tr = lang === 'tr';
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [showRefs, setShowRefs] = useState(false);
  const abortRef = useRef(null);

  const presets = tr
    ? [
        'Son 14 günde HRV ve uyku eğilimimi bilimsel olarak özetle.',
        'Bugün yüksek yoğunluklu antrenman yapmaya uygun muyum?',
        'Verilerimde istatistiksel olarak anlamlı hangi ilişkiler var?'
      ]
    : [
        'Summarize my 14-day HRV and sleep trend scientifically.',
        'Am I ready for high-intensity training today?',
        'Which associations in my data are statistically meaningful?'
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
    <div className="space-y-4">
      <section className="vd-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2"><FlaskConical size={18} className="text-[var(--vd-accent)]" /><h2 className="font-display text-xl font-semibold">{tr ? 'Kişisel İstatistiksel Korelasyonlar' : 'Personal Correlations'}</h2></div>
          <span className="font-mono text-[10px] rounded bg-[var(--vd-surface-alt)] border border-[var(--vd-rule-soft)] px-2 py-0.5 text-[var(--vd-ink-muted)]">n ≥ 7 · BH-FDR q</span>
        </div>
        <p className="text-xs text-[var(--vd-ink-muted)] mb-3">{tr ? 'Pearson r, Spearman ρ ve Student-t p-değeri. Korelasyon nedensellik değildir.' : 'Pearson r, Spearman ρ, Student-t p-value. Correlation ≠ causation.'}</p>

        <div className="vd-table-wrap" tabIndex={0} role="region" aria-label="Correlations">
          <table className="vd-table">
            <thead><tr><th>{tr ? 'Çift' : 'Pair'}</th><th className="normal-case">n</th><th className="normal-case">r</th><th className="normal-case">ρ</th><th className="normal-case">p</th><th className="normal-case">FDR q</th><th>{tr ? 'Durum' : 'Status'}</th></tr></thead>
            <tbody>
              {(correlations || []).map((c) => {
                const sig = c.sufficient && c.q != null && c.q < 0.05;
                const sug = c.sufficient && !sig && c.p != null && c.p < 0.05;
                return (
                  <tr key={c.id}>
                    <th>{tr ? c.labelTr : c.labelEn}</th>
                    <td data-label="n" className="font-mono tabular-nums">{c.n}</td>
                    <td data-label="Pearson r" className="font-mono tabular-nums font-bold">
                      <div className="flex items-center gap-2">
                        <span>{c.r != null ? c.r.toFixed(3) : '—'}</span>
                        {c.r != null && (
                          <span className="h-1.5 w-14 rounded-full bg-[var(--vd-surface-alt)] overflow-hidden hidden sm:inline-block">
                            <span className="block h-full" style={{ width: `${Math.abs(c.r) * 100}%`, backgroundColor: c.r >= 0 ? '#10b981' : '#e11d48' }} />
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label="Spearman ρ" className="font-mono tabular-nums">{c.rho != null ? c.rho.toFixed(3) : '—'}</td>
                    <td data-label="p-değeri" className="font-mono tabular-nums">{c.p != null ? c.p.toFixed(4) : '—'}</td>
                    <td data-label="FDR q" className="font-mono tabular-nums">{c.q != null ? c.q.toFixed(4) : '—'}</td>
                    <td data-label={tr ? 'Durum' : 'Status'} className="font-mono text-[10px]">
                      {!c.sufficient && <span className="text-[var(--vd-ink-muted)]">n&lt;7</span>}
                      {sig && <span className="rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 font-semibold">FDR &lt; 0.05</span>}
                      {sug && <span className="rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 px-1.5 py-0.5">{tr ? 'Ön Sinyal' : 'Suggestive'}</span>}
                      {c.sufficient && !sig && !sug && <span className="text-[var(--vd-ink-muted)]">{tr ? 'Anlamsız' : 'Null'}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Journal Behavior Impacts */}
      <section className="vd-card p-5">
        <h3 className="font-display text-lg font-semibold mb-2">{tr ? 'Günlük Etiket Etkileri (Welch t / Cohen d)' : 'Journal Impacts (Welch t / Cohen d)'}</h3>
        {!journalImpacts?.length ? (
          <p className="font-mono text-xs text-[var(--vd-ink-muted)]">{tr ? 'Her grupta en az 3 etiketli & 3 etiketsiz gün gerekir.' : 'Needs ≥3 tagged & ≥3 untagged days per group.'}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {journalImpacts.slice(0, 9).map((imp) => {
              const positive = imp.higherIsBetter ? imp.delta > 0 : imp.delta < 0;
              return (
                <div key={imp.id} className="rounded-lg border border-[var(--vd-rule-soft)] p-3 bg-[var(--vd-surface-alt)]">
                  <div className="font-mono text-[10px] uppercase text-[var(--vd-ink-muted)]">{tr ? imp.tagTr : imp.tagEn} → {tr ? imp.outcomeTr : imp.outcomeEn}</div>
                  <div className={`mt-1 font-mono text-xl font-bold tabular-nums ${positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {imp.delta > 0 ? `+${imp.delta}` : imp.delta} {!tr && imp.unit === 'dk' ? 'min' : imp.unit}
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-[var(--vd-surface)] overflow-hidden">
                    <div className="h-full" style={{ width: `${Math.min(100, Math.abs(imp.cohenD) * 50)}%`, backgroundColor: positive ? '#10b981' : '#e11d48' }} />
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[var(--vd-ink-muted)]">d={imp.cohenD} · p={imp.p ?? '—'} · n={imp.nWith}/{imp.nWithout}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* High-Contrast Scientific AI Coach (tone="dark" fixed!) */}
      <section className="hw-deck p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2a2825]">
          <div className="flex items-center gap-2"><Sparkles size={17} className="text-[#ff5722]" /><h3 className="font-display text-lg font-semibold text-[#f4f1ea]">{tr ? 'Kanıta Dayalı AI Fizyoloji Koçu' : 'Evidence-Based AI Coach'}</h3></div>
          <span className="font-mono text-[10px] rounded bg-[#1d1c1a] border border-[#35322e] px-2 py-0.5 text-[#cbc6bc]">
            {settings.aiProvider === 'local' ? (tr ? 'Yerel Kanıt Motoru' : 'Local Engine') : `${settings.aiProvider} · ${settings.aiModel}`}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map((p, i) => <button key={i} type="button" onClick={() => handleAsk(p)} className="hw-key px-2.5 py-1.5 text-xs">{p}</button>)}
        </div>

        <div className="mt-4 hw-well p-4 max-h-96 overflow-y-auto space-y-3">
          {!chat.length && (
            <p className="font-mono text-xs text-[#9b958a]">{tr ? 'Sorunu yaz veya hazır sorulardan birini seç. AI yalnızca gerçek JSON verini görür.' : 'Ask a question below. AI sees only your real JSON telemetry.'}</p>
          )}
          {chat.map((msg, i) => (
            <div key={i} className={`rounded-lg p-3 text-sm ${msg.role === 'user' ? 'bg-[#252320] text-[#f4f1ea] ml-6' : 'bg-[#141412] border border-[#2d2a26] mr-3'}`}>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#ff5722] mb-1">
                {msg.role === 'user' ? (tr ? 'SEN' : 'YOU') : `VITALDECK AI · ${msg.provider || ''}`}
              </div>
              <SafeMarkdown text={msg.text} tone="dark" />
            </div>
          ))}
          {busy && <div className="font-mono text-xs text-[#ff5722]">{tr ? 'Analiz hesaplanıyor...' : 'Analyzing...'}</div>}
        </div>

        {err && <div className="mt-2 flex items-center gap-2 text-xs text-rose-400 font-mono"><AlertCircle size={14} /> {err}</div>}

        <form onSubmit={(e) => { e.preventDefault(); handleAsk(); }} className="mt-3 flex gap-2">
          <input type="text" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={tr ? 'Örn: Dünkü efor bugünkü nabzımı nasıl etkiledi?' : 'Ask about your trends...'} className="flex-1 rounded border border-[#35322e] bg-[#0b0b0a] px-3 py-2 text-sm text-[#f4f1ea] placeholder:text-[#7a756c]" />
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()} className="keycap-btn px-3 py-2 text-xs font-semibold text-rose-400 border-rose-500/40" aria-label={tr ? 'Durdur' : 'Stop'}><Square size={14} /></button>
          ) : (
            <button type="submit" disabled={busy} className="keycap-orange px-4 py-2 text-sm font-semibold"><Send size={15} /></button>
          )}
        </form>
      </section>

      <section className="vd-card p-5">
        <button type="button" onClick={() => setShowRefs((v) => !v)} className="flex w-full items-center justify-between text-left">
          <h3 className="font-display text-lg font-semibold">{tr ? `Akademik Kaynakça (${CITATION_LIST.length} Doğrulanmış Makale)` : `Academic Bibliography (${CITATION_LIST.length} Papers)`}</h3>
          <span className="font-mono text-sm text-[var(--vd-accent)]">{showRefs ? '−' : '+'}</span>
        </button>
        {showRefs && (
          <ol className="mt-4 space-y-3 border-t border-[var(--vd-rule-faint)] pt-4 text-xs leading-relaxed">
            {CITATION_LIST.map((c) => (
              <li key={c.id} className="border-b border-[var(--vd-rule-faint)] pb-2.5">
                <p className="font-semibold">{c.authors} ({c.year}). <em>{c.title}</em>. {c.journal}. {c.url && <a href={c.url} target="_blank" rel="noreferrer" className="font-mono text-[var(--vd-accent)] underline">{c.doi ? `doi:${c.doi}` : 'PubMed'}</a>}</p>
                <p className="mt-0.5 text-[var(--vd-ink-muted)]">{tr ? c.noteTr : c.noteEn}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
