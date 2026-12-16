package com.geoatlas.game;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Receives the data for the "Land van de dag" home screen widget from the web app and refreshes the widget. */
@CapacitorPlugin(name = "GeoWidget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("missing data");
            return;
        }
        Context ctx = getContext();
        ctx.getSharedPreferences(DailyWidget.PREFS, Context.MODE_PRIVATE).edit().putString(DailyWidget.KEY, data).apply();
        DailyWidget.refreshAll(ctx);
        call.resolve();
    }
}
