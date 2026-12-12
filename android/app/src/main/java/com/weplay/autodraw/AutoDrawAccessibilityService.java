package com.weplay.autodraw;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Context;
import android.graphics.Path;
import android.graphics.Point;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Display;
import android.view.WindowManager;
import android.view.WindowMetrics;
import android.view.accessibility.AccessibilityEvent;
import java.lang.ref.WeakReference;
import java.util.List;

public class AutoDrawAccessibilityService extends AccessibilityService {
    public interface StatusListener {
        void onProgressChanged(boolean drawing, boolean paused, int current, int total);
    }

    private static WeakReference<AutoDrawAccessibilityService> instanceRef = new WeakReference<>(null);
    private static WeakReference<StatusListener> listenerRef = new WeakReference<>(null);

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private List<List<AutoDrawStore.PointFNorm>> activeStrokes;
    private int strokeCursor = 0;
    private int pointCursor = 0;
    private int retryCount = 0;
    private int adaptiveMaxBatch = 10;
    private int adaptiveParallel = 1;
    private int targetParallel = 1;
    private float drawOriginX = 0f;
    private float drawOriginY = 0f;
    private float drawSize = 600f;
    private volatile long runToken = 0L;
    private volatile boolean isFingerDown = false;
    private float lastTouchX = 0f;
    private float lastTouchY = 0f;
    private long lastNotifyMs = 0L;
    private double timerPxPerMs = 0.0;
    private long timerDelayMs = -1L;
    private long timerMinStrokeMs = 14L;
    private long hardDeadlineMs = 0L;
    private double dynamicAccel = 1.0;

    public static void setStatusListener(StatusListener listener) {
        listenerRef = new WeakReference<>(listener);
    }

    public static boolean isServiceConnected() {
        return instanceRef.get() != null;
    }

    public static boolean startAutoDraw(Context ctx) {
        AutoDrawAccessibilityService svc = instanceRef.get();
        if (svc == null) return false;
        svc.beginDrawing(ctx.getApplicationContext());
        return true;
    }

    public static void togglePause() {
        AutoDrawAccessibilityService svc = instanceRef.get();
        if (svc == null || !AutoDrawStore.isDrawing) return;
        AutoDrawStore.isPaused = !AutoDrawStore.isPaused;
        svc.notifyListener(true);
        if (!AutoDrawStore.isPaused) {
            svc.dispatchNextSegment(svc.runToken);
        }
    }

    public static void stopAutoDraw() {
        AutoDrawAccessibilityService svc = instanceRef.get();
        if (svc != null) {
            svc.haltDrawing();
        } else {
            AutoDrawStore.isDrawing = false;
            AutoDrawStore.isPaused = false;
            AutoDrawStore.currentStrokeIndex = 0;
        }
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instanceRef = new WeakReference<>(this);
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // Only gesture injection is used.
    }

    @Override
    public void onInterrupt() {
        haltDrawing();
    }

    @Override
    public void onDestroy() {
        haltDrawing();
        instanceRef.clear();
        super.onDestroy();
    }

