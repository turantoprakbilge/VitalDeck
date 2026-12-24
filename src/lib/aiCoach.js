/**
 * Scientific AI Coach — strictly grounded in computed telemetry & verified citations.
 * Works zero-key via deterministic evidence briefing, OR connects to:
 *  - Local Toprak AI Server / Ollama / Antigravity gateway (OpenAI-compatible)
 *  - Google Gemini API (user-supplied key)
 *  - Custom OpenAI-compatible endpoint
 */
import { CITATIONS } from './citations.js';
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
    trimp: d.totalTrimp,
    strain: d.dayStrain,
    acwr: d.acwr,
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
    journalEffects: (journalImpacts || []).slice(0, 5),
    last14Days: compactRecent
  };
}

/** Deterministic, zero-hallucination briefing when no external AI endpoint is configured */
export function generateLocalScientificBriefing({ lang = 'tr', context, isDemo = false }) {
  const tr = lang === 'tr';
  const m = context?.latestMetrics;
  if (!m) {
    return tr
      ? 'Henüz gerçek fizyolojik veri bağlı değil. Oppo Watch X3 / OHealth → Health Connect eşleştirmesini tamamla veya CSV/JSON içe aktar. Hiçbir metrik tahmin veya uydurma değer içermez.'
      : 'No real physiological data connected yet. Connect Oppo Watch X3 / OHealth → Health Connect or import a CSV/JSON export. No metrics are fabricated.';
  }

  const lines = [];
  if (isDemo) {
    lines.push(tr ? '⚠️ **SENTETİK DEMO MODU:** Aşağıdaki özet yalnızca örnek veri üzerindendir.' : '⚠️ **SYNTHETIC DEMO MODE:** This briefing reflects sample data only.');
  }
  lines.push(tr ? `### Bilimsel Günlük Özet — ${context.latestDate}` : `### Evidence-Based Briefing — ${context.latestDate}`);

  if (m.recoveryScore != null) {
    const zoneLabel = m.recoveryZone === 'green'
      ? (tr ? 'Yüksek Toparlanma' : 'High Readiness')
      : m.recoveryZone === 'yellow'
        ? (tr ? 'Orta / Dengeli' : 'Moderate')
        : (tr ? 'Düşük / Dikkat' : 'Low / Strain');
    lines.push(
      tr
        ? `- **Şeffaf Toparlanma İndeksi:** **${m.recoveryScore}/100** (${zoneLabel}). Bu skor ${m.recoveryComponents.length} bazal bileşenin z-skor ağırlıklı özetidir; klinik tanı değildir.`
        : `- **Transparent Recovery Index:** **${m.recoveryScore}/100** (${zoneLabel}), weighted across ${m.recoveryComponents.length} baseline z-score domains (not a clinical diagnosis).`
    );
  } else {
    lines.push(
      tr
        ? '- **Toparlanma İndeksi:** Yetersiz veri — en az 2 fizyolojik alanın bazal çizgisi (min 5 gün) gerekiyor.'
        : '- **Recovery Index:** Insufficient data — at least 2 physiological domains with ≥5 baseline days are required.'
    );
  }

  if (m.hrvRmssdMs != null) {
    lines.push(
      tr
        ? `- **Otonom Denge (HRV):** RMSSD **${m.hrvRmssdMs} ms** (lnRMSSD ${m.lnRmssd}${m.zHrv != null ? `, bazala göre ${m.zHrv >= 0 ? '+' : ''}${m.zHrv} SD` : ''}). ${CITATIONS.plews2013.short} 7 günlük ortalama ve SWC bandı (±0.5 SD) günlük gürültüyü filtreler.`
        : `- **Autonomic Tone (HRV):** RMSSD **${m.hrvRmssdMs} ms** (lnRMSSD ${m.lnRmssd}${m.zHrv != null ? `, ${m.zHrv >= 0 ? '+' : ''}${m.zHrv} SD vs baseline` : ''}). Per ${CITATIONS.plews2013.short}, 7-day rolling averages + SWC (±0.5 SD) filter day-to-day noise.`
    );
  }

  if (m.sleepMin != null) {
    const hrs = (m.sleepMin / 60).toFixed(1);
    const meetsAasm = m.sleepMin >= 420;
    lines.push(
      tr
        ? `- **Uyku:** **${hrs} sa** (${meetsAasm ? 'AASM ≥7 sa eşiğini karşılıyor' : 'AASM ≥7 sa eşiğinin altında'}) · Verimlilik: ${m.sleepEfficiencyPct != null ? `%${m.sleepEfficiencyPct}` : 'veri yok'}. (${CITATIONS.watson2015.short}; ${CITATIONS.ohayon2017.short}). Tüketici optik evre sınıflandırması PSG değildir (${CITATIONS.chinoy2021.short}).`
        : `- **Sleep:** **${hrs} h** (${meetsAasm ? 'meets AASM ≥7 h' : 'below AASM ≥7 h'}) · Efficiency: ${m.sleepEfficiencyPct != null ? `${m.sleepEfficiencyPct}%` : 'N/A'}. (${CITATIONS.watson2015.short}; ${CITATIONS.ohayon2017.short}). Optical wearable staging has error margins vs. PSG (${CITATIONS.chinoy2021.short}).`
    );
  }

  if (context.sleepDebt14d) {
    lines.push(
      tr
        ? `- **14 Günlük Uyku Borcu:** **${(context.sleepDebt14d.debtMinutes / 60).toFixed(1)} sa** (${context.sleepDebt14d.nightsSampled} gece ölçüldü; ${CITATIONS.vandongen2003.short}).`
        : `- **14-Day Sleep Debt:** **${(context.sleepDebt14d.debtMinutes / 60).toFixed(1)} h** (${context.sleepDebt14d.nightsSampled} nights; ${CITATIONS.vandongen2003.short}).`
    );
  }

  if (context.sleepRegularityIndex) {
    lines.push(
      tr
        ? `- **Uyku Düzenlilik İndeksi (SRI):** **${context.sleepRegularityIndex.sri}** / 100 (${CITATIONS.phillips2017.short}).`
        : `- **Sleep Regularity Index (SRI):** **${context.sleepRegularityIndex.sri}** / 100 (${CITATIONS.phillips2017.short}).`
    );
  }

  if (m.strainAlert) {
    const flags = m.anomalyFlags.map((f) => (tr ? f.tr : f.en)).join(', ');
    lines.push(
      tr
        ? `- **Çoklu Sinyal Sapma Uyarısı:** Eşzamanlı sapmalar tespit edildi (${flags}). Yoğun antrenmanı erteleyip dinlenme ve sıvı takibini değerlendir; bu klinik teşhis değildir.`
        : `- **Multi-Signal Deviation Notice:** Concurrent deviations detected (${flags}). Consider prioritizing rest/hydration; this is not a medical diagnosis.`
    );
  }

  if (context.significantCorrelations?.length) {
    const top = context.significantCorrelations[0];
    lines.push(
      tr
        ? `- **Öne Çıkan İstatistiksel İlişki:** ${top.labelTr} → Pearson \`r = ${top.r}\` (n=${top.n}, p=${top.p}). *Korelasyon nedensellik anlamına gelmez.*`
        : `- **Strongest Observed Association:** ${top.labelEn} → Pearson \`r = ${top.r}\` (n=${top.n}, p=${top.p}). *Correlation does not imply causation.*`
    );
  }

  return lines.join('\n');
}

