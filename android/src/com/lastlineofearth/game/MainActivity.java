package com.lastlineofearth.game;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * The whole app is one full-screen, landscape web view showing the game that is packed in assets/.
 * The files are served to the page under a private https address (so the page has a normal web origin:
 * saved progress, fetch and audio all behave as they do on the website), with byte ranges for music seeking.
 */
public class MainActivity extends Activity {
    private static final String HOST = "app.lastlineofearth.invalid";
    private WebView web;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF000000);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                    // saved progress
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);                              // ignore the phone's font-size setting: the HUD is laid out in pixels
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                if (!HOST.equals(req.getUrl().getHost())) return null;
                String path = req.getUrl().getPath();
                if (path == null || path.equals("/")) path = "/index.html";
                return serve(path.substring(1), req.getRequestHeaders().get("Range"));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return !HOST.equals(req.getUrl().getHost()); // the game never leaves its own pages
            }
        });
        if (saved == null) web.loadUrl("https://" + HOST + "/index.html");
        else web.restoreState(saved);
    }

    private WebResourceResponse serve(String name, String range) {
        Map<String, String> h = new HashMap<>();
        h.put("Accept-Ranges", "bytes");
        h.put("Cache-Control", "no-cache");
        try {
            InputStream in = getAssets().open(name);
            String mime = name.endsWith(".html") ? "text/html" : name.endsWith(".js") ? "text/javascript"
                    : name.endsWith(".mp3") ? "audio/mpeg" : name.endsWith(".jpg") ? "image/jpeg"
                    : name.endsWith(".png") ? "image/png" : name.endsWith(".css") ? "text/css"
                    : name.endsWith(".json") ? "application/json" : "application/octet-stream";
            String enc = mime.startsWith("text/") ? "utf-8" : null;
            if (range != null && range.startsWith("bytes=")) {
                long total = in.available();             // assets report their full length here
                String[] p = range.substring(6).split("-", 2);
                long from = p[0].isEmpty() ? 0 : Long.parseLong(p[0].trim());
                long to = p.length > 1 && !p[1].trim().isEmpty() ? Long.parseLong(p[1].trim()) : total - 1;
                if (to >= total) to = total - 1;
                if (from <= to) {
                    long skipped = 0;
                    while (skipped < from) { long n = in.skip(from - skipped); if (n <= 0) break; skipped += n; }
                    h.put("Content-Range", "bytes " + from + "-" + to + "/" + total);
                    h.put("Content-Length", String.valueOf(to - from + 1));
                    return new WebResourceResponse(mime, enc, 206, "Partial Content", h, new Limited(in, to - from + 1));
                }
            }
            return new WebResourceResponse(mime, enc, 200, "OK", h, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    /** Stops reading after a set number of bytes (the end of a requested range). */
    private static final class Limited extends java.io.FilterInputStream {
        private long left;
        Limited(InputStream in, long n) { super(in); left = n; }
        @Override public int read() throws java.io.IOException { if (left <= 0) return -1; int b = super.read(); if (b >= 0) left--; return b; }
        @Override public int read(byte[] b, int off, int len) throws java.io.IOException {
            if (left <= 0) return -1; int n = super.read(b, off, (int) Math.min(len, left)); if (n > 0) left -= n; return n;
        }
    }

    private void immersive() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) immersive(); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }      // the page pauses the game when it is hidden
    @Override protected void onResume() { super.onResume(); web.onResume(); immersive(); }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    // Back pauses the game (the page treats it as Escape) instead of closing the app by accident
    @Override public void onBackPressed() {
        web.evaluateJavascript("(function(){try{return window.__androidBack?window.__androidBack():false}catch(e){return false}})()",
                r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