    private void beginDrawing(Context ctx) {
        List<List<AutoDrawStore.PointFNorm>> loaded = AutoDrawStore.loadStrokes(ctx);
        if (loaded.isEmpty()) {
            AutoDrawStore.isDrawing = false;
            AutoDrawStore.isPaused = false;
            AutoDrawStore.currentStrokeIndex = 0;
            AutoDrawStore.totalStrokeCount = 0;
            notifyListener(true);
            return;
        }

        mainHandler.removeCallbacksAndMessages(null);
        Point screen = getRealScreenSize(ctx);
        AutoDrawStore.BoxBounds bounds = AutoDrawStore.getBounds(ctx);
        float margin = 8f;
        float boxLeft = bounds.left * screen.x + margin;
        float boxTop = bounds.top * screen.y + margin;
        float boxWidth = Math.max(40f, bounds.width * screen.x - margin * 2f);
        float boxHeight = Math.max(40f, bounds.height * screen.y - margin * 2f);

        drawSize = Math.min(boxWidth, boxHeight);
        drawOriginX = boxLeft + (boxWidth - drawSize) / 2f;
        drawOriginY = boxTop + (boxHeight - drawSize) / 2f;

        runToken++;
        strokeCursor = 0;
        pointCursor = 0;
        retryCount = 0;
        int timerSec = AutoDrawStore.getRoundTimerSec(ctx);
        int initSpeedMode = AutoDrawStore.getSpeedMode(ctx);
        targetParallel = AutoDrawStore.getParallelLines(ctx);
        adaptiveParallel = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            ? Math.max(1, Math.min(3, targetParallel))
            : 1;
        adaptiveMaxBatch = ((timerSec > 0 && timerSec <= 25) || initSpeedMode >= 2 || adaptiveParallel > 1) ? 10 : 8;

        if (timerSec > 0) {
            long budgetMs = Math.max(2000L, timerSec * 930L);
            hardDeadlineMs = SystemClock.uptimeMillis() + 90L + Math.max(2200L, timerSec * 980L);
            long avgMsPerStroke = Math.max(4L, ((timerSec <= 20) ? 13L : 17L) / adaptiveParallel);
            int maxAffordableStrokes = Math.max(360, (int) (budgetMs / avgMsPerStroke));
            if (loaded.size() > maxAffordableStrokes) {
                // Even-stride sampling preserves complete spatial coverage instead of cutting off the end
                List<List<AutoDrawStore.PointFNorm>> sampled = new java.util.ArrayList<>(maxAffordableStrokes);
                double step = (double) loaded.size() / (double) maxAffordableStrokes;
                for (int k = 0; k < maxAffordableStrokes; k++) {
                    int idx = Math.min(loaded.size() - 1, (int) Math.floor(k * step));
                    sampled.add(loaded.get(idx));
                }
                loaded = sampled;
            }
            if (adaptiveParallel > 1 && loaded.size() >= adaptiveParallel * 3) {
                int par = adaptiveParallel;
                int n = loaded.size();
                int chunkSize = (n + par - 1) / par;
                List<List<AutoDrawStore.PointFNorm>> interleaved = new java.util.ArrayList<>(n);
                for (int offset = 0; offset < chunkSize; offset++) {
                    for (int lane = 0; lane < par; lane++) {
                        int srcIdx = lane * chunkSize + offset;
                        if (srcIdx < n) {
                            interleaved.add(loaded.get(srcIdx));
                        }
                    }
                }
                loaded = interleaved;
            }
            double totalPx = 0.0;
            for (List<AutoDrawStore.PointFNorm> st : loaded) {
                for (int i = 1; i < st.size(); i++) {
                    float dx = (st.get(i).x - st.get(i - 1).x) * drawSize;
                    float dy = (st.get(i).y - st.get(i - 1).y) * drawSize;
                    totalPx += Math.hypot(dx, dy);
                }
            }
            long minStrokeMs = (timerSec <= 20) ? 10L : 13L;
            long waveCount = Math.max(1L, (loaded.size() + adaptiveParallel - 1L) / adaptiveParallel);
            long fixedFloorMs = waveCount * (minStrokeMs + ((timerSec <= 20) ? 3L : 3L));
            long activeDistBudgetMs = Math.max(650L, budgetMs - fixedFloorMs);
            timerPxPerMs = Math.max(3.5, (totalPx / adaptiveParallel) / Math.max(1.0, (double) activeDistBudgetMs));
            timerDelayMs = (timerSec <= 20) ? 0L : 2L;
            timerMinStrokeMs = minStrokeMs;
        } else {
            hardDeadlineMs = 0L;
            if (adaptiveParallel > 1 && loaded.size() >= adaptiveParallel * 3) {
                int par = adaptiveParallel;
                int n = loaded.size();
                int chunkSize = (n + par - 1) / par;
                List<List<AutoDrawStore.PointFNorm>> interleaved = new java.util.ArrayList<>(n);
                for (int offset = 0; offset < chunkSize; offset++) {
                    for (int lane = 0; lane < par; lane++) {
                        int srcIdx = lane * chunkSize + offset;
                        if (srcIdx < n) {
                            interleaved.add(loaded.get(srcIdx));
                        }
                    }
                }
                loaded = interleaved;
            }
            timerPxPerMs = 0.0;
            timerDelayMs = -1L;
            timerMinStrokeMs = 12L;
        }
        dynamicAccel = 1.0;

        activeStrokes = loaded;
        AutoDrawStore.isDrawing = true;
        AutoDrawStore.isPaused = false;
        AutoDrawStore.currentStrokeIndex = 0;
        AutoDrawStore.totalStrokeCount = loaded.size();
        notifyListener(true);

        final long token = runToken;
        mainHandler.postDelayed(() -> dispatchNextSegment(token), 90);
    }

