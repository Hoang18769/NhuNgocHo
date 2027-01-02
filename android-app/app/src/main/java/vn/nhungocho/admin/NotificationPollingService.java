package vn.nhungocho.admin;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Dịch vụ nền theo dõi đơn mới, tin nhắn khách, nhắc duyệt request và phản hồi
 * đề xuất để báo bằng thông báo Android ngay cả khi ứng dụng đóng (WebView
 * không có Web Push). Dùng REST Supabase với phiên admin do web đồng bộ sang;
 * không cần FCM hay khoá bí mật nào. Không ghi log token.
 */
public class NotificationPollingService extends Service {
    private static final String TAG = "NhoAdminNotify";
    private static final String PREFS = "nhungocho_admin";

    private static final String KEY_ENABLED = "notifications_enabled";
    private static final String KEY_URL = "session_url";
    private static final String KEY_API_KEY = "session_api_key";
    private static final String KEY_ACCESS = "session_access";
    private static final String KEY_REFRESH = "session_refresh";
    private static final String KEY_EXPIRES = "session_expires_at";
    private static final String KEY_SUB = "session_sub";
    private static final String KEY_EXPIRED = "session_expired";
    private static final String KEY_CURSOR_ORDERS = "cursor_orders";
    private static final String KEY_CURSOR_MESSAGES = "cursor_messages";
    private static final String KEY_CURSOR_EVENTS = "cursor_events";

    private static final String CHANNEL_ORDERS = "nho_orders";
    private static final String CHANNEL_MESSAGES = "nho_messages";
    /**
     * Kênh của thông báo thường trực foreground service. Android 14 (targetSdk 34)
     * không cho ẩn hẳn notification của foreground service: kênh IMPORTANCE_NONE
     * bị hệ thống nâng lên LOW (mục "Im lặng", hiện icon chuông gạch trên thanh
     * trạng thái). Dùng IMPORTANCE_DEFAULT nhưng tắt âm/rung, icon trong suốt,
     * tiêu đề/nội dung rỗng để không hiện icon trạng thái và không nằm trong mục
     * "Im lặng"; thông báo đơn mới/tin nhắn khách vẫn qua 2 kênh HIGH riêng.
     */
    private static final String CHANNEL_SERVICE = "nho_service";

    private static final int ONGOING_ID = 1001;
    private static final int SESSION_EXPIRED_ID = 1099;
    private static final long POLL_INTERVAL_MS = 10_000L;
    private static final int PAGE_LIMIT = 30;

    private ScheduledExecutorService executor;
    private volatile boolean sessionExpired = false;

    public static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static boolean isEnabled(Context context) {
        return prefs(context).getBoolean(KEY_ENABLED, false);
    }

    public static boolean hasNotificationPermission(Context context) {
        if (Build.VERSION.SDK_INT < 33) return true;
        return context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }

    public static boolean hasSession(Context context) {
        SharedPreferences p = prefs(context);
        if (p.getBoolean(KEY_EXPIRED, false)) return false;
        return !p.getString(KEY_URL, "").isEmpty()
                && !p.getString(KEY_API_KEY, "").isEmpty()
                && !p.getString(KEY_ACCESS, "").isEmpty();
    }

    public static void setEnabled(Context context, boolean enabled) {
        prefs(context).edit().putBoolean(KEY_ENABLED, enabled).commit();
        if (enabled) {
            syncFromPrefs(context);
        } else {
            stop(context);
            cancelVisibleNotifications(context);
        }
    }

    /** Bật dịch vụ nếu công tắc đang bật, đã có phiên đăng nhập và có quyền thông báo. */
    public static void syncFromPrefs(Context context) {
        if (!isEnabled(context) || !hasNotificationPermission(context) || !hasSession(context)) {
            return;
        }
        start(context);
    }

    public static void start(Context context) {
        if (!isEnabled(context) || !hasNotificationPermission(context) || !hasSession(context)) {
            return;
        }
        try {
            Intent intent = new Intent(context, NotificationPollingService.class);
            if (Build.VERSION.SDK_INT >= 26) {
                context.startForegroundService(intent);
            } else {
                context.startService(intent);
            }
        } catch (Exception e) {
            Log.w(TAG, "Không khởi động được dịch vụ thông báo: " + e.getClass().getSimpleName());
        }
    }

