/**
 * Evidence-Based AI Coach — strictly grounded in measured telemetry JSON.
 * Works zero-key via deterministic summary, OR connects to:
 *  - Local Toprak AI Server / Ollama (OpenAI-compatible)
 *  - Google Gemini API (v1beta Interactions REST API)
 *  - Any OpenAI-compatible endpoint
 * STRICT RULE: Never output academic paper names, author/year citations, or DOIs in UI text!
 */
import { buildProxyHeaders, readVaultSecret } from './secureVault.js';

export function buildTelemetryContext({ latest, recentDays, sleepStats, sri, jetlag, sleepDebt, correlations, journalImpacts, hrMaxInfo }) {
  const compactRecent = (recentDays || []).slice(-14).map((d) => ({
    date: d.date,
    recovery: d.recoveryScore,
    sleepMin: d.sleepMin,
    sleepEff: d.sleepEfficiencyPct,
    deepPct: d.deepPct,
    remPct: d.remPct,
    hrvMs: d.hrvRmssdMs,
    lnRmssd: d.lnRmssd,
    rhr: d.restingHr,
    spo2: d.spo2Pct,
    resp: d.respiratoryRate,
    tempDevC: d.tempDevC,
    steps: d.steps,
    workoutTrimp: d.workoutTrimp,
    totalTrimp: d.totalTrimp,
    strain: d.dayStrain,
    acwr: d.acwr,
    lastMealGapH: d.lastMealHoursBeforeBed,
    tags: d.journalTags
  }));

  return {
    latestDate: latest?.date || null,
    latestMetrics: latest ? {
      recoveryScore: latest.recoveryScore,
      recoveryZone: latest.recoveryZone,
      recoveryComponents: latest.recoveryComponents,
      hrvRmssdMs: latest.hrvRmssdMs,
      lnRmssd: latest.lnRmssd,
      lnRmssd7dMean: latest.lnRmssd7dMean,
      lnRmssd7dCvPct: latest.lnRmssd7dCvPct,
      restingHr: latest.restingHr,
      zRhr: latest.zRhr,
      zHrv: latest.zHrv,
      tempDevC: latest.tempDevC,
      respiratoryRate: latest.respiratoryRate,
      spo2Pct: latest.spo2Pct,
      sleepMin: latest.sleepMin,
      sleepEfficiencyPct: latest.sleepEfficiencyPct,
      deepPct: latest.deepPct,
      remPct: latest.remPct,
      dayStrain: latest.dayStrain,
      acwr: latest.acwr,
      weeklyLoadChangePct: latest.weeklyLoadChangePct,
      strainAlert: latest.strainAlert,
      anomalyFlags: latest.anomalyFlags,
      origins: latest.origins
    } : null,
    hrMax: hrMaxInfo,
    sleepRegularityIndex: sri,
    socialJetlag: jetlag,
    sleepDebt14d: sleepDebt,
    sleepStats7d: sleepStats,
    significantCorrelations: (correlations || [])
      .filter((c) => c.sufficient && Math.abs(c.r) >= 0.35 && (c.p == null || c.p < 0.05))
      .slice(0, 6),
    journalEffects: (journalImpacts || []).filter((j) => j.p != null && j.p < 0.05).slice(0, 5),
    last14Days: compactRecent
  };
}

