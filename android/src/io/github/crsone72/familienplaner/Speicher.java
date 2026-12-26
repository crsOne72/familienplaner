package io.github.crsone72.familienplaner;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/** Zugang, letzter Stand und Einstellung. Liegt im privaten Bereich der App: andere Apps kommen nicht heran, Sicherungen sind ausgeschaltet. */
final class Speicher {
    static final long GUELTIG = 3 * 86400000L; // so lange zeigt das Widget ohne Netz den letzten Stand
    private final SharedPreferences p;

    Speicher(Context c) {
        p = c.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    /** Code aus dem Planer: „FPW1.“ und dahinter der Zugang als Base64. null, wenn es keiner ist. */
    static JSONObject codeLesen(String text) {
        String s = text == null ? "" : text.trim();
        if (!s.startsWith("FPW1.")) return null;
        try {
            JSONObject z = new JSONObject(new String(Base64.decode(s.substring(5), Base64.DEFAULT), StandardCharsets.UTF_8));
            for (String k : new String[] {"token", "apiKey", "projekt", "familie"}) if (z.optString(k).isEmpty()) return null;
            return z;
        } catch (JSONException | IllegalArgumentException e) {
            return null;
        }
    }

    private JSONObject json(String k) {
        try {
            return p.contains(k) ? new JSONObject(p.getString(k, "")) : null;
        } catch (JSONException e) {
            return null;
        }
    }

    JSONObject zugang() {
        return json("zugang");
    }

    void verbinden(JSONObject zugang) {
        p.edit().clear().putString("zugang", zugang.toString()).putBoolean("alle", alle()).commit();
    }

    void trennen() {
        p.edit().clear().commit();
    }

    /** Neuer Schlüssel von Firebase. Nur eintragen, wenn inzwischen nicht neu verbunden oder getrennt wurde. */
    void schluesselErneuern(JSONObject alt, String neu) throws JSONException {
        JSONObject z = zugang();
        if (z != null && z.optString("token").equals(alt.optString("token"))) p.edit().putString("zugang", z.put("token", neu).toString()).commit();
    }

    JSONObject daten() {
        return json("daten");
    }

    void merken(JSONObject daten) {
        p.edit().putString("daten", daten.toString()).remove("fehler").commit();
    }

    /** Fehler, der ein Eingreifen braucht, z. B. „Bitte neu verbinden“; sonst leer */
    String fehler() {
        return p.getString("fehler", "");
    }

    void fehler(String s) {
        p.edit().putString("fehler", s).commit();
    }

    boolean alle() {
        return p.getBoolean("alle", false);
    }

    void alle(boolean an) {
        p.edit().putBoolean("alle", an).commit();
    }

    /** Kürzel der Person, deren Einträge gezeigt werden; leer = ganze Familie */
    String person() {
        JSONObject z = zugang();
        return alle() || z == null ? "" : z.optString("person");
    }
}
