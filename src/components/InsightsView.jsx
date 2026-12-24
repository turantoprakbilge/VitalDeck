import React, { useState } from 'react';
import { Send, FlaskConical, AlertCircle, Sparkles } from 'lucide-react';
import { SafeMarkdown } from './SafeMarkdown.jsx';
import { askScientificCoach } from '../lib/aiCoach.js';
import { CITATION_LIST } from '../lib/citations.js';

export function InsightsView({ lang, correlations, journalImpacts, telemetryContext, settings, isDemo }) {
  const tr = lang === 'tr';
  const [question, setQuestion] = useState('');
  const [chat, setChat] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [showRefs, setShowRefs] = useState(false);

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
    setChat((prev) => [...prev, { role: 'user', text: q }]);
    if (!textToAsk) setQuestion('');
    try {
      const res = await askScientificCoach({
        settings,
        question: q,
        context: telemetryContext,
        isDemo
      });
      setChat((prev) => [...prev, { role: 'assistant', text: res.text, provider: res.provider }]);
    } catch (e) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Statistical Correlations */}
      <section className="vd-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <FlaskConical size={18} className="text-[var(--vd-accent)]" />
            <h2 className="font-display text-xl font-semibold">
              {tr ? 'Kişisel İstatistiksel Korelasyonlar' : 'Personal Statistical Correlations'}
            </h2>
          </div>
          <span className="font-mono text-[10px] rounded bg-[var(--vd-surface-alt)] border border-[var(--vd-rule-soft)] px-2 py-0.5 text-[var(--vd-ink-muted)]">
            {tr ? 'n ≥ 7 zorunlu · BH-FDR q-değeri' : 'n ≥ 7 required · BH-FDR q-value'}
          </span>
        </div>
        <p className="text-xs text-[var(--vd-ink-muted)] mb-4">
          {tr
            ? 'Gerçek Pearson r, Spearman ρ ve iki kuyruklu Student-t p-değeri hesaplanır. Korelasyon nedensellik anlamına gelmez; çoklu test yanılgısını görmek için BH-FDR q-değerini kontrol et.'
            : 'Exact Pearson r, Spearman ρ, and two-tailed Student-t p-values are computed. Correlation does not imply causation; inspect BH-FDR q-values for multiple-testing adjustment.'}
        </p>

        <div className="vd-table-wrap" tabIndex={0} role="region" aria-label={tr ? 'Korelasyon tablosu' : 'Correlations table'}>
          <table className="vd-table">
            <thead>
              <tr>
                <th>{tr ? 'Metrik Çifti' : 'Metric Pair'}</th>
                <th>n</th>
                <th>Pearson r</th>
                <th>Spearman ρ</th>
                <th>p</th>
                <th>FDR q</th>
                <th>{tr ? 'Durum' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {(correlations || []).map((c) => {
                const sig = c.sufficient && c.q != null && c.q < 0.05;
                const suggestive = c.sufficient && !sig && c.p != null && c.p < 0.05;
                return (
                  <tr key={c.id} className="vd-cv-row">
                    <th>{tr ? c.labelTr : c.labelEn}</th>
                    <td data-label="n" className="font-mono tabular-nums">{c.n}</td>
                    <td data-label="Pearson r" className="font-mono tabular-nums font-semibold">
                      {c.r != null ? c.r.toFixed(3) : '—'}
                    </td>
                    <td data-label="Spearman ρ" className="font-mono tabular-nums">{c.rho != null ? c.rho.toFixed(3) : '—'}</td>
                    <td data-label="p" className="font-mono tabular-nums">{c.p != null ? c.p.toFixed(4) : '—'}</td>
                    <td data-label="FDR q" className="font-mono tabular-nums">{c.q != null ? c.q.toFixed(4) : '—'}</td>
                    <td data-label={tr ? 'Durum' : 'Status'} className="font-mono text-[10px]">
                      {!c.sufficient && <span className="text-[var(--vd-ink-muted)]">{tr ? 'Yetersiz (n<7)' : 'Low n (<7)'}</span>}
                      {sig && <span className="rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 font-semibold">{tr ? 'FDR < 0.05' : 'FDR < 0.05'}</span>}
                      {suggestive && <span className="rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 px-1.5 py-0.5">{tr ? 'Ön Sinyal' : 'Suggestive'}</span>}
                      {c.sufficient && !sig && !suggestive && <span className="text-[var(--vd-ink-muted)]">{tr ? 'Anlamsız' : 'Null'}</span>}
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
        <h3 className="font-display text-lg font-semibold mb-1">{tr ? 'Günlük Etiket Etkileri (Welch t / Cohen d)' : 'Journal Behavior Effects (Welch t / Cohen d)'}</h3>
        <p className="text-xs text-[var(--vd-ink-muted)] mb-3">
          {tr
            ? 'Bir etiketin işaretlendiği gün ile işaretlenmediği günlerin ertesi sabah ölçümleri karşılaştırılır (her grupta n ≥ 3 şart).'
            : 'Compares next-day outcomes after tagged vs. untagged days (requires n ≥ 3 per group).'}
        </p>
        {!journalImpacts?.length ? (
          <p className="font-mono text-xs text-[var(--vd-ink-muted)]">
            {tr ? 'Henüz yeterli etiketlenmiş gün yok (en az 3 etiketli & 3 etiketsiz gün gerekir).' : 'Not enough tagged days yet (requires ≥3 tagged & ≥3 untagged days).'}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {journalImpacts.slice(0, 9).map((imp) => {
              const positiveOutcome = imp.higherIsBetter ? imp.delta > 0 : imp.delta < 0;
              return (
                <div key={imp.id} className="rounded border border-[var(--vd-rule-soft)] p-3 bg-[var(--vd-surface-alt)]">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--vd-ink-muted)]">
                    {tr ? imp.tagTr : imp.tagEn} → {tr ? imp.outcomeTr : imp.outcomeEn}
                  </div>
                  <div className={`mt-1 font-mono text-xl font-bold tabular-nums ${positiveOutcome ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                    {imp.delta > 0 ? `+${imp.delta}` : imp.delta} {imp.unit}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[var(--vd-ink-muted)]">
                    d = {imp.cohenD} · p = {imp.p ?? '—'} · n={imp.nWith}/{imp.nWithout}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Scientific AI Coach */}
      <section className="hw-deck p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2a2825]">
          <div className="flex items-center gap-2">
            <Sparkles size={17} className="text-[#ff5722]" />
            <h3 className="font-display text-lg font-semibold text-[#f4f1ea]">
              {tr ? 'Kanıta Dayalı AI Fizyoloji Koçu' : 'Evidence-Based AI Physiology Coach'}
            </h3>
          </div>
          <span className="font-mono text-[10px] rounded bg-[#1d1c1a] border border-[#35322e] px-2 py-0.5 text-[#c2bdb2]">
            {settings.aiProvider === 'local'
              ? (tr ? 'Sıfır-Anahtar Yerel Motor' : 'Zero-Key Local Engine')
              : `${settings.aiProvider} · ${settings.aiModel}`}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map((p, i) => (
            <button key={i} type="button" onClick={() => handleAsk(p)} className="hw-key px-2.5 py-1.5 text-xs">
              {p}
            </button>
          ))}
        </div>

        <div className="mt-4 hw-well p-4 max-h-96 overflow-y-auto space-y-3">
          {!chat.length && (
            <p className="font-mono text-xs text-[#8f8a80]">
              {tr
                ? 'Sorunu yaz veya yukarıdaki hazır sorulardan birini seç. AI yalnızca hesaplanmış gerçek JSON verini görür ve kaynak dışı sayı uydurmamak üzere kısıtlanır.'
                : 'Type a question or pick a preset above. The AI sees only your computed JSON telemetry and is strictly instructed never to invent values.'}
            </p>
          )}
          {chat.map((msg, i) => (
            <div key={i} className={`rounded p-3 text-sm ${msg.role === 'user' ? 'bg-[#22211e] text-[#f4f1ea] ml-6' : 'bg-[#141413] border border-[#2b2926] text-[#e7e2d7] mr-4'}`}>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#ff5722] mb-1">
                {msg.role === 'user' ? (tr ? 'SEN' : 'YOU') : `VITALDECK AI · ${msg.provider || ''}`}
              </div>
              <div className="prose-invert">
                <SafeMarkdown text={msg.text} />
              </div>
            </div>
          ))}
          {busy && <div className="font-mono text-xs text-[#ff5722]">{tr ? 'Analiz hesaplanıyor...' : 'Analyzing telemetry...'}</div>}
        </div>

        {err && (
          <div className="mt-2 flex items-center gap-2 text-xs text-rose-400 font-mono">
            <AlertCircle size={14} /> {err}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="mt-3 flex gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={tr ? 'Örn: Dünkü antrenman HRV değerimi nasıl etkiledi?' : 'E.g. How did yesterday’s workout affect my HRV?'}
            className="flex-1 rounded border border-[#35322e] bg-[#0c0c0b] px-3 py-2 text-sm text-[#f4f1ea] placeholder:text-[#6f6b63]"
          />
          <button type="submit" disabled={busy} className="keycap-orange px-4 py-2 text-sm font-semibold">
            <Send size={15} /> {tr ? 'Sor' : 'Ask'}
          </button>
        </form>
      </section>

      {/* Peer-Reviewed Bibliography */}
      <section className="vd-card p-5">
        <button
          type="button"
          onClick={() => setShowRefs((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <h3 className="font-display text-lg font-semibold">
            {tr ? `Akademik Kaynakça (${CITATION_LIST.length} Doğrulanmış Makale)` : `Academic Bibliography (${CITATION_LIST.length} Verified Papers)`}
          </h3>
          <span className="font-mono text-xs text-[var(--vd-accent)]">{showRefs ? '−' : '+'}</span>
        </button>
        {showRefs && (
          <ol className="mt-4 space-y-3 border-t border-[var(--vd-rule-faint)] pt-4 text-xs leading-relaxed">
            {CITATION_LIST.map((c) => (
              <li key={c.id} className="border-b border-[var(--vd-rule-faint)] pb-2.5">
                <p className="font-semibold text-[var(--vd-ink)]">
                  {c.authors} ({c.year}). <em>{c.title}</em>. {c.journal}.
                  {c.url && (
                    <>
                      {' '}
                      <a href={c.url} target="_blank" rel="noreferrer" className="font-mono text-[var(--vd-accent)] underline">
                        {c.doi ? `doi:${c.doi}` : 'PubMed'}
                      </a>
                    </>
                  )}
                </p>
                <p className="mt-0.5 text-[var(--vd-ink-muted)]">{tr ? c.noteTr : c.noteEn}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