/** Zero-key deterministic daily summary — plain language, zero paper names */
export function generateLocalScientificBriefing({ lang = 'tr', context, isDemo = false }) {
  const tr = lang === 'tr';
  const m = context?.latestMetrics;
  if (!m) {
    return tr
      ? 'Henüz gerçek ölçüm verisi yok. Telefonunda Health Connect bağlantısını kur veya CSV/JSON dosyası içe aktar.'
      : 'No real physiological data yet. Connect Health Connect on Android or import a CSV/JSON export.';
  }

  const lines = [];
  if (isDemo) {
    lines.push(tr ? '**Not:** Örnek (demo) veri gösteriliyor.' : '**Note:** Showing synthetic demo data.');
  }
  lines.push(tr ? `### Günlük Özet — ${context.latestDate}` : `### Daily Summary — ${context.latestDate}`);

  if (m.recoveryScore != null) {
    const zoneLabel = m.recoveryZone === 'green'
      ? (tr ? 'Yüksek hazırlık' : 'High readiness')
      : m.recoveryZone === 'yellow'
        ? (tr ? 'Dengeli' : 'Moderate')
        : (tr ? 'Düşük — dinlenmeye odaklan' : 'Low — prioritize rest');
    lines.push(
      tr
        ? `- **Toparlanma:** **${m.recoveryScore}/100** (${zoneLabel}) — ${m.recoveryComponents.length} temel sinyalin kişisel bazala göre ağırlıklı özeti.`
        : `- **Recovery:** **${m.recoveryScore}/100** (${zoneLabel}) — weighted across ${m.recoveryComponents.length} personal baseline signals.`
    );
  } else {
    lines.push(
      tr
        ? '- **Toparlanma:** Yetersiz veri — en az 2 ölçüm alanında 5 günlük bazal geçmiş gerekiyor.'
        : '- **Recovery:** Insufficient data — requires at least 2 domains with ≥5 baseline days.'
    );
  }

  if (m.hrvRmssdMs != null) {
    lines.push(
      tr
        ? `- **HRV (Otonom Denge):** **${m.hrvRmssdMs} ms**${m.zHrv != null ? ` (bazala göre ${m.zHrv >= 0 ? '+' : ''}${m.zHrv} SD)` : ''}. Tek günlük oynamalar yerine 7 günlük ortalamayı takip etmek daha güvenilirdir.`
        : `- **HRV (Autonomic Tone):** **${m.hrvRmssdMs} ms**${m.zHrv != null ? ` (${m.zHrv >= 0 ? '+' : ''}${m.zHrv} SD vs baseline)` : ''}. Track the 7-day rolling trend rather than single-day swings.`
    );
  }

  if (m.sleepMin != null) {
    const hrs = (m.sleepMin / 60).toFixed(1);
    const meetsTarget = m.sleepMin >= 420;
    lines.push(
      tr
        ? `- **Uyku:** **${hrs} sa** (${meetsTarget ? '7 sa yetişkin hedefinin üzerinde' : '7 sa hedefinin altında'})${m.sleepEfficiencyPct != null ? ` · Verimlilik: %${m.sleepEfficiencyPct}` : ''}. Giyilebilir cihaz evre tahminleri eğilim takibi içindir.`
        : `- **Sleep:** **${hrs} h** (${meetsTarget ? 'meets 7 h target' : 'below 7 h target'})${m.sleepEfficiencyPct != null ? ` · Efficiency: ${m.sleepEfficiencyPct}%` : ''}. Wearable sleep stages are best used for trends.`
    );
  }

  if (context.sleepDebt14d && context.sleepDebt14d.debtMinutes > 0) {
    lines.push(
      tr
        ? `- **14 Günlük Uyku Borcu:** **${(context.sleepDebt14d.debtMinutes / 60).toFixed(1)} sa** (${context.sleepDebt14d.nightsSampled} gece).`
        : `- **14-Day Sleep Debt:** **${(context.sleepDebt14d.debtMinutes / 60).toFixed(1)} h** (${context.sleepDebt14d.nightsSampled} nights).`
    );
  }

  if (context.sleepRegularityIndex) {
    lines.push(
      tr
        ? `- **Uyku Düzenliliği:** **${context.sleepRegularityIndex.sri}/100** (${context.sleepRegularityIndex.sri >= 75 ? 'düzenli' : context.sleepRegularityIndex.sri >= 55 ? 'orta' : 'düzensiz'}).`
        : `- **Sleep Regularity:** **${context.sleepRegularityIndex.sri}/100** (${context.sleepRegularityIndex.sri >= 75 ? 'regular' : context.sleepRegularityIndex.sri >= 55 ? 'moderate' : 'irregular'}).`
    );
  }

  if (m.strainAlert) {
    const flags = m.anomalyFlags.map((f) => (tr ? f.tr : f.en)).join(', ');
    lines.push(
      tr
        ? `- **Dikkat:** Birden fazla temel sinyalde eşzamanlı sapma var (${flags}). Bugün dinlenme ve sıvı alımını önceliklendirebilirsin.`
        : `- **Notice:** Concurrent deviations detected (${flags}). Consider prioritizing rest and hydration today.`
    );
  }

  if (context.significantCorrelations?.length) {
    const top = context.significantCorrelations[0];
    lines.push(
      tr
        ? `- **Öne Çıkan İlişki:** ${top.labelTr} (\`r = ${top.r}\`, n=${top.n}). *İlişki tek başına nedensellik göstermez.*`
        : `- **Notable Pattern:** ${top.labelEn} (\`r = ${top.r}\`, n=${top.n}). *Association does not prove causation.*`
    );
  }

  return lines.join('\n');
}

