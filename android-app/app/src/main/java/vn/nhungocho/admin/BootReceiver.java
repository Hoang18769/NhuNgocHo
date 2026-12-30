package vn.nhungocho.admin;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Khởi động lại dịch vụ thông báo sau khi khởi động lại máy nếu công tắc đang bật. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            NotificationPollingService.syncFromPrefs(context.getApplicationContext());
        }
    }
}
