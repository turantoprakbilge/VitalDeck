package com.turantoprak.vitaldeck;

import android.os.Bundle;
import android.view.View;
import androidx.activity.result.ActivityResultLauncher;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.health.connect.client.PermissionController;
import com.getcapacitor.BridgeActivity;
import java.util.Set;

public class MainActivity extends BridgeActivity {
    private ActivityResultLauncher<Set<String>> healthPermissionLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        healthPermissionLauncher = registerForActivityResult(
            PermissionController.createRequestPermissionResultContract(),
            granted -> HealthConnectPlugin.Companion.onPermissionsResult(granted)
        );
        registerPlugin(HealthConnectPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);

        if (this.bridge != null) {
            String otaPath = AppUpdaterPlugin.prepareStartupBundlePath(this);
            if (otaPath != null) {
                this.bridge.setServerBasePath(otaPath);
            }
            if (this.bridge.getWebView() != null) {
                this.bridge.getWebView().addJavascriptInterface(new DeckSecureVault(this), "DeckSecureVault");
            }
        }
        HealthConnectPlugin.Companion.attachLauncher(healthPermissionLauncher);

        // Enforce proper system-bar padding on Android 15/16 (targetSdk 36 edge-to-edge)
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        View root = findViewById(android.R.id.content);
        if (root != null) {
            ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(root);
        }
    }

    @Override
    public void onDestroy() {
        HealthConnectPlugin.Companion.detachLauncher();
        super.onDestroy();
    }
}