    private void haltDrawing() {
        runToken++;
        mainHandler.removeCallbacksAndMessages(null);
        activeStrokes = null;
        strokeCursor = 0;
        pointCursor = 0;
        retryCount = 0;
        AutoDrawStore.isDrawing = false;
        AutoDrawStore.isPaused = false;
        AutoDrawStore.currentStrokeIndex = 0;

        if (isFingerDown && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            isFingerDown = false;
            try {
                Path liftPath = new Path();
                liftPath.moveTo(lastTouchX, lastTouchY);
                liftPath.lineTo(lastTouchX, lastTouchY);
                GestureDescription.StrokeDescription liftStroke =
                    new GestureDescription.StrokeDescription(liftPath, 0, 1L, false);
                GestureDescription liftGesture = new GestureDescription.Builder()
                    .addStroke(liftStroke)
                    .build();
                dispatchGesture(liftGesture, null, null);
            } catch (Exception ignored) {
            }
        } else {
            isFingerDown = false;
        }

        notifyListener(true);
    }

    private void dispatchNextSegment(final long token) {
        if (token != runToken || !AutoDrawStore.isDrawing || AutoDrawStore.isPaused) return;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
            haltDrawing();
            return;
        }
        if (activeStrokes == null || strokeCursor >= activeStrokes.size()) {
            isFingerDown = false;
            AutoDrawStore.isDrawing = false;
            AutoDrawStore.isPaused = false;
            AutoDrawStore.currentStrokeIndex = AutoDrawStore.totalStrokeCount;
            notifyListener(true);
            return;
        }

        final int savedStrokeCursor = strokeCursor;
        final int savedPointCursor = pointCursor;

        // Skip degenerate strokes cleanly
        while (strokeCursor < activeStrokes.size()) {
            List<AutoDrawStore.PointFNorm> candidate = activeStrokes.get(strokeCursor);
            if (candidate.size() >= 2 && pointCursor < candidate.size() - 1) {
                break;
            }
            strokeCursor++;
            pointCursor = 0;
            isFingerDown = false;
        }
        if (strokeCursor >= activeStrokes.size()) {
            isFingerDown = false;
            AutoDrawStore.isDrawing = false;
            AutoDrawStore.isPaused = false;
            AutoDrawStore.currentStrokeIndex = AutoDrawStore.totalStrokeCount;
            notifyListener(true);
            return;
        }

        dynamicAccel = 1.0;
        if (hardDeadlineMs > 0L) {
            long remWall = hardDeadlineMs - SystemClock.uptimeMillis();
            if (remWall <= 45L) {
                isFingerDown = false;
                AutoDrawStore.isDrawing = false;
                AutoDrawStore.isPaused = false;
                AutoDrawStore.currentStrokeIndex = AutoDrawStore.totalStrokeCount;
                notifyListener(true);
                return;
            }
            int par = Math.max(1, adaptiveParallel);
            long remWaves = Math.max(1L, (activeStrokes.size() - strokeCursor + par - 1L) / par);
            double estNeededMs = remWaves * (timerMinStrokeMs + 3.0);
            if (estNeededMs > remWall * 0.88) {
                dynamicAccel = Math.min(2.8, estNeededMs / Math.max(120.0, remWall * 0.85));
            }
        }

        final int speedMode = AutoDrawStore.getSpeedMode(this);
        final boolean canBatch = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && (speedMode >= 1 || timerDelayMs >= 0L || adaptiveParallel > 1);
        final int maxPointsPerChunk = (timerDelayMs == 0L) ? 72 : 42;

        GestureDescription.Builder builder = new GestureDescription.Builder();
        int maxBatchStrokes = canBatch
            ? Math.max(1, Math.min(adaptiveMaxBatch, GestureDescription.getMaxStrokeCount()))
            : 1;
        final int activePar = canBatch ? Math.max(1, Math.min(adaptiveParallel, maxBatchStrokes)) : 1;
        long runningStartMs = 0L;
        long penLiftGapMs = (dynamicAccel > 1.25)
            ? 2L
            : ((timerDelayMs >= 0L) ? 3L : (speedMode == 2 ? 3L : 8L));
        long maxBatchSpanMs = (timerDelayMs == 0L) ? 360L : 260L;
        int batchedCount = 0;
        boolean batchContinues = false;

        int nextStrokeCursor = strokeCursor;
        int nextPointCursor = pointCursor;

