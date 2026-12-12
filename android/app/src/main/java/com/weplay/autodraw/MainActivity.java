package com.weplay.autodraw;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        if (window != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            window.setStatusBarColor(Color.parseColor("#F6F7F9"));
            window.setNavigationBarColor(Color.parseColor("#F6F7F9"));
        }
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new AutoDrawBridge(), "WePlayAutoDraw");
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        notifyWebStatusChanged();
    }

    private void notifyWebStatusChanged() {
        mainHandler.post(() -> {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().evaluateJavascript(
                    "window.__onNativeAutoDrawStatus && window.__onNativeAutoDrawStatus();",
                    null
                );
            }
        });
    }

    private class AutoDrawBridge {
        @JavascriptInterface
        public boolean isNativeAndroid() {
            return true;
        }

        @JavascriptInterface
        public boolean hasOverlayPermission() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
            return Settings.canDrawOverlays(MainActivity.this);
        }

        @JavascriptInterface
        public void requestOverlayPermission() {
            mainHandler.post(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(MainActivity.this)) {
                    Intent intent = new Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName())
                    );
                    startActivity(intent);
                }
            });
        }

        @JavascriptInterface
        public boolean isAccessibilityEnabled() {
            return AutoDrawAccessibilityService.isServiceConnected();
        }

        @JavascriptInterface
        public void requestAccessibilityPermission() {
            mainHandler.post(() -> {
                Toast.makeText(
                    MainActivity.this,
                    "Enable 'CZ Auto Drawing' in Installed Services",
                    Toast.LENGTH_LONG
                ).show();
                Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                startActivity(intent);
            });
        }

        @JavascriptInterface
        public String getStatusJson() {
            try {
                JSONObject obj = new JSONObject();
                obj.put("nativeAndroid", true);
                obj.put("overlayGranted", hasOverlayPermission());
                obj.put("accessibilityEnabled", AutoDrawAccessibilityService.isServiceConnected());
                obj.put("overlayRunning", FloatingOverlayService.isRunning);
                obj.put("bounds", new JSONObject(AutoDrawStore.getBoundsJson(MainActivity.this)));
                obj.put("speedMode", AutoDrawStore.getSpeedMode(MainActivity.this));
                obj.put("roundTimerSec", AutoDrawStore.getRoundTimerSec(MainActivity.this));
                obj.put("parallelLines", AutoDrawStore.getParallelLines(MainActivity.this));
                obj.put("floatingOpacity", AutoDrawStore.getFloatingOpacity(MainActivity.this));
                return obj.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void saveBounds(final float left, final float top, final float width, final float height) {
            AutoDrawStore.saveBounds(MainActivity.this, left, top, width, height);
        }

        @JavascriptInterface
        public void saveOverlayConfig(final int sizeIndex, final int opacityPct, final boolean compact) {
            AutoDrawStore.setFloatingSize(MainActivity.this, sizeIndex);
            AutoDrawStore.setFloatingOpacity(MainActivity.this, opacityPct);
            AutoDrawStore.setCompactIcon(MainActivity.this, compact);
        }

        @JavascriptInterface
        public void saveDrawingJob(final String strokesJson, final int speedMode, final int roundTimerSec) {
            AutoDrawStore.saveStrokesJson(MainActivity.this, strokesJson);
            AutoDrawStore.setSpeedMode(MainActivity.this, speedMode);
            AutoDrawStore.setRoundTimerSec(MainActivity.this, roundTimerSec);
        }

        @JavascriptInterface
        public void saveDrawingJob(final String strokesJson, final int speedMode, final int roundTimerSec, final int parallelLines) {
            AutoDrawStore.saveStrokesJson(MainActivity.this, strokesJson);
            AutoDrawStore.setSpeedMode(MainActivity.this, speedMode);
            AutoDrawStore.setRoundTimerSec(MainActivity.this, roundTimerSec);
            AutoDrawStore.setParallelLines(MainActivity.this, parallelLines);
        }

        @JavascriptInterface
        public boolean startOverlay() {
            if (!hasOverlayPermission()) {
                requestOverlayPermission();
                return false;
            }
            mainHandler.post(() -> {
                Intent svc = new Intent(MainActivity.this, FloatingOverlayService.class);
                ContextCompat.startForegroundService(MainActivity.this, svc);
                Toast.makeText(
                    MainActivity.this,
                    "CZ Auto Drawing floating controller active",
                    Toast.LENGTH_LONG
                ).show();
                mainHandler.postDelayed(() -> {
                    moveTaskToBack(true);
                    notifyWebStatusChanged();
                }, 350);
            });
            return true;
        }

        @JavascriptInterface
        public void stopOverlay() {
            mainHandler.post(() -> {
                AutoDrawAccessibilityService.stopAutoDraw();
                Intent svc = new Intent(MainActivity.this, FloatingOverlayService.class);
                stopService(svc);
                notifyWebStatusChanged();
            });
        }
    }
}
