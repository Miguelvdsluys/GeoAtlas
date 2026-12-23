package com.geoatlas.game;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.PlayGamesSdk;

/**
 * Google Play Games Services (v2): sign-in happens automatically when the app starts; the web app reports
 * unlocked badges as Play Games achievements and can open the Play Games achievements screen.
 */
@CapacitorPlugin(name = "PlayGames")
public class PlayGamesPlugin extends Plugin {
    @Override
    public void load() {
        PlayGamesSdk.initialize(getContext());
    }

    /** Whether the player is signed in to Play Games (the automatic sign-in at start-up). */
    @PluginMethod
    public void isAuthenticated(PluginCall call) {
        PlayGames.getGamesSignInClient(getActivity()).isAuthenticated().addOnCompleteListener(task -> {
            JSObject res = new JSObject();
            res.put("authenticated", task.isSuccessful() && task.getResult().isAuthenticated());
            call.resolve(res);
        });
    }

    /** Manual sign-in, for players who skipped the automatic one. */
    @PluginMethod
    public void signIn(PluginCall call) {
        PlayGames.getGamesSignInClient(getActivity()).signIn().addOnCompleteListener(task -> {
            JSObject res = new JSObject();
            res.put("authenticated", task.isSuccessful() && task.getResult().isAuthenticated());
            call.resolve(res);
        });
    }

    /** Unlocks one achievement; unlocking an achievement that is already unlocked does nothing. */
    @PluginMethod
    public void unlock(PluginCall call) {
        String id = call.getString("id");
        if (id == null || id.isEmpty()) { call.reject("Missing achievement id"); return; }
        PlayGames.getAchievementsClient(getActivity()).unlock(id);
        call.resolve();
    }

    /** Opens the Play Games achievements screen. */
    @PluginMethod
    public void showAchievements(PluginCall call) {
        PlayGames.getAchievementsClient(getActivity()).getAchievementsIntent()
            .addOnSuccessListener(intent -> startActivityForResult(call, intent, "onAchievementsClosed"))
            .addOnFailureListener(e -> call.reject(e.getMessage() != null ? e.getMessage() : "Play Games not available"));
    }

    @ActivityCallback
    private void onAchievementsClosed(PluginCall call, ActivityResult result) {
        if (call != null) call.resolve();
    }
}
