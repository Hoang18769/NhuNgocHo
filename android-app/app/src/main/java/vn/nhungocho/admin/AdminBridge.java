package vn.nhungocho.admin;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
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
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Cầu nối `window.NhuNgocHoAdmin` (D-68). Mọi phương thức trả JSON
 * {"ok":true,...} hoặc {"ok":false,"error":"..."} để phía web xử lý đồng bộ.
 */
public class AdminBridge {
    private static final String AIYIN_PACKAGE = "com.aiyin.metaprint";

    private final Activity activity;

    public AdminBridge(Activity activity) {
        this.activity = activity;
    }

    /**
     * Ghi ảnh PNG vào cache rồi gửi thẳng ACTION_SEND tới Aiyin (kèm data URI
     * + EXTRA_STREAM + ClipData + quyền đọc URI — đúng dạng đã thử bằng ADB).
     * Chưa cài Aiyin thì mở bảng chia sẻ chung để người dùng chọn ứng dụng.
     */
    @JavascriptInterface
    public String printBillPng(String base64, String fileName) {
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

            AtomicReference<String> error = new AtomicReference<>();
            CountDownLatch latch = new CountDownLatch(1);
            activity.runOnUiThread(() -> {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("image/png");
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    // Không setData: setData() sẽ xoá MIME type (giống Chrome/PWA
                    // share chỉ gửi EXTRA_STREAM + ClipData, nhờ vậy Aiyin mở màn
                    // "Chỉnh sửa ảnh" thay vì về Trang chủ).
                    send.setClipData(
                            ClipData.newUri(activity.getContentResolver(), "Hoá đơn", uri));
                    // Cùng bộ cờ với share sheet hệ thống (Chrome/PWA share) chuyển
                    // sang ứng dụng nhận ảnh: NEW_DOCUMENT + MULTIPLE_TASK + ...
                    send.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_NEW_DOCUMENT
                            | Intent.FLAG_ACTIVITY_MULTIPLE_TASK
                            | Intent.FLAG_ACTIVITY_FORWARD_RESULT
                            | Intent.FLAG_ACTIVITY_PREVIOUS_IS_TOP
                            | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    send.setPackage(AIYIN_PACKAGE);
                    if (send.resolveActivity(activity.getPackageManager()) == null) {
                        send.setPackage(null);
                        Intent chooser = Intent.createChooser(send, "Chia sẻ hoá đơn");
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        activity.startActivity(chooser);
                    } else {
                        activity.grantUriPermission(
                                AIYIN_PACKAGE, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        activity.startActivity(send);
                        PrintAutomationService.begin(activity.getApplicationContext(), uri);
                    }
                } catch (ActivityNotFoundException e) {
                    error.set("Không tìm thấy ứng dụng để in hoá đơn.");
                } catch (Exception e) {
                    error.set(e.getMessage() == null ? "Không mở được Aiyin." : e.getMessage());
                } finally {
                    latch.countDown();
                }
            });
            if (!latch.await(3, TimeUnit.SECONDS)) {
                return fail("Hết thời gian mở Aiyin.");
            }
            if (error.get() != null) {
                return fail(error.get());
            }
            return ok(null);
        } catch (Exception e) {
            return fail(e.getMessage() == null ? "Không tạo được tệp hoá đơn." : e.getMessage());
        }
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
