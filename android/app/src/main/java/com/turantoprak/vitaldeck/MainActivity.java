package com.turantoprak.vitaldeck;

import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.health.connect.client.PermissionController;
import com.getcapacitor.BridgeActivity;
import java.util.Set;

public class MainActivity extends BridgeActivity {
    static final String CHROME_PREFS = "vitaldeck_chrome";
    static final String PREF_BG_HEX = "bg_hex";
    static final String PREF_IS_LIGHT = "is_light";
    private static final String DEFAULT_DARK_HEX = "#080C12";
    private ActivityResultLauncher<Set<String>> healthPermissionLauncher;

    @SuppressWarnings("deprecation")
    private void applyChromeColors(int color, boolean isLight) {
        getWindow().getDecorView().setBackgroundColor(color);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            getWindow().setStatusBarColor(color);
            getWindow().setNavigationBarColor(color);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
        }
        View root = findViewById(android.R.id.content);
        if (root != null) root.setBackgroundColor(color);
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().setBackgroundColor(color);
        }
        WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (ctrl != null) {
            ctrl.setAppearanceLightStatusBars(isLight);
            ctrl.setAppearanceLightNavigationBars(isLight);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        healthPermissionLauncher = registerForActivityResult(
            PermissionController.createRequestPermissionResultContract(),
            granted -> HealthConnectPlugin.Companion.onPermissionsResult(granted)
        );
        registerPlugin(HealthConnectPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);

        SharedPreferences prefs = getSharedPreferences(CHROME_PREFS, MODE_PRIVATE);
        String savedHex = prefs.getString(PREF_BG_HEX, DEFAULT_DARK_HEX);
        boolean savedLight = prefs.getBoolean(PREF_IS_LIGHT, false);
        int initialBg;
        try {
            initialBg = Color.parseColor(savedHex != null && !savedHex.isEmpty() ? savedHex : DEFAULT_DARK_HEX);
        } catch (Exception e) {
            initialBg = Color.parseColor(DEFAULT_DARK_HEX);
            savedLight = false;
        }

        // Edge-to-edge safe-area + IME keyboard inset handling (Android 15/16 targetSdk 36)
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        applyChromeColors(initialBg, savedLight);

        if (this.bridge != null) {
            String otaPath = AppUpdaterPlugin.prepareStartupBundlePath(this);
            if (otaPath != null) {
                this.bridge.setServerBasePath(otaPath);
            }
            WebView webView = this.bridge.getWebView();
            if (webView != null) {
                webView.setBackgroundColor(initialBg);
                webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
                webView.setHorizontalScrollBarEnabled(false);
                webView.addJavascriptInterface(new DeckSecureVault(this), "DeckSecureVault");
                webView.addJavascriptInterface(new SystemChromeBridge(), "VitalDeckChrome");
            }
        }
        HealthConnectPlugin.Companion.attachLauncher(healthPermissionLauncher);

        View root = findViewById(android.R.id.content);
        if (root != null) {
            root.setBackgroundColor(initialBg);
            ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                int bottom = Math.max(bars.bottom, ime.bottom);
                v.setPadding(bars.left, bars.top, bars.right, bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(root);
        }
    }

    private class SystemChromeBridge {
        @JavascriptInterface
        public void setThemeChrome(String bgHex, boolean isLight) {
            if (bgHex == null || bgHex.isEmpty()) return;
            runOnUiThread(() -> {
                try {
                    int color = Color.parseColor(bgHex);
                    getSharedPreferences(CHROME_PREFS, MODE_PRIVATE)
                        .edit()
                        .putString(PREF_BG_HEX, bgHex)
                        .putBoolean(PREF_IS_LIGHT, isLight)
                        .apply();
                    applyChromeColors(color, isLight);
                } catch (Exception ignored) {
                }
            });
        }
    }

    @Override
    public void onDestroy() {
        HealthConnectPlugin.Companion.detachLauncher();
        super.onDestroy();
    }
}