        while (nextStrokeCursor < activeStrokes.size() && batchedCount < maxBatchStrokes) {
            long waveMaxDur = 0L;
            int waveAdded = 0;

            while (waveAdded < activePar && nextStrokeCursor < activeStrokes.size() && batchedCount < maxBatchStrokes) {
                List<AutoDrawStore.PointFNorm> stroke = activeStrokes.get(nextStrokeCursor);
                if (stroke.size() < 2 || nextPointCursor >= stroke.size() - 1) {
                    nextStrokeCursor++;
                    nextPointCursor = 0;
                    continue;
                }

                int endIdx = Math.min(stroke.size() - 1, nextPointCursor + maxPointsPerChunk);
                boolean willContinue = endIdx < stroke.size() - 1;

                if (willContinue && batchedCount > 0) {
                    break;
                }

                Path path = new Path();
                AutoDrawStore.PointFNorm p0 = stroke.get(nextPointCursor);
                float startX = mapX(p0.x);
                float startY = mapY(p0.y);
                path.moveTo(startX, startY);

                double pixelDistance = 0.0;
                float prevX = startX;
                float prevY = startY;
                int movedPoints = 0;

                for (int i = nextPointCursor + 1; i <= endIdx; i++) {
                    AutoDrawStore.PointFNorm pi = stroke.get(i);
                    float nx = mapX(pi.x);
                    float ny = mapY(pi.y);
                    float segDist = (float) Math.hypot(nx - prevX, ny - prevY);
                    if (segDist >= 1.2f) {
                        if (movedPoints == 0) {
                            path.lineTo(nx, ny);
                        } else {
                            float midX = (prevX + nx) * 0.5f;
                            float midY = (prevY + ny) * 0.5f;
                            path.quadTo(prevX, prevY, midX, midY);
                        }
                        pixelDistance += segDist;
                        prevX = nx;
                        prevY = ny;
                        movedPoints++;
                    }
                }
                if (movedPoints == 0) {
                    float dotX = (startX + 2.6f <= drawOriginX + drawSize) ? (startX + 2.6f) : (startX - 2.6f);
                    float dotY = (startY + 0.6f <= drawOriginY + drawSize) ? (startY + 0.6f) : (startY - 0.6f);
                    path.lineTo(dotX, dotY);
                    prevX = dotX;
                    prevY = dotY;
                    pixelDistance = 2.7;
                } else if (movedPoints > 1) {
                    path.lineTo(prevX, prevY);
                }

                long durationMs = computeDurationMs(pixelDistance, speedMode);
                if (batchedCount > 0 && waveAdded == 0 && runningStartMs + durationMs > maxBatchSpanMs) {
                    break;
                }

                GestureDescription.StrokeDescription strokeDesc =
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? new GestureDescription.StrokeDescription(path, runningStartMs, durationMs, willContinue)
                        : new GestureDescription.StrokeDescription(path, runningStartMs, durationMs);
                builder.addStroke(strokeDesc);

                lastTouchX = prevX;
                lastTouchY = prevY;
                batchedCount++;
                waveAdded++;
                if (durationMs > waveMaxDur) {
                    waveMaxDur = durationMs;
                }

                nextPointCursor = endIdx;
                if (!willContinue) {
                    nextStrokeCursor++;
                    nextPointCursor = 0;
                } else {
                    batchContinues = true;
                    break;
                }
            }

            if (waveAdded == 0 || batchContinues) {
                break;
            }
            runningStartMs += waveMaxDur + penLiftGapMs;
        }

        if (batchedCount == 0) {
            isFingerDown = false;
            AutoDrawStore.isDrawing = false;
            AutoDrawStore.isPaused = false;
            AutoDrawStore.currentStrokeIndex = AutoDrawStore.totalStrokeCount;
            notifyListener(true);
            return;
        }

        final boolean finalWillContinue = batchContinues;
        final int targetStrokeCursor = nextStrokeCursor;
        final int targetPointCursor = nextPointCursor;
        isFingerDown = finalWillContinue;