function buildSystemPrompt(lang, isDemo) {
  return lang === 'tr'
    ? `Sen VitalDeck fizyoloji asistanısın. KURALLAR:
1. Yalnızca JSON olarak verilen gerçek ölçümlere dayan; asla sayı veya ilişki uydurma.
2. Veri eksikse (null) açıkça ölçüm olmadığını söyle.
3. Korelasyonu nedensellik olarak sunma; örneklem sayısını (n) belirt.
4. Klinik tanı koyma; sade, anlaşılır ve eyleme dönük Türkçe yaz.
5. Yanıtlarında makale, yazar, dergi adı veya DOI ASLA yazma.${isDemo ? '\n6. Bu veriler örnek demo verisidir — kısaca belirt.' : ''}`
    : `You are VitalDeck's physiology assistant. RULES:
1. Rely ONLY on the provided JSON telemetry; never invent numbers or patterns.
2. Explicitly say when a metric is missing (null).
3. Never confuse correlation with causation; note sample size (n).
4. Do not diagnose medical conditions; keep guidance concise, plain, and actionable.
5. NEVER mention paper titles, author names, years, journals, or DOIs.${isDemo ? '\n6. Note briefly that current data is synthetic demo data.' : ''}`;
}

export async function askScientificCoach({ settings, question, context, isDemo = false, signal = undefined, timeoutMs = 45000 }) {
  const lang = settings?.lang || 'tr';
  const provider = settings?.aiProvider || 'local';

  if (provider === 'local') {
    return {
      text: generateLocalScientificBriefing({ lang, context, isDemo }),
      provider: 'local-engine'
    };
  }

  const sys = buildSystemPrompt(lang, isDemo);
  const userContent = `TELEMETRY JSON:\n${JSON.stringify(context)}\n\nUSER QUESTION:\n${question}`;

  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);

  try {
    if (provider === 'gemini') {
      const key = readVaultSecret('vd_ai_api_key', settings.aiApiKey).trim();
      if (!key) throw new Error(lang === 'tr' ? 'Gemini API anahtarı girilmedi.' : 'Gemini API key missing.');
      const model = (settings.geminiModel || 'gemini-4-hydrogen').replace(/^gemini\//, '');
      const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
          'Api-Revision': '2026-05-20'
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          system_instruction: sys,
          input: userContent,
          store: false,
          generation_config: { max_output_tokens: 900 }
        })
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        throw new Error(`Gemini HTTP ${resp.status}: ${txt.slice(0, 180)}`);
      }
      const json = await resp.json();
      let text = typeof json?.output_text === 'string' ? json.output_text : '';
      if (!text && Array.isArray(json?.steps)) {
        text = json.steps
          .filter((s) => s?.type === 'model_output' && Array.isArray(s.content))
          .flatMap((s) => s.content.filter((c) => c?.type === 'text' && c.text).map((c) => c.text))
          .join('');
      }
      return { text: text || '(Boş yanıt)', provider: `gemini/${model}` };
    }

    const baseUrl = String(settings.aiBaseUrl || 'https://toprak.tail4c4803.ts.net:8443/v1').replace(/\/+$/, '');
    const token = readVaultSecret('vd_ai_api_key', settings.aiApiKey).trim();
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: buildProxyHeaders(token),
      signal: controller.signal,
      body: JSON.stringify({
        model: settings.aiModel || 'gemini/gemini-helium',
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: userContent }
        ]
      })
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(`AI HTTP ${resp.status}: ${txt.slice(0, 180)}`);
    }
    const json = await resp.json();
    const text = json?.choices?.[0]?.message?.content || '';
    return { text: text || '(Boş yanıt)', provider: settings.aiModel || 'openai-compat' };
  } catch (e) {
    if (controller.signal.aborted && !signal?.aborted) {
      throw new Error(lang === 'tr' ? `Yanıt ${Math.round(timeoutMs / 1000)}sn içinde zaman aşımına uğradı.` : `Request timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}
