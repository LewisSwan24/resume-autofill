package app.raf.dev;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/**
 * The home-screen widget: the next deadlines, tests and interviews. It shows what the app last handed over and moves on
 * by itself at midnight. A tap on a line opens that application. Its data goes when the last widget is taken off.
 */
public class AgendaWidget extends AppWidgetProvider {
    private static final String ACTION_NEW_DAY = "app.raf.dev.action.WIDGET_NEW_DAY";
    private static final int[] ROWS = {
        R.id.agenda_row_1, R.id.agenda_row_2, R.id.agenda_row_3, R.id.agenda_row_4, R.id.agenda_row_5, R.id.agenda_row_6
    };
    private static final int[] DAYS = {
        R.id.agenda_day_1, R.id.agenda_day_2, R.id.agenda_day_3, R.id.agenda_day_4, R.id.agenda_day_5, R.id.agenda_day_6
    };
    private static final int[] TEXTS = {
        R.id.agenda_text_1, R.id.agenda_text_2, R.id.agenda_text_3, R.id.agenda_text_4, R.id.agenda_text_5, R.id.agenda_text_6
    };
    /** Height of the heading with its padding, and of one line, in dp. */
    private static final int HEAD_DP = 52;
    private static final int ROW_DP = 44;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent != null && ACTION_NEW_DAY.equals(intent.getAction())) refreshLater(context);
        else super.onReceive(context, intent);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refreshLater(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        refreshLater(context);
    }

    /** The last widget was taken off: its data goes too. */
    @Override
    public void onDisabled(Context context) {
        PendingIntent pending = newDay(context, PendingIntent.FLAG_NO_CREATE);
        if (pending != null) {
            context.getSystemService(AlarmManager.class).cancel(pending);
            pending.cancel();
        }
        PendingResult result = goAsync();
        Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                synchronized (VaultCrypto.FILES_LOCK) { AgendaStore.delete(app); }
            } finally {
                result.finish();
            }
        }, "raf-widget-off").start();
    }

    /** Opening the sealed file takes the Keystore, which is not for the main thread. */
    private void refreshLater(Context context) {
        PendingResult result = goAsync();
        Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                refresh(app);
            } catch (RuntimeException e) {
                // The next change in the app draws it again.
            } finally {
                result.finish();
            }
        }, "raf-widget").start();
    }

    static int[] placed(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        return manager == null ? new int[0] : manager.getAppWidgetIds(new ComponentName(context, AgendaWidget.class));
    }

    /** Draw every widget from the stored list and wait for the next midnight. */
    static void refresh(Context context) {
        int[] ids = placed(context);
        if (ids.length == 0) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        AgendaStore.Payload payload;
        synchronized (VaultCrypto.FILES_LOCK) { payload = AgendaStore.read(context); }
        for (int id : ids) manager.updateAppWidget(id, draw(context, payload, rowsFor(manager.getAppWidgetOptions(id))));
        long midnight = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        // RTC, not RTC_WAKEUP: nobody looks at a home screen while the phone sleeps.
        context.getSystemService(AlarmManager.class).set(AlarmManager.RTC, midnight + 1000, newDay(context, 0));
    }

    private static int rowsFor(Bundle options) {
        int height = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        if (height <= 0) return 3;
        return Math.max(1, Math.min(ROWS.length, (height - HEAD_DP) / ROW_DP));
    }

    private static RemoteViews draw(Context context, AgendaStore.Payload payload, int rows) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.agenda_widget);
        views.setOnClickPendingIntent(R.id.agenda_root, openApp(context));
        LocalDate now = LocalDate.now();
        List<AgendaStore.Item> next = new ArrayList<>();
        if (payload != null) {
            for (AgendaStore.Item item : payload.items) {
                if (!item.date.isBefore(now) && next.size() < rows) next.add(item);
            }
            views.setTextViewText(R.id.agenda_heading, payload.heading);
        }
        for (int i = 0; i < ROWS.length; i++) {
            if (i >= next.size()) {
                views.setViewVisibility(ROWS[i], View.GONE);
                continue;
            }
            AgendaStore.Item item = next.get(i);
            views.setViewVisibility(ROWS[i], View.VISIBLE);
            views.setTextViewText(DAYS[i], payload.dayOf(item, now));
            views.setTextViewText(TEXTS[i], item.text);
            views.setOnClickPendingIntent(ROWS[i], ReminderScheduler.openIntent(context, item.recordId, IncomingIntents.OPEN_DETAIL));
        }
        views.setViewVisibility(R.id.agenda_none, next.isEmpty() ? View.VISIBLE : View.GONE);
        if (next.isEmpty()) views.setTextViewText(R.id.agenda_none, payload == null ? context.getString(R.string.widget_first) : payload.none);
        return views;
    }

    private static PendingIntent openApp(Context context) {
        Intent intent = new Intent(context, MainActivity.class)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static PendingIntent newDay(Context context, int extraFlags) {
        Intent intent = new Intent(context, AgendaWidget.class).setAction(ACTION_NEW_DAY);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT | extraFlags);
    }
}
