package com.weplay.autodraw;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public final class AutoDrawStore {
    private static final String PREFS = "weplay_autodraw_prefs";
    private static final String KEY_LEFT = "box_left";
    private static final String KEY_TOP = "box_top";
    private static final String KEY_WIDTH = "box_width";
    private static final String KEY_HEIGHT = "box_height";
    private static final String KEY_STROKES_LEGACY = "strokes_json";
    private static final String KEY_SPEED = "speed_mode";
    private static final String KEY_OVERLAY_X = "overlay_x";
    private static final String KEY_OVERLAY_Y = "overlay_y";
    private static final String KEY_FLOATING_SIZE = "floating_size";
    private static final String KEY_FLOATING_OPACITY = "floating_opacity";
    private static final String KEY_ROUND_TIMER = "round_timer_sec";
    private static final String KEY_PARALLEL_LINES = "parallel_lines_v2";
    private static final String KEY_COMPACT_ICON = "compact_icon";
    private static final String STROKES_FILE = "autodraw_strokes.json";

    public static final float DEFAULT_LEFT = 0.032f;
    public static final float DEFAULT_TOP = 0.192f;
    public static final float DEFAULT_WIDTH = 0.936f;
    public static final float DEFAULT_HEIGHT = 0.358f;

    public static volatile boolean isDrawing = false;
    public static volatile boolean isPaused = false;
    public static volatile int currentStrokeIndex = 0;
    public static volatile int totalStrokeCount = 0;

    private static List<List<PointFNorm>> cachedStrokes = null;
    private static int cachedCount = 0;

    private AutoDrawStore() {}

    public static final class PointFNorm {
        public final float x;
        public final float y;

        public PointFNorm(float x, float y) {
            this.x = Math.max(0f, Math.min(1f, x));
            this.y = Math.max(0f, Math.min(1f, y));
        }
    }

    public static final class BoxBounds {
        public final float left;
        public final float top;
        public final float width;
        public final float height;

        public BoxBounds(float left, float top, float width, float height) {
            float w = Math.max(0.15f, Math.min(0.98f, width));
            float h = Math.max(0.12f, Math.min(0.85f, height));
            float l = Math.max(0.01f, Math.min(0.99f - w, left));
            float t = Math.max(0.02f, Math.min(0.98f - h, top));
            this.left = l;
            this.top = t;
            this.width = w;
            this.height = h;
        }
    }

    public static BoxBounds getBounds(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return new BoxBounds(
            prefs.getFloat(KEY_LEFT, DEFAULT_LEFT),
            prefs.getFloat(KEY_TOP, DEFAULT_TOP),
            prefs.getFloat(KEY_WIDTH, DEFAULT_WIDTH),
            prefs.getFloat(KEY_HEIGHT, DEFAULT_HEIGHT)
        );
    }

    public static void saveBounds(Context ctx, float left, float top, float width, float height) {
        BoxBounds clean = new BoxBounds(left, top, width, height);
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putFloat(KEY_LEFT, clean.left)
            .putFloat(KEY_TOP, clean.top)
            .putFloat(KEY_WIDTH, clean.width)
            .putFloat(KEY_HEIGHT, clean.height)
            .apply();
    }

    public static String getBoundsJson(Context ctx) {
        BoxBounds b = getBounds(ctx);
        try {
            JSONObject obj = new JSONObject();
            obj.put("left", b.left);
            obj.put("top", b.top);
            obj.put("width", b.width);
            obj.put("height", b.height);
            return obj.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    public static int getSpeedMode(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY_SPEED, 2);
    }

    public static void setSpeedMode(Context ctx, int speedMode) {
        int clamped = Math.max(0, Math.min(2, speedMode));
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_SPEED, clamped)
            .apply();
    }

    public static int getOverlayX(Context ctx, int fallbackX) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY_OVERLAY_X, fallbackX);
    }

    public static int getOverlayY(Context ctx, int fallbackY) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY_OVERLAY_Y, fallbackY);
    }

    public static void saveOverlayPos(Context ctx, int x, int y) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_OVERLAY_X, x)
            .putInt(KEY_OVERLAY_Y, y)
            .apply();
    }

    public static int getFloatingSize(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY_FLOATING_SIZE, 1);
    }

    public static void setFloatingSize(Context ctx, int size) {
        int clamped = Math.max(0, Math.min(2, size));
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_FLOATING_SIZE, clamped)
            .apply();
    }

    public static boolean isCompactIcon(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_COMPACT_ICON, false);
    }

    public static void setCompactIcon(Context ctx, boolean compact) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_COMPACT_ICON, compact)
            .apply();
    }

    public static int getFloatingOpacity(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY_FLOATING_OPACITY, 95);
    }

    public static void setFloatingOpacity(Context ctx, int opacityPct) {
        int clamped = Math.max(45, Math.min(100, opacityPct));
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_FLOATING_OPACITY, clamped)
            .apply();
    }

    public static int getRoundTimerSec(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY_ROUND_TIMER, 10);
    }

    public static void setRoundTimerSec(Context ctx, int sec) {
        int clamped = Math.max(0, Math.min(180, sec));
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_ROUND_TIMER, clamped)
            .apply();
    }

    public static int getParallelLines(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY_PARALLEL_LINES, 1);
    }

    public static void setParallelLines(Context ctx, int lines) {
        int clamped = Math.max(1, Math.min(3, lines));
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_PARALLEL_LINES, clamped)
            .apply();
    }

    public static synchronized void saveStrokesJson(Context ctx, String strokesJson) {
        String safeJson = strokesJson != null ? strokesJson : "[]";
        List<List<PointFNorm>> parsed = parseStrokes(safeJson);
        cachedStrokes = parsed;
        cachedCount = parsed.size();

        File outFile = new File(ctx.getFilesDir(), STROKES_FILE);
        try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
            fos.write(safeJson.getBytes(StandardCharsets.UTF_8));
            fos.flush();
        } catch (Exception ignored) {
        }

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (prefs.contains(KEY_STROKES_LEGACY)) {
            prefs.edit().remove(KEY_STROKES_LEGACY).apply();
        }
    }

    public static synchronized int getStrokeCount(Context ctx) {
        if (cachedStrokes != null) {
            return cachedCount;
        }
        return loadStrokes(ctx).size();
    }

    public static synchronized List<List<PointFNorm>> loadStrokes(Context ctx) {
        if (cachedStrokes != null) {
            return cachedStrokes;
        }
        String raw = readFileUtf8(new File(ctx.getFilesDir(), STROKES_FILE));
        if (raw == null) {
            raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_STROKES_LEGACY, "[]");
        }
        List<List<PointFNorm>> parsed = parseStrokes(raw);
        cachedStrokes = parsed;
        cachedCount = parsed.size();
        return parsed;
    }

    private static String readFileUtf8(File file) {
        if (!file.exists() || file.length() <= 0) return null;
        try (FileInputStream fis = new FileInputStream(file);
             ByteArrayOutputStream bos = new ByteArrayOutputStream((int) file.length())) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    private static List<List<PointFNorm>> parseStrokes(String raw) {
        if (raw == null || raw.isEmpty()) return Collections.emptyList();
        List<List<PointFNorm>> result = new ArrayList<>();
        try {
            JSONArray strokesArr = new JSONArray(raw);
            for (int i = 0; i < strokesArr.length(); i++) {
                JSONArray ptsArr = strokesArr.optJSONArray(i);
                if (ptsArr == null || ptsArr.length() < 2) continue;
                List<PointFNorm> stroke = new ArrayList<>(ptsArr.length());
                for (int j = 0; j < ptsArr.length(); j++) {
                    JSONArray pt = ptsArr.optJSONArray(j);
                    if (pt != null && pt.length() >= 2) {
                        stroke.add(new PointFNorm((float) pt.optDouble(0, 0.5), (float) pt.optDouble(1, 0.5)));
                    }
                }
                if (stroke.size() >= 2) {
                    result.add(stroke);
                }
            }
        } catch (Exception ignored) {
        }
        return Collections.unmodifiableList(result);
    }
}
