package vn.nhungocho.admin;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.Manifest;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Cầu nối `window.NhuNgocHoAdmin` (D-68). Mọi phương thức trả JSON
 * {"ok":true,...} hoặc {"ok":false,"error":"..."} để phía web xử lý đồng bộ.
 */
public class AdminBridge {
    private static final String AIYIN_PACKAGE = "com.aiyin.metaprint";
    private static final String FLASHLABEL_PACKAGE = "com.flashlabel.flashlabelpro";
    private static final String HEREPRINT_PACKAGE = "com.hprt.hereprint";
    /**
     * Mở thẳng app in tới màn hình chỉnh sửa ảnh (không qua bảng chia sẻ) cho
     * Aiyin và FlashLabel Pro — hai app đã kiểm chứng vào editor ổn định qua
     * chooser một lựa chọn. HerePrint vẫn mở bảng chia sẻ vì cần kết nối máy in
     * trước khi vào editor. Chế độ thủ công luôn mở bảng chia sẻ.
     */
    private static boolean supportsDirectPrint(String appKey) {
        return "aiyin".equals(appKey) || "flashlabel".equals(appKey);
    }

    private final Activity activity;

    public AdminBridge(Activity activity) {
        this.activity = activity;
    }

    /**
     * Bản cũ: mở thẳng Aiyin (tự động) — giữ để web cũ vẫn in được.
     * Bản mới dùng {@link #printBillPngTo(String, String, String, String)}.
     */
    @JavascriptInterface
    public String printBillPng(String base64, String fileName) {
        return printBillInternal(base64, fileName, "auto", "aiyin");
    }

    /**
     * mode = "manual" → mở bảng chia sẻ để chọn app; mode = "auto" → mở thẳng
     * app in đã chọn (aiyin / flashlabel / hereprint) tới màn hình chỉnh sửa.
     * App chưa cài/không mở được → tự rơi về bảng chia sẻ (target "chooser").
     */
    @JavascriptInterface
    public String printBillPngTo(String base64, String fileName, String mode, String appKey) {
        return printBillInternal(base64, fileName, mode, appKey);
    }

    private String printBillInternal(String base64, String fileName, String mode, String appKey) {
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            String safeName = sanitizeFileName(fileName, "hoa-don.png");
            if (!safeName.toLowerCase().endsWith(".png")) {
                safeName = safeName + ".png";
            }
            File dir = new File(activity.getCacheDir(), "print");
            if (!dir.exists() && !dir.mkdirs()) {
                throw new IOException("Không tạo được thư mục ảnh in.");
            }
            File out = new File(dir, safeName);
            try (FileOutputStream fos = new FileOutputStream(out)) {
                fos.write(data);
            }
            Uri uri = LocalFileProvider.uriForFile(activity, "print", safeName);

            String normalizedApp = normalizePrintApp(appKey);
            boolean autoMode = "auto".equalsIgnoreCase(mode == null ? "" : mode.trim())
                    && supportsDirectPrint(normalizedApp);
            AtomicReference<String> error = new AtomicReference<>();
            AtomicReference<String> target = new AtomicReference<>("chooser");
            CountDownLatch latch = new CountDownLatch(1);
            activity.runOnUiThread(() -> {
                try {
                    boolean openedAuto = false;
                    if (autoMode) {
                        String targetPackage = resolvePrintAppPackage(normalizedApp);
                        if (targetPackage != null) {
                            Intent send = buildBillShareIntent(uri);
                            send.setPackage(targetPackage);
                            if (send.resolveActivity(activity.getPackageManager()) != null) {
                                try {
                                    activity.grantUriPermission(
                                            targetPackage,
                                            uri,
                                            Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    if (openAutoShareChooser(uri, targetPackage)) {
                                        target.set(normalizedApp);
                                        openedAuto = true;
                                        if ("aiyin".equals(normalizedApp)) {
                                            PrintAutomationService.begin(
                                                    activity.getApplicationContext(), uri);
                                        }
                                    }
                                } catch (ActivityNotFoundException e) {
                                    openedAuto = false;
                                } catch (SecurityException e) {
                                    openedAuto = false;
                                }
                            }
                        }
                    }
                    if (!openedAuto) {
                        openBillShareChooser(uri);
                        target.set("chooser");
                    }
                } catch (ActivityNotFoundException e) {
                    error.set("Không tìm thấy ứng dụng để chia sẻ hoá đơn.");
                } catch (Exception e) {
                    error.set(e.getMessage() == null
                            ? "Không mở được ứng dụng in."
                            : e.getMessage());
                } finally {
                    latch.countDown();
                }
            });
            if (!latch.await(3, TimeUnit.SECONDS)) {
                return fail("Hết thời gian mở ứng dụng in.");
            }
            if (error.get() != null) {
                return fail(error.get());
            }
            return okTarget(target.get());
        } catch (Exception e) {
            return fail(e.getMessage() == null ? "Không tạo được tệp hoá đơn." : e.getMessage());
        }
    }

