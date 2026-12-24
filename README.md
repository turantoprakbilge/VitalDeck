# VitalDeck

**Evidence-based physiological telemetry, sleep science, recovery & training load studio for Android (Oppo Watch X3 / Health Connect) and Windows Desktop.**

100% free · Zero ads · Zero trackers · Zero subscriptions · Local-first · MIT Open Source.

## Features

- **Oppo Watch X3 / OHealth → Android Health Connect (Native Kotlin Plugin)**
  - Reads 16+ Health Connect record types directly on-device: Sleep Sessions & Stages (Deep/REM/Light/Awake), Heart Rate, Resting HR, HRV (RMSSD), SpO₂, Respiratory Rate, Skin Temperature Deltas, Steps (aggregated/deduplicated), Active/Total Calories, Distance, Elevation, Workouts, VO₂max, Weight, and Body Fat.
  - **Live Data Provenance Audit Matrix** shows exactly which metrics OHealth actually exported (with Android package origin) vs. what is missing.
- **Phone ↔ Windows Desktop Paired Sync Bridge**
  - Electron desktop app hosts an optional token-authenticated HTTP receiver (default port `18421`) over LAN or **Tailscale**. Zero cloud servers required.
- **Google Account OAuth 2.0 PKCE + Universal File Importer**
  - Supports user-supplied Google Cloud OAuth Client ID for legacy Google Fit REST pulls (with clear end-of-2026 sunset warning).
  - Imports Google Takeout Fit CSV, Health Connect JSON, OHealth/HeyTap CSV/JSON, and VitalDeck round-trip JSON backups. Exports JSON & CSV.
- **Peer-Reviewed Physiological Engine (Zero Black-Box Fabrication)**
  - **HRV & Autonomic Balance:** `lnRMSSD`, 7-day rolling mean, `CV%`, Smallest Worthwhile Change (`SWC = ±0.5 SD`) — *Plews et al. (2013)*; *Shaffer & Ginsberg (2017)*.
  - **Sleep Lab:** Hypnogram + nocturnal HR nadir, Sleep Efficiency, WASO, SOL, NSF quality thresholds (*Ohayon et al., 2017*), AASM ≥ 7 h (*Watson et al., 2015*), 14-day cumulative sleep debt (*Van Dongen et al., 2003*), Sleep Regularity Index (`SRI`, *Phillips et al., 2017*), Social Jetlag & `MSFsc` (*Roenneberg et al., 2012*), and explicit PSG validation error caveats (*Chinoy et al., 2021*; *de Zambotti et al., 2017*).
  - **Transparent Recovery Index (0–100):** Weighted `normal-CDF(z)` across available domains; withheld (`INSUFFICIENT DATA`) when `< 2` domains have baseline history. Every weight, baseline, and z-score is auditable in the UI.
  - **Cardio Load & Zones:** *Tanaka (2001)* `HRmax = 208 − 0.7×age` (with measured override), *Karvonen (1957)* HRR zones, *Banister (1991)* sex-specific TRIMP, *Edwards (1993)* zone TRIMP, *Foster (2001)* sRPE, *Uth et al. (2004)* VO₂max estimate (`15.3 × HRmax/HRrest`, used only when direct VO₂max is absent), and *Gabbett (2016)* EWMA ACWR alongside the mandatory *Impellizzeri et al. (2020)* mathematical-coupling critique.
  - **Real Statistics & Journal Effects:** Pearson `r`, Spearman `ρ`, exact two-tailed Student-t `p`-values, Benjamini–Hochberg FDR `q`-values (`n ≥ 7` enforced), and within-person Welch `t` / Cohen `d` behavior tag comparisons.
  - **Evidence-Grounded AI Coach:** Zero-key deterministic briefing built in; optionally connects to local Toprak AI Server / Ollama / Antigravity (`:8787`), Google Gemini API, or any OpenAI-compatible endpoint.

> **Disclaimer:** VitalDeck is **not** a medical device and provides no clinical diagnosis. Consumer optical PPG and sleep-stage classifications should be used for longitudinal trends only.

## Build

```bash
npm install
npm test        # 11 unit tests covering physiological formulas, SRI, statistics & CSV import
npm run build   # Vite production bundle
```

### Android Release APK / AAB
```bash
npx cap copy android
cd android && ./gradlew assembleRelease bundleRelease
```

### Windows Desktop
```bash
npm start
# or create Desktop/Start Menu shortcuts via launch.vbs:
npm run desktop:shortcut
```

## License
MIT © 2026 Turan Toprak Bilge
