package de.steppicrew.schlabber.adx;

import android.content.Intent;
import android.util.Log;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import de.steppicrew.adx.AdxAttr;
import de.steppicrew.adx.AdxConnectRequest;
import de.steppicrew.adx.AdxOp;
import de.steppicrew.adx.AdxOrigin;
import de.steppicrew.adx.AdxStreamDecision;
import de.steppicrew.adx.AdxStreamProposal;
import de.steppicrew.adx.AdxSub;
import de.steppicrew.adx.AdxUpsert;
import de.steppicrew.adx.receiver.AdxConsent;
import de.steppicrew.adx.receiver.AdxReceiver;
import de.steppicrew.adx.receiver.AdxStreamGrant;
import de.steppicrew.adx.sender.AdxReceiverInfo;
import de.steppicrew.adx.sender.AdxSender;
import de.steppicrew.adx.sender.AdxTargetStatus;

/**
 * ADX (App Data Exchange) for the page, both ways: drinks other apps on the
 * phone send to Schlabber (receiver: pending, ack, senders, revoke) and the
 * owner's entries Schlabber sends to apps like Kladde (sender: receivers,
 * targets, connect, enqueue, backfill, describe, disconnect, sendNow). A thin
 * bridge; what becomes what is decided by the page (app/js/adx.js). The
 * sender library keeps a persistent outbox per receiver and delivers it with
 * WorkManager. Every call touches SQLite, so it runs on its own thread.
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

    /* ------------------------------------------------------------ sender */

    private AdxSender sender() {
        return AdxSender.getInstance(getContext());
    }

    /** Installed apps that accept ADX data. */
    @PluginMethod
    public void receivers(PluginCall call) {
        io.execute(() -> {
            JSArray list = new JSArray();
            for (AdxReceiverInfo info : sender().discoverReceivers()) {
                JSObject o = new JSObject();
                o.put("packageName", info.getPackageName());
                o.put("label", info.getLabel());
                o.put("supported", info.getVersion() != null);
                list.put(o);
            }
            JSObject ret = new JSObject();
            ret.put("receivers", list);
            call.resolve(ret);
        });
    }

    /** Every receiver this app was ever connected to, with its state. */
    @PluginMethod
    public void targets(PluginCall call) {
        io.execute(() -> {
            JSArray list = new JSArray();
            for (AdxTargetStatus status : sender().targets()) list.put(toJs(status));
            JSObject ret = new JSObject();
            ret.put("targets", list);
            call.resolve(ret);
        });
    }

    /** Opens the receiver's approval screen; resolves with the target's state once the user answered. */
    @PluginMethod
    public void connect(PluginCall call) {
        String target = call.getString("target");
        JSArray streams = call.getArray("streams");
        if (target == null || streams == null) {
            call.reject("target and streams are required");
            return;
        }
        try {
            AdxConnectRequest request = new AdxConnectRequest(call.getString("appLabel", "Schlabber"), proposals(streams));
            Intent intent = sender().connectIntent(target, request);
            startActivityForResult(call, intent, "connectResult");
        } catch (Exception e) {
            Log.w(TAG, "ADX connect failed", e);
            call.reject("connect failed: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void connectResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String target = call.getString("target");
        io.execute(() -> call.resolve(toJs(sender().onConnectResult(target, result.getResultCode(), result.getData()))));
    }

    /** Puts ops into the outbox of every connected receiver. */
    @PluginMethod
    public void enqueue(PluginCall call) {
        JSArray ops = call.getArray("ops");
        if (ops == null) {
            call.reject("ops is required");
            return;
        }
        io.execute(() -> {
            int queued = 0;
            try {
                for (int i = 0; i < ops.length(); i++) queued += sender().enqueue(toOp(ops.getJSONObject(i), false));
            } catch (Exception e) {
                // Log ids only, never values.
                Log.w(TAG, "ADX enqueue failed after " + queued, e);
                call.reject("enqueue failed: " + e.getMessage());
                return;
            }
            JSObject ret = new JSObject();
            ret.put("queued", queued);
            call.resolve(ret);
        });
    }

    /** Queues earlier entries for one receiver, marked as backfill, on the user's request. */
    @PluginMethod
    public void backfill(PluginCall call) {
        String target = call.getString("target");
        JSArray ops = call.getArray("ops");
        if (target == null || ops == null) {
            call.reject("target and ops are required");
            return;
        }
        io.execute(() -> {
            List<AdxOp> list = new ArrayList<>();
            int queued;
            try {
                for (int i = 0; i < ops.length(); i++) list.add(toOp(ops.getJSONObject(i), true));
                queued = sender().enqueueBackfill(target, list);
            } catch (Exception e) {
                Log.w(TAG, "ADX backfill failed", e);
                call.reject("backfill failed: " + e.getMessage());
                return;
            }
            JSObject ret = new JSObject();
            ret.put("queued", queued);
            call.resolve(ret);
        });
    }

    /** Sends a stream's sub labels again (new or renamed drink) without a new approval. */
    @PluginMethod
    public void describe(PluginCall call) {
        JSObject stream = call.getObject("stream");
        if (stream == null) {
            call.reject("stream is required");
            return;
        }
        io.execute(() -> {
            JSObject ret = new JSObject();
            try {
                ret.put("queued", sender().describe(proposal(stream)));
            } catch (Exception e) {
                Log.w(TAG, "ADX describe failed", e);
                call.reject("describe failed: " + e.getMessage());
                return;
            }
            call.resolve(ret);
        });
    }

    /** The "send to …" off switch: clears that receiver's outbox; nothing sent is deleted there. */
    @PluginMethod
    public void disconnect(PluginCall call) {
        String target = call.getString("target");
        if (target == null) {
            call.reject("target is required");
            return;
        }
        io.execute(() -> {
            sender().disconnect(target);
            call.resolve(toJs(sender().status(target)));
        });
    }

    /** Retries right away, after the user fixed what paused delivery. */
    @PluginMethod
    public void sendNow(PluginCall call) {
        String target = call.getString("target");
        if (target == null) {
            call.reject("target is required");
            return;
        }
        io.execute(() -> {
            sender().sendNow(target);
            call.resolve(toJs(sender().status(target)));
        });
    }

    private static List<AdxStreamProposal> proposals(JSArray streams) throws JSONException {
        List<AdxStreamProposal> out = new ArrayList<>();
        for (int i = 0; i < streams.length(); i++) out.add(proposal(streams.getJSONObject(i)));
        return out;
    }

    /**
     * {key, name, kind, unit?, subs?: [{key, label?, attrs?}],
     *  attrs?: [registryKey | {key, label, type, unit?}]}.
     */
    private static AdxStreamProposal proposal(JSONObject s) throws JSONException {
        List<AdxSub> subs = new ArrayList<>();
        JSONArray subArray = s.optJSONArray("subs");
        if (subArray != null) {
            for (int i = 0; i < subArray.length(); i++) {
                JSONObject sub = subArray.getJSONObject(i);
                subs.add(new AdxSub(sub.getString("key"),
                    sub.has("label") ? sub.getString("label") : null, values(sub.optJSONObject("attrs"))));
            }
        }
        List<AdxAttr> attrs = new ArrayList<>();
        JSONArray attrArray = s.optJSONArray("attrs");
        if (attrArray != null) {
            for (int i = 0; i < attrArray.length(); i++) {
                JSONObject a = attrArray.optJSONObject(i);
                if (a == null) attrs.add(new AdxAttr(attrArray.getString(i)));
                else attrs.add(new AdxAttr(a.getString("key"), a.optString("label", null), a.optString("type", null),
                    a.optString("unit", null)));
            }
        }
        return new AdxStreamProposal(s.getString("key"), s.getString("name"), s.getString("kind"),
            s.optString("unit", null), subs, attrs, null, null);
    }

    /** Attr values as the library takes them: whole numbers as Long. */
    private static Map<String, Object> values(JSONObject attrs) throws JSONException {
        Map<String, Object> out = new HashMap<>();
        if (attrs == null) return out;
        for (Iterator<String> keys = attrs.keys(); keys.hasNext(); ) {
            String key = keys.next();
            out.put(key, number(attrs.get(key)));
        }
        return out;
    }

    private static Object number(Object v) {
        if (v instanceof Integer || v instanceof Long) return ((Number) v).longValue();
        if (v instanceof Number) return ((Number) v).doubleValue();
        return String.valueOf(v);
    }

    /** {op: "upsert", stream, id, rev, at (epoch ms), value, sub?, attrs?} or {op: "delete", stream, id, rev}. */
    private static AdxOp toOp(JSONObject o, boolean backfill) throws JSONException {
        String stream = o.getString("stream");
        String id = o.getString("id");
        long rev = o.getLong("rev");
        if ("delete".equals(o.getString("op"))) return AdxOp.delete(stream, id, rev);
        AdxUpsert.Builder b = AdxOp.upsert(stream, id, rev, Instant.ofEpochMilli(o.getLong("at")), ZoneId.systemDefault())
            .value(o.getDouble("value"));
        if (o.has("sub")) b.sub(o.getString("sub"));
        if (backfill) b.origin(AdxOrigin.BACKFILL);
        JSONObject attrs = o.optJSONObject("attrs");
        if (attrs != null) {
            for (Iterator<String> keys = attrs.keys(); keys.hasNext(); ) {
                String key = keys.next();
                Object v = number(attrs.get(key));
                if (v instanceof Long) b.attr(key, (Long) v);
                else if (v instanceof Double) b.attr(key, (Double) v);
                else b.attr(key, (String) v);
            }
        }
        return b.build();
    }

    private static JSObject toJs(AdxTargetStatus status) {
        JSObject o = new JSObject();
        o.put("packageName", status.getPackageName());
        o.put("label", status.getLabel());
        o.put("state", status.getState().name());
        o.put("acceptedStreams", new JSArray(status.getAcceptedStreams()));
        o.put("pausedStreams", new JSArray(status.getPausedStreams()));
        o.put("queued", status.getQueued());
        return o;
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
