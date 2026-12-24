package com.turantoprak.vitaldeck;

import android.os.Bundle;
import androidx.activity.result.ActivityResultLauncher;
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
        super.onCreate(savedInstanceState);
        HealthConnectPlugin.Companion.attachLauncher(healthPermissionLauncher);
    }

    @Override
    public void onDestroy() {
        HealthConnectPlugin.Companion.detachLauncher();
        super.onDestroy();
    }
}
