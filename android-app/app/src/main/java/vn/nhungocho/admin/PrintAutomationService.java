package vn.nhungocho.admin;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.graphics.Path;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

/**
 * Tự động hoá Aiyin sau khi bấm “In bill” (locator theo content-desc do Flutter
 * expose khi dịch vụ trợ năng được bật):
 * 1. Nếu Aiyin mở Trang chủ (cold-start chập chờn) thì gửi lại SEND thêm 1 lần.
 * 2. Ở “Chỉnh sửa ảnh”: bấm icon in góc phải trên.
 * 3. Ở “Xem trước bản in”: đặt độ đậm bản in = 2 rồi bấm “In”.
 * 4. Dialog in: bấm “Lập tức in”, chờ xong và báo “Đã in xong hoá đơn.”.
 * Chỉ hoạt động khi người dùng đã bật dịch vụ này trong Cài đặt Trợ năng.
 */
public class PrintAutomationService extends AccessibilityService {
    private static final String AIYIN_PACKAGE = "com.aiyin.metaprint";
    private static final String PREFS_NAME = "nhungocho_admin";
    private static final String KEY_AUTO_PRINT = "auto_print_enabled";
    private static final int REQUIRED_DARKNESS = 2;
    private static final long POLL_MS = 350;
    private static final long TIMEOUT_MS = 30000;

    private static volatile PrintAutomationService instance;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean active = false;
    private Uri pendingUri;
    private long startedAt = 0;
    private long lastActionAt = 0;
    private boolean retriedEditor = false;
    private int printIconTaps = 0;
    private int darknessAdjusts = 0;
    private boolean waitingDone = false;
    private long confirmAt = 0;

    private static final class NodeInfo {
        final String label;
        final String className;
        final boolean clickable;
        final Rect bounds = new Rect();

        NodeInfo(String label, String className, boolean clickable, Rect bounds) {
            this.label = label;
            this.className = className;
            this.clickable = clickable;
            this.bounds.set(bounds);
        }
    }

    public static boolean isEnabled() {
        return instance != null;
    }

