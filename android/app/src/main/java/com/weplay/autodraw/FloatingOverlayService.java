package com.weplay.autodraw;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Display;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowMetrics;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;

public class FloatingOverlayService extends Service implements AutoDrawAccessibilityService.StatusListener {
    private static final String CHANNEL_ID = "cz_auto_drawing_overlay";
    private static final int NOTIFICATION_ID = 4101;
    public static volatile boolean isRunning = false;

    private WindowManager windowManager;
    private Point screenSize;
    private CalibrationBoxView calibrationView;
    private WindowManager.LayoutParams calibrationParams;

    private LinearLayout controlContainer;
    private WindowManager.LayoutParams controlParams;
    private LinearLayout expandedPanel;
    private LinearLayout compactPanel;
    private FloatingIconView floatingIconView;

    private Button playPauseBtn;
    private Button stopBtn;
    private Button adjustBtn;
    private Button speedBtn;
    private Button linesBtn;
    private Button sizeBtn;
    private TextView statusText;
    private boolean isCalibrationVisible = true;
    private boolean compactMode = false;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            stopSelf();
            return;
        }
        isRunning = true;
        startForegroundNotification();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        screenSize = getRealScreenSize(this);
        compactMode = AutoDrawStore.isCompactIcon(this);
        AutoDrawAccessibilityService.setStatusListener(this);
        createCalibrationOverlay();
        createControlBarOverlay();
        syncUiState();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        syncUiState();
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        AutoDrawAccessibilityService.stopAutoDraw();
        AutoDrawAccessibilityService.setStatusListener(null);
        if (windowManager != null) {
            if (calibrationView != null) {
                try {
                    windowManager.removeView(calibrationView);
                } catch (Exception ignored) {
                }
            }
            if (controlContainer != null) {
                try {
                    windowManager.removeView(controlContainer);
                } catch (Exception ignored) {
                }
            }
        }
        super.onDestroy();
    }

    @Override
    public void onProgressChanged(boolean drawing, boolean paused, int current, int total) {
        syncUiState();
    }

    private void startForegroundNotification() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "CZ Auto Drawing Overlay",
                NotificationManager.IMPORTANCE_LOW
            );
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(channel);
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(this, 0, openIntent, pendingFlags);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle("CZ Auto Drawing")
            .setContentText("Align the blue frame over your canvas and tap Start.")
            .setOngoing(true)
            .setContentIntent(pi)
            .build();

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private int getOverlayType() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            : WindowManager.LayoutParams.TYPE_PHONE;
    }

    private void createCalibrationOverlay() {
        AutoDrawStore.BoxBounds bounds = AutoDrawStore.getBounds(this);

        calibrationParams = new WindowManager.LayoutParams(
            Math.round(bounds.width * screenSize.x),
            Math.round(bounds.height * screenSize.y),
            getOverlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        );
        calibrationParams.gravity = Gravity.TOP | Gravity.START;
        calibrationParams.x = Math.round(bounds.left * screenSize.x);
        calibrationParams.y = Math.round(bounds.top * screenSize.y);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            calibrationParams.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }

        calibrationView = new CalibrationBoxView(this, screenSize);
        windowManager.addView(calibrationView, calibrationParams);
    }

    private void createControlBarOverlay() {
        int savedX = AutoDrawStore.getOverlayX(this, dp(16));
        int savedY = AutoDrawStore.getOverlayY(this, Math.round(screenSize.y * 0.62f));

        controlParams = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            getOverlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            controlParams.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        controlParams.gravity = Gravity.TOP | Gravity.START;
        controlParams.x = Math.max(0, Math.min(screenSize.x - dp(64), savedX));
        controlParams.y = Math.max(0, Math.min(screenSize.y - dp(64), savedY));

        controlContainer = new LinearLayout(this);
        controlContainer.setOrientation(LinearLayout.VERTICAL);

        // 1. Compact Floating Icon Badge (Movable Start/Stop Icon anywhere on screen)
        compactPanel = new LinearLayout(this);
        compactPanel.setOrientation(LinearLayout.HORIZONTAL);
        compactPanel.setGravity(Gravity.CENTER_VERTICAL);
        compactPanel.setPadding(dp(4), dp(4), dp(6), dp(4));
        GradientDrawable compactBg = new GradientDrawable();
        compactBg.setColor(Color.parseColor("#EE0F172A"));
        compactBg.setCornerRadius(dp(99));
        compactBg.setStroke(dp(1), Color.parseColor("#D4AF37"));
        compactPanel.setBackground(compactBg);

        floatingIconView = new FloatingIconView(this);
        updateIconDimensions();
        attachDragAndClickHandler(floatingIconView, () -> handlePrimaryStartOrStop());

        Button expandBtn = makePillButton("⚙", "#1E293B", "#F8FAFC");
        expandBtn.setOnClickListener(v -> {
            compactMode = false;
            AutoDrawStore.setCompactIcon(this, false);
            applyModeVisibility();
            syncUiState();
        });

        compactPanel.addView(floatingIconView);
        compactPanel.addView(spacer());
        compactPanel.addView(expandBtn);

        // 2. Expanded Polished Toolbar
        expandedPanel = new LinearLayout(this);
        expandedPanel.setOrientation(LinearLayout.VERTICAL);
        expandedPanel.setPadding(dp(10), dp(9), dp(10), dp(9));

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#F20F172A"));
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), Color.parseColor("#334155"));
        expandedPanel.setBackground(bg);

        LinearLayout topRow = new LinearLayout(this);
        topRow.setOrientation(LinearLayout.HORIZONTAL);
        topRow.setGravity(Gravity.CENTER_VERTICAL);

        TextView dragGrip = new TextView(this);
        dragGrip.setText("⠿ CZ Auto Drawing");
        dragGrip.setTextColor(Color.parseColor("#F8FAFC"));
        dragGrip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        dragGrip.setTypeface(null, Typeface.BOLD);
        dragGrip.setPadding(dp(4), dp(4), dp(8), dp(4));
        attachDragHandler(dragGrip);

        statusText = new TextView(this);
        statusText.setText("Ready");
        statusText.setTextColor(Color.parseColor("#94A3B8"));
        statusText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        statusText.setMinWidth(dp(58));
        statusText.setPadding(dp(4), 0, dp(8), 0);
        attachDragHandler(statusText);

        Button minIconBtn = makePillButton("Icon", "#1E293B", "#FDE68A");
        minIconBtn.setOnClickListener(v -> {
            compactMode = true;
            AutoDrawStore.setCompactIcon(this, true);
            applyModeVisibility();
            syncUiState();
        });

        Button appBtn = makePillButton("App", "#1E293B", "#93C5FD");
        appBtn.setOnClickListener(v -> {
            Intent openApp = new Intent(this, MainActivity.class);
            openApp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(openApp);
        });

        Button closeBtn = makePillButton("✕", "#334155", "#F8FAFC");
        closeBtn.setOnClickListener(v -> stopSelf());

        topRow.addView(dragGrip);
        topRow.addView(statusText);
        topRow.addView(minIconBtn);
        topRow.addView(spacer());
        topRow.addView(appBtn);
        topRow.addView(spacer());
        topRow.addView(closeBtn);

        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setPadding(0, dp(7), 0, 0);

        playPauseBtn = makePillButton("▶ Start", "#2563EB", "#FFFFFF");
        playPauseBtn.setOnClickListener(v -> handlePlayOrPause());

        stopBtn = makePillButton("■ Stop", "#DC2626", "#FFFFFF");
        stopBtn.setOnClickListener(v -> handleImmediateStop());

        adjustBtn = makePillButton("Lock Frame", "#1E293B", "#E2E8F0");
        adjustBtn.setOnClickListener(v -> {
            setCalibrationLocked(isCalibrationVisible);
            syncUiState();
        });

        speedBtn = makePillButton("10s", "#1E293B", "#E2E8F0");
        speedBtn.setOnClickListener(v -> {
            int curTimer = AutoDrawStore.getRoundTimerSec(this);
            int curSpeed = AutoDrawStore.getSpeedMode(this);
            if (curTimer == 5) {
                AutoDrawStore.setRoundTimerSec(this, 8);
            } else if (curTimer == 8) {
                AutoDrawStore.setRoundTimerSec(this, 10);
            } else if (curTimer == 10) {
                AutoDrawStore.setRoundTimerSec(this, 15);
            } else if (curTimer == 15) {
                AutoDrawStore.setRoundTimerSec(this, 30);
            } else if (curTimer == 30) {
                AutoDrawStore.setRoundTimerSec(this, 60);
            } else if (curTimer > 0) {
                AutoDrawStore.setRoundTimerSec(this, 0);
                AutoDrawStore.setSpeedMode(this, 2);
            } else if (curSpeed == 2) {
                AutoDrawStore.setSpeedMode(this, 1);
            } else if (curSpeed == 1) {
                AutoDrawStore.setSpeedMode(this, 0);
            } else {
                AutoDrawStore.setRoundTimerSec(this, 5);
                AutoDrawStore.setSpeedMode(this, 2);
            }
            syncUiState();
        });

        linesBtn = makePillButton("1L", "#1E293B", "#93C5FD");
        linesBtn.setOnClickListener(v -> {
            int cur = AutoDrawStore.getParallelLines(this);
            int next = cur == 1 ? 2 : (cur == 2 ? 3 : 1);
            AutoDrawStore.setParallelLines(this, next);
            syncUiState();
        });

        sizeBtn = makePillButton("M", "#1E293B", "#FDE68A");
        sizeBtn.setOnClickListener(v -> {
            int nextSize = (AutoDrawStore.getFloatingSize(this) + 1) % 3;
            AutoDrawStore.setFloatingSize(this, nextSize);
            updateIconDimensions();
            syncUiState();
        });

        btnRow.addView(playPauseBtn);
        btnRow.addView(spacer());
        btnRow.addView(stopBtn);
        btnRow.addView(spacer());
        btnRow.addView(adjustBtn);
        btnRow.addView(spacer());
        btnRow.addView(speedBtn);
        btnRow.addView(spacer());
        btnRow.addView(linesBtn);
        btnRow.addView(spacer());
        btnRow.addView(sizeBtn);

        expandedPanel.addView(topRow);
        expandedPanel.addView(btnRow);

        controlContainer.addView(compactPanel);
        controlContainer.addView(expandedPanel);
        applyModeVisibility();
        windowManager.addView(controlContainer, controlParams);
    }

    private void updateIconDimensions() {
        if (floatingIconView == null) return;
        int szMode = AutoDrawStore.getFloatingSize(this);
        int px = dp(szMode == 2 ? 58 : (szMode == 0 ? 40 : 48));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(px, px);
        floatingIconView.setLayoutParams(lp);
        floatingIconView.invalidate();
    }

    private void applyModeVisibility() {
        if (compactPanel == null || expandedPanel == null) return;
        float alpha = AutoDrawStore.getFloatingOpacity(this) / 100f;
        compactPanel.setAlpha(alpha);
        expandedPanel.setAlpha(alpha);
        compactPanel.setVisibility(compactMode ? View.VISIBLE : View.GONE);
        expandedPanel.setVisibility(compactMode ? View.GONE : View.VISIBLE);
        if (controlContainer != null && controlContainer.isAttachedToWindow()) {
            windowManager.updateViewLayout(controlContainer, controlParams);
        }
    }

    private boolean ensureReadyToDraw() {
        if (!AutoDrawAccessibilityService.isServiceConnected()) {
            Toast.makeText(
                this,
                "Please enable 'CZ Auto Drawing' in Accessibility Settings first",
                Toast.LENGTH_LONG
            ).show();
            Intent acc = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            acc.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(acc);
            return false;
        }
        if (AutoDrawStore.getStrokeCount(this) == 0) {
            Toast.makeText(
                this,
                "Open CZ Auto Drawing and select an artwork first",
                Toast.LENGTH_LONG
            ).show();
            return false;
        }
        return true;
    }

    private void handlePrimaryStartOrStop() {
        if (AutoDrawStore.isDrawing) {
            handleImmediateStop();
        } else {
            if (!ensureReadyToDraw()) return;
            setCalibrationLocked(true);
            if (!AutoDrawAccessibilityService.startAutoDraw(this)) {
                Toast.makeText(this, "Accessibility Service is not active", Toast.LENGTH_SHORT).show();
            }
            syncUiState();
        }
    }

    private void handlePlayOrPause() {
        if (!ensureReadyToDraw()) return;
        if (AutoDrawStore.isDrawing) {
            AutoDrawAccessibilityService.togglePause();
        } else {
            setCalibrationLocked(true);
            if (!AutoDrawAccessibilityService.startAutoDraw(this)) {
                Toast.makeText(this, "Accessibility Service is not active", Toast.LENGTH_SHORT).show();
            }
        }
        syncUiState();
    }

    private void handleImmediateStop() {
        AutoDrawAccessibilityService.stopAutoDraw();
        syncUiState();
    }

    private void setCalibrationLocked(boolean locked) {
        isCalibrationVisible = !locked;
        if (calibrationView == null || calibrationParams == null) return;
        calibrationView.setLocked(locked);
        if (locked) {
            calibrationParams.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
        } else {
            calibrationParams.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
        }
        windowManager.updateViewLayout(calibrationView, calibrationParams);
    }

    private void syncUiState() {
        if (playPauseBtn == null || statusText == null || adjustBtn == null || speedBtn == null) return;
        compactMode = AutoDrawStore.isCompactIcon(this);
        applyModeVisibility();
        updateIconDimensions();
        int total = AutoDrawStore.getStrokeCount(this);
        int timerSec = AutoDrawStore.getRoundTimerSec(this);
        if (AutoDrawStore.isDrawing) {
            int pct = Math.round(100f * AutoDrawStore.currentStrokeIndex / Math.max(1f, (float) AutoDrawStore.totalStrokeCount));
            playPauseBtn.setText(AutoDrawStore.isPaused ? "▶ Resume" : "❚❚ Pause");
            statusText.setText(pct + "% (" + AutoDrawStore.currentStrokeIndex + "/" + Math.max(1, AutoDrawStore.totalStrokeCount) + ")");
            if (stopBtn != null) stopBtn.setAlpha(1f);
        } else {
            playPauseBtn.setText("▶ Start");
            statusText.setText(timerSec > 0 ? (total + " · " + timerSec + "s") : (total + " strokes"));
            if (stopBtn != null) stopBtn.setAlpha(0.55f);
        }
        adjustBtn.setText(isCalibrationVisible ? "Lock Frame" : "Adjust Frame");
        int sp = AutoDrawStore.getSpeedMode(this);
        speedBtn.setText(timerSec > 0 ? (timerSec + "s") : (sp == 2 ? "Fast" : (sp == 1 ? "Med" : "Slow")));
        if (linesBtn != null) {
            linesBtn.setText(AutoDrawStore.getParallelLines(this) + "L");
        }
        if (sizeBtn != null) {
            int sz = AutoDrawStore.getFloatingSize(this);
            sizeBtn.setText(sz == 2 ? "L" : (sz == 0 ? "S" : "M"));
        }
        if (floatingIconView != null) {
            floatingIconView.invalidate();
        }
    }

    private Button makePillButton(String label, String bgHex, String fgHex) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setAllCaps(false);
        btn.setTextColor(Color.parseColor(fgHex));
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        btn.setPadding(dp(9), dp(4), dp(9), dp(4));
        btn.setMinHeight(0);
        btn.setMinimumHeight(dp(32));
        btn.setMinWidth(0);
        btn.setMinimumWidth(dp(30));
        GradientDrawable d = new GradientDrawable();
        d.setColor(Color.parseColor(bgHex));
        d.setCornerRadius(dp(9));
        btn.setBackground(d);
        return btn;
    }

    private View spacer() {
        View v = new View(this);
        v.setLayoutParams(new LinearLayout.LayoutParams(dp(5), 1));
        return v;
    }

    private void attachDragHandler(View grip) {
        grip.setOnTouchListener(new View.OnTouchListener() {
            private int startX, startY;
            private float touchX, touchY;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = controlParams.x;
                        startY = controlParams.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        controlParams.x = clampOverlayX(startX + Math.round(event.getRawX() - touchX));
                        controlParams.y = clampOverlayY(startY + Math.round(event.getRawY() - touchY));
                        windowManager.updateViewLayout(controlContainer, controlParams);
                        return true;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        AutoDrawStore.saveOverlayPos(FloatingOverlayService.this, controlParams.x, controlParams.y);
                        return true;
                    default:
                        return false;
                }
            }
        });
    }

    private void attachDragAndClickHandler(View target, Runnable onTap) {
        target.setOnTouchListener(new View.OnTouchListener() {
            private int startX, startY;
            private float touchX, touchY;
            private boolean dragged = false;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = controlParams.x;
                        startY = controlParams.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        dragged = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - touchX;
                        float dy = event.getRawY() - touchY;
                        if (Math.hypot(dx, dy) > dp(6)) {
                            dragged = true;
                        }
                        if (dragged) {
                            controlParams.x = clampOverlayX(startX + Math.round(dx));
                            controlParams.y = clampOverlayY(startY + Math.round(dy));
                            windowManager.updateViewLayout(controlContainer, controlParams);
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (dragged) {
                            AutoDrawStore.saveOverlayPos(FloatingOverlayService.this, controlParams.x, controlParams.y);
                        } else {
                            onTap.run();
                        }
                        return true;
                    default:
                        return false;
                }
            }
        });
    }

    private int clampOverlayX(int x) {
        int max = Math.max(0, screenSize.x - dp(64));
        return Math.max(0, Math.min(max, x));
    }

    private int clampOverlayY(int y) {
        int max = Math.max(0, screenSize.y - dp(64));
        return Math.max(0, Math.min(max, y));
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()
        ));
    }

    @SuppressWarnings("deprecation")
    private static Point getRealScreenSize(Context ctx) {
        WindowManager wm = (WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE);
        Point pt = new Point(1080, 2400);
        if (wm == null) return pt;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowMetrics metrics = wm.getCurrentWindowMetrics();
            Rect b = metrics.getBounds();
            pt.x = b.width();
            pt.y = b.height();
        } else {
            Display display = wm.getDefaultDisplay();
            if (display != null) display.getRealSize(pt);
        }
        return pt;
    }

    /**
     * Custom vector-rendered circular CZ Start/Stop icon with live drawing progress ring.
     */
    private class FloatingIconView extends View {
        private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint ringPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint symbolPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint labelPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF arcRect = new RectF();
        private final Path playPath = new Path();

        FloatingIconView(Context ctx) {
            super(ctx);
            bgPaint.setStyle(Paint.Style.FILL);
            ringPaint.setStyle(Paint.Style.STROKE);
            ringPaint.setStrokeCap(Paint.Cap.ROUND);
            symbolPaint.setStyle(Paint.Style.FILL);
            symbolPaint.setColor(Color.WHITE);
            labelPaint.setColor(Color.parseColor("#FDE68A"));
            labelPaint.setTypeface(Typeface.DEFAULT_BOLD);
            labelPaint.setTextAlign(Paint.Align.CENTER);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float w = getWidth();
            float h = getHeight();
            float cx = w / 2f;
            float cy = h / 2f;
            float radius = Math.min(w, h) / 2f - dp(3);

            boolean drawing = AutoDrawStore.isDrawing;
            bgPaint.setColor(drawing ? Color.parseColor("#DC2626") : Color.parseColor("#2563EB"));
            canvas.drawCircle(cx, cy, radius, bgPaint);

            ringPaint.setStrokeWidth(dp(2));
            ringPaint.setColor(drawing ? Color.parseColor("#FCA5A5") : Color.parseColor("#D4AF37"));
            canvas.drawCircle(cx, cy, radius, ringPaint);

            if (drawing && AutoDrawStore.totalStrokeCount > 0) {
                float sweep = 360f * Math.min(1f,
                    AutoDrawStore.currentStrokeIndex / (float) AutoDrawStore.totalStrokeCount);
                ringPaint.setColor(Color.WHITE);
                ringPaint.setStrokeWidth(dp(3));
                arcRect.set(cx - radius, cy - radius, cx + radius, cy + radius);
                canvas.drawArc(arcRect, -90f, sweep, false, ringPaint);
            }

            if (drawing) {
                float sq = radius * 0.42f;
                canvas.drawRoundRect(cx - sq, cy - sq, cx + sq, cy + sq, dp(2), dp(2), symbolPaint);
            } else {
                float tri = radius * 0.44f;
                playPath.reset();
                playPath.moveTo(cx - tri * 0.45f, cy - tri * 0.85f);
                playPath.lineTo(cx + tri * 0.95f, cy);
                playPath.lineTo(cx - tri * 0.45f, cy + tri * 0.85f);
                playPath.close();
                canvas.drawPath(playPath, symbolPaint);
            }
        }
    }

    private class CalibrationBoxView extends View {
        private final Point screen;
        private final Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint handlePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);

        private boolean locked = false;
        private int activeMode = 0;
        private float downRawX, downRawY;
        private int initX, initY, initW, initH;

        CalibrationBoxView(Context ctx, Point screenSize) {
            super(ctx);
            this.screen = screenSize;
            fillPaint.setColor(Color.argb(26, 37, 99, 235));
            borderPaint.setColor(Color.parseColor("#2563EB"));
            borderPaint.setStyle(Paint.Style.STROKE);
            borderPaint.setStrokeWidth(dp(3));
            borderPaint.setPathEffect(new DashPathEffect(new float[]{dp(8), dp(6)}, 0));
            handlePaint.setColor(Color.parseColor("#2563EB"));
            handlePaint.setStyle(Paint.Style.FILL);
            textPaint.setColor(Color.parseColor("#1D4ED8"));
            textPaint.setTextSize(dp(12));
            textPaint.setTextAlign(Paint.Align.CENTER);
        }

        void setLocked(boolean locked) {
            this.locked = locked;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float w = getWidth();
            float h = getHeight();
            if (locked) {
                borderPaint.setAlpha(45);
                borderPaint.setStrokeWidth(dp(1));
                canvas.drawRect(2, 2, w - 2, h - 2, borderPaint);
                return;
            }
            borderPaint.setAlpha(255);
            borderPaint.setStrokeWidth(dp(3));
            canvas.drawRect(0, 0, w, h, fillPaint);
            canvas.drawRect(dp(2), dp(2), w - dp(2), h - dp(2), borderPaint);

            float r = dp(12);
            canvas.drawCircle(r, r, r, handlePaint);
            canvas.drawCircle(w - r, r, r, handlePaint);
            canvas.drawCircle(r, h - r, r, handlePaint);
            canvas.drawCircle(w - r, h - r, r, handlePaint);

            canvas.drawText("Align frame over your drawing canvas", w / 2f, h / 2f, textPaint);
        }

        @Override
        public boolean onTouchEvent(MotionEvent event) {
            if (locked) return false;
            float lx = event.getX();
            float ly = event.getY();
            float w = getWidth();
            float h = getHeight();
            float hit = dp(38);

            switch (event.getAction()) {
                case MotionEvent.ACTION_DOWN:
                    downRawX = event.getRawX();
                    downRawY = event.getRawY();
                    initX = calibrationParams.x;
                    initY = calibrationParams.y;
                    initW = calibrationParams.width;
                    initH = calibrationParams.height;
                    if (lx < hit && ly < hit) activeMode = 2;
                    else if (lx > w - hit && ly < hit) activeMode = 3;
                    else if (lx < hit && ly > h - hit) activeMode = 4;
                    else if (lx > w - hit && ly > h - hit) activeMode = 5;
                    else activeMode = 1;
                    return true;

                case MotionEvent.ACTION_MOVE:
                    int dx = Math.round(event.getRawX() - downRawX);
                    int dy = Math.round(event.getRawY() - downRawY);
                    int minSize = dp(100);

                    if (activeMode == 1) {
                        calibrationParams.x = Math.max(0, Math.min(screen.x - initW, initX + dx));
                        calibrationParams.y = Math.max(0, Math.min(screen.y - initH, initY + dy));
                    } else if (activeMode == 2) {
                        int newX = Math.max(0, Math.min(initX + initW - minSize, initX + dx));
                        int newY = Math.max(0, Math.min(initY + initH - minSize, initY + dy));
                        calibrationParams.width = initW + (initX - newX);
                        calibrationParams.height = initH + (initY - newY);
                        calibrationParams.x = newX;
                        calibrationParams.y = newY;
                    } else if (activeMode == 3) {
                        int newY = Math.max(0, Math.min(initY + initH - minSize, initY + dy));
                        calibrationParams.width = Math.max(minSize, Math.min(screen.x - initX, initW + dx));
                        calibrationParams.height = initH + (initY - newY);
                        calibrationParams.y = newY;
                    } else if (activeMode == 4) {
                        int newX = Math.max(0, Math.min(initX + initW - minSize, initX + dx));
                        calibrationParams.width = initW + (initX - newX);
                        calibrationParams.height = Math.max(minSize, Math.min(screen.y - initY, initH + dy));
                        calibrationParams.x = newX;
                    } else if (activeMode == 5) {
                        calibrationParams.width = Math.max(minSize, Math.min(screen.x - initX, initW + dx));
                        calibrationParams.height = Math.max(minSize, Math.min(screen.y - initY, initH + dy));
                    }
                    windowManager.updateViewLayout(this, calibrationParams);
                    return true;

                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    AutoDrawStore.saveBounds(
                        getContext(),
                        calibrationParams.x / (float) screen.x,
                        calibrationParams.y / (float) screen.y,
                        calibrationParams.width / (float) screen.x,
                        calibrationParams.height / (float) screen.y
                    );
                    activeMode = 0;
                    return true;

                default:
                    return false;
            }
        }
    }
}
