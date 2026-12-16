package de.steppicrew.schlabber;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

import de.steppicrew.schlabber.adx.AdxPlugin;
import de.steppicrew.schlabber.health.HealthPlugin;
import de.steppicrew.schlabber.pro.ProPlugin;
import de.steppicrew.schlabber.remind.RemindPlugin;
import de.steppicrew.schlabber.share.SharePlugin;
import de.steppicrew.schlabber.systembars.SystemBarsPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local plugins are not found by `cap sync`; they must be registered before the bridge starts.
        registerPlugin(AdxPlugin.class);
        registerPlugin(HealthPlugin.class);
        registerPlugin(ProPlugin.class);
        registerPlugin(RemindPlugin.class);
        registerPlugin(SharePlugin.class);
        registerPlugin(SystemBarsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
