package com.geoatlas.game;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DistributionPlugin.class);
        registerPlugin(WidgetPlugin.class);
        registerPlugin(PlayGamesPlugin.class);
        // The Play Store build updates through Play and may not install APKs itself.
        if (!"play".equals(getString(R.string.distribution))) registerPlugin(ApkInstallerPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null) getBridge().getWebView().setVerticalScrollBarEnabled(false);
    }
}