    public static void stop(Context context) {
        try {
            context.stopService(new Intent(context, NotificationPollingService.class));
        } catch (Exception ignored) {
            // Bỏ qua.
        }
    }

    public static void cancelVisibleNotifications(Context context) {
        try {
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.cancelAll();
        } catch (Exception ignored) {
            // Bỏ qua.
        }
    }

    public static void saveSession(
            Context context,
            String url,
            String apiKey,
            String accessToken,
            String refreshToken,
            long expiresAt) {
        if (url == null || url.trim().isEmpty()
                || apiKey == null || apiKey.trim().isEmpty()
                || accessToken == null || accessToken.trim().isEmpty()) {
            return;
        }
        String cleanUrl = url.trim().replaceAll("/+$", "");
        String cleanKey = apiKey.trim();
        String cleanAccess = accessToken.trim();
        String cleanRefresh = refreshToken == null ? "" : refreshToken.trim();
        String sub = jwtSubject(cleanAccess);

        SharedPreferences p = prefs(context);
        String existingSub = p.getString(KEY_SUB, "");
        String existingAccess = p.getString(KEY_ACCESS, "");
        long existingExpires = p.getLong(KEY_EXPIRES, 0);
        boolean sameUser = sub.isEmpty() || existingSub.isEmpty() || sub.equals(existingSub);

        SharedPreferences.Editor ed = p.edit();
        if (!sameUser) {
            ed.remove(KEY_CURSOR_ORDERS)
                    .remove(KEY_CURSOR_MESSAGES)
                    .remove(KEY_CURSOR_EVENTS);
            cancelVisibleNotifications(context);
        }
        ed.putString(KEY_URL, cleanUrl);
        ed.putString(KEY_API_KEY, cleanKey);
        ed.putString(KEY_SUB, sub);
        ed.putBoolean(KEY_EXPIRED, false);

        boolean keepNativeNewer =
                sameUser && !existingAccess.isEmpty() && existingExpires > expiresAt;
        if (!keepNativeNewer) {
            ed.putString(KEY_ACCESS, cleanAccess);
            if (!cleanRefresh.isEmpty()) {
                ed.putString(KEY_REFRESH, cleanRefresh);
            }
            ed.putLong(KEY_EXPIRES, expiresAt > 0 ? expiresAt : nowSeconds() + 3000);
        }
        ed.commit();
        syncFromPrefs(context);
    }

    /** Trả phiên đang lưu cho web để khôi phục token mới nhất sau khi native tự làm mới. */
    public static String getSessionJson(Context context) {
        try {
            SharedPreferences p = prefs(context);
            if (!hasSession(context)) {
                return "{\"ok\":false}";
            }
            JSONObject json = new JSONObject();
            json.put("ok", true);
            json.put("accessToken", p.getString(KEY_ACCESS, ""));
            json.put("refreshToken", p.getString(KEY_REFRESH, ""));
            json.put("expiresAt", p.getLong(KEY_EXPIRES, 0));
            return json.toString();
        } catch (Exception e) {
            return "{\"ok\":false}";
        }
    }

