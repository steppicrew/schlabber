package de.steppicrew.schlabber.remind;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * A due reminder (our own alarm), or a moment when Android has dropped or shifted the alarm:
 * a reboot, an app update, a change of clock or time zone. Then the next reminder is planned again.
 */
public class RemindReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (Reminders.ACTION_FIRE.equals(intent.getAction())) {
            Reminders.fire(context, intent.getLongExtra(Reminders.EXTRA_AT, 0), intent.getLongExtra(Reminders.EXTRA_SLOT, 0));
        } else {
            Reminders.scheduleNext(context);
        }
    }
}
