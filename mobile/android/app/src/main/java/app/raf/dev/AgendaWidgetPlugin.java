package app.raf.dev;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

/** The home-screen widget seen from the web UI: is there one, put one there, and what it shows. */
@CapacitorPlugin(name = "AgendaWidget")
public class AgendaWidgetPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @Override
    protected void handleOnDestroy() {
        executor.shutdown();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void status(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        JSObject result = new JSObject();
        result.put("placed", AgendaWidget.placed(getContext()).length > 0);
        result.put("canPin", manager != null && manager.isRequestPinAppWidgetSupported());
        call.resolve(result);
    }

    /** The launcher asks the person where to put it; nothing happens without their yes there. */
    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        boolean asked = false;
        try {
            asked = manager != null && manager.isRequestPinAppWidgetSupported()
                && manager.requestPinAppWidget(new ComponentName(getContext(), AgendaWidget.class), null, null);
        } catch (IllegalStateException e) {
            // Not in the foreground any more.
        }
        JSObject result = new JSObject();
        result.put("asked", asked);
        call.resolve(result);
    }

    /** Store what the widget shows and draw it. Without a widget on the home screen nothing is stored. */
    @PluginMethod
    public void sync(PluginCall call) {
        JSObject data = call.getData();
        try {
            if (AgendaStore.parse(data) == null) {
                call.reject("bad_args");
                return;
            }
        } catch (JSONException | RuntimeException e) {
            call.reject("bad_args");
            return;
        }
        Context context = getContext().getApplicationContext();
        try {
            executor.execute(() -> {
                try {
                    boolean placed = AgendaWidget.placed(context).length > 0;
                    synchronized (VaultCrypto.FILES_LOCK) {
                        if (placed) AgendaStore.write(context, data);
                        else AgendaStore.delete(context);
                    }
                    AgendaWidget.refresh(context);
                    JSObject result = new JSObject();
                    result.put("placed", placed);
                    call.resolve(result);
                } catch (Exception e) {
                    call.reject("sync_failed");
                }
            });
        } catch (RejectedExecutionException e) {
            call.reject("sync_failed");
        }
    }
}