        GestureDescription gesture = builder.build();
        boolean dispatched = dispatchGesture(gesture, new GestureResultCallback() {
            @Override
            public void onCompleted(GestureDescription gestureDescription) {
                if (token != runToken || !AutoDrawStore.isDrawing) return;
                retryCount = 0;
                int batchCap = (timerDelayMs == 0L || speedMode >= 2) ? 10 : 8;
                if (adaptiveMaxBatch < batchCap) {
                    adaptiveMaxBatch = Math.min(batchCap, adaptiveMaxBatch + 1);
                }
                strokeCursor = targetStrokeCursor;
                pointCursor = targetPointCursor;
                boolean finished = !finalWillContinue && strokeCursor >= AutoDrawStore.totalStrokeCount;
                AutoDrawStore.currentStrokeIndex = Math.min(strokeCursor, AutoDrawStore.totalStrokeCount);
                notifyListener(finished);
                if (finished) {
                    isFingerDown = false;
                    AutoDrawStore.isDrawing = false;
                    AutoDrawStore.isPaused = false;
                    return;
                }
                if (finalWillContinue) {
                    mainHandler.post(() -> dispatchNextSegment(token));
                } else {
                    long delay = getBetweenStrokesDelayMs(speedMode);
                    if (delay <= 0L) {
                        mainHandler.post(() -> dispatchNextSegment(token));
                    } else {
                        mainHandler.postDelayed(() -> dispatchNextSegment(token), delay);
                    }
                }
            }

            @Override
            public void onCancelled(GestureDescription gestureDescription) {
                isFingerDown = false;
                if (token != runToken || !AutoDrawStore.isDrawing) return;
                if (retryCount < 3) {
                    retryCount++;
                    if (adaptiveParallel > 1) {
                        adaptiveParallel = Math.max(1, adaptiveParallel - 1);
                    }
                    adaptiveMaxBatch = Math.max(1, adaptiveMaxBatch / 2);
                    strokeCursor = savedStrokeCursor;
                    pointCursor = savedPointCursor;
                    mainHandler.postDelayed(() -> dispatchNextSegment(token), 24L);
                } else {
                    retryCount = 0;
                    strokeCursor = targetStrokeCursor;
                    pointCursor = targetPointCursor;
                    mainHandler.postDelayed(() -> dispatchNextSegment(token), 20L);
                }
            }
        }, mainHandler);

        if (!dispatched) {
            isFingerDown = false;
            if (adaptiveParallel > 1) {
                adaptiveParallel = Math.max(1, adaptiveParallel - 1);
            }
            adaptiveMaxBatch = Math.max(1, adaptiveMaxBatch / 2);
            strokeCursor = savedStrokeCursor;
            pointCursor = savedPointCursor;
            if (token == runToken && AutoDrawStore.isDrawing) {
                mainHandler.postDelayed(() -> dispatchNextSegment(token), 32L);
            }
        }
    }

    private float mapX(float normX) {
        return Math.max(drawOriginX, Math.min(drawOriginX + drawSize, drawOriginX + normX * drawSize));
    }

    private float mapY(float normY) {
        return Math.max(drawOriginY, Math.min(drawOriginY + drawSize, drawOriginY + normY * drawSize));
    }

    private long computeDurationMs(double pxDistance, int speedMode) {
        if (timerPxPerMs > 0.0) {
            double effPxPerMs = timerPxPerMs * dynamicAccel;
            long effMinMs = Math.max(10L, Math.round(timerMinStrokeMs / Math.max(1.0, dynamicAccel * 0.7)));
            long computed = effMinMs + Math.round(pxDistance / effPxPerMs);
            long maxStrokeMs = (timerDelayMs == 0L) ? 75L : 130L;
            return Math.max(effMinMs, Math.min(maxStrokeMs, computed));
        }
        double pxPerMs = speedMode == 2 ? 12.0 : (speedMode == 1 ? 3.8 : 1.3);
        long minMs = speedMode == 2 ? 10L : (speedMode == 1 ? 18L : 40L);
        long maxMs = speedMode == 2 ? 65L : (speedMode == 1 ? 130L : 200L);
        long computed = minMs + Math.round(pxDistance / pxPerMs);
        return Math.max(minMs, Math.min(maxMs, computed));
    }

    private long getBetweenStrokesDelayMs(int speedMode) {
        if (dynamicAccel > 1.2) {
            return 0L;
        }
        if (timerDelayMs >= 0L) {
            return timerDelayMs;
        }
        if (speedMode == 2) return 1L;
        if (speedMode == 1) return 5L;
        return 24L;
    }

    private void notifyListener(boolean force) {
        long now = SystemClock.uptimeMillis();
        if (!force && now - lastNotifyMs < 150L) {
            return;
        }
        lastNotifyMs = now;
        StatusListener l = listenerRef.get();
        if (l != null) {
            mainHandler.post(() -> l.onProgressChanged(
                AutoDrawStore.isDrawing,
                AutoDrawStore.isPaused,
                AutoDrawStore.currentStrokeIndex,
                AutoDrawStore.totalStrokeCount
            ));
        }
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
            if (display != null) {
                display.getRealSize(pt);
            }
        }
        return pt;
    }
}
