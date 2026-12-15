package de.steppicrew.schlabber.adx;

import android.util.Log;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import de.steppicrew.adx.AdxAttr;
import de.steppicrew.adx.AdxStreamDecision;
import de.steppicrew.adx.AdxStreamProposal;
import de.steppicrew.adx.AdxSub;
import de.steppicrew.adx.receiver.AdxConsent;
import de.steppicrew.adx.receiver.AdxReceiver;
import de.steppicrew.adx.receiver.AdxStreamGrant;

/**
 * ADX (App Data Exchange) for the page: drinks other apps on the phone send
 * to Schlabber. A thin bridge; what an op becomes is decided by the page
 * (app/js/adx.js). Every call touches SQLite, so it runs on its own thread.
 *
 * Event "inbox": something arrived; the page calls pending() and ack().
 */
@CapacitorPlugin(name = "Adx")
public class AdxPlugin extends Plugin {

    private static final String TAG = "Schlabber";
    private static final int PAGE = 500;

    private final ExecutorService io = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        AdxInbox.setListener(() -> notifyListeners("inbox", new JSObject()));
    }

    @Override
    protected void handleOnDestroy() {
        AdxInbox.setListener(null);
    }

    private AdxInbox inbox() {
        return AdxInbox.get(getContext());
    }

    /** Up to 500 unapplied ops, oldest first. */
    @PluginMethod
    public void pending(PluginCall call) {
        io.execute(() -> {
            try {
                JSArray ops = new JSArray();
                for (JSONObject o : inbox().pending(PAGE)) ops.put(o);
                JSObject ret = new JSObject();
                ret.put("ops", ops);
                call.resolve(ret);
            } catch (Exception e) {
                Log.w(TAG, "ADX pending failed", e);
                call.reject("pending failed: " + e.getMessage());
            }
        });
    }

    /** The page applied every op up to and including {seq}. */
    @PluginMethod
    public void ack(PluginCall call) {
        // getLong() is null for a small number, which the bridge delivers as an Integer.
        if (!call.getData().has("seq")) {
            call.reject("seq is required");
            return;
        }
        long seq = call.getData().optLong("seq");
        io.execute(() -> {
            inbox().ack(seq);
            call.resolve();
        });
    }

    /** Every app that ever connected, with its streams and the drinks it named. */
    @PluginMethod
    public void senders(PluginCall call) {
        io.execute(() -> {
            JSArray list = new JSArray();
            for (AdxConsent consent : AdxReceiver.consents(getContext()).all()) list.put(toJs(consent));
            JSObject ret = new JSObject();
            ret.put("senders", list);
            call.resolve(ret);
        });
    }

    /** Disconnects an app; what it sent stays. */
    @PluginMethod
    public void revoke(PluginCall call) {
        String pkg = call.getString("packageName");
        if (pkg == null) {
            call.reject("packageName is required");
            return;
        }
        io.execute(() -> {
            AdxReceiver.revoke(pkg);
            call.resolve();
        });
    }

    private static JSObject toJs(AdxConsent consent) {
        JSObject o = new JSObject();
        o.put("packageName", consent.getPackageName());
        o.put("label", consent.getLabel());
        o.put("state", consent.getState().name());
        JSArray streams = new JSArray();
        for (Map.Entry<String, AdxStreamGrant> e : consent.getStreams().entrySet()) {
            AdxStreamProposal p = e.getValue().getProposal();
            JSObject s = new JSObject();
            s.put("key", p.getKey());
            s.put("name", p.getName());
            s.put("kind", p.getKind());
            s.put("unit", p.getUnit());
            s.put("accepted", e.getValue().getDecision() == AdxStreamDecision.ACCEPTED);
            JSArray subs = new JSArray();
            for (AdxSub sub : p.getSubs()) {
                JSObject so = new JSObject();
                so.put("key", sub.getKey());
                so.put("label", sub.getLabel());
                JSObject attrs = new JSObject();
                for (Map.Entry<String, Object> a : sub.getAttrs().entrySet()) {
                    if (a.getValue() instanceof Number) attrs.put(a.getKey(), a.getValue());
                }
                so.put("attrs", attrs);
                subs.put(so);
            }
            s.put("subs", subs);
            JSArray attrs = new JSArray();
            for (AdxAttr a : p.getAttrs()) attrs.put(a.getKey());
            s.put("attrs", attrs);
            streams.put(s);
        }
        o.put("streams", streams);
        return o;
    }
}
