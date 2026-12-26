package io.github.crsone72.familienplaner;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Meldet sich mit dem Schlüssel aus dem Planer an und liest (nur lesend) die Einträge. Gleiche Abfragen wie im iPhone-Widget. */
class Firebase {
    /** Fehler, den nur die Person selbst beheben kann. Der Text steht so im Widget. */
    static final class Zugangsfehler extends Exception {
        Zugangsfehler(String m) {
            super(m);
        }
    }

    static final class Antwort {
        final int status;
        final String text;

        Antwort(int status, String text) {
            this.status = status;
            this.text = text;
        }
    }

    private final JSONObject zugang;
    /** Firebase kann beim Anmelden einen neuen Schlüssel ausgeben; dann steht er hier. */
    String neuerSchluessel = "";
    private String ausweis = "", basis = "";

    Firebase(JSONObject zugang) {
        this.zugang = zugang;
    }

    /** body == null: GET, sonst POST. Im Test überschrieben. */
    Antwort anfrage(String url, String typ, String body, String ausweis) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(15000);
            if (!ausweis.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + ausweis);
            if (body != null) {
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", typ);
                c.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
            }
            int status = c.getResponseCode();
            InputStream in = status < 400 ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; in != null && (n = in.read(b)) > 0; ) out.write(b, 0, n);
            return new Antwort(status, new String(out.toByteArray(), StandardCharsets.UTF_8));
        } finally {
            c.disconnect();
        }
    }

    /* ---------- Firestore-Format in einfaches JSON umwandeln ---------- */
    static Object wert(JSONObject v) throws JSONException {
        if (v.has("mapValue")) return felder(v.getJSONObject("mapValue").optJSONObject("fields"));
        if (v.has("arrayValue")) {
            JSONArray in = v.getJSONObject("arrayValue").optJSONArray("values"), out = new JSONArray();
            for (int i = 0; in != null && i < in.length(); i++) out.put(wert(in.getJSONObject(i)));
            return out;
        }
        if (v.has("integerValue")) return Long.parseLong(v.getString("integerValue"));
        if (v.has("nullValue")) return JSONObject.NULL;
        Iterator<String> k = v.keys();
        return k.hasNext() ? v.get(k.next()) : JSONObject.NULL;
    }

    static JSONObject felder(JSONObject f) throws JSONException {
        JSONObject out = new JSONObject();
        if (f == null) return out;
        for (Iterator<String> k = f.keys(); k.hasNext(); ) {
            String n = k.next();
            out.put(n, wert(f.getJSONObject(n)));
        }
        return out;
    }

    /* ---------- Abfragen ---------- */
    /** Aus dem dauerhaften Schlüssel wird ein Ausweis, der eine Stunde gilt. */
    private void anmelden() throws IOException, JSONException, Zugangsfehler {
        String token = zugang.getString("token");
        Antwort a = anfrage("https://securetoken.googleapis.com/v1/token?key=" + URLEncoder.encode(zugang.getString("apiKey"), "UTF-8"),
            "application/x-www-form-urlencoded", "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(token, "UTF-8"), "");
        if (a.status == 400) throw new Zugangsfehler("Bitte neu verbinden");
        if (a.status != 200) throw new IOException("Anmeldung: " + a.status);
        JSONObject j = new JSONObject(a.text);
        ausweis = j.getString("id_token");
        if (!j.optString("refresh_token").isEmpty() && !token.equals(j.optString("refresh_token"))) neuerSchluessel = j.getString("refresh_token");
    }

    private static void pruefe(int status) throws IOException, Zugangsfehler {
        if (status == 401 || status == 403) throw new Zugangsfehler("Kein Zugriff");
        if (status != 200) throw new IOException("Firestore: " + status);
    }

    private JSONObject doc(String pfad) throws IOException, JSONException, Zugangsfehler {
        Antwort a = anfrage(basis + "/" + pfad, null, null, ausweis);
        if (a.status == 404) return new JSONObject();
        pruefe(a.status);
        return felder(new JSONObject(a.text).optJSONObject("fields"));
    }

    private static JSONObject filter(String feld, String op, Object wert) throws JSONException {
        JSONObject v = new JSONObject();
        if (wert instanceof Boolean) v.put("booleanValue", wert);
        else if (wert instanceof String[]) {
            JSONArray l = new JSONArray();
            for (String s : (String[]) wert) l.put(new JSONObject().put("stringValue", s));
            v.put("arrayValue", new JSONObject().put("values", l));
        } else v.put("stringValue", wert);
        return new JSONObject().put("fieldFilter", new JSONObject().put("field", new JSONObject().put("fieldPath", feld)).put("op", op).put("value", v));
    }

    /** Nur das Nötige laden, das spart Akku und Firestore-Kontingent. */
    private List<JSONObject> suche(String sammlung, JSONObject... filter) throws IOException, JSONException, Zugangsfehler {
        JSONObject q = new JSONObject().put("from", new JSONArray().put(new JSONObject().put("collectionId", sammlung)));
        if (filter.length == 1) q.put("where", filter[0]);
        if (filter.length > 1) {
            JSONArray l = new JSONArray();
            for (JSONObject f : filter) l.put(f);
            q.put("where", new JSONObject().put("compositeFilter", new JSONObject().put("op", "AND").put("filters", l)));
        }
        Antwort a = anfrage(basis + ":runQuery", "application/json", new JSONObject().put("structuredQuery", q).toString(), ausweis);
        pruefe(a.status);
        JSONArray j = new JSONArray(a.text);
        List<JSONObject> out = new ArrayList<>();
        for (int i = 0; i < j.length(); i++) {
            JSONObject d = j.getJSONObject(i).optJSONObject("document");
            if (d == null) continue;
            String name = d.getString("name");
            out.add(felder(d.optJSONObject("fields")).put("id", name.substring(name.lastIndexOf('/') + 1)));
        }
        return out;
    }

    JSONObject laden(LocalDate heute, long stand) throws IOException, JSONException, Zugangsfehler {
        anmelden();
        basis = "https://firestore.googleapis.com/v1/projects/" + zugang.getString("projekt") + "/databases/(default)/documents/planer/"
            + URLEncoder.encode(zugang.getString("familie"), "UTF-8").replace("+", "%20");
        Map<String, JSONObject> termine = new LinkedHashMap<>();
        for (JSONObject e : suche("termine", filter("datum", "GREATER_THAN_OR_EQUAL", heute.toString()), filter("datum", "LESS_THAN", heute.plusDays(Plan.TAGE).toString()))) termine.put(e.getString("id"), e);
        for (JSONObject e : suche("termine", filter("bis", "GREATER_THAN_OR_EQUAL", heute.toString()))) termine.put(e.getString("id"), e);
        for (JSONObject e : suche("termine", filter("wdh", "IN", new String[] {"woche", "monat", "jahr"}))) termine.put(e.getString("id"), e);
        List<JSONObject> einkauf = suche("einkauf", filter("erledigt", "EQUAL", false));
        Collections.sort(einkauf, new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject a, JSONObject b) {
                return Double.compare(a.optDouble("ts", 0), b.optDouble("ts", 0));
            }
        });
        JSONArray zettel = new JSONArray();
        for (JSONObject x : einkauf) if (!Plan.text(x, "text").isEmpty()) zettel.put(Plan.text(x, "text"));
        // Nur Kürzel und Farbe, keine Adressen: mehr braucht das Widget nicht.
        JSONArray l = doc("familie/personen").optJSONArray("list"), personen = new JSONArray();
        for (int i = 0; l != null && i < l.length(); i++) {
            JSONObject p = l.optJSONObject(i);
            if (p != null) personen.put(new JSONObject().put("k", Plan.text(p, "k")).put("col", Plan.text(p, "col")));
        }
        // Heute und die nächsten 3 Tage: So lange zeigt das Widget ohne Netz den gemerkten Stand.
        JSONObject essen = new JSONObject();
        for (int i = 0; i <= 3; i += 3) {
            String w = Plan.woche(heute.plusDays(i));
            if (!essen.has(w)) essen.put(w, doc("essen/" + w));
        }
        return new JSONObject().put("stand", stand).put("termine", new JSONArray(termine.values()))
            .put("erinnerungen", new JSONArray(suche("erinnerungen", filter("erledigt", "EQUAL", false))))
            .put("einkauf", zettel).put("geburtstage", new JSONArray(suche("geburtstage"))).put("personen", personen).put("essen", essen);
    }
}
