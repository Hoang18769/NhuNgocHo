package vn.nhungocho.admin;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

import java.net.URL;

/**
 * Vỏ Android của trang quản trị (H-08 hướng A, D-68): WebView tải web admin,
 * cầu nối JS {@link AdminBridge} để in thẳng Aiyin, lưu tệp và kiểm tra cập nhật APK.
 */
public class MainActivity extends Activity {
    public static final int REQ_NOTIFICATIONS = 1002;
    private static final int FILE_CHOOSER_REQUEST = 1001;
    private static volatile boolean appInForeground = false;

    public static boolean isAppInForeground() {
        return appInForeground;
    }

    private WebView webView;
    private ProgressBar progressBar;
    private ValueCallback<Uri[]> filePathCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        FrameLayout root = new FrameLayout(this);
        webView = new WebView(this);
        root.addView(
                webView,
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setIndeterminate(true);
        root.addView(
                progressBar,
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        Math.max(2, dp(3))));
        setContentView(root);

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

        NotificationPollingService.createChannels(this);
        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(resolveOpenUrl(getIntent()));
        }

        UpdateManager.checkForUpdate(this, false);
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
            webView.loadUrl(resolvePathUrl(path));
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
        if (webView != null) {
            webView.saveState(outState);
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
        NotificationPollingService.syncFromPrefs(this);
    }

    @Override
    protected void onPause() {
        appInForeground = false;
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
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