    /** Mặc định TẮT: công tắc trong A-08 (SharedPreferences) phải bật mới tự in. */
    public static boolean isAutoPrintEnabled(Context context) {
        if (context == null) return false;
        return context
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_AUTO_PRINT, false);
    }

    public static boolean setAutoPrintEnabled(Context context, boolean enabled) {
        if (context == null) return false;
        context
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_AUTO_PRINT, enabled)
                .apply();
        PrintAutomationService svc = instance;
        if (svc != null && !enabled) svc.stopFlow();
        return enabled;
    }

    public static void begin(Context context, Uri uri) {
        if (context == null || !isAutoPrintEnabled(context)) return;
        PrintAutomationService svc = instance;
        if (svc != null) svc.startFlow(uri);
    }

    private void startFlow(Uri uri) {
        pendingUri = uri;
        active = true;
        retriedEditor = false;
        startedAt = System.currentTimeMillis();
        lastActionAt = 0;
        printIconTaps = 0;
        darknessAdjusts = 0;
        waitingDone = false;
        confirmAt = 0;
        handler.removeCallbacks(poll);
        handler.postDelayed(poll, 700);
    }

    private void stopFlow() {
        active = false;
        handler.removeCallbacks(poll);
    }

    private void finish(boolean ok, String message) {
        stopFlow();
        if (message != null) Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // Chỉ dùng polling chủ động qua rootInActiveWindow.
    }

    @Override
    public void onInterrupt() {
        stopFlow();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(poll);
        if (instance == this) instance = null;
        active = false;
        super.onDestroy();
    }

    private final Runnable poll = new Runnable() {
        @Override
        public void run() {
            if (!active) return;
            tick();
            if (active) handler.postDelayed(this, POLL_MS);
        }
    };

    private void tick() {
        long now = System.currentTimeMillis();
        if (now - startedAt > TIMEOUT_MS) {
            finish(false, "Tự động in hết thời gian chờ.");
            return;
        }
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return;
        CharSequence pkg = root.getPackageName();
        if (pkg == null || !AIYIN_PACKAGE.contentEquals(pkg)) return;

        List<NodeInfo> nodes = new ArrayList<>();
        collect(root, nodes, 0);

        boolean preview = hasLabelContains(nodes, "Xem trước bản in");
        boolean editor = hasLabelEquals(nodes, "Chỉnh sửa ảnh");
        NodeInfo confirm = findLabelStartsWith(nodes, "Lập tức in");
        boolean printing = confirm != null || hasLabelContains(nodes, "Đang in");

        if (waitingDone) {
            if (!printing && preview && now - confirmAt > 700) {
                finish(true, "Đã in xong hoá đơn.");
            } else if (now - confirmAt > 25000) {
                finish(false, "Không xác nhận được kết quả in.");
            }
            return;
        }

        if (confirm != null) {
            if (now - lastActionAt > 450) {
                tap(confirm.bounds);
                waitingDone = true;
                confirmAt = now;
                lastActionAt = now;
            }
            return;
        }

        if (preview) {
            NodeInfo printer = findLabelStartsWith(nodes, "Máy in");
            if (printer == null) return;
            if (isPrinterMissing(printer.label)) {
                finish(false, "Máy in chưa kết nối.");
                return;
            }
            NodeInfo seek = findByClass(nodes, "android.widget.SeekBar");
            if (seek != null) {
                int darkness = readDarkness(nodes, seek.bounds);
                if (darkness >= 0 && darkness != REQUIRED_DARKNESS) {
                    if (darknessAdjusts >= 4) {
                        finish(false, "Không chỉnh được độ đậm bản in.");
                        return;
                    }
                    if (now - lastActionAt > 450) {
                        NodeInfo step = findStepper(nodes, seek.bounds, darkness < REQUIRED_DARKNESS);
                        if (step == null) {
                            finish(false, "Không tìm thấy nút chỉnh độ đậm bản in.");
                            return;
                        }
                        tap(step.bounds);
                        darknessAdjusts++;
                        lastActionAt = now;
                    }
                    return;
                }
            }
            NodeInfo inBtn = findLabelEquals(nodes, "In");
            if (inBtn != null && now - lastActionAt > 700) {
                tap(inBtn.bounds);
                lastActionAt = now;
            }
            return;
        }

        if (editor) {
            if (printIconTaps < 3 && now - lastActionAt > 800) {
                NodeInfo icon = findPrintIcon(nodes);
                if (icon != null) {
                    tap(icon.bounds);
                    printIconTaps++;
                    lastActionAt = now;
                }
            }
            return;
        }

        // Không ở editor (vd. Aiyin về Trang chủ sau cold-start): gửi lại SEND 1 lần.
        if (!retriedEditor && now - startedAt > 1600) {
            retriedEditor = true;
            resendSend();
            lastActionAt = now;
        }
    }

    private void resendSend() {
        Uri uri = pendingUri;
        if (uri == null) return;
        try {
            grantUriPermission(AIYIN_PACKAGE, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/png");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.setClipData(ClipData.newUri(getContentResolver(), "Hoá đơn", uri));
            send.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                    | Intent.FLAG_ACTIVITY_NEW_DOCUMENT
                    | Intent.FLAG_ACTIVITY_MULTIPLE_TASK
                    | Intent.FLAG_ACTIVITY_FORWARD_RESULT
                    | Intent.FLAG_ACTIVITY_PREVIOUS_IS_TOP
                    | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setPackage(AIYIN_PACKAGE);
            startActivity(send);
        } catch (Exception ignored) {
            // Không gửi lại được (vd. bị chặn background start) — người dùng in tay.
        }
    }

    private void collect(AccessibilityNodeInfo node, List<NodeInfo> out, int depth) {
        if (node == null || depth > 10) return;
        CharSequence desc = node.getContentDescription();
        CharSequence text = node.getText();
        String label = desc != null && desc.length() > 0
                ? desc.toString()
                : (text == null ? "" : text.toString());
        Rect bounds = new Rect();
        node.getBoundsInScreen(bounds);
        if (bounds.width() > 0 && bounds.height() > 0) {
            out.add(new NodeInfo(label, String.valueOf(node.getClassName()), node.isClickable(), bounds));
        }
        int count = node.getChildCount();
        for (int i = 0; i < count; i++) {
            collect(node.getChild(i), out, depth + 1);
        }
    }

    private static boolean hasLabelContains(List<NodeInfo> nodes, String part) {
        for (NodeInfo n : nodes) {
            if (n.label.contains(part)) return true;
        }
        return false;
    }

    private static boolean hasLabelEquals(List<NodeInfo> nodes, String exact) {
        for (NodeInfo n : nodes) {
            if (n.label.trim().equals(exact)) return true;
        }
        return false;
    }

    private static NodeInfo findLabelEquals(List<NodeInfo> nodes, String exact) {
        for (NodeInfo n : nodes) {
            if (n.label.trim().equals(exact)) return n;
        }
        return null;
    }

    private static NodeInfo findLabelStartsWith(List<NodeInfo> nodes, String prefix) {
        for (NodeInfo n : nodes) {
            if (n.label.startsWith(prefix)) return n;
        }
        return null;
    }

    private static NodeInfo findByClass(List<NodeInfo> nodes, String cls) {
        for (NodeInfo n : nodes) {
            if (n.className.equals(cls) && n.bounds.height() > 0) return n;
        }
        return null;
    }

    private NodeInfo findPrintIcon(List<NodeInfo> nodes) {
        int width = getResources().getDisplayMetrics().widthPixels;
        int height = getResources().getDisplayMetrics().heightPixels;
        NodeInfo best = null;
        for (NodeInfo n : nodes) {
            if (!n.clickable) continue;
            if (!n.className.endsWith("ImageView")) continue;
            if (n.bounds.top < 0 || n.bounds.top > height * 0.2) continue;
            if (n.bounds.right < width * 0.75) continue;
            if (best == null || n.bounds.right > best.bounds.right
                    || (n.bounds.right == best.bounds.right && n.bounds.left > best.bounds.left)) {
                best = n;
            }
        }
        return best;
    }

    private static boolean isPrinterMissing(String desc) {
        String s = desc.toLowerCase();
        if (s.contains("chưa kết nối") || s.contains("chưa chọn") || s.contains("ngắt")) return true;
        String rest = desc.replace("Máy in", "").replace("\n", "").trim();
        return rest.isEmpty();
    }

    private static int readDarkness(List<NodeInfo> nodes, Rect seek) {
        for (NodeInfo n : nodes) {
            String v = n.label.trim();
            if (v.matches("\\d{1,2}")) {
                int cy = n.bounds.centerY();
                int cx = n.bounds.centerX();
                if (cy >= seek.top - 160 && cy <= seek.bottom + 160
                        && cx >= seek.left - 100 && cx <= seek.right + 100) {
                    try {
                        return Integer.parseInt(v);
                    } catch (NumberFormatException ignored) {
                        // bỏ qua
                    }
                }
            }
        }
        return -1;
    }

    private static NodeInfo findStepper(List<NodeInfo> nodes, Rect seek, boolean plus) {
        NodeInfo best = null;
        int cy = seek.centerY();
        for (NodeInfo n : nodes) {
            if (!n.clickable) continue;
            if (!n.className.endsWith("ImageView")) continue;
            if (Math.abs(n.bounds.centerY() - cy) > 140) continue;
            if (plus) {
                if (n.bounds.left < seek.right - 30) continue;
                if (best == null || n.bounds.left < best.bounds.left) best = n;
            } else {
                if (n.bounds.right > seek.left + 30) continue;
                if (best == null || n.bounds.right > best.bounds.right) best = n;
            }
        }
        return best;
    }

    private void tap(Rect r) {
        float x = r.exactCenterX();
        float y = r.exactCenterY();
        Path path = new Path();
        path.moveTo(x - 0.5f, y);
        path.lineTo(x + 0.5f, y);
        GestureDescription.StrokeDescription stroke =
                new GestureDescription.StrokeDescription(path, 0, 70);
        GestureDescription gesture = new GestureDescription.Builder().addStroke(stroke).build();
        dispatchGesture(gesture, null, null);
    }
}
