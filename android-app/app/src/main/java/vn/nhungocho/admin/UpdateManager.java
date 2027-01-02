package vn.nhungocho.admin;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * OTA sideload APK (D-68): đọc manifest JSON (versionCode, versionName, apkUrl,
 * sha256, notes), hỏi người dùng, tải về cache, kiểm SHA-256 rồi mở trình cài
 * đặt hệ thống. Mọi bản phải ký cùng một keystore; Android luôn hỏi xác nhận
 * cài đặt (trừ thiết bị Device Owner).
 */
public final class UpdateManager {
    /** Khoảng giãn cách tối thiểu giữa hai lần tự kiểm tra khi app đang mở. */
    static final long AUTO_CHECK_INTERVAL_MS = 5L * 60 * 1000L;
    private static final String PREFS = "nhungocho_update";
    private static final String KEY_LAST_CHECK = "last_check";
    private static final String KEY_PROMPTED_VERSION = "prompted_version";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private static boolean checking = false;
    private static boolean downloading = false;
    private static boolean dialogShowing = false;
    private static UpdateInfo pendingInfo;

    private UpdateManager() {}

    private static final class UpdateInfo {
        int versionCode;
        String versionName;
        String apkUrl;
        String sha256;
        long size;
        String notes;
    }

    public static void checkForUpdate(Activity activity, boolean manual) {
        final Context appContext = activity.getApplicationContext();
        if (activity.isFinishing() || activity.isDestroyed()) return;
        final SharedPreferences prefs =
                appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (!manual) {
            long last = prefs.getLong(KEY_LAST_CHECK, 0L);
            if (System.currentTimeMillis() - last < AUTO_CHECK_INTERVAL_MS) {
                return;
            }
        }
        synchronized (UpdateManager.class) {
            if (checking) return;
            checking = true;
        }
        prefs.edit().putLong(KEY_LAST_CHECK, System.currentTimeMillis()).apply();
        new Thread(() -> {
            try {
                UpdateInfo info = fetchManifest(BuildConfig.UPDATE_URL);
                if (info.versionCode > BuildConfig.VERSION_CODE) {
                    postShowUpdate(activity, info, !manual);
                } else if (manual) {
                    MAIN.post(
                            () -> Toast.makeText(
                                    appContext,
                                    "Ứng dụng đang ở phiên bản mới nhất.",
                                    Toast.LENGTH_SHORT)
                                    .show());
                }
            } catch (Exception e) {
                if (manual) {
                    String reason = e.getMessage() == null ? "lỗi không rõ" : e.getMessage();
                    MAIN.post(
                            () -> Toast.makeText(
                                    appContext,
                                    "Không kiểm tra được cập nhật: " + reason,
                                    Toast.LENGTH_LONG)
                                    .show());
                }
            } finally {
                synchronized (UpdateManager.class) {
                    checking = false;
                }
            }
        }, "nhungocho-update-check").start();
    }

    private static void postShowUpdate(Activity activity, UpdateInfo info, boolean autoPrompt) {
        MAIN.post(() -> {
            if (activity.isFinishing() || activity.isDestroyed()) return;
            SharedPreferences prefs = activity
                    .getApplicationContext()
                    .getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (autoPrompt && !MainActivity.isAppInForeground()) {
                // Bị đưa ra nền trước khi kịp hiện hộp thoại: kiểm tra lại ngay
                // lần quay lại ứng dụng kế tiếp thay vì chờ hết khoảng giãn cách.
                prefs.edit().putLong(KEY_LAST_CHECK, 0L).apply();
                return;
            }
            if (autoPrompt && info.versionCode <= prefs.getInt(KEY_PROMPTED_VERSION, 0)) {
                return;
            }
            synchronized (UpdateManager.class) {
                if (dialogShowing) return;
                dialogShowing = true;
            }
            if (autoPrompt) {
                prefs.edit().putInt(KEY_PROMPTED_VERSION, info.versionCode).apply();
            }
            showUpdateDialog(activity, info);
        });
    }

