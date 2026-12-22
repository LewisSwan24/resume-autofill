package app.raf.dev;

import android.app.Activity;
import android.os.Bundle;
import android.view.WindowManager;
import android.widget.EditText;

/**
 * Debug builds only, for the device tests: a text field shown over the lock screen, standing in for a quick reply, so
 * that a test can see what the resume keyboard shows while the phone is locked.
 */
public class DebugLockedFieldActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setShowWhenLocked(true);
        setTurnScreenOn(true);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        EditText field = new EditText(this);
        field.setContentDescription("debug-locked-field");
        setContentView(field);
        field.requestFocus();
    }
}
