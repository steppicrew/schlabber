package de.steppicrew.schlabber;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

import de.steppicrew.schlabber.adx.AdxPlugin;
import de.steppicrew.schlabber.health.HealthPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local plugins are not found by `cap sync`; they must be registered before the bridge starts.
        registerPlugin(AdxPlugin.class);
        registerPlugin(HealthPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