    private static UpdateInfo fetchManifest(String manifestUrl) throws Exception {
        URL url = new URL(manifestUrl);
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(15000);
        conn.setUseCaches(false);
        conn.setRequestProperty("Cache-Control", "no-cache");
        try {
            int code = conn.getResponseCode();
            if (code != 200) {
                throw new IOException("máy chủ trả lỗi " + code);
            }
            StringBuilder body = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                char[] buffer = new char[2048];
                int read;
                while ((read = reader.read(buffer)) > 0) {
                    body.append(buffer, 0, read);
                    if (body.length() > 32768) {
                        throw new IOException("manifest quá lớn");
                    }
                }
            }
            JSONObject json = new JSONObject(body.toString());
            UpdateInfo info = new UpdateInfo();
            info.versionCode = json.getInt("versionCode");
            info.versionName = json.optString("versionName", String.valueOf(info.versionCode));
            info.apkUrl = new URL(url, json.getString("apkUrl")).toString();
            info.sha256 = json.getString("sha256").toLowerCase(Locale.US);
            if (!info.sha256.matches("[0-9a-f]{64}")) {
                throw new IOException("thiếu mã kiểm tra APK");
            }
            if ("https".equalsIgnoreCase(url.getProtocol())
                    && !info.apkUrl.startsWith("https://")) {
                throw new IOException("đường dẫn APK không dùng HTTPS");
            }
            info.size = json.optLong("size", 0L);
            info.notes = json.optString("notes", "");
            return info;
        } finally {
            conn.disconnect();
        }
    }

    private static void showUpdateDialog(Activity activity, UpdateInfo info) {
        StringBuilder message = new StringBuilder()
                .append("Phiên bản ")
                .append(info.versionName)
                .append(" đã sẵn sàng.");
        if (info.notes != null && !info.notes.isEmpty()) {
            message.append("\n\n").append(info.notes);
        }
        if (info.size > 0) {
            message.append("\n\nDung lượng: ")
                    .append(String.format(Locale.US, "%.1f MB", info.size / 1048576.0));
        }
        new AlertDialog.Builder(activity)
                .setTitle("Có bản cập nhật")
                .setMessage(message.toString())
                .setPositiveButton("Cập nhật", (dialog, which) -> startInstallFlow(activity, info))
                .setNegativeButton("Để sau", null)
                .setOnDismissListener(dialog -> {
                    synchronized (UpdateManager.class) {
                        dialogShowing = false;
                    }
                })
                .show();
    }

    private static void startInstallFlow(Activity activity, UpdateInfo info) {
        if (!activity.getPackageManager().canRequestPackageInstalls()) {
            pendingInfo = info;
            Toast.makeText(
                            activity,
                            "Bật “Cho phép từ nguồn này” rồi quay lại ứng dụng để cài bản mới.",
                            Toast.LENGTH_LONG)
                    .show();
            try {
                Intent intent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName()));
                activity.startActivity(intent);
            } catch (ActivityNotFoundException e) {
                Toast.makeText(activity, "Không mở được cài đặt quyền cài đặt.", Toast.LENGTH_LONG)
                        .show();
            }
            return;
        }
        downloadAndInstall(activity, info);
    }

    /** Khi quay lại từ màn hình cấp quyền: tiếp tục tải bản đang chờ. */
    public static void onResume(Activity activity) {
        UpdateInfo info = pendingInfo;
        if (info != null && activity.getPackageManager().canRequestPackageInstalls()) {
            pendingInfo = null;
            downloadAndInstall(activity, info);
        }
    }

    private static void downloadAndInstall(Activity activity, UpdateInfo info) {
        if (downloading) return;
        downloading = true;
        Toast.makeText(activity, "Đang tải bản cập nhật…", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            try {
                File dir = new File(activity.getCacheDir(), "update");
                if (!dir.exists() && !dir.mkdirs()) {
                    throw new IOException("không tạo được thư mục cập nhật");
                }
                File apk = new File(dir, "admin-update.apk");
                if (apk.exists() && !apk.delete()) {
                    throw new IOException("không xoá được bản cũ");
                }
                HttpURLConnection conn = (HttpURLConnection) new URL(info.apkUrl).openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setInstanceFollowRedirects(true);
                try {
                    int code = conn.getResponseCode();
                    if (code != 200) {
                        throw new IOException("máy chủ trả lỗi " + code);
                    }
                    MessageDigest digest = MessageDigest.getInstance("SHA-256");
                    try (InputStream in = conn.getInputStream();
                            OutputStream out = new FileOutputStream(apk)) {
                        byte[] buffer = new byte[16384];
                        int read;
                        while ((read = in.read(buffer)) > 0) {
                            out.write(buffer, 0, read);
                            digest.update(buffer, 0, read);
                        }
                    }
                    if (!toHex(digest.digest()).equals(info.sha256)) {
                        //noinspection ResultOfMethodCallIgnored
                        apk.delete();
                        throw new IOException("tệp cập nhật không khớp mã kiểm tra");
                    }
                } finally {
                    conn.disconnect();
                }
                MAIN.post(() -> {
                    try {
                        Uri uri = LocalFileProvider.uriForFile(
                                activity, "update", "admin-update.apk");
                        Intent install = new Intent(Intent.ACTION_VIEW);
                        install.setDataAndType(uri, "application/vnd.android.package-archive");
                        install.setClipData(ClipData.newRawUri("NhuNgocHo Admin", uri));
                        install.addFlags(
                                Intent.FLAG_GRANT_READ_URI_PERMISSION
                                        | Intent.FLAG_ACTIVITY_NEW_TASK);
                        activity.startActivity(install);
                    } catch (Exception e) {
                        String reason = e.getMessage() == null ? "lỗi không rõ" : e.getMessage();
                        Toast.makeText(
                                        activity,
                                        "Không mở được trình cài đặt: " + reason,
                                        Toast.LENGTH_LONG)
                                .show();
                    }
                });
            } catch (Exception e) {
                String reason = e.getMessage() == null ? "lỗi không rõ" : e.getMessage();
                MAIN.post(
                        () -> Toast.makeText(
                                activity,
                                "Tải cập nhật thất bại: " + reason,
                                Toast.LENGTH_LONG)
                                .show());
            } finally {
                downloading = false;
            }
        }, "nhungocho-update-download").start();
    }

    private static String toHex(byte[] bytes) {
        StringBuilder out = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            out.append(String.format(Locale.US, "%02x", b));
        }
        return out.toString();
    }
}
