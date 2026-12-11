package com.jeeplanner.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * In-app update support:
 *  - downloads a release APK with progress events,
 *  - keeps a copy in a folder the user picks (or the phone's Downloads folder
 *    by default) so the file is not buried in a hidden cache,
 *  - hands the APK to the Android package installer.
 */
@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private static final String MIME_APK = "application/vnd.android.package-archive";
    private static final String PREFS = "jeeplanner_updates";
    private static final String KEY_TREE = "apk_tree_uri";
    private static final String KEY_LABEL = "apk_tree_label";
    private static final String DEFAULT_SUBFOLDER = "JEE Planner";

    private volatile boolean cancelled = false;

    // ---------------------------------------------------------------- storage

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private File cacheDir() {
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private boolean hasTreePermission(Uri tree) {
        try {
            for (android.content.UriPermission p : getContext().getContentResolver().getPersistedUriPermissions()) {
                if (p.getUri().equals(tree) && p.isWritePermission()) return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private JSObject storageInfo() {
        JSObject ret = new JSObject();
        String tree = prefs().getString(KEY_TREE, null);
        String label = prefs().getString(KEY_LABEL, null);
        if (tree != null && hasTreePermission(Uri.parse(tree))) {
            ret.put("mode", "folder");
            ret.put("label", label == null ? "Chosen folder" : label);
            ret.put("uri", tree);
            ret.put("canChange", true);
        } else {
            ret.put("mode", "default");
            ret.put("label", "Downloads");
            ret.put("uri", "");
            ret.put("canChange", true);
        }
        ret.put("defaultLabel", "Downloads");
        return ret;
    }

    @PluginMethod
    public void getStorage(PluginCall call) {
        call.resolve(storageInfo());
    }

    /** Opens the system folder picker so the user can choose where APKs are kept. */
    @PluginMethod
    public void chooseStorage(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
            | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        try {
            startActivityForResult(call, intent, "storagePickerResult");
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Could not open the folder picker" : e.getMessage());
        }
    }

    @ActivityCallback
    private void storagePickerResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("cancelled");
            return;
        }
        Uri tree = result.getData().getData();
        try {
            getContext().getContentResolver().takePersistableUriPermission(
                tree,
                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            );
        } catch (Exception e) {
            call.reject("Android did not keep access to that folder. Try another one.");
            return;
        }
        String label = folderLabel(tree);
        prefs().edit().putString(KEY_TREE, tree.toString()).putString(KEY_LABEL, label).apply();
        call.resolve(storageInfo());
    }

    /** Back to the phone's Downloads folder. */
    @PluginMethod
    public void useDefaultStorage(PluginCall call) {
        prefs().edit().remove(KEY_TREE).remove(KEY_LABEL).apply();
        call.resolve(storageInfo());
    }

    private String folderLabel(Uri tree) {
        try {
            String docId = DocumentsContract.getTreeDocumentId(tree);
            Uri doc = DocumentsContract.buildDocumentUriUsingTree(tree, docId);
            Cursor c = getContext().getContentResolver().query(
                doc,
                new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME},
                null, null, null
            );
            if (c != null) {
                try {
                    if (c.moveToFirst() && c.getString(0) != null) return c.getString(0);
                } finally {
                    c.close();
                }
            }
            if (docId != null && docId.contains(":")) {
                String tail = docId.substring(docId.lastIndexOf(':') + 1);
                if (!tail.isEmpty()) return tail;
            }
        } catch (Exception ignored) {
        }
        return "Chosen folder";
    }

    // ------------------------------------------------------------------- info

    @PluginMethod
    public void getInfo(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            ret.put("versionName", info.versionName == null ? "" : info.versionName);
            ret.put("versionCode", Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode);
        } catch (Exception e) {
            ret.put("versionName", "");
            ret.put("versionCode", 0);
        }
        ret.put("packageName", getContext().getPackageName());
        ret.put("canInstall", canInstallPackages());
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        ret.put("storage", storageInfo());
        call.resolve(ret);
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("canInstall", canInstallPackages());
        call.resolve(ret);
    }

    // --------------------------------------------------------------- download

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        String fileName = call.getString("fileName", "update.apk");
        if (url == null || url.isEmpty()) {
            call.reject("Missing download url");
            return;
        }
        if (!fileName.toLowerCase().endsWith(".apk")) fileName = fileName + ".apk";
        final String finalName = fileName;
        final long expectedSize = call.getLong("size", 0L);
        final String expectedSha = call.getString("sha256", null);
        final java.util.List<String> sources = new java.util.ArrayList<>();
        sources.add(url);
        com.getcapacitor.JSArray mirrors = call.getArray("mirrors");
        if (mirrors != null) {
            try {
                for (int i = 0; i < mirrors.length(); i++) {
                    String m = mirrors.getString(i);
                    if (m != null && !m.isEmpty() && !sources.contains(m)) sources.add(m);
                }
            } catch (Exception ignored) {
            }
        }
        final File target = new File(cacheDir(), finalName);
        final File part = new File(cacheDir(), finalName + ".part");
        //noinspection ResultOfMethodCallIgnored
        target.delete();
        cancelled = false;
        final PluginCall pending = call;

        new Thread(new Runnable() {
            @Override
            public void run() {
                String lastError = "Download failed";
                for (int attempt = 0; attempt < 3; attempt++) {
                    if (cancelled) {
                        fail(pending, "Download cancelled");
                        return;
                    }
                    String source = sources.get(Math.min(attempt, sources.size() - 1));
                    try {
                        boolean ok = fetchToPart(source, part, attempt > 0);
                        if (!ok) {
                            lastError = "Download failed";
                            sleep(800L * (attempt + 1));
                            continue;
                        }
                        long size = part.length();
                        if (expectedSize > 0 && size != expectedSize) {
                            lastError = "Downloaded file is incomplete (" + size + " of " + expectedSize + " bytes)";
                            //noinspection ResultOfMethodCallIgnored
                            part.delete();
                            sleep(600L * (attempt + 1));
                            continue;
                        }
                        if (expectedSha != null && !expectedSha.isEmpty()) {
                            String actual = sha256(part);
                            if (actual == null || !actual.equalsIgnoreCase(expectedSha)) {
                                //noinspection ResultOfMethodCallIgnored
                                part.delete();
                                fail(pending, "The downloaded file did not match the release checksum");
                                return;
                            }
                        }
                        if (!part.renameTo(target)) {
                            lastError = "Could not finish the download";
                            continue;
                        }
                        JSObject ret = new JSObject();
                        ret.put("fileName", finalName);
                        ret.put("bytes", size);
                        ret.put("path", target.getAbsolutePath());
                        ret.put("source", source);
                        try {
                            JSObject saved = saveCopy(target, finalName);
                            ret.put("savedName", saved.getString("savedName", finalName));
                            ret.put("savedLabel", saved.getString("savedLabel", "Downloads"));
                            ret.put("savedPath", saved.getString("savedPath", ""));
                            ret.put("savedMode", saved.getString("savedMode", "default"));
                            ret.put("saved", true);
                        } catch (Exception saveError) {
                            ret.put("saved", false);
                            ret.put("saveError", saveError.getMessage() == null
                                ? "Copy to your folder failed" : saveError.getMessage());
                        }
                        succeed(pending, ret);
                        return;
                    } catch (Exception e) {
                        lastError = e.getMessage() == null ? "Download failed" : e.getMessage();
                        sleep(800L * (attempt + 1));
                    }
                }
                fail(pending, lastError);
            }
        }, "apk-updater-download").start();
    }

    /**
     * Streams one source into the .part file, resuming from whatever is already
     * there when the server supports Range requests. Returns false when the
     * source answered but sent nothing usable.
     */
    private boolean fetchToPart(String url, File part, boolean retrying) throws Exception {
        long have = part.exists() ? part.length() : 0L;
        HttpURLConnection conn = null;
        InputStream in = null;
        FileOutputStream out = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "JEEPlanner-Android");
            conn.setRequestProperty("Accept-Encoding", "identity");
            if (have > 0) conn.setRequestProperty("Range", "bytes=" + have + "-");
            conn.connect();
            int code = conn.getResponseCode();
            if (code == 416) {
                // nothing left to fetch: the part file is already the whole thing
                return part.exists() && part.length() > 0;
            }
            if (code != 200 && code != 206) {
                throw new Exception("Download failed (HTTP " + code + ")");
            }
            long total;
            if (code == 206) {
                String range = conn.getHeaderField("Content-Range");
                long full = parseTotalFromRange(range);
                total = full > 0 ? full : conn.getContentLengthLong() + have;
                if (total <= 0) total = -1;
            } else {
                // server ignored the range request: start over
                have = 0L;
                //noinspection ResultOfMethodCallIgnored
                part.delete();
                total = conn.getContentLengthLong();
            }
            in = conn.getInputStream();
            out = new FileOutputStream(part, have > 0);
            byte[] buf = new byte[64 * 1024];
            long done = have;
            long lastEmit = 0L;
            int read;
            while ((read = in.read(buf)) > 0) {
                if (cancelled) {
                    closeQuietly(in);
                    closeQuietly(out);
                    return false;
                }
                out.write(buf, 0, read);
                done += read;
                long now = System.currentTimeMillis();
                if (now - lastEmit > 120 || (total > 0 && done >= total)) {
                    lastEmit = now;
                    JSObject p = new JSObject();
                    p.put("received", done);
                    p.put("total", total);
                    p.put("percent", total > 0 ? (int) Math.min(100L, Math.round(done * 100.0 / total)) : -1);
                    p.put("resumed", have > 0);
                    notifyListeners("progress", p);
                }
            }
            out.flush();
            closeQuietly(out);
            closeQuietly(in);
            return part.exists() && part.length() > 0;
        } finally {
            closeQuietly(in);
            closeQuietly(out);
            if (conn != null) conn.disconnect();
        }
    }

    private long parseTotalFromRange(String header) {
        if (header == null) return -1;
        int slash = header.lastIndexOf('/');
        if (slash < 0) return -1;
        try {
            return Long.parseLong(header.substring(slash + 1).trim());
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    private String sha256(File file) {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            InputStream in = new FileInputStream(file);
            try {
                byte[] buf = new byte[64 * 1024];
                int read;
                while ((read = in.read(buf)) > 0) md.update(buf, 0, read);
            } finally {
                closeQuietly(in);
            }
            StringBuilder sb = new StringBuilder();
            for (byte b : md.digest()) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return null;
        }
    }

    private void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ignored) {
        }
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelled = true;
        call.resolve();
    }

    /** Copies the downloaded APK into the chosen folder (or Downloads by default). */
    private JSObject saveCopy(File src, String name) throws Exception {
        JSObject ret = new JSObject();
        String tree = prefs().getString(KEY_TREE, null);
        if (tree != null) {
            Uri treeUri = Uri.parse(tree);
            if (hasTreePermission(treeUri)) {
                try {
                    ret = saveToTree(src, name, treeUri);
                    ret.put("savedMode", "folder");
                    return ret;
                } catch (Exception ignored) {
                    // fall through to Downloads so the file is never lost
                }
            }
        }
        ret = saveToDownloads(src, name);
        ret.put("savedMode", "default");
        return ret;
    }

    private JSObject saveToTree(File src, String name, Uri tree) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        String parentId = DocumentsContract.getTreeDocumentId(tree);
        Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, parentId);
        // replace an older copy with the same name
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId);
        Cursor c = resolver.query(children,
            new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME},
            null, null, null);
        if (c != null) {
            try {
                while (c.moveToNext()) {
                    if (name.equalsIgnoreCase(c.getString(1))) {
                        DocumentsContract.deleteDocument(resolver,
                            DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0)));
                    }
                }
            } finally {
                c.close();
            }
        }
        Uri doc = DocumentsContract.createDocument(resolver, parent, MIME_APK, name);
        if (doc == null) throw new Exception("Could not create the file in that folder");
        OutputStream os = resolver.openOutputStream(doc);
        if (os == null) throw new Exception("Could not write to that folder");
        copyFile(src, os);
        JSObject ret = new JSObject();
        ret.put("savedName", name);
        ret.put("savedLabel", folderLabel(tree));
        ret.put("savedPath", doc.toString());
        return ret;
    }

    private JSObject saveToDownloads(File src, String name) throws Exception {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = getContext().getContentResolver();
            String relative = Environment.DIRECTORY_DOWNLOADS + "/" + DEFAULT_SUBFOLDER + "/";
            Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            // replace an older copy with the same name
            Cursor c = resolver.query(collection,
                new String[]{MediaStore.MediaColumns._ID},
                MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + MediaStore.MediaColumns.RELATIVE_PATH + "=?",
                new String[]{name, relative}, null);
            if (c != null) {
                try {
                    while (c.moveToNext()) {
                        resolver.delete(ContentUris.withAppendedId(collection, c.getLong(0)), null, null);
                    }
                } finally {
                    c.close();
                }
            }
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, MIME_APK);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, relative);
            Uri uri = resolver.insert(collection, values);
            if (uri == null) throw new Exception("Could not create the file in Downloads");
            OutputStream os = resolver.openOutputStream(uri);
            if (os == null) throw new Exception("Could not write to Downloads");
            copyFile(src, os);
            ret.put("savedName", name);
            ret.put("savedLabel", "Downloads/" + DEFAULT_SUBFOLDER);
            ret.put("savedPath", "Downloads/" + DEFAULT_SUBFOLDER + "/" + name);
            return ret;
        }
        File dir = new File(getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), DEFAULT_SUBFOLDER);
        if (!dir.exists() && !dir.mkdirs()) throw new Exception("Could not create the download folder");
        File out = new File(dir, name);
        FileOutputStream fos = new FileOutputStream(out);
        copyFile(src, fos);
        ret.put("savedName", name);
        ret.put("savedLabel", "App Downloads/" + DEFAULT_SUBFOLDER);
        ret.put("savedPath", out.getAbsolutePath());
        return ret;
    }

    private void copyFile(File src, OutputStream os) throws Exception {
        InputStream in = new FileInputStream(src);
        try {
            byte[] buf = new byte[64 * 1024];
            int read;
            while ((read = in.read(buf)) > 0) os.write(buf, 0, read);
            os.flush();
        } finally {
            closeQuietly(in);
            closeQuietly(os);
        }
    }

    // ---------------------------------------------------------------- install

    @PluginMethod
    public void install(PluginCall call) {
        String fileName = call.getString("fileName", "update.apk");
        File apk = new File(cacheDir(), fileName);
        if (!apk.exists() || apk.length() <= 0) {
            call.reject("Update file is not downloaded yet");
            return;
        }
        if (!canInstallPackages()) {
            JSObject ret = new JSObject();
            ret.put("needsPermission", true);
            ret.put("launched", false);
            call.resolve(ret);
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                apk
            );
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, MIME_APK);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("needsPermission", false);
            ret.put("launched", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Could not open the installer" : e.getMessage());
        }
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            } else {
                intent = new Intent(Settings.ACTION_SECURITY_SETTINGS);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Could not open settings" : e.getMessage());
        }
    }

    private boolean canInstallPackages() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return getContext().getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private void succeed(final PluginCall call, final JSObject data) {
        getBridge().executeOnMainThread(new Runnable() {
            @Override
            public void run() {
                call.resolve(data);
            }
        });
    }

    private void fail(final PluginCall call, final String message) {
        getBridge().executeOnMainThread(new Runnable() {
            @Override
            public void run() {
                call.reject(message);
            }
        });
    }

    private void closeQuietly(java.io.Closeable c) {
        if (c == null) return;
        try {
            c.close();
        } catch (Exception ignored) {
        }
    }
}
