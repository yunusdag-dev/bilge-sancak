package com.bilgesancak.app;

import android.content.res.Configuration;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Bundan alçak yan ekran telefondur; tablette çubuklar yerinde kalır. */
    private static final int PHONE_MAX_HEIGHT_DP = 560;
    private boolean barsHidden = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        ScreenDirectionPlugin.restored = savedInstanceState != null; // arkadaki oyunu telefon kapatmış, oyuncu geri dönüyor
        registerPlugin(ScreenDirectionPlugin.class);
        ScreenDirectionPlugin.apply(this, ScreenDirectionPlugin.saved(this));
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        fitBars(getResources().getConfiguration());
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        fitBars(newConfig);
    }

    /** Oyun doğrudan yan açılırsa çubuklar ancak pencere hazır olunca gizlenebilir; reklamdan dönüşte de yeniden gizlenir. */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) fitBars(getResources().getConfiguration());
    }

    /** Telefon yan dururken ekran alçaktır: saat ve gezinme çubukları gizlenir, kenardan kaydırınca kısa süre görünür. */
    private void fitBars(Configuration config) {
        boolean hide = config.orientation == Configuration.ORIENTATION_LANDSCAPE && config.screenHeightDp < PHONE_MAX_HEIGHT_DP;
        if (!hide && !barsHidden) return;
        barsHidden = hide;
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (hide) bars.hide(WindowInsetsCompat.Type.systemBars());
        else bars.show(WindowInsetsCompat.Type.systemBars());
    }
}
