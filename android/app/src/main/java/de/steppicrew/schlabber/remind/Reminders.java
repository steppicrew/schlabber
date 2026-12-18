package de.steppicrew.schlabber.remind;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import java.util.Calendar;
import java.util.Locale;

/**
 * The drink reminders, planned on the phone without a server.
 *
 * Only the next reminder is ever scheduled, and its text is decided when it fires, from what the app
 * last stored here (the app stores it after every change). A text fixed at planning time went stale:
 * HyperOS and other battery savers freeze the app and hold its alarm back, then deliver it once the
 * app is opened again, so a reminder planned before a drink arrived after it with the old amount.
 *
 * Alarms are inexact (no exact-alarm permission). A plain inexact alarm may come up to 75 % of its
 * lead time late, capped at an hour, so each one is set with an explicit window of WINDOW_MS
 * instead. Not allow-while-idle: a phone lying untouched in deep sleep gets the reminder when it is
 * picked up again, which is when it helps. One alarm per reminder also stays within the alarms per
 * hour Android grants an app it rates as rarely used. A late reminder is still shown up to the end
 * of the reminder hours of its day, with the text it has then.
 *
 * A reminder is only shown while the day is behind schedule: the goal is spread evenly over the
 * reminder hours, and someone who has already drunk what is due by the following reminder gets none.
 */
public final class Reminders {
    static final String ACTION_FIRE = "de.steppicrew.schlabber.remind.FIRE";
    static final String EXTRA_AT = "at";
    static final String EXTRA_SLOT = "slot";
    static final String CHANNEL = "erinnerung";
    static final int NOTIFICATION_ID = 1000;
    static final int TEST_ID = 999;
    private static final String PREFS = "schlabber.remind";
    private static final long WINDOW_MS = 10 * 60_000L;   // the shortest window Android grants

    private Reminders() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The next slot after now (plus a minute), as {time in ms, slot index of its day}; null if none. */
    static long[] nextSlot(long now, int from, int to, int every) {
        if (every <= 0 || from > to) return null;
        for (int day = 0; day < 3; day++) {
            Calendar base = Calendar.getInstance();
            base.setTimeInMillis(now);
            base.set(Calendar.HOUR_OF_DAY, 0);
            base.set(Calendar.MINUTE, 0);
            base.set(Calendar.SECOND, 0);
            base.set(Calendar.MILLISECOND, 0);
            base.add(Calendar.DAY_OF_MONTH, day);
            int slot = 0;
            for (int min = from * 60; min <= to * 60; min += every, slot++) {
                Calendar at = (Calendar) base.clone();
                at.add(Calendar.MINUTE, min);
                if (at.getTimeInMillis() > now + 60_000) return new long[] {at.getTimeInMillis(), slot};
            }
        }
        return null;
    }

    /** The app's day key (yyyy-MM-dd) for a moment, respecting "Neuer Tag beginnt um". */
    static String dayKey(long time, int dayStart) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(time - dayStart * 3_600_000L);
        return String.format(Locale.ROOT, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /**
     * Whether a reminder at {@code at} is worth showing: less drunk than the share of the goal that is
     * due by the next reminder, with the goal spread evenly from {@code from} to {@code to} o'clock.
     */
    static boolean behind(long at, int total, int goal, int from, int to, int every) {
        if (goal <= 0) return true;   // nothing known: remind as before
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(at);
        int span = (to - from) * 60;
        int next = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE) + every - from * 60;
        double due = span <= 0 ? 1 : Math.max(0, Math.min(1, next / (double) span));
        return total < goal * due;
    }

    private static PendingIntent alarmIntent(Context context, long at, long slot) {
        Intent intent = new Intent(context, RemindReceiver.class).setAction(ACTION_FIRE)
            .putExtra(EXTRA_AT, at).putExtra(EXTRA_SLOT, slot);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Schedules the next reminder, or cancels it when reminders are off. */
    static void scheduleNext(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences p = prefs(context);
        if (!p.getBoolean("on", false)) {
            alarms.cancel(alarmIntent(context, 0, 0));
            return;
        }
        long[] next = nextSlot(System.currentTimeMillis(), p.getInt("from", 9), p.getInt("to", 21), p.getInt("every", 120));
        if (next != null) arm(context, next[0], next[1]);
    }

    /** Sets the one alarm, for the slot itself, at most WINDOW_MS late. */
    private static void arm(Context context, long at, long slot) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        alarms.setWindow(AlarmManager.RTC_WAKEUP, at, WINDOW_MS, alarmIntent(context, at, slot));
    }

    /** A scheduled reminder is due: show it if it still makes sense, then plan the next one. */
    static void fire(Context context, long at, long slot) {
        SharedPreferences p = prefs(context);
        if (!p.getBoolean("on", false)) return;
        long now = System.currentTimeMillis();
        Calendar end = Calendar.getInstance();
        end.setTimeInMillis(at);
        end.set(Calendar.HOUR_OF_DAY, p.getInt("to", 21));
        end.set(Calendar.MINUTE, 30);
        if (at > 0 && now <= end.getTimeInMillis()) {
            String body;
            if (dayKey(now, p.getInt("dayStart", 0)).equals(p.getString("day", ""))) {
                body = p.getBoolean("reached", false)
                    || !behind(now, p.getInt("total", 0), p.getInt("goal", 0), p.getInt("from", 9), p.getInt("to", 21), p.getInt("every", 120))
                    ? null : p.getString("today", "");
            } else {
                body = p.getString("generic", "");   // a new day the app has not seen yet
            }
            if (body != null && !body.isEmpty()) {
                String[] titles = p.getString("titles", "Schlabber").split("\n");
                int day = Calendar.getInstance().get(Calendar.DAY_OF_YEAR);
                post(context, NOTIFICATION_ID, titles[(int) ((day + slot) % titles.length)], body);
            }
        }
        scheduleNext(context);
    }

    /** Creates the channel, or renames it after a language change (Android keeps the user's settings). */
    static void channel(Context context) {
        SharedPreferences p = prefs(context);
        NotificationChannel ch = new NotificationChannel(CHANNEL, p.getString("channel", "Schlabber"), NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription(p.getString("channelDesc", ""));
        context.getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }

    static void post(Context context, int id, String title, String body) {
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        channel(context);
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        PendingIntent tap = open == null ? null
            : PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(context.getResources().getIdentifier("ic_stat_schlabber", "drawable", context.getPackageName()))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true);
        if (tap != null) b.setContentIntent(tap);
        NotificationManagerCompat.from(context).notify(id, b.build());
    }

    /** Takes a shown reminder away (its text is out of date). */
    static void dismiss(Context context) {
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID);
    }
}
