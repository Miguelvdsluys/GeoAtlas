package com.geoatlas.game;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Home screen widget: the country of the day, your streak and whether today's challenge is done.
 * The web app sends the next days at once (see src/lib/widget.ts), so the widget stays right when the app is closed.
 */
public class DailyWidget extends AppWidgetProvider {
    static final String PREFS = "geoatlas_widget";
    static final String KEY = "data";

    static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, DailyWidget.class));
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_daily);
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.widget_root, pi);

        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        String raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null);
        try {
            JSONObject data = raw == null ? null : new JSONObject(raw);
            JSONObject day = null;
            if (data != null) {
                JSONArray days = data.optJSONArray("days");
                for (int i = 0; days != null && i < days.length(); i++) {
                    JSONObject d = days.getJSONObject(i);
                    if (today.equals(d.optString("day"))) { day = d; break; }
                }
            }
            if (day == null) {
                v.setTextViewText(R.id.widget_flag, "🌍");
                v.setTextViewText(R.id.widget_label, "GeoAtlas");
                v.setTextViewText(R.id.widget_country, data == null ? ctx.getString(R.string.widget_open) : data.optString("fallback", "GeoAtlas"));
                v.setViewVisibility(R.id.widget_status, View.GONE);
                return v;
            }
            v.setTextViewText(R.id.widget_flag, day.optString("flag", "🌍"));
            v.setTextViewText(R.id.widget_label, data.optString("label", "Land van de dag"));
            v.setTextViewText(R.id.widget_country, day.optString("name", ""));
            // the streak is still alive until (and including) streakUntil
            int streak = today.compareTo(data.optString("streakUntil", "")) <= 0 ? data.optInt("streak", 0) : 0;
            boolean done = today.equals(data.optString("dailyDone", ""));
            String status = (streak > 0 ? "🔥 " + streak + "   " : "") + (done ? data.optString("doneText", "✓") : data.optString("todoText", ""));
            v.setTextViewText(R.id.widget_status, status);
            v.setViewVisibility(R.id.widget_status, View.VISIBLE);
        } catch (Exception e) {
            v.setTextViewText(R.id.widget_flag, "🌍");
            v.setTextViewText(R.id.widget_country, "GeoAtlas");
        }
        return v;
    }
}