    private Intent buildBillShareIntent(Uri uri) {
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("image/png");
        send.putExtra(Intent.EXTRA_STREAM, uri);
        // Không setData: setData() sẽ xoá MIME type (giống Chrome/PWA share chỉ
        // gửi EXTRA_STREAM + ClipData, nhờ vậy app in mở màn chỉnh sửa ảnh).
        send.setClipData(ClipData.newUri(activity.getContentResolver(), "Hoá đơn", uri));
        // Giống hệt flags ChooserActivity gửi khi chọn app từ bảng share (không có
        // NEW_TASK) để Aiyin cold-start vào editor thay vì dừng ở Trang chủ.
        send.addFlags(Intent.FLAG_ACTIVITY_NEW_DOCUMENT
                | Intent.FLAG_ACTIVITY_MULTIPLE_TASK
                | Intent.FLAG_ACTIVITY_FORWARD_RESULT
                | Intent.FLAG_ACTIVITY_PREVIOUS_IS_TOP
                | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return send;
    }

    /**
     * Mở app đích qua đúng đường của bảng share: dựng chooser hệ thống nhưng
     * loại tất cả app khác, chỉ giữ activity share của app đích. ChooserActivity
     * thấy còn đúng 1 lựa chọn sẽ tự launch app đó (EXTRA_AUTO_LAUNCH_SINGLE_CHOICE)
     * — giống người dùng chọn app trong bảng share, nên Aiyin cold-start vẫn vào editor.
     */
    private boolean openAutoShareChooser(Uri uri, String targetPackage) {
        PackageManager pm = activity.getPackageManager();
        Intent probe = buildBillShareIntent(uri);
        List<ResolveInfo> shareTargets = pm.queryIntentActivities(
                probe, PackageManager.MATCH_DEFAULT_ONLY);
        ArrayList<ComponentName> exclude = new ArrayList<>();
        ComponentName kept = null;
        for (ResolveInfo info : shareTargets) {
            if (info.activityInfo == null) continue;
            ComponentName cn = new ComponentName(
                    info.activityInfo.packageName, info.activityInfo.name);
            if (kept == null && targetPackage.equals(info.activityInfo.packageName)) {
                kept = cn;
                continue;
            }
            exclude.add(cn);
        }
        if (kept == null) return false;
        Intent send = buildBillShareIntent(uri);
        Intent chooser = Intent.createChooser(send, "In hoá đơn");
        chooser.putExtra(
                Intent.EXTRA_EXCLUDE_COMPONENTS,
                exclude.toArray(new ComponentName[0]));
        chooser.putExtra(Intent.EXTRA_AUTO_LAUNCH_SINGLE_CHOICE, true);
        activity.startActivity(chooser);
        return true;
    }

    private void openBillShareChooser(Uri uri) {
        Intent send = buildBillShareIntent(uri);
        send.setPackage(null);
        Intent chooser = Intent.createChooser(send, "Chia sẻ hoá đơn");
        chooser.putExtra(Intent.EXTRA_AUTO_LAUNCH_SINGLE_CHOICE, false);
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        activity.startActivity(chooser);
    }

    private static String normalizePrintApp(String appKey) {
        String key = appKey == null ? "" : appKey.trim().toLowerCase(Locale.ROOT);
        if ("flashlabel".equals(key) || "hereprint".equals(key) || "aiyin".equals(key)) {
            return key;
        }
        return "aiyin";
    }

    private String resolvePrintAppPackage(String appKey) {
        PackageManager pm = activity.getPackageManager();
        String knownPackage = null;
        if ("aiyin".equals(appKey)) {
            knownPackage = AIYIN_PACKAGE;
        } else if ("flashlabel".equals(appKey)) {
            knownPackage = FLASHLABEL_PACKAGE;
        } else if ("hereprint".equals(appKey)) {
            knownPackage = HEREPRINT_PACKAGE;
        }
        if (knownPackage != null && isShareTargetPackage(pm, knownPackage)) {
            return knownPackage;
        }
        Intent probe = new Intent(Intent.ACTION_SEND);
        probe.setType("image/png");
        List<ResolveInfo> matches = pm.queryIntentActivities(probe, PackageManager.MATCH_DEFAULT_ONLY);
        for (ResolveInfo info : matches) {
            if (info.activityInfo == null) continue;
            String pkg = info.activityInfo.packageName;
            CharSequence label = info.loadLabel(pm);
            String haystack = normalizeSearchText(
                    pkg + " " + (label == null ? "" : label.toString()));
            if ("aiyin".equals(appKey)
                    && (haystack.contains("aiyin") || haystack.contains("metaprint"))) {
                return pkg;
            }
            if ("flashlabel".equals(appKey) && haystack.contains("flashlabelpro")) {
                return pkg;
            }
            if ("hereprint".equals(appKey) && haystack.contains("hereprint")) {
                return pkg;
            }
        }
        return null;
    }

    private static boolean isShareTargetPackage(PackageManager pm, String pkg) {
        Intent direct = new Intent(Intent.ACTION_SEND);
        direct.setType("image/png");
        direct.setPackage(pkg);
        return direct.resolveActivity(pm) != null;
    }

    private static String normalizeSearchText(String raw) {
        return raw == null ? "" : raw.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    /** Lưu tệp đã tải từ web (CSV, ảnh QR…) vào Download/NhuNgocHo qua MediaStore. */
    @JavascriptInterface
    public String saveFileBase64(String base64, String fileName, String mime) {
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            String safeName = sanitizeFileName(fileName, "tep-" + System.currentTimeMillis());
            String type = (mime == null || mime.trim().isEmpty())
                    ? "application/octet-stream"
                    : mime.split(";")[0].trim();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
            values.put(MediaStore.Downloads.MIME_TYPE, type);
            values.put(
                    MediaStore.Downloads.RELATIVE_PATH,
                    Environment.DIRECTORY_DOWNLOADS + "/NhuNgocHo");
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            ContentResolver resolver = activity.getContentResolver();
            Uri item = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (item == null) {
                return fail("Không tạo được tệp trong thư mục Download.");
            }
            try (OutputStream os = resolver.openOutputStream(item)) {
                if (os == null) {
                    throw new IOException("Không mở được tệp để ghi.");
                }
                os.write(data);
            }
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(item, values, null, null);
            return ok("Download/NhuNgocHo/" + safeName);
        } catch (Exception e) {
            return fail(e.getMessage() == null ? "Không lưu được tệp." : e.getMessage());
        }
    }

    @JavascriptInterface
    public String getAppInfo() {
        try {
            JSONObject json = new JSONObject();
            json.put("versionCode", BuildConfig.VERSION_CODE);
            json.put("versionName", BuildConfig.VERSION_NAME);
            json.put("platform", "android");
            return json.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"Không đọc được phiên bản ứng dụng.\"}";
        }
    }

    @JavascriptInterface
    public String checkUpdate() {
        activity.runOnUiThread(() -> UpdateManager.checkForUpdate(activity, true));
        return ok(null);
    }

    /** Rung phản hồi khi giữ/kéo trên web (quyền VIBRATE trong manifest). */
    @JavascriptInterface
    public String vibrate(int milliseconds) {
        try {
            int duration = Math.max(1, Math.min(200, milliseconds));
            Vibrator vibrator;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager manager = activity.getSystemService(VibratorManager.class);
                vibrator = manager == null ? null : manager.getDefaultVibrator();
            } else {
                vibrator = activity.getSystemService(Vibrator.class);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return ok(null);
            vibrator.vibrate(
                    VibrationEffect.createOneShot(
                            duration,
                            VibrationEffect.DEFAULT_AMPLITUDE));
            return ok(null);
        } catch (Exception e) {
            return fail("Không rung được.");
        }
    }

    /** Công tắc tự động in trong Aiyin (mặc định tắt, lưu SharedPreferences). */
    @JavascriptInterface
    public String getAutoPrintEnabled() {
        try {
            JSONObject json = new JSONObject();
            json.put("ok", true);
            json.put("enabled", PrintAutomationService.isAutoPrintEnabled(activity));
            return json.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"Không đọc được cấu hình tự động in.\"}";
        }
    }

    @JavascriptInterface
    public String setAutoPrintEnabled(boolean enabled) {
        try {
            boolean saved = PrintAutomationService.setAutoPrintEnabled(activity, enabled);
            JSONObject json = new JSONObject();
            json.put("ok", true);
            json.put("enabled", saved);
            return json.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"Không lưu được cấu hình tự động in.\"}";
        }
    }

    /** Công tắc thông báo đơn mới & tin nhắn khách trong app Android. */
    @JavascriptInterface
    public String getNotificationsEnabled() {
        return enabledJson(NotificationPollingService.isEnabled(activity));
    }

    @JavascriptInterface
    public String setNotificationsEnabled(boolean enabled) {
        try {
            NotificationPollingService.setEnabled(activity, enabled);
            if (enabled
                    && Build.VERSION.SDK_INT >= 33
                    && !NotificationPollingService.hasNotificationPermission(activity)) {
                activity.runOnUiThread(() -> {
                    try {
                        activity.requestPermissions(
                                new String[] {Manifest.permission.POST_NOTIFICATIONS},
                                MainActivity.REQ_NOTIFICATIONS);
                    } catch (Exception ignored) {
                        // Bỏ qua.
                    }
                });
            } else if (enabled) {
                NotificationPollingService.syncFromPrefs(activity);
            }
            return enabledJson(enabled);
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"Không lưu được cài đặt thông báo.\"}";
        }
    }

    /** Đồng bộ phiên đăng nhập admin sang dịch vụ nền (không ghi log token). */
    @JavascriptInterface
    public String setSession(
            String url,
            String apiKey,
            String accessToken,
            String refreshToken,
            String expiresAt) {
        try {
            long exp = 0;
            if (expiresAt != null) {
                String cleaned = expiresAt.trim();
                if (!cleaned.isEmpty()) {
                    try {
                        exp = (long) Double.parseDouble(cleaned);
                    } catch (NumberFormatException ignored) {
                        exp = 0;
                    }
                }
            }
            NotificationPollingService.saveSession(
                    activity, url, apiKey, accessToken, refreshToken, exp);
            return ok(null);
        } catch (Exception e) {
            return fail("Không đồng bộ được phiên đăng nhập.");
        }
    }

    @JavascriptInterface
    public String getSession() {
        return NotificationPollingService.getSessionJson(activity);
    }

    @JavascriptInterface
    public String clearSession() {
        try {
            NotificationPollingService.clearSession(activity);
            return ok(null);
        } catch (Exception e) {
            return fail("Không xoá được phiên đăng nhập.");
        }
    }

    @JavascriptInterface
    public String openNotificationSettings() {
        activity.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName());
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
            } catch (Exception e) {
                try {
                    Intent fallback = new Intent(
                            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + activity.getPackageName()));
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(fallback);
                } catch (Exception ignored) {
                    // Bỏ qua.
                }
            }
        });
        return ok(null);
    }

    private static String enabledJson(boolean enabled) {
        try {
            JSONObject json = new JSONObject();
            json.put("ok", true);
            json.put("enabled", enabled);
            return json.toString();
        } catch (Exception e) {
            return "{\"ok\":false}";
        }
    }

    private static String okTarget(String target) {
        try {
            JSONObject json = new JSONObject();
            json.put("ok", true);
            json.put("target", target);
            return json.toString();
        } catch (Exception e) {
            return "{\"ok\":true}";
        }
    }

    private static String ok(String path) {
        try {
            JSONObject json = new JSONObject();
            json.put("ok", true);
            if (path != null) {
                json.put("path", path);
            }
            return json.toString();
        } catch (Exception e) {
            return "{\"ok\":true}";
        }
    }

    private static String fail(String message) {
        try {
            JSONObject json = new JSONObject();
            json.put("ok", false);
            json.put("error", message);
            return json.toString();
        } catch (Exception e) {
            return "{\"ok\":false}";
        }
    }

    private static String sanitizeFileName(String name, String fallback) {
        if (name == null) return fallback;
        String cleaned = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        while (cleaned.startsWith(".")) {
            cleaned = cleaned.substring(1);
        }
        if (cleaned.isEmpty()) return fallback;
        if (cleaned.length() > 90) {
            int dot = cleaned.lastIndexOf('.');
            String ext = (dot > 0 && cleaned.length() - dot <= 8) ? cleaned.substring(dot) : "";
            cleaned = cleaned.substring(0, 90 - ext.length()) + ext;
        }
        return cleaned;
    }
}
