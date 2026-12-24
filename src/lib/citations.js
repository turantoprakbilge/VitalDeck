/**
 * Verified peer-reviewed scientific citations used throughout VitalDeck.
 * Every DOI, author list, year, and journal was verified prior to inclusion.
 */
export const CITATIONS = {
  shaffer2017: {
    id: 'shaffer2017',
    short: 'Shaffer & Ginsberg (2017)',
    authors: 'Shaffer, F., & Ginsberg, J. P.',
    year: 2017,
    title: 'An Overview of Heart Rate Variability Metrics and Norms',
    journal: 'Frontiers in Public Health, 5, 258',
    doi: '10.3389/fpubh.2017.00258',
    url: 'https://doi.org/10.3389/fpubh.2017.00258',
    noteTr: 'RMSSD parasempatik (vagal) aktiviteyi yansıtır; çarpık dağılımı düzeltmek için lnRMSSD kullanılır. Referans değerler yaş, cinsiyet ve ölçüm bağlamına bağlıdır.',
    noteEn: 'RMSSD reflects parasympathetic (vagal) tone; lnRMSSD normalizes skewed distributions. Normative ranges depend on age, sex, and recording context.'
  },
  plews2013: {
    id: 'plews2013',
    short: 'Plews et al. (2013)',
    authors: 'Plews, D. J., Laursen, P. B., Stanley, J., Kilding, A. E., & Buchheit, M.',
    year: 2013,
    title: 'Training Adaptation and Heart Rate Variability in Elite Endurance Athletes: Opening the Door to Effective Monitoring',
    journal: 'Sports Medicine, 43(9), 773–781',
    doi: '10.1007/s40279-013-0071-8',
    url: 'https://doi.org/10.1007/s40279-013-0071-8',
    noteTr: 'Günlük gürültüyü azaltmak için 7 günlük hareketli lnRMSSD ortalaması ve En Küçük Anlamlı Değişim (SWC = ±0.5 SD) kullanılır.',
    noteEn: 'Uses a 7-day rolling lnRMSSD average and Smallest Worthwhile Change (SWC = ±0.5 SD) to separate true adaptation from daily noise.'
  },
  watson2015: {
    id: 'watson2015',
    short: 'Watson et al. (2015) — AASM/SRS',
    authors: 'Watson, N. F., et al.',
    year: 2015,
    title: 'Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the American Academy of Sleep Medicine and Sleep Research Society',
    journal: 'Sleep, 38(6), 843–844',
    doi: '10.5665/sleep.4716',
    url: 'https://doi.org/10.5665/sleep.4716',
    noteTr: 'Sağlıklı yetişkinlerin (18–60 yaş) optimal sağlık için düzenli olarak gecede en az 7 saat uyuması önerilir.',
    noteEn: 'Healthy adults (18–60 y) should regularly obtain ≥ 7 hours of sleep per night for optimal health.'
  },
  ohayon2017: {
    id: 'ohayon2017',
    short: 'Ohayon et al. (2017) — NSF',
    authors: 'Ohayon, M., et al.',
    year: 2017,
    title: "National Sleep Foundation's sleep quality recommendations: first report",
    journal: 'Sleep Health, 3(1), 6–19',
    doi: '10.1016/j.sleh.2016.11.006',
    url: 'https://doi.org/10.1016/j.sleh.2016.11.006',
    noteTr: 'Uyku verimliliği ≥ %85, uykuya dalma süresi (SOL) ≤ 30 dk, WASO ≤ 20 dk ve gece uyanma ≤ 1 iyi uyku kalitesi göstergeleridir.',
    noteEn: 'Sleep efficiency ≥ 85%, sleep onset latency ≤ 30 min, WASO ≤ 20 min, and ≤ 1 awakening indicate good sleep quality in adults.'
  },
  vandongen2003: {
    id: 'vandongen2003',
    short: 'Van Dongen et al. (2003)',
    authors: 'Van Dongen, H. P. A., Maislin, G., Mullington, J. M., & Dinges, D. F.',
    year: 2003,
    title: 'The cumulative cost of additional wakefulness: dose-response effects on neurobehavioral functions and sleep physiology from chronic sleep restriction and total sleep deprivation',
    journal: 'Sleep, 26(2), 117–126',
    doi: '10.1093/sleep/26.2.117',
    url: 'https://doi.org/10.1093/sleep/26.2.117',
    noteTr: 'Gecede 6 saat ve altı kronik uyku kısıtlaması, öznel yorgunluk hissi plato yapsa bile kümülatif bilişsel performans kaybı üretir.',
    noteEn: 'Chronic restriction to ≤ 6 h/night produces cumulative neurobehavioral deficits even while subjective sleepiness plateaus.'
  },
  phillips2017: {
    id: 'phillips2017',
    short: 'Phillips et al. (2017) — SRI',
    authors: 'Phillips, A. J. K., Clerx, W. M., O’Brien, C. S., et al.',
    year: 2017,
    title: 'Irregular sleep/wake patterns are associated with poorer academic performance and delayed circadian and sleep/wake timing',
    journal: 'Scientific Reports, 7, 3216',
    doi: '10.1038/s41598-017-03171-4',
    url: 'https://doi.org/10.1038/s41598-017-03171-4',
    noteTr: 'Uyku Düzenlilik İndeksi (SRI), ardışık 24 saatlik dönemlerde aynı dakika diliminde uyku/uyanıklık uyumunun -100..+100 ölçeğidir.',
    noteEn: 'Sleep Regularity Index (SRI) measures probability of being in the same sleep/wake state at time points 24 h apart, scaled −100 to +100.'
  },
  roenneberg2012: {
    id: 'roenneberg2012',
    short: 'Roenneberg et al. (2012) — Social Jetlag',
    authors: 'Roenneberg, T., Allebrandt, K. V., Merrow, M., & Vetter, C.',
    year: 2012,
    title: 'Social Jetlag and Obesity',
    journal: 'Current Biology, 22(10), 939–943',
    doi: '10.1016/j.cub.2012.03.038',
    url: 'https://doi.org/10.1016/j.cub.2012.03.038',
    noteTr: 'Sosyal Jetlag = |MSF − MSW|; iş günü ve serbest gün uyku orta noktaları arasındaki biyolojik-sosyal zaman kaymasıdır.',
    noteEn: 'Social jetlag = |MSF − MSW|, the mismatch between mid-sleep on free days and work days; MSFsc corrects for weekday sleep debt.'
  },
  chinoy2021: {
    id: 'chinoy2021',
    short: 'Chinoy et al. (2021) — PSG Validation',
    authors: 'Chinoy, E. D., Cuellar, J. A., Huwa, K. E., et al.',
    year: 2021,
    title: 'Performance of seven consumer sleep-tracking devices compared with polysomnography',
    journal: 'Sleep, 44(5), zsaa291',
    doi: '10.1093/sleep/zsaa291',
    url: 'https://doi.org/10.1093/sleep/zsaa291',
    noteTr: 'Tüketici giyilebilir cihazları uykuyu yüksek duyarlılıkla yakalarken, uyku evreleri (Derin/REM) ve WASO ölçümlerinde PSG’ye kıyasla anlamlı hata payı içerir.',
    noteEn: 'Consumer wearables show high sensitivity for sleep detection, but exhibit meaningful error margins vs. polysomnography (PSG) for individual sleep stages and WASO.'
  },
  dezambotti2017: {
    id: 'dezambotti2017',
    short: 'de Zambotti et al. (2017)',
    authors: 'de Zambotti, M., Rosas, L., Colrain, I. M., & Baker, F. C.',
    year: 2017,
    title: 'The Sleep of the Ring: Comparison of the ŌURA Sleep Tracker Against Polysomnography',
    journal: 'Behavioral Sleep Medicine, 17(2), 124–136',
    doi: '10.1080/15402002.2017.1300587',
    url: 'https://doi.org/10.1080/15402002.2017.1300587',
    noteTr: 'Klinik polisomnografi karşısında optik sensörlü yüzük/saatlerin evre sınıflandırması tanı amaçlı değil, eğilim takibi amaçlı kullanılmalıdır.',
    noteEn: 'Optical wearable sleep-stage classification vs. PSG should be interpreted for longitudinal trends, never clinical diagnosis.'
  },
  tanaka2001: {
    id: 'tanaka2001',
    short: 'Tanaka et al. (2001)',
    authors: 'Tanaka, H., Monahan, K. D., & Seals, D. R.',
    year: 2001,
    title: 'Age-predicted maximal heart rate revisited',
    journal: 'Journal of the American College of Cardiology, 37(1), 153–156',
    doi: '10.1016/s0735-1097(00)01054-8',
    url: 'https://doi.org/10.1016/s0735-1097(00)01054-8',
    noteTr: 'HRmax = 208 − 0.7 × yaş (18.712 kişi meta-analizi). Bireysel sapma ±10–12 bpm olabilir; ölçülmüş değer varsa manuel geçersiz kılın.',
    noteEn: 'HRmax = 208 − 0.7 × age (meta-analysis, n = 18,712). Individual SD is ~10–12 bpm; override with measured HRmax if known.'
  },
  karvonen1957: {
    id: 'karvonen1957',
    short: 'Karvonen et al. (1957)',
    authors: 'Karvonen, M. J., Kentala, E., & Mustala, O.',
    year: 1957,
    title: 'The effects of training on heart rate; a longitudinal study',
    journal: 'Annales Medicinae Experimentalis et Biologiae Fenniae, 35(3), 307–315',
    doi: null,
    url: 'https://pubmed.ncbi.nlm.nih.gov/13470504/',
    noteTr: 'Kalp Atım Hızı Rezervi (HRR) yöntemi: Hedef KAH = RHR + % × (HRmax − RHR). (PMID: 13470504)',
    noteEn: 'Heart Rate Reserve (HRR): Target HR = RHR + % × (HRmax − RHR). (PMID: 13470504)'
  },
  banister1991: {
    id: 'banister1991',
    short: 'Banister (1991) — TRIMP',
    authors: 'Banister, E. W.',
    year: 1991,
    title: 'Modeling elite athletic performance',
    journal: 'In Physiological Testing of Elite Athletes (2nd ed., pp. 403–424)',
    doi: null,
    url: null,
    noteTr: 'TRIMP = D × ΔHRr × a × e^(b × ΔHRr); erkeklerde a=0.64, b=1.92; kadınlarda a=0.86, b=1.67.',
    noteEn: 'TRIMP = D × ΔHRr × a × e^(b × ΔHRr); male a=0.64, b=1.92; female a=0.86, b=1.67.'
  },
  edwards1993: {
    id: 'edwards1993',
    short: 'Edwards (1993) — Zone TRIMP',
    authors: 'Edwards, S.',
    year: 1993,
    title: 'High performance training and racing',
    journal: 'In The Heart Rate Monitor Book (pp. 113–123)',
    doi: null,
    url: null,
    noteTr: '5 KAH bölgesinde geçirilen dakikaların 1–5 ağırlıklarıyla toplamı.',
    noteEn: 'Summated minutes spent in 5 HR zones multiplied by linear weights 1–5.'
  },
  foster2001: {
    id: 'foster2001',
    short: 'Foster et al. (2001) — sRPE',
    authors: 'Foster, C., Florhaug, J. A., Franklin, J., et al.',
    year: 2001,
    title: 'A new approach to monitoring exercise training',
    journal: 'Journal of Strength and Conditioning Research, 15(1), 109–115',
    doi: null,
    url: 'https://pubmed.ncbi.nlm.nih.gov/11708692/',
    noteTr: 'sRPE Yükü = Seans süresi (dk) × Borg CR-10 algılanan zorluk puanı (0–10). (PMID: 11708692)',
    noteEn: 'sRPE Load = Session duration (min) × CR-10 perceived exertion (0–10). (PMID: 11708692)'
  },
  gabbett2016: {
    id: 'gabbett2016',
    short: 'Gabbett (2016) — ACWR',
    authors: 'Gabbett, T. J.',
    year: 2016,
    title: 'The training–injury prevention paradox: should athletes be training smarter and harder?',
    journal: 'British Journal of Sports Medicine, 50(5), 273–280',
    doi: '10.1136/bjsports-2015-095788',
    url: 'https://doi.org/10.1136/bjsports-2015-095788',
    noteTr: 'Akut (7g) / Kronik (28g) yük oranı. Ancak Impellizzeri ve ark. (2020) matematiksel eşleşme eleştirisiyle birlikte yorumlanmalıdır!',
    noteEn: 'Acute (7d) to Chronic (28d) workload ratio. Always interpret alongside Impellizzeri et al. (2020) critique.'
  },
  impellizzeri2020: {
    id: 'impellizzeri2020',
    short: 'Impellizzeri et al. (2020)',
    authors: 'Impellizzeri, F. M., Tenan, M. S., Kempton, T., Novak, A., & Coutts, A. J.',
    year: 2020,
    title: 'Acute:Chronic Workload Ratio: Conceptual Issues and Fundamental Pitfalls',
    journal: 'International Journal of Sports Physiology and Performance, 15(6), 907–913',
    doi: '10.1123/ijspp.2019-0864',
    url: 'https://doi.org/10.1123/ijspp.2019-0864',
    noteTr: 'ACWR’nin akut yükün kronik pencere içinde yer alması nedeniyle matematiksel bağlanma (coupling) ve sahte korelasyon riski taşıdığını gösterir. Mutlak haftalık değişimle birlikte okunmalıdır.',
    noteEn: 'Highlights mathematical coupling, spurious correlation, and arbitrary thresholds in ACWR; inspect alongside absolute weekly load change.'
  },
  uth2004: {
    id: 'uth2004',
    short: 'Uth et al. (2004) — VO₂max Est.',
    authors: 'Uth, N., Sørensen, H., Overgaard, K., & Pedersen, P. K.',
    year: 2004,
    title: 'Estimation of VO2max from the ratio between HRmax and HRrest — the Heart Rate Ratio Method',
    journal: 'European Journal of Applied Physiology, 91(1), 111–115',
    doi: '10.1007/s00421-003-0988-y',
    url: 'https://doi.org/10.1007/s00421-003-0988-y',
    noteTr: 'VO₂max ≈ 15.3 × (HRmax / HRrest). Yalnızca doğrudan VO₂max ölçümü yoksa kaba tahmin olarak gösterilir (geniş hata payı ±4–6 mL/kg/dk).',
    noteEn: 'VO₂max ≈ 15.3 × (HRmax / HRrest). Shown only as a coarse estimate when direct VO₂max records are absent (±4–6 mL/kg/min error).'
  }
};

export const CITATION_LIST = Object.values(CITATIONS);