function buildSystemPrompt(lang, isDemo) {
  return lang === 'tr'
    ? `Sen VitalDeck bilimsel fizyoloji asistanısın. KESİN KURALLAR:
1. Yalnızca sana JSON olarak verilen gerçek ölçümlere dayan; ASLA sayı, korelasyon veya DOI uydurma.
2. Veri eksikse (null) açıkça "ölçüm yok / OHealth aktarmadı" de.
3. Korelasyonu nedensellik olarak sunma; n ve p değerlerini an.
4. Klinik tanı koyma; giyilebilir optik PPG/uyku evrelerinin PSG karşısındaki hata payını gerektiğinde hatırlat (Chinoy et al., 2021; Shaffer & Ginsberg, 2017; Plews et al., 2013; Ohayon et al., 2017; Impellizzeri et al., 2020).
5. Yanıtlarını öz, yapılandırılmış ve Türkçe ver.${isDemo ? '\n6. ŞU ANKİ VERİ SENTETİK DEMO VERİSİDİR — bunu mutlaka belirt.' : ''}`
    : `You are VitalDeck's evidence-based physiology assistant. STRICT RULES:
1. Rely ONLY on the provided JSON telemetry; NEVER fabricate numbers, correlations, or DOIs.
2. If a field is null, explicitly state data is unavailable / not exported.
3. Never confuse correlation with causation; cite sample size n and p-value.
4. Do not diagnose medical conditions; note optical PPG/sleep-staging error margins vs. PSG when relevant (Chinoy et al., 2021; Shaffer & Ginsberg, 2017; Plews et al., 2013; Ohayon et al., 2017; Impellizzeri et al., 2020).
5. Keep answers concise, structured, and in English.${isDemo ? '\n6. CURRENT DATA IS SYNTHETIC DEMO DATA — state this clearly.' : ''}`;
}

export async function askScientificCoach({ settings, question, context, isDemo = false, signal = undefined, timeoutMs = 45000 }) {
  const lang = settings?.lang || 'tr';
  const provider = settings?.aiProvider || 'local';

  if (provider === 'local') {
    return {
      text: generateLocalScientificBriefing({ lang, context, isDemo }),
      provider: 'local-evidence-engine'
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
      const model = settings.aiModel?.replace(/^gemini\//, '') || 'gemini-helium';
      const resp = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          system_instruction: sys,
          input: userContent,
          stream: false,
          store: false,
          generation_config: { temperature: 0.2 }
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

    // OpenAI-compatible (including Tailscale Toprak AI Server at https://toprak.tail4c4803.ts.net:8443/v1)
    const baseUrl = String(settings.aiBaseUrl || 'https://toprak.tail4c4803.ts.net:8443/v1').replace(/\/+$/, '');
    const token = readVaultSecret('vd_ai_api_key', settings.aiApiKey).trim();
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: buildProxyHeaders(token),
      signal: controller.signal,
      body: JSON.stringify({
        model: settings.aiModel || 'gemini/gemini-helium',
        temperature: 0.2,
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
      throw new Error(lang === 'tr' ? `AI yanıtı ${Math.round(timeoutMs / 1000)}sn içinde zaman aşımına uğradı.` : `AI request timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}
