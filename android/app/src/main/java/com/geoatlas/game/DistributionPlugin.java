package com.geoatlas.game;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Tells the web app how this build is distributed: "play" (Google Play) or "sideload" (APK from GitHub). */
@CapacitorPlugin(name = "Distribution")
public class DistributionPlugin extends Plugin {
    @PluginMethod
    public void get(PluginCall call) {
        JSObject res = new JSObject();
        res.put("store", getContext().getString(R.string.distribution));
        call.resolve(res);
    }
}
