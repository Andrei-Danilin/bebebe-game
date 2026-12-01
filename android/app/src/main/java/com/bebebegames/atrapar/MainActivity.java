package com.bebebegames.atrapar;

import android.os.Bundle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

// SPEC-054 AC 7: the game fills the phone — edge to edge, system bars hidden. A swipe from an edge shows them for a moment and they hide again (transient bars).
// Capacitor's SystemBars plugin ("native" insets, capacitor.config.json) keeps the WebView out of the notch and gives the page env(safe-area-inset-*); hiding is done here because the
// plugin's `hidden` option hides once and leaves a swiped-in bar there. tests/core/app-android.test.mjs pins these lines.
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    }

    // a dialog, the app switcher or the keyboard can bring the bars back: hide them whenever the window has focus again
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }
}
