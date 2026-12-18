package de.steppicrew.schlabber.systembars;

import android.view.View;
import android.webkit.WebSettings;
import android.view.Window;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The status bar and the navigation bar over the page.
 *
 * From API 35 the app runs edge to edge: the bars are transparent and the page is drawn under them.
 * The page keeps its controls clear of them with env(safe-area-inset-*), but older WebViews report
 * 0 there, which put the header under the clock and the drink bar under the navigation buttons. So
 * the bar heights also come from here ("insets" event, CSS px), and the page takes the larger value.
 *
 * The keyboard counts as part of the bottom bar: with adjustResize the window is not shifted up
 * (which pushed the page under the status bar) and, edge to edge, not shrunk either, so the page
 * lifts an open sheet above the keyboard by the reported height itself. The WebView gets the insets
 * without the keyboard: it would shrink its visible area and let the whole page be dragged under
 * the status bar.
 *
 * The icons' colour follows the theme the page actually shows (setStyle), not only the phone's
 * dark mode that values/values-night can see.
 */
@CapacitorPlugin(name = "SystemBars")
public class SystemBarsPlugin extends Plugin {

    @Override
    public void load() {
        View webView = getBridge().getWebView();
        // No pinch zoom: a zoomed page slid under the status bar and had no way back but another pinch.
        // The phone's font size still applies (textZoom), and so does the system magnifier.
        WebSettings settings = getBridge().getWebView().getSettings();
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        ViewCompat.setOnApplyWindowInsetsListener(webView, (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            float density = view.getResources().getDisplayMetrics().density;
            JSObject data = new JSObject();
            data.put("top", bars.top / density);
            int keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            data.put("bottom", Math.max(bars.bottom, keyboard) / density);
            data.put("left", bars.left / density);
            data.put("right", bars.right / density);
            // kept until the page listens: the first insets arrive before it has loaded
            notifyListeners("insets", data, true);
            // the WebView's own handling still runs, it is what feeds env(safe-area-inset-*)
            WindowInsetsCompat withoutKeyboard = new WindowInsetsCompat.Builder(insets)
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE).build();
            return ViewCompat.onApplyWindowInsets(view, withoutKeyboard);
        });
        webView.post(() -> ViewCompat.requestApplyInsets(webView));
    }

    /** Re-sends the current insets, for a page that (re)loaded after the last change. */
    @PluginMethod
    public void refresh(PluginCall call) {
        View webView = getBridge().getWebView();
        webView.post(() -> ViewCompat.requestApplyInsets(webView));
        call.resolve();
    }

    @PluginMethod
    public void setStyle(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
            // "light" bars means dark icons, for a light page
            bars.setAppearanceLightStatusBars(!dark);
            bars.setAppearanceLightNavigationBars(!dark);
            call.resolve();
        });
    }
}
