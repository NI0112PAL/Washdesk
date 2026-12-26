package app.washdesk.customer;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Customer app: one laundry shop's order page and tracking pages, full screen.
 * The screens themselves are the web app's /order/<shop> and /track/<shop>/<token>, so rate lists and features
 * update without a new APK. This class adds what a web page cannot do: remembering the shop, opening
 * WhatsApp / dialer / UPI / maps, the location permission, the Back button and an offline screen.
 */
public class MainActivity extends Activity {
    private static final int REQ_LOCATION = 1;
    private static final int REQ_PHOTO = 2;
    private static final String PREF_SLUG = "shop_slug";
    private static final String STATE_URL = "url";
    private static final long REFRESH_AFTER_MS = 60_000;

    /** The web page hides its "Install app" buttons when it runs as an installed app; WebView does not say so itself. */
    private static final String JS_INSTALLED =
            "try{Object.defineProperty(navigator,'standalone',{value:true,configurable:true})}catch(e){}";
    /** Lets the page use Back for its own steps. True when the page handled it. */
    private static final String JS_BACK =
            "!window.dispatchEvent(new CustomEvent('washdesk:back',{cancelable:true}))";

    private String host;
    private SharedPreferences prefs;
    private WebView web;
    private View bar, errorView, setupView;
    private ProgressBar progress;
    private EditText input;
    private TextView status;

    private String currentUrl;       // page being shown (or being retried after an error)
    private boolean failed;          // the current load ended in an error
    private boolean clearHistory;    // drop the previous shop's pages once the new one has loaded
    private int lookup;              // newest shop lookup; older answers are ignored
    private long stoppedAt;

    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;