    public static void clearSession(Context context) {
        SharedPreferences p = prefs(context);
        p.edit()
                .remove(KEY_URL)
                .remove(KEY_API_KEY)
                .remove(KEY_ACCESS)
                .remove(KEY_REFRESH)
                .remove(KEY_EXPIRES)
                .remove(KEY_SUB)
                .remove(KEY_EXPIRED)
                .remove(KEY_CURSOR_ORDERS)
                .remove(KEY_CURSOR_MESSAGES)
                .remove(KEY_CURSOR_EVENTS)
                .commit();
        stop(context);
        cancelVisibleNotifications(context);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannels(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Phải gọi startForeground trước mọi kiểm tra/return vì dịch vụ được
        // khởi động bằng startForegroundService(): nếu thoát sớm mà chưa gọi,
        // Android sẽ ném ForegroundServiceDidNotStartInTimeException và văng app.
        try {
            Notification ongoing;
            try {
                ongoing = buildOngoingNotification(this);
            } catch (Exception e) {
                ongoing = new Notification.Builder(this, CHANNEL_SERVICE)
                        .setSmallIcon(R.drawable.ic_stat_silent)
                        .build();
            }
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(
                        ONGOING_ID,
                        ongoing,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(ONGOING_ID, ongoing);
            }
        } catch (Exception e) {
            Log.w(TAG, "Không hiển thị được thông báo thường trực: " + e.getClass().getSimpleName());
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!isEnabled(this) || !hasNotificationPermission(this) || !hasSession(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (executor == null) {
            executor = Executors.newSingleThreadScheduledExecutor();
            executor.scheduleWithFixedDelay(
                    this::pollSafe, 0, POLL_INTERVAL_MS, TimeUnit.MILLISECONDS);
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void pollSafe() {
        try {
            pollOnce();
        } catch (Exception e) {
            Log.w(TAG, "Lỗi vòng quét thông báo: " + e.getClass().getSimpleName());
        }
    }

    private void pollOnce() {
        if (!isEnabled(this) || !hasNotificationPermission(this) || !hasSession(this)) {
            stopSelf();
            return;
        }
        sessionExpired = false;

        Long ordersCursor = ensureBaseline(KEY_CURSOR_ORDERS, "orders");
        Long messagesCursor = ensureBaseline(KEY_CURSOR_MESSAGES, "messages");
        Long eventsCursor = ensureBaseline(KEY_CURSOR_EVENTS, "order_events");
        if (sessionExpired) {
            handleSessionExpired();
            return;
        }
        if (ordersCursor == null || messagesCursor == null || eventsCursor == null) {
            return;
        }

        pollOrders(ordersCursor);
        if (sessionExpired) {
            handleSessionExpired();
            return;
        }
        pollMessages(messagesCursor);
        if (sessionExpired) {
            handleSessionExpired();
            return;
        }
        pollEvents(eventsCursor);
        if (sessionExpired) {
            handleSessionExpired();
        }
    }

    private void handleSessionExpired() {
        prefs(this).edit().putBoolean(KEY_EXPIRED, true).commit();
        if (!MainActivity.isAppInForeground()) {
            postNotification(
                    this,
                    SESSION_EXPIRED_ID,
                    CHANNEL_ORDERS,
                    "Phiên đăng nhập hết hạn",
                    "Mở ứng dụng để đăng nhập lại và tiếp tục nhận thông báo.",
                    "/admin");
        }
        stopSelf();
    }

    /** Lần đầu của mỗi phiên: lấy id lớn nhất hiện có làm mốc, không báo lại dữ liệu cũ. */
    private Long ensureBaseline(String cursorKey, String table) {
        SharedPreferences p = prefs(this);
        long cursor = p.getLong(cursorKey, -1L);
        if (cursor >= 0) return cursor;
        JSONArray rows = fetchArray(table + "?select=id&order=id.desc&limit=1");
        if (rows == null) return null;
        long latest = rows.length() > 0 ? rows.optJSONObject(0).optLong("id", 0) : 0;
        p.edit().putLong(cursorKey, latest).apply();
        return latest;
    }

    private void pollOrders(long cursor) {
        JSONArray rows = fetchArray(
                "orders?select=id,code,status&id=gt." + cursor
                        + "&order=id.asc&limit=" + PAGE_LIMIT);
        if (rows == null) return;
        long max = cursor;
        boolean foreground = MainActivity.isAppInForeground();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null) continue;
            long id = row.optLong("id", 0);
            if (id > max) max = id;
            String status = row.optString("status", "");
            if (!"new".equals(status) && !"request".equals(status)) continue;
            if (foreground) continue;
            String code = row.optString("code", "");
            if (code.isEmpty()) code = String.valueOf(id);
            postNotification(
                    this,
                    notificationId(100000, id),
                    CHANNEL_ORDERS,
                    "Đơn mới",
                    "Đơn #" + code + " vừa được đặt.",
                    "/admin");
        }
        if (max != cursor) {
            prefs(this).edit().putLong(KEY_CURSOR_ORDERS, max).apply();
        }
    }

    private void pollMessages(long cursor) {
        JSONArray rows = fetchArray(
                "messages?select=id,conversation_id,sender,body&sender=eq.customer&id=gt."
                        + cursor + "&order=id.asc&limit=" + PAGE_LIMIT);
        if (rows == null) return;
        long max = cursor;
        boolean foreground = MainActivity.isAppInForeground();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null) continue;
            long id = row.optLong("id", 0);
            if (id > max) max = id;
            if (!"customer".equals(row.optString("sender", ""))) continue;
            if (foreground) continue;
            long convId = row.optLong("conversation_id", 0);
            String body = row.optString("body", "");
            body = body == null ? "" : body.replaceAll("\\s+", " ").trim();
            if (body.isEmpty()) body = "Khách vừa gửi tin nhắn.";
            if (body.length() > 140) body = body.substring(0, 140) + "…";
            postNotification(
                    this,
                    notificationId(300000, id),
                    CHANNEL_MESSAGES,
                    "Tin nhắn mới",
                    body,
                    "/admin/chat?c=" + convId);
        }
        if (max != cursor) {
            prefs(this).edit().putLong(KEY_CURSOR_MESSAGES, max).apply();
        }
    }

    private void pollEvents(long cursor) {
        JSONArray rows = fetchArray(
                "order_events?select=id,order_id,event,data&event=in."
                        + "(proposal_accepted,proposal_rejected,reminder_sent)"
                        + "&id=gt." + cursor + "&order=id.asc&limit=" + PAGE_LIMIT);
        if (rows == null) return;
        long max = cursor;
        boolean foreground = MainActivity.isAppInForeground();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row == null) continue;
            long id = row.optLong("id", 0);
            if (id > max) max = id;
            if (foreground) continue;
            String event = row.optString("event", "");
            long orderId = row.optLong("order_id", 0);
            String title;
            String body;
            String path;
            if ("proposal_accepted".equals(event)) {
                title = "Khách đồng ý đề xuất";
                body = "Đơn #" + orderId + " đã đồng ý đề xuất.";
                path = "/admin/orders/" + orderId;
            } else if ("proposal_rejected".equals(event)) {
                title = "Khách từ chối đề xuất";
                body = "Đơn #" + orderId + " đã từ chối đề xuất và bị huỷ.";
                path = "/admin/orders/" + orderId;
            } else if ("reminder_sent".equals(event)) {
                title = "Nhắc đơn chưa duyệt";
                body = "Đơn #" + orderId + " vẫn chưa được duyệt.";
                path = "/admin/orders/" + orderId;
            } else {
                continue;
            }
            postNotification(
                    this,
                    notificationId(500000, id),
                    CHANNEL_ORDERS,
                    title,
                    body,
                    path);
        }
        if (max != cursor) {
            prefs(this).edit().putLong(KEY_CURSOR_EVENTS, max).apply();
        }
    }

    private JSONArray fetchArray(String restPath) {
        Session s = loadSession();
        if (s == null) {
            sessionExpired = true;
            return null;
        }
        if (!ensureFresh(s)) {
            if (sessionExpired) return null;
            s = loadSession();
            if (s == null) return null;
        }
        HttpResult result = httpGet(s.url + "/rest/v1/" + restPath, s);
        if (result.code == 401) {
            int refreshed = refreshSession();
            if (refreshed == 1) {
                Session fresh = loadSession();
                if (fresh == null) {
                    sessionExpired = true;
                    return null;
                }
                result = httpGet(fresh.url + "/rest/v1/" + restPath, fresh);
            } else if (refreshed == -1) {
                sessionExpired = true;
                return null;
            } else {
                return null;
            }
        }
        if (result.code < 200 || result.code >= 300) return null;
        try {
            return new JSONArray(result.body);
        } catch (Exception e) {
            return null;
        }
    }

    private boolean ensureFresh(Session s) {
        long now = nowSeconds();
        if (s.expiresAt > now + 90) return true;
        if (MainActivity.isAppInForeground() && s.expiresAt > now) return true;
        int refreshed = refreshSession();
        if (refreshed == 1) return true;
        if (refreshed == -1) {
            sessionExpired = true;
        }
        return false;
    }

    /** 1 = làm mới xong, 0 = lỗi mạng tạm thời, -1 = phiên hết hạn/không hợp lệ. */
    private synchronized int refreshSession() {
        // Khi app đang mở, web (Supabase JS) là bên làm mới token rồi đồng bộ
        // sang SharedPreferences. Native không refresh song song để tránh hai
        // bên cùng dùng một refresh token xoay vòng (bên thua bị đăng xuất).
        if (MainActivity.isAppInForeground()) return 0;
        Session s = loadSession();
        if (s == null || s.refresh.isEmpty()) return -1;
        try {
            URL url = new URL(s.url + "/auth/v1/token?grant_type=refresh_token");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(12000);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("apikey", s.apiKey);
            conn.setRequestProperty("Authorization", "Bearer " + s.apiKey);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Accept", "application/json");
            JSONObject payload = new JSONObject();
            payload.put("refresh_token", s.refresh);
            byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }
            int code = conn.getResponseCode();
            String body = readStream(code >= 400 ? conn.getErrorStream() : conn.getInputStream());
            conn.disconnect();
            if (code == 200) {
                JSONObject json = new JSONObject(body);
                String access = json.optString("access_token", "");
                String refresh = json.optString("refresh_token", "");
                long expiresAt = json.optLong("expires_at", 0);
                if (expiresAt <= 0) {
                    long expiresIn = json.optLong("expires_in", 3600);
                    expiresAt = nowSeconds() + expiresIn;
                }
                if (access.isEmpty()) return -1;
                SharedPreferences.Editor ed = prefs(this).edit();
                ed.putString(KEY_ACCESS, access);
                if (!refresh.isEmpty()) ed.putString(KEY_REFRESH, refresh);
                ed.putLong(KEY_EXPIRES, expiresAt);
                ed.putBoolean(KEY_EXPIRED, false);
                ed.commit();
                return 1;
            }
            if (code == 400 || code == 401 || code == 403) {
                return -1;
            }
            return 0;
        } catch (Exception e) {
            return 0;
        }
    }

    private Session loadSession() {
        SharedPreferences p = prefs(this);
        if (p.getBoolean(KEY_EXPIRED, false)) return null;
        Session s = new Session();
        s.url = p.getString(KEY_URL, "");
        s.apiKey = p.getString(KEY_API_KEY, "");
        s.access = p.getString(KEY_ACCESS, "");
        s.refresh = p.getString(KEY_REFRESH, "");
        s.expiresAt = p.getLong(KEY_EXPIRES, 0);
        if (s.url.isEmpty() || s.apiKey.isEmpty() || s.access.isEmpty()) return null;
        return s;
    }

    private HttpResult httpGet(String urlString, Session s) {
        try {
            HttpURLConnection conn = (HttpURLConnection) new URL(urlString).openConnection();
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(12000);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("apikey", s.apiKey);
            conn.setRequestProperty("Authorization", "Bearer " + s.access);
            conn.setRequestProperty("Accept", "application/json");
            int code = conn.getResponseCode();
            String body = readStream(code >= 400 ? conn.getErrorStream() : conn.getInputStream());
            conn.disconnect();
            return new HttpResult(code, body);
        } catch (Exception e) {
            return new HttpResult(0, "");
        }
    }

    private static String readStream(InputStream in) {
        if (in == null) return "";
        StringBuilder sb = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(in, StandardCharsets.UTF_8))) {
            char[] buffer = new char[4096];
            int read;
            int total = 0;
            while ((read = reader.read(buffer)) != -1) {
                sb.append(buffer, 0, read);
                total += read;
                if (total > 2_000_000) break;
            }
        } catch (IOException ignored) {
            // Trả phần đã đọc.
        }
        return sb.toString();
    }

    private static long nowSeconds() {
        return System.currentTimeMillis() / 1000L;
    }

    private static String jwtSubject(String token) {
        try {
            String[] parts = token.split("\\.");
            if (parts.length < 2) return "";
            byte[] data = Base64.decode(
                    parts[1], Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
            JSONObject json = new JSONObject(new String(data, StandardCharsets.UTF_8));
            return json.optString("sub", "");
        } catch (Exception e) {
            return "";
        }
    }

    private static int notificationId(int offset, long sourceId) {
        int value = (int) (Math.abs(sourceId) % 10000L);
        return offset + value;
    }

    public static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;

            AudioAttributes audio = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                    .build();

            if (manager.getNotificationChannel(CHANNEL_ORDERS) == null) {
                NotificationChannel orders = new NotificationChannel(
                        CHANNEL_ORDERS,
                        "Đơn mới & nhắc duyệt",
                        NotificationManager.IMPORTANCE_HIGH);
                orders.setDescription("Đơn mới, nhắc duyệt request, phản hồi đề xuất của khách.");
                orders.enableVibration(true);
                orders.setVibrationPattern(new long[] {0, 350, 150, 350});
                orders.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                orders.setSound(Settings.System.DEFAULT_NOTIFICATION_URI, audio);
                manager.createNotificationChannel(orders);
            }

            if (manager.getNotificationChannel(CHANNEL_MESSAGES) == null) {
                NotificationChannel messages = new NotificationChannel(
                        CHANNEL_MESSAGES,
                        "Tin nhắn khách",
                        NotificationManager.IMPORTANCE_HIGH);
                messages.setDescription("Tin nhắn khách gửi cho quán.");
                messages.enableVibration(true);
                messages.setVibrationPattern(new long[] {0, 250, 120, 250});
                messages.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                messages.setSound(Settings.System.DEFAULT_NOTIFICATION_URI, audio);
                manager.createNotificationChannel(messages);
            }

            // Chỉ tạo kênh foreground service khi chưa có để không ghi đè lựa chọn
            // (tắt/ẩn) người dùng đã đặt trong Cài đặt thông báo của Android. Không
            // xoá/tạo lại kênh mỗi lần mở app hay sau cập nhật APK.
            if (manager.getNotificationChannel(CHANNEL_SERVICE) == null) {
                NotificationChannel service = new NotificationChannel(
                        CHANNEL_SERVICE,
                        "Theo dõi đơn mới",
                        NotificationManager.IMPORTANCE_DEFAULT);
                service.setDescription("Dịch vụ nền theo dõi đơn mới và tin nhắn khách.");
                service.setShowBadge(false);
                service.setSound(null, null);
                service.enableVibration(false);
                service.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
                manager.createNotificationChannel(service);
            }
            if (manager.getNotificationChannel("nho_service_none") != null) {
                manager.deleteNotificationChannel("nho_service_none");
            }
        } catch (Exception ignored) {
            // Không để lỗi kênh thông báo làm văng ứng dụng.
        }
    }

    private static Notification buildOngoingNotification(Context context) {
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
                context,
                ONGOING_ID,
                open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(context, CHANNEL_SERVICE)
                .setSmallIcon(R.drawable.ic_stat_silent)
                .setContentTitle("")
                .setContentText("")
                .setContentIntent(pi)
                .setOngoing(false)
                .setSound(null)
                .setVibrate(null)
                .setDefaults(0)
                .setShowWhen(false)
                .setOnlyAlertOnce(true)
                .setCategory(Notification.CATEGORY_SERVICE)
                .setVisibility(Notification.VISIBILITY_SECRET)
                .build();
    }

    private static void postNotification(
            Context context,
            int id,
            String channel,
            String title,
            String body,
            String openPath) {
        try {
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;

            Intent open = new Intent(context, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            if (openPath != null && openPath.startsWith("/")) {
                open.putExtra("open_path", openPath);
            }
            PendingIntent pi = PendingIntent.getActivity(
                    context,
                    id,
                    open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

            Notification.Builder builder = new Notification.Builder(context, channel)
                    .setSmallIcon(R.drawable.ic_stat_notify)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new Notification.BigTextStyle().bigText(body))
                    .setAutoCancel(true)
                    .setContentIntent(pi)
                    .setWhen(System.currentTimeMillis())
                    .setShowWhen(true)
                    .setVisibility(Notification.VISIBILITY_PUBLIC)
                    .setCategory(CHANNEL_MESSAGES.equals(channel)
                            ? Notification.CATEGORY_MESSAGE
                            : Notification.CATEGORY_EVENT);
            manager.notify(id, builder.build());
        } catch (Exception e) {
            Log.w(TAG, "Không hiện được thông báo: " + e.getClass().getSimpleName());
        }
    }

    private static final class Session {
        String url;
        String apiKey;
        String access;
        String refresh;
        long expiresAt;
    }

    private static final class HttpResult {
        final int code;
        final String body;

        HttpResult(int code, String body) {
            this.code = code;
            this.body = body == null ? "" : body;
        }
    }
}
