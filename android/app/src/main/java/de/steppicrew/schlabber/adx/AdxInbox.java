package de.steppicrew.schlabber.adx;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import de.steppicrew.adx.AdxDelete;
import de.steppicrew.adx.AdxUpsert;
import de.steppicrew.adx.receiver.AdxConsent;
import de.steppicrew.adx.receiver.AdxStore;
import de.steppicrew.adx.receiver.AdxStreamGrant;

/**
 * What other apps sent over ADX, until the page has turned it into entries.
 *
 * Schlabber's drinks live in the WebView's storage, which native code can't
 * reach while the page is closed. So the library's rev rule runs against
 * this table: one row per (sender, stream, id) with the highest rev seen and
 * the op as JSON (null for a tombstone). A write marks the row unapplied and
 * gives it a new seq; the page reads unapplied rows in seq order, applies
 * them and acknowledges up to the last seq it saw. A row changed after that
 * read has a higher seq and stays unapplied.
 */
public final class AdxInbox extends SQLiteOpenHelper implements AdxStore {

    /** Told after every write, on the library's background thread. */
    public interface Listener {
        void onInboxChanged();
    }

    private static volatile AdxInbox instance;
    private static volatile Listener listener;

    public static AdxInbox get(Context context) {
        if (instance == null) {
            synchronized (AdxInbox.class) {
                if (instance == null) instance = new AdxInbox(context.getApplicationContext());
            }
        }
        return instance;
    }

    public static void setListener(Listener l) {
        listener = l;
    }

    private AdxInbox(Context context) {
        super(context, "adx-inbox.db", null, 1);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE ops ("
            + "sender TEXT NOT NULL, stream TEXT NOT NULL, id TEXT NOT NULL,"
            + "rev INTEGER NOT NULL, json TEXT, seq INTEGER NOT NULL, applied INTEGER NOT NULL DEFAULT 0,"
            + "PRIMARY KEY (sender, stream, id))");
        db.execSQL("CREATE INDEX ops_pending ON ops (applied, seq)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        // Version 1 only.
    }

    @Override
    public Long currentRev(AdxConsent sender, AdxStreamGrant stream, String id) {
        try (Cursor c = getReadableDatabase().query("ops", new String[] {"rev"},
                "sender = ? AND stream = ? AND id = ?",
                new String[] {sender.getPackageName(), stream.getProposal().getKey(), id}, null, null, null)) {
            return c.moveToFirst() ? c.getLong(0) : null;
        }
    }

    @Override
    public void upsert(AdxConsent sender, AdxStreamGrant stream, AdxUpsert op) {
        write(sender.getPackageName(), op.getStream(), op.getId(), op.getRev(), toJson(op).toString());
    }

    @Override
    public void delete(AdxConsent sender, AdxStreamGrant stream, AdxDelete op) {
        write(sender.getPackageName(), op.getStream(), op.getId(), op.getRev(), null);
    }

    /** New sub labels: nothing to store here (the consent keeps them), but the page may show them. */
    @Override
    public void describe(AdxConsent sender, AdxStreamGrant stream) {
        notifyListener();
    }

    private void write(String sender, String stream, String id, long rev, String json) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            long seq;
            try (Cursor c = db.rawQuery("SELECT COALESCE(MAX(seq), 0) + 1 FROM ops", null)) {
                c.moveToFirst();
                seq = c.getLong(0);
            }
            ContentValues v = new ContentValues();
            v.put("sender", sender);
            v.put("stream", stream);
            v.put("id", id);
            v.put("rev", rev);
            v.put("json", json);
            v.put("seq", seq);
            v.put("applied", 0);
            db.insertWithOnConflict("ops", null, v, SQLiteDatabase.CONFLICT_REPLACE);
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
        notifyListener();
    }

    private static void notifyListener() {
        Listener l = listener;
        if (l != null) l.onInboxChanged();
    }

    /** Unapplied ops, oldest first: {seq, sender, stream, id, rev, op, at, zone, value, sub, note, attrs, origin}. */
    public List<JSONObject> pending(int limit) throws JSONException {
        List<JSONObject> out = new ArrayList<>();
        try (Cursor c = getReadableDatabase().query("ops",
                new String[] {"seq", "sender", "stream", "id", "rev", "json"},
                "applied = 0", null, null, null, "seq", String.valueOf(limit))) {
            while (c.moveToNext()) {
                JSONObject o = c.isNull(5) ? new JSONObject().put("op", "delete") : new JSONObject(c.getString(5));
                o.put("seq", c.getLong(0));
                o.put("sender", c.getString(1));
                o.put("stream", c.getString(2));
                o.put("id", c.getString(3));
                o.put("rev", c.getLong(4));
                out.add(o);
            }
        }
        return out;
    }

    /** The page applied everything up to and including seq. */
    public void ack(long seq) {
        ContentValues v = new ContentValues();
        v.put("applied", 1);
        getWritableDatabase().update("ops", v, "applied = 0 AND seq <= ?", new String[] {String.valueOf(seq)});
    }

    private static JSONObject toJson(AdxUpsert op) {
        JSONObject o = new JSONObject();
        try {
            o.put("op", "upsert");
            o.put("at", op.getAt().toEpochMilli());
            o.put("zone", op.getZone().getId());
            if (op.getValue() != null) o.put("value", op.getValue());
            if (op.getSub() != null) o.put("sub", op.getSub());
            if (op.getNote() != null) o.put("note", op.getNote());
            o.put("origin", op.getOrigin().getWire());
            JSONObject attrs = new JSONObject();
            for (Map.Entry<String, Object> e : op.getAttrs().entrySet()) {
                Object v = e.getValue();
                if (v instanceof Number || v instanceof String || v instanceof Boolean) attrs.put(e.getKey(), v);
            }
            o.put("attrs", attrs);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
        return o;
    }
}
