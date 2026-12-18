package de.steppicrew.schlabber.remind;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;

import java.util.Locale;

/**
 * The page's side of the reminders (see Reminders): it hands over the window and today's state
 * after every change, and the texts in the app's language, since the reminder is written here.
 * Permission to show notifications is still asked through @capacitor/local-notifications.
 */
@CapacitorPlugin(name = "Remind")
public class RemindPlugin extends Plugin {

    /** Reminders on with this window and state: {from, to, every, dayStart, day, reached, today, generic, titles[], channel, channelDesc}. */
    @PluginMethod
    public void set(PluginCall call) {
        Context context = getContext();
        SharedPreferences p = Reminders.prefs(context);
        String today = call.getString("today", "");
        boolean reached = Boolean.TRUE.equals(call.getBoolean("reached", false));
        String day = call.getString("day", "");
        // A reminder on screen whose amount is out of date goes away; the next one says the new amount.
        boolean stale = !day.equals(p.getString("day", "")) || !today.equals(p.getString("today", "")) || reached != p.getBoolean("reached", false);
        StringBuilder titles = new StringBuilder();
        JSArray list = call.getArray("titles", new JSArray());
        try {
            for (int i = 0; i < list.length(); i++) {
                if (i > 0) titles.append('\n');
                titles.append(list.getString(i).replace('\n', ' '));
            }
        } catch (JSONException e) {
            call.reject("titles");
            return;
        }
        p.edit()
            .putBoolean("on", true)
            .putInt("from", call.getInt("from", 9))
            .putInt("to", call.getInt("to", 21))
            .putInt("every", call.getInt("every", 120))
            .putInt("dayStart", call.getInt("dayStart", 0))
            .putString("day", day)
            .putBoolean("reached", reached)
            .putInt("total", call.getInt("total", 0))
            .putInt("goal", call.getInt("goal", 0))
            .putString("today", today)
            .putString("generic", call.getString("generic", ""))
            .putString("titles", titles.length() > 0 ? titles.toString() : "Schlabber")
            .putString("channel", call.getString("channel", "Schlabber"))
            .putString("channelDesc", call.getString("channelDesc", ""))
            .commit();
        Reminders.channel(context);
        if (stale) Reminders.dismiss(context);
        Reminders.scheduleNext(context);
        call.resolve();
    }

    @PluginMethod
    public void off(PluginCall call) {
        Reminders.prefs(getContext()).edit().putBoolean("on", false).commit();
        Reminders.scheduleNext(getContext());
        Reminders.dismiss(getContext());
        call.resolve();
    }

    /** Shows a notification right away: {title, body}. */
    @PluginMethod
    public void test(PluginCall call) {
        Reminders.post(getContext(), Reminders.TEST_ID, call.getString("title", "Schlabber"), call.getString("body", ""));
        call.resolve();
    }

    /**
     * Whether battery saving may hold the reminders back: {maker, optimized, restricted}. optimized is
     * Android's own battery optimisation (Xiaomi's "No restrictions" lifts it as well); restricted is
     * the stricter background restriction (Android 9+).
     */
    @PluginMethod
    public void power(PluginCall call) {
        Context context = getContext();
        PowerManager pm = context.getSystemService(PowerManager.class);
        ActivityManager am = context.getSystemService(ActivityManager.class);
        JSObject out = new JSObject();
        out.put("maker", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase(Locale.ROOT));
        out.put("optimized", pm != null && !pm.isIgnoringBatteryOptimizations(context.getPackageName()));
        out.put("restricted", am != null && Build.VERSION.SDK_INT >= 28 && am.isBackgroundRestricted());
        call.resolve(out);
    }

    /** Opens Schlabber's page in Android's app settings (battery, notifications). */
    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }
}
