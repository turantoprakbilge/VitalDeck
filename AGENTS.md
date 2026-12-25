# VitalDeck Release & Update Policy

Always publish VitalDeck updates through the built-in **Hybrid OTA** pipeline instead of asking the user to manually visit release websites:

1. **Web / UI / Science / Bugfix updates (default — zero APK rebuild):**
   - Bump `"version"` in `package.json` (semver patch/minor, e.g. `1.3.0` → `1.3.1`) and update `APP_VERSION` in `src/lib/otaUpdater.js` to match.
   - Run `npm test` and `npm run build`.
   - Commit and push to `main`. GitHub Actions (`.github/workflows/ota-web.yml`) automatically builds, SHA-256 hashes, and publishes `VitalDeck-web.zip` + `ota-manifest.json` to `ota-web-latest`. Phones running `v1.3.0+` receive the live OTA update automatically in-app.
   - Do **not** touch `android/app/build.gradle` `versionCode` for web-only changes so `minNativeVersionCode` stays satisfied for live OTA.

2. **Native Android changes only (`android/**`, `AndroidManifest.xml`, Capacitor plugins/permissions):**
   - Bump both `package.json` `"version"`, `src/lib/otaUpdater.js` (`APP_VERSION`, `NATIVE_VERSION_CODE`), and `android/app/build.gradle` (`versionCode`, `versionName`).
   - Build signed release APK/AAB (`assembleRelease bundleRelease` using `../android-release-keys/signing.properties`), verify cert SHA-256 (`c996d151...88aa2a`), publish tag release + update `deck-apps-hub/docs/versions.json` (`apkSha256`, `minNativeVersionCode`) so existing installs get the one-tap in-app APK updater banner.
