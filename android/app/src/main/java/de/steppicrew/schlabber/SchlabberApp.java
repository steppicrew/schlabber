package de.steppicrew.schlabber;

import android.app.Application;

import de.steppicrew.adx.receiver.AdxReceiver;
import de.steppicrew.schlabber.adx.AdxInbox;

/**
 * Starts the ADX receiver with the app, so other apps' submits are stored
 * even while Schlabber's page is closed; the page applies them on next start.
 */
public class SchlabberApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        AdxReceiver.init(this, AdxInbox.get(this));
    }
}
