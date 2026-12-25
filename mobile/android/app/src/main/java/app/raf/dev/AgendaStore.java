package app.raf.dev;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

/**
 * What the home-screen widget shows, sealed in {@code files/agenda.enc} with {@link VaultCrypto}. It exists only while a
 * widget is on the home screen. Every word was rendered by the web UI in the person's language.
 *
 * JSON: {"v":1, "heading", "none", "today", "tomorrow", "items":[{recordId, date, day, time, text}]}
 */
final class AgendaStore {
    static final String FILE_NAME = "agenda.enc";
    static final int MAX_ITEMS = 40;
    static final int MAX_TEXT = 200;
    private static final int VERSION = 1;

    static final class Item {
        final String recordId;
        final LocalDate date;
        /** The date in words, for a day that is neither today nor tomorrow. */
        final String day;
        final String time;
        final String text;

        Item(String recordId, LocalDate date, String day, String time, String text) {
            this.recordId = recordId;
            this.date = date;
            this.day = day;
            this.time = time;
            this.text = text;
        }
    }

    static final class Payload {
        final String heading;
        final String none;
        final String today;
        final String tomorrow;
        final List<Item> items;

        Payload(String heading, String none, String today, String tomorrow, List<Item> items) {
            this.heading = heading;
            this.none = none;
            this.today = today;
            this.tomorrow = tomorrow;
            this.items = items;
        }

        String dayOf(Item item, LocalDate now) {
            String day = item.date.equals(now) ? today : item.date.equals(now.plusDays(1)) ? tomorrow : item.day;
            return item.time.isEmpty() ? day : day + " " + item.time;
        }
    }

    private AgendaStore() {}

    private static File file(Context context) {
        return new File(context.getFilesDir(), FILE_NAME);
    }

    /** Null when nothing is stored or it cannot be opened. */
    static Payload read(Context context) {
        try {
            byte[] data = VaultCrypto.readSealed(file(context));
            return data == null ? null : parse(new JSONObject(new String(data, StandardCharsets.UTF_8)));
        } catch (Exception e) {
            return null;
        }
    }

    static void write(Context context, JSONObject checked) throws Exception {
        VaultCrypto.writeSealed(file(context), checked.toString().getBytes(StandardCharsets.UTF_8));
    }

    static void delete(Context context) {
        VaultCrypto.deleteSealed(file(context));
    }

    static boolean exists(Context context) {
        return VaultCrypto.sealedExists(file(context));
    }

    /** The payload, or null when anything is missing, too long or malformed. */
    static Payload parse(JSONObject root) throws JSONException {
        if (root.optInt("v") != VERSION) return null;
        String heading = root.optString("heading");
        String none = root.optString("none");
        String today = root.optString("today");
        String tomorrow = root.optString("tomorrow");
        JSONArray array = root.getJSONArray("items");
        if (!fits(heading) || !fits(none) || !fits(today) || !fits(tomorrow) || array.length() > MAX_ITEMS) return null;
        List<Item> items = new ArrayList<>();
        for (int i = 0; i < array.length(); i++) {
            JSONObject o = array.getJSONObject(i);
            String recordId = o.optString("recordId");
            String day = o.optString("day");
            String time = o.optString("time");
            String text = o.optString("text");
            if (!IncomingIntents.validRecordId(recordId) || !fits(day) || !fits(text) || time.length() > 5) return null;
            try {
                items.add(new Item(recordId, LocalDate.parse(o.optString("date")), day, time, text));
            } catch (DateTimeParseException e) {
                return null;
            }
        }
        return new Payload(heading, none, today, tomorrow, items);
    }

    private static boolean fits(String s) {
        return !s.isEmpty() && s.length() <= MAX_TEXT;
    }
}
