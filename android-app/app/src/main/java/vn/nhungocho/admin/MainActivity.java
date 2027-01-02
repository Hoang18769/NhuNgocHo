package vn.nhungocho.admin;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import java.net.URL;

/**
 * Vỏ Android của trang quản trị (H-08 hướng A, D-68): WebView tải web admin,
 * cầu nối JS {@link AdminBridge} để in thẳng Aiyin, lưu tệp và kiểm tra cập nhật APK.
 */
public class MainActivity extends Activity {
    public static final int REQ_NOTIFICATIONS = 1002;
    private static final int FILE_CHOOSER_REQUEST = 1001;
    private static final String STATE_LAST_URL = "last_url";
    private static volatile boolean appInForeground = false;

    public static boolean isAppInForeground() {
        return appInForeground;
    }

    private WebView webView;
    private ProgressBar progressBar;
    private ValueCallback<Uri[]> filePathCallback;
    private String currentUrl;
    private final Handler updateHandler = new Handler(Looper.getMainLooper());
    private final Runnable updateCheckRunnable = new Runnable() {
        @Override
        public void run() {
            UpdateManager.checkForUpdate(MainActivity.this, false);
            updateHandler.postDelayed(this, UpdateManager.AUTO_CHECK_INTERVAL_MS);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        try {
            setupWebView(savedInstanceState);
        } catch (RuntimeException e) {
            webView = null;
            progressBar = null;
            showWebViewError();
        }
        try {
            NotificationPollingService.createChannels(this);
        } catch (Exception ignored) {
            // Lỗi kênh thông báo không được làm ứng dụng văng khi mở.
        }
    }

    private void setupWebView(Bundle savedInstanceState) {
        FrameLayout root = new FrameLayout(this);
        WebView view = new WebView(this);
        root.addView(
                view,
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));

        ProgressBar progress =
                new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setIndeterminate(true);
        root.addView(
                progress,
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        Math.max(2, dp(3))));
        setContentView(root);
        webView = view;
        progressBar = progress;

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUserAgentString(
                settings.getUserAgentString() + " NhuNgocHoAdmin/" + BuildConfig.VERSION_NAME);

        webView.addJavascriptInterface(new AdminBridge(this), "NhuNgocHoAdmin");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() == null ? "" : uri.getScheme();
                if (("http".equals(scheme) || "https".equals(scheme)) && isAppHost(uri)) {
                    return false;
                }
                openExternal(uri);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                progressBar.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progressBar.setVisibility(View.GONE);
                currentUrl = url;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST);
                } catch (ActivityNotFoundException e) {
                    filePathCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
                return true;
            }
        });

        // Không dùng webView.restoreState(): trạng thái WebView lưu từ bản APK
        // cũ/tiến trình cũ có thể gây crash khi mở lại sau cập nhật. Chỉ khôi
        // phục URL gần nhất (cùng domain) rồi tải lại trang sạch.
        String openPath = getIntent() == null ? null : getIntent().getStringExtra("open_path");
        String savedUrl = savedInstanceState == null
                ? null
                : savedInstanceState.getString(STATE_LAST_URL);
        String initialUrl;
        if (openPath != null && openPath.startsWith("/")) {
            initialUrl = resolvePathUrl(openPath);
        } else if (isAppUrl(savedUrl)) {
            initialUrl = savedUrl;
        } else {
            initialUrl = BuildConfig.BASE_URL;
        }
        currentUrl = initialUrl;
        webView.loadUrl(initialUrl);
    }

    private void showWebViewError() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        int pad = dp(24);
        box.setPadding(pad, pad, pad, pad);
        TextView message = new TextView(this);
        message.setText("Không mở được trình duyệt nội bộ. Bấm Thử lại để mở lại ứng dụng.");
        box.addView(message);
        Button retry = new Button(this);
        retry.setText("Thử lại");
        retry.setOnClickListener(v -> recreate());
        box.addView(retry);
        setContentView(box);
    }

    private boolean isAppUrl(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme();
        return ("http".equals(scheme) || "https".equals(scheme)) && isAppHost(uri);
    }

    private String resolveOpenUrl(Intent intent) {
        return resolvePathUrl(intent == null ? null : intent.getStringExtra("open_path"));
    }

    private String resolvePathUrl(String path) {
        if (path == null || !path.startsWith("/")) return BuildConfig.BASE_URL;
        try {
            URL base = new URL(BuildConfig.BASE_URL);
            URL target = new URL(base.getProtocol(), base.getHost(), base.getPort(), path);
            return target.toString();
        } catch (Exception e) {
            return BuildConfig.BASE_URL;
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent == null) return;
        String path = intent.getStringExtra("open_path");
        if (path != null && path.startsWith("/") && webView != null) {
            intent.removeExtra("open_path");
            String url = resolvePathUrl(path);
            currentUrl = url;
            webView.loadUrl(url);
        }
    }

    private boolean isAppHost(Uri uri) {
        Uri base = Uri.parse(BuildConfig.BASE_URL);
        String host = uri.getHost();
        String baseHost = base.getHost();
        if (host == null || baseHost == null) return false;
        return host.equalsIgnoreCase(baseHost) && uri.getPort() == base.getPort();
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (ActivityNotFoundException ignored) {
            // Không có ứng dụng xử lý liên kết này.
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (currentUrl != null) {
            outState.putString(STATE_LAST_URL, currentUrl);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        appInForeground = true;
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript(
                    "window.dispatchEvent(new Event('nhungocho-native-resume'))", null);
        }
        UpdateManager.onResume(this);
        UpdateManager.checkForUpdate(this, false);
        updateHandler.removeCallbacks(updateCheckRunnable);
        updateHandler.postDelayed(updateCheckRunnable, UpdateManager.AUTO_CHECK_INTERVAL_MS);
        NotificationPollingService.syncFromPrefs(this);
    }

    @Override
    protected void onPause() {
        appInForeground = false;
        updateHandler.removeCallbacks(updateCheckRunnable);
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    public void onRequestPermissionsResult(
            int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == REQ_NOTIFICATIONS) {
            boolean granted = grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted) {
                NotificationPollingService.syncFromPrefs(this);
            } else {
                NotificationPollingService.setEnabled(this, false);
            }
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('nhungocho-native-resume'))", null);
            }
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST) {
            if (filePathCallback != null) {
                Uri[] result = null;
                if (resultCode == RESULT_OK && data != null) {
                    if (data.getData() != null) {
                        result = new Uri[] { data.getData() };
                    } else if (data.getClipData() != null) {
                        int count = data.getClipData().getItemCount();
                        result = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            result[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    }
                }
                filePathCallback.onReceiveValue(result);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onDestroy() {
        appInForeground = false;
        updateHandler.removeCallbacks(updateCheckRunnable);
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
