package com.vadifpv.simulator;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.graphics.Rect;
import android.hardware.input.InputManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Display;
import android.view.DisplayCutout;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Full-screen landscape host for the simulator. The page and all its data come out of the APK, nothing is
 * fetched from the network. The activity adds what a browser tab cannot: hidden system bars, every channel of
 * an RC radio, the space taken by the camera hole, the screen's refresh rate and recovery when graphics memory runs out.
 */
public final class MainActivity extends Activity implements InputManager.InputDeviceListener {
    private static final String TAG = "RidgelineFPV";
    /** Name reserved for apps that serve their own files; it never leaves the phone. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final int BACKGROUND = 0xFF1B2417;

    private FrameLayout root;
    private WebView web;
    private InputManager inputs;
    private int restarts;
    private final Radio radio = new Radio();
    private volatile int[] insets = {0, 0, 0, 0};
    private volatile int maxHz = 60;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root = new FrameLayout(this);
        root.setBackgroundColor(BACKGROUND);
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                measure(in);
                return in;
            }
        });
        setContentView(root);
        hideBars();
        getWindow().getDecorView().setOnSystemUiVisibilityChangeListener(new View.OnSystemUiVisibilityChangeListener() {
            @Override
            public void onSystemUiVisibilityChange(int flags) {
                if ((flags & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0) hideBars();
            }
        });
        maxHz = highestRate();
        inputs = (InputManager) getSystemService(Context.INPUT_SERVICE);
        inputs.registerInputDeviceListener(this, null);
        radio.scan();
        open("");
    }

    // ------------------------------------------------------------------ page

    private void open(String tail) {
        try {
            web = new WebView(this);
        } catch (RuntimeException e) {
            Log.e(TAG, "no WebView", e);
            message("Android System WebView açılamadı.\nPlay Store'dan Android System WebView'i güncelle ya da etkinleştir, sonra yeniden aç.");
            return;
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        web.setBackgroundColor(BACKGROUND);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(new View.OnLongClickListener() {
            @Override
            public boolean onLongClick(View v) {
                return true; // no text selection handles while holding a stick
            }
        });
        web.setWebViewClient(new Client());
        web.addJavascriptInterface(new Bridge(), "VadiNative");
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        web.requestFocus();
        web.loadUrl("https://" + HOST + "/index.html" + tail);
    }

    private void message(String text) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextColor(0xFFF3F1EA);
        t.setTextSize(20);
        t.setGravity(Gravity.CENTER);
        int p = Math.round(32 * getResources().getDisplayMetrics().density);
        t.setPadding(p, p, p, p);
        root.addView(t, new FrameLayout.LayoutParams(-1, -1));
    }

    private void js(String code) {
        if (web != null) web.evaluateJavascript(code, null);
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            return serve(r.getUrl());
        }

        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView v, String url) {
            return !url.startsWith("https://" + HOST + "/");
        }

        /** The page's process can be killed when graphics memory runs out: start again on the lightest setting. */
        // (no @Override: this method arrived in Android 8, after the class library this file is compiled against)
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            Log.w(TAG, "page process ended");
            if (v == web) {
                root.removeView(v);
                web = null;
            }
            v.destroy();
            if (++restarts <= 2) open("#low");
            else message("Grafik belleği yetmiyor.\nAçık uygulamaları kapatıp Ridgeline FPV'yi yeniden aç.");
            return true;
        }
    }

    private WebResourceResponse serve(Uri u) {
        String path = u.getPath();
        if (HOST.equals(u.getHost()) && path != null && !path.contains("..")) {
            if (path.equals("/")) path = "/index.html";
            try {
                InputStream in = getAssets().open("www" + path);
                Map<String, String> h = new HashMap<String, String>();
                h.put("Cache-Control", "no-store");
                String type = type(path);
                return new WebResourceResponse(type, type.startsWith("text/") || type.endsWith("json") ? "utf-8" : null, 200, "OK", h, in);
            } catch (IOException e) {
                Log.w(TAG, "missing " + path);
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String type(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".jpg")) return "image/jpeg";
        if (path.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    /** What the page can ask for. These run on WebView's own bridge thread, not on the main thread. */
    private final class Bridge {
        @JavascriptInterface
        public String info() {
            JSONObject o = new JSONObject();
            try {
                PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
                o.put("v", p.versionName);
                o.put("os", Build.VERSION.RELEASE);
                o.put("model", Build.MANUFACTURER + " " + Build.MODEL);
                o.put("web", webVersion());
                o.put("hz", maxHz);
                JSONArray a = new JSONArray();
                for (int i : insets) a.put(i);
                o.put("insets", a);
            } catch (Exception e) {
                Log.w(TAG, "info", e);
            }
            return o.toString();
        }

        @JavascriptInterface
        public String pads() {
            return radio.text();
        }

        @JavascriptInterface
        public void fast(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    rate(on);
                }
            });
        }
    }

    private String webVersion() {
        if (Build.VERSION.SDK_INT < 26) return "?";
        try { // WebView.getCurrentWebViewPackage()
            PackageInfo p = (PackageInfo) WebView.class.getMethod("getCurrentWebViewPackage").invoke(null);
            return p == null ? "?" : p.versionName.split("\\.")[0];
        } catch (Exception e) {
            return "?";
        }
    }

    // ------------------------------------------------------------------ screen

    @SuppressWarnings("deprecation")
    private void hideBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    /** Camera hole and rounded corners go to the page as CSS pixels; an open keyboard shrinks the page instead. */
    @SuppressWarnings("deprecation")
    private void measure(WindowInsets in) {
        float d = getResources().getDisplayMetrics().density;
        int[] n = {0, 0, 0, 0};
        if (Build.VERSION.SDK_INT >= 28) {
            DisplayCutout c = in.getDisplayCutout();
            if (c != null) {
                n[0] = Math.round(c.getSafeInsetLeft() / d);
                n[1] = Math.round(c.getSafeInsetTop() / d);
                n[2] = Math.round(c.getSafeInsetRight() / d);
                n[3] = Math.round(c.getSafeInsetBottom() / d);
            }
        }
        int bottom = in.getSystemWindowInsetBottom();
        root.setPadding(0, 0, 0, bottom > 120 * d ? bottom : 0);
        if (!Arrays.equals(n, insets)) {
            insets = n;
            js("window.__insets&&__insets(" + n[0] + "," + n[1] + "," + n[2] + "," + n[3] + ")");
        }
    }

    @SuppressWarnings("deprecation")
    private int highestRate() {
        Display d = getWindowManager().getDefaultDisplay();
        Display.Mode now = d.getMode();
        float best = now.getRefreshRate();
        for (Display.Mode m : d.getSupportedModes())
            if (m.getPhysicalWidth() == now.getPhysicalWidth() && m.getPhysicalHeight() == now.getPhysicalHeight())
                best = Math.max(best, m.getRefreshRate());
        return Math.round(best);
    }

    /** Fastest mode of the screen, or the one nearest to 60 Hz: a steady 60 looks smoother than an uneven 90. */
    @SuppressWarnings("deprecation")
    private void rate(boolean fast) {
        Display d = getWindowManager().getDefaultDisplay();
        Display.Mode now = d.getMode(), best = null;
        for (Display.Mode m : d.getSupportedModes()) {
            if (m.getPhysicalWidth() != now.getPhysicalWidth() || m.getPhysicalHeight() != now.getPhysicalHeight()) continue;
            if (best == null || (fast ? m.getRefreshRate() > best.getRefreshRate()
                    : Math.abs(m.getRefreshRate() - 60f) < Math.abs(best.getRefreshRate() - 60f))) best = m;
        }
        if (best == null) return;
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.preferredDisplayModeId = best.getModeId();
        getWindow().setAttributes(p);
    }

    /** Keeps a thumb that slides in from the edge from being read as the back gesture (Android 10 and up). */
    private void keepEdges() {
        if (Build.VERSION.SDK_INT < 29 || root.getWidth() == 0) return;
        try {
            int w = root.getWidth(), h = root.getHeight(), e = Math.round(40 * getResources().getDisplayMetrics().density);
            List<Rect> r = Arrays.asList(new Rect(0, 0, e, h), new Rect(w - e, 0, w, h));
            View.class.getMethod("setSystemGestureExclusionRects", List.class).invoke(root, r);
        } catch (Exception ex) {
            Log.w(TAG, "edges", ex);
        }
    }

    // ------------------------------------------------------------------ life cycle

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) {
            hideBars();
            keepEdges();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideBars();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause(); // the page sees itself hidden and pauses the flight
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        inputs.unregisterInputDeviceListener(this);
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("!!(window.__back&&__back())", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) finish();
            }
        });
    }

    // ------------------------------------------------------------------ radio

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent e) {
        boolean stick = (e.getSource() & 0x10) != 0; // InputDevice.SOURCE_CLASS_JOYSTICK
        if (stick) radio.motion(e);
        boolean used = super.dispatchGenericMotionEvent(e);
        return stick || used; // otherwise Android turns stick movement into arrow keys
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        boolean button = KeyEvent.isGamepadButton(e.getKeyCode());
        if (button) radio.key(e);
        boolean used = super.dispatchKeyEvent(e);
        return button || used; // otherwise button B also acts as the back key
    }

    @Override
    public void onInputDeviceAdded(int id) {
        radio.scan();
    }

    @Override
    public void onInputDeviceRemoved(int id) {
        radio.scan();
    }

    @Override
    public void onInputDeviceChanged(int id) {
        radio.scan();
    }
}
