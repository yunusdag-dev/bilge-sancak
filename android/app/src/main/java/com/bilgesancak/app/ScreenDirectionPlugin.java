package com.bilgesancak.app;

import android.app.Activity;
import android.content.Context;
import android.content.pm.ActivityInfo;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Oyuncunun seçtiği ekran yönü. Telefonda da saklanır: oyun, sayfa yüklenmeden doğru yönde açılır. */
@CapacitorPlugin(name = "ScreenDirection")
public class ScreenDirectionPlugin extends Plugin {

    static boolean restored = false;

    private static final String STORE = "ekran";
    private static final String KEY = "yon";

    static int saved(Context context) {
        return toOrientation(context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getString(KEY, "portrait"));
    }

    /** landscape: döndürme kilidi açık olsa da yan durur, iki yana da döner. auto: telefonun kendi ayarı. */
    private static int toOrientation(String direction) {
        if ("landscape".equals(direction)) return ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
        if ("auto".equals(direction)) return ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        return ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
    }

    /** Yön zaten doğruysa (dik oynayan herkeste) hiçbir şey yapmaz. */
    static void apply(Activity activity, int orientation) {
        if (activity.getRequestedOrientation() != orientation) activity.setRequestedOrientation(orientation);
    }

    /** Sayfa, telefonun kapattığı oyuna dönüş için mi yükleniyor? Bir kez doğru der; sonraki yüklemeler normal açılıştır. */
    @PluginMethod
    public void restored(PluginCall call) {
        call.resolve(new JSObject().put("restored", restored));
        restored = false;
    }

    @PluginMethod
    public void set(PluginCall call) {
        String direction = call.getString("direction", "portrait");
        getContext().getSharedPreferences(STORE, Context.MODE_PRIVATE).edit().putString(KEY, direction).apply();
        getActivity().runOnUiThread(() -> {
            apply(getActivity(), toOrientation(direction));
            call.resolve();
        });
    }
}
