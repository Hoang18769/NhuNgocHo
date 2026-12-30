package vn.nhungocho.admin;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.List;

/**
 * Chia sẻ tệp tạm cho Aiyin (ảnh in) và trình cài đặt (APK OTA) mà không cần
 * AndroidX FileProvider: chỉ đọc 2 thư mục cache/print và cache/update.
 */
public class LocalFileProvider extends ContentProvider {
    private static final String AUTHORITY_SUFFIX = ".files";

    public static Uri uriForFile(Context context, String bucket, String name) {
        return new Uri.Builder()
                .scheme("content")
                .authority(context.getPackageName() + AUTHORITY_SUFFIX)
                .appendPath(bucket)
                .appendPath(name)
                .build();
    }

    private File resolveFile(Uri uri) throws FileNotFoundException {
        if (uri == null) {
            throw new FileNotFoundException("URI trống");
        }
        List<String> segments = uri.getPathSegments();
        if (segments == null || segments.size() != 2) {
            throw new FileNotFoundException("URI không hợp lệ");
        }
        String bucket = segments.get(0);
        String name = segments.get(1);
        if (!"print".equals(bucket) && !"update".equals(bucket)) {
            throw new FileNotFoundException("Thư mục không hợp lệ");
        }
        if (name.isEmpty() || name.contains("/") || name.contains("\\") || "..".equals(name)) {
            throw new FileNotFoundException("Tên tệp không hợp lệ");
        }
        Context context = getContext();
        if (context == null) {
            throw new FileNotFoundException("Không có ngữ cảnh");
        }
        File base = new File(context.getCacheDir(), bucket);
        try {
            File file = new File(base, name);
            String basePath = base.getCanonicalPath() + File.separator;
            if (!file.getCanonicalPath().startsWith(basePath)) {
                throw new FileNotFoundException("Đường dẫn không hợp lệ");
            }
            return file;
        } catch (IOException e) {
            throw new FileNotFoundException(e.getMessage());
        }
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public String getType(Uri uri) {
        if (uri == null) return null;
        List<String> segments = uri.getPathSegments();
        if (segments == null || segments.isEmpty()) return null;
        String bucket = segments.get(0);
        if ("print".equals(bucket)) return "image/png";
        if ("update".equals(bucket)) return "application/vnd.android.package-archive";
        return null;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = resolveFile(uri);
        if (!file.exists()) {
            throw new FileNotFoundException("Không tìm thấy tệp");
        }
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(
            Uri uri,
            String[] projection,
            String selection,
            String[] selectionArgs,
            String sortOrder) {
        try {
            File file = resolveFile(uri);
            if (projection == null) {
                projection = new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
            }
            String[] columns = new String[projection.length];
            Object[] values = new Object[projection.length];
            for (int i = 0; i < projection.length; i++) {
                String column = projection[i];
                columns[i] = column;
                if (OpenableColumns.DISPLAY_NAME.equals(column)) {
                    values[i] = file.getName();
                } else if (OpenableColumns.SIZE.equals(column)) {
                    values[i] = file.exists() ? file.length() : null;
                } else {
                    values[i] = null;
                }
            }
            MatrixCursor cursor = new MatrixCursor(columns, 1);
            cursor.addRow(values);
            return cursor;
        } catch (FileNotFoundException e) {
            return null;
        }
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException("Chỉ đọc");
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("Chỉ đọc");
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException("Chỉ đọc");
    }
}