    private ValueCallback<Uri[]> photoCallback; // the page's file field waiting for an answer
    private Uri cameraPhoto;                    // where the camera app saves its picture

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.main);
        host = getString(R.string.site_host);
        prefs = getPreferences(MODE_PRIVATE);
        bar = findViewById(R.id.bar);
        errorView = findViewById(R.id.error_view);
        setupView = findViewById(R.id.setup_view);
        progress = findViewById(R.id.progress);
        input = findViewById(R.id.shop_input);
        status = findViewById(R.id.setup_status);

        // Android 15+ draws apps behind the system bars and keyboard: keep the content clear of them.
        if (Build.VERSION.SDK_INT >= 35) {
            findViewById(R.id.root).setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        createWebView();
        findViewById(R.id.change_shop).setOnClickListener(v -> showSetup());
        findViewById(R.id.retry).setOnClickListener(v -> load(currentUrl));
        findViewById(R.id.open_shop).setOnClickListener(v -> submitInput());
        findViewById(R.id.open_demo).setOnClickListener(v -> openShop("/order/demo"));
        input.setOnEditorActionListener((v, action, event) -> {
            submitInput();
            return true;
        });

        String restored = state != null ? state.getString(STATE_URL) : null;
        if (Links.customerPath(restored, host) != null) load(restored);
        else if (state != null || !openLink(getIntent())) openSavedShop();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openLink(intent);
    }

    // ---- Choosing a shop ----------------------------------------------------------------------------------------

    private void openSavedShop() {
        String slug = prefs.getString(PREF_SLUG, null);
        if (slug == null) showSetup();
        else load(url("/order/" + slug));
    }

    /** A shop or tracking link tapped in WhatsApp, the camera, ... Anything else in the intent is ignored. */
    private boolean openLink(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return false;
        String path = Links.customerPath(intent.getDataString(), host);
        if (path == null) return false;
        if (Links.isTracking(path)) {
            load(url(path));
            // First contact through a tracking link: that shop becomes this customer's shop.
            if (prefs.getString(PREF_SLUG, null) == null) prefs.edit().putString(PREF_SLUG, Links.slug(path)).apply();
        } else {
            showSetup();
            openShop(path);
        }
        return true;
    }

    private void showSetup() {
        lookup++;
        setStatus(R.string.setup_help, false);
        setupView.setVisibility(View.VISIBLE);
        bar.setVisibility(View.GONE);
    }

    private void submitInput() {
        String path = Links.fromInput(input.getText().toString());
        if (path == null) setStatus(R.string.err_input, true);
        else openShop(path);
    }

    /** Checks that the shop exists before remembering it, so a typo never becomes the start page. */
    private void openShop(String path) {
        final int id = ++lookup;
        final String slug = Links.slug(path);
        setStatus(R.string.setup_checking, false);
        new Thread(() -> {
            int code = shopStatus(slug);
            runOnUiThread(() -> {
                if (isDestroyed() || id != lookup) return;
                if (code == 200) {
                    if (!slug.equals(prefs.getString(PREF_SLUG, null))) clearHistory = true;
                    prefs.edit().putString(PREF_SLUG, slug).apply();
                    hideKeyboard();
                    input.setText("");
                    load(url(path));
                } else {
                    setStatus(code == 404 ? R.string.err_not_found : R.string.err_network, true);
                }
            });
        }, "shop-lookup").start();
    }

    /** HTTP status of the shop's own manifest (404 = no such shop), or -1 when it cannot be reached. */
    private int shopStatus(String slug) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url("/order/" + slug + "/manifest.webmanifest")).openConnection();
            c.setConnectTimeout(15_000);
            c.setReadTimeout(15_000);
            c.setInstanceFollowRedirects(false);
            return c.getResponseCode();
        } catch (IOException e) {
            return -1;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private void setStatus(int text, boolean error) {
        status.setText(text);
        status.setTextColor(error ? getColor(R.color.error) : 0xCCFFFFFF);
    }

    private void hideKeyboard() {
        InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(input.getWindowToken(), 0);
        input.clearFocus();
    }

    // ---- Web pages ----------------------------------------------------------------------------------------------

    private String url(String path) {
        return "https://" + host + path;
    }

    private void load(String target) {
        currentUrl = target;
        failed = false;
        setupView.setVisibility(View.GONE);
        errorView.setVisibility(View.GONE);
        bar.setVisibility(View.VISIBLE);
        web.loadUrl(target);
    }

    @SuppressLint("SetJavaScriptEnabled") // only our own order and tracking pages are ever loaded here
    private void createWebView() {
        web = new WebView(this);
        ((ViewGroup) findViewById(R.id.web_holder)).addView(web, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(getColor(R.color.navy));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // name, address and "Your orders" live in localStorage
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new PageClient());
        web.setWebChromeClient(new PageChrome());
    }

    private void openExternal(String target) {
        Uri uri = Uri.parse(target);
        Intent i = new Intent("tel".equalsIgnoreCase(uri.getScheme()) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, uri);
        if ("upi".equalsIgnoreCase(uri.getScheme())) i = Intent.createChooser(i, getString(R.string.pay_with));
        try {
            startActivity(i);
        } catch (ActivityNotFoundException | SecurityException e) {
            Toast.makeText(this, R.string.no_app, Toast.LENGTH_LONG).show();
        }
    }

    private void showError() {
        failed = true;
        errorView.setVisibility(View.VISIBLE);
    }

    private final class PageClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame()) return false;
            String target = request.getUrl().toString();
            Links.Where where = Links.classify(target, host);
            if (where == Links.Where.EXTERNAL) openExternal(target);
            return where != Links.Where.IN_APP;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            view.evaluateJavascript(JS_INSTALLED, null);
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            if (Links.customerPath(url, host) != null) currentUrl = url;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (failed) return;
            view.evaluateJavascript(JS_INSTALLED, null); // again, in case the first one ran before the page existed
            if (clearHistory) {
                clearHistory = false;
                view.clearHistory();
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) showError();
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (request.isForMainFrame() && response.getStatusCode() >= 500) showError();
        }

        /** The system killed the page's process (low memory): start a fresh one instead of crashing. */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view != web) return true;
            ((ViewGroup) view.getParent()).removeView(view);
            view.destroy();
            createWebView();
            if (currentUrl != null && setupView.getVisibility() != View.VISIBLE) load(currentUrl);
            return true;
        }
    }

    private final class PageChrome extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int value) {
            progress.setProgress(value);
            progress.setVisibility(value < 100 ? View.VISIBLE : View.GONE);
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            if (!host.equalsIgnoreCase(Uri.parse(origin).getHost())) {
                callback.invoke(origin, false, false);
            } else if (hasLocation()) {
                callback.invoke(origin, true, false);
            } else {
                geoOrigin = origin;
                geoCallback = callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
            }
        }

        /** "Add photo" on the page: gallery, plus the camera on Android 10+ (older versions need a storage permission for it). */
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            answerPhotos(null); // a page can only wait for one answer at a time
            photoCallback = callback;
            Intent gallery = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            Intent chooser = Intent.createChooser(gallery, getString(R.string.add_photo));
            if (Build.VERSION.SDK_INT >= 29) {
                try {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Images.Media.DISPLAY_NAME, "laundry-" + System.currentTimeMillis() + ".jpg");
                    v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    cameraPhoto = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                } catch (RuntimeException e) {
                    cameraPhoto = null; // no storage available: gallery only
                }
                if (cameraPhoto != null) {
                    Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, cameraPhoto)
                            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    camera.setClipData(ClipData.newRawUri(null, cameraPhoto));
                    chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
                }
            }
            try {
                startActivityForResult(chooser, REQ_PHOTO);
            } catch (ActivityNotFoundException e) {
                discardCameraPhoto();
                answerPhotos(null);
                Toast.makeText(MainActivity.this, R.string.no_app, Toast.LENGTH_LONG).show();
            }
            return true;
        }

        @Override
        public void onGeolocationPermissionsHidePrompt() {
            geoCallback = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != REQ_PHOTO) return;
        Uri[] picked = null;
        if (result == RESULT_OK) {
            ClipData clip = data != null ? data.getClipData() : null;
            if (data != null && data.getData() != null) {
                picked = new Uri[]{data.getData()};
            } else if (clip != null && clip.getItemCount() > 0 && !(clip.getItemCount() == 1 && clip.getItemAt(0).getUri() == null)) {
                picked = new Uri[clip.getItemCount()];
                for (int i = 0; i < picked.length; i++) picked[i] = clip.getItemAt(i).getUri();
            } else if (cameraPhoto != null) {
                picked = new Uri[]{cameraPhoto}; // camera apps answer without data: the picture is where we asked for it
            }
        }
        if (picked != null && picked.length == 1 && picked[0].equals(cameraPhoto)) cameraPhoto = null; // used: keep it
        discardCameraPhoto();
        answerPhotos(picked);
    }

    /** Always answer, even with nothing: otherwise the page's button stays dead. */
    private void answerPhotos(Uri[] photos) {
        ValueCallback<Uri[]> cb = photoCallback;
        photoCallback = null;
        if (cb != null) cb.onReceiveValue(photos);
    }

    /** Removes the empty gallery entry made for the camera when the customer chose something else. */
    private void discardCameraPhoto() {
        if (cameraPhoto == null) return;
        try {
            getContentResolver().delete(cameraPhoto, null, null);
        } catch (RuntimeException e) {
            // nothing useful to do: an unused entry stays behind
        }
        cameraPhoto = null;
    }

    /** Approximate location is enough: the page only measures the distance to the shop. */
    private boolean hasLocation() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != REQ_LOCATION || geoCallback == null) return;
        geoCallback.invoke(geoOrigin, hasLocation(), false);
        geoCallback = null;
    }

    // ---- Back and lifecycle -------------------------------------------------------------------------------------

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (setupView.getVisibility() == View.VISIBLE) {
            lookup++; // leaving: a shop lookup still running must not reopen anything
            if (currentUrl == null) {
                moveTaskToBack(true);
            } else {
                hideKeyboard();
                setupView.setVisibility(View.GONE);
                bar.setVisibility(View.VISIBLE);
            }
        } else if (failed) {
            moveTaskToBack(true);
        } else {
            web.evaluateJavascript(JS_BACK, handled -> {
                if (isDestroyed() || "true".equals(handled)) return;
                String slug = prefs.getString(PREF_SLUG, null);
                if (web.canGoBack()) web.goBack();
                else if (slug != null && Links.isTracking(Links.customerPath(currentUrl, host))) load(url("/order/" + slug));
                else moveTaskToBack(true); // not finish(): a half-filled order is still there on return
            });
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        // Coming back to a tracking page after a while: show today's status, not the old one.
        boolean stale = stoppedAt > 0 && SystemClock.elapsedRealtime() - stoppedAt > REFRESH_AFTER_MS;
        if (stale && !failed && setupView.getVisibility() != View.VISIBLE && Links.isTracking(Links.customerPath(currentUrl, host))) web.reload();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onStop() {
        super.onStop();
        stoppedAt = SystemClock.elapsedRealtime();
        CookieManager.getInstance().flush(); // the chosen language is a cookie
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString(STATE_URL, currentUrl);
    }

    @Override
    protected void onDestroy() {
        ((ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
