package io.github.crsone72.familienplaner;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Prüft Regeln und Abfragen am Computer mit denselben Beispieldaten wie tests/widget.test.mjs. Firestore ist nachgebaut. */
public class PlanTest {
    static int n;

    static void ok(boolean b, String was) {
        if (!b) throw new AssertionError(was);
        n++;
    }

    static JSONObject fs(Object v) throws JSONException {
        JSONObject o = new JSONObject();
        if (v == JSONObject.NULL) return o.put("nullValue", v);
        if (v instanceof Boolean) return o.put("booleanValue", v);
        if (v instanceof Integer || v instanceof Long) return o.put("integerValue", "" + v);
        if (v instanceof Number) return o.put("doubleValue", v);
        if (v instanceof JSONObject) return o.put("mapValue", new JSONObject().put("fields", PlanTest.felder((JSONObject) v)));
        if (v instanceof JSONArray) {
            JSONArray a = (JSONArray) v, l = new JSONArray();
            for (int i = 0; i < a.length(); i++) l.put(fs(a.get(i)));
            return o.put("arrayValue", a.length() == 0 ? new JSONObject() : new JSONObject().put("values", l));
        }
        return o.put("stringValue", v);
    }

    static JSONObject felder(JSONObject v) throws JSONException {
        JSONObject f = new JSONObject();
        for (Iterator<String> k = v.keys(); k.hasNext(); ) {
            String s = k.next();
            if (!s.equals("id")) f.put(s, fs(v.get(s)));
        }
        return f;
    }

    static class Falsch extends Firebase {
        final JSONObject daten;
        int anmeldung = 200, firestore = 200;
        final List<String> andere = new ArrayList<>();

        Falsch(JSONObject daten) throws JSONException {
            super(new JSONObject().put("token", "geheim+/=").put("apiKey", "k").put("projekt", "p").put("familie", "familie"));
            this.daten = daten;
        }

        boolean passt(JSONObject o, JSONObject w) throws JSONException {
            if (w == null) return true;
            JSONObject c = w.optJSONObject("compositeFilter");
            if (c != null) {
                for (int i = 0; i < c.getJSONArray("filters").length(); i++) if (!passt(o, c.getJSONArray("filters").getJSONObject(i))) return false;
                return true;
            }
            JSONObject f = w.getJSONObject("fieldFilter");
            Object a = o.opt(f.getJSONObject("field").getString("fieldPath")), b = wert(f.getJSONObject("value"));
            if (a == null) return false;
            switch (f.getString("op")) {
                case "EQUAL": return a.equals(b);
                case "IN": return b.toString().contains("\"" + a + "\"");
                case "LESS_THAN": return a.toString().compareTo(b.toString()) < 0;
                default: return a.toString().compareTo(b.toString()) >= 0;
            }
        }

        @Override
        Antwort anfrage(String url, String typ, String body, String ausweis) {
            try {
                return antwort(url, body, ausweis);
            } catch (JSONException e) {
                throw new AssertionError(e);
            }
        }

        private Antwort antwort(String url, String body, String ausweis) throws JSONException {
            if (url.startsWith("https://securetoken.googleapis.com/")) {
                ok(body.endsWith("refresh_token=geheim%2B%2F%3D"), "Schlüssel richtig kodiert");
                return new Antwort(anmeldung, "{\"id_token\":\"ausweis\",\"refresh_token\":\"neu\"}");
            }
            ok(ausweis.equals("ausweis"), "Ausweis");
            if (firestore != 200) return new Antwort(firestore, "{}");
            String pfad = url.split("/documents/planer/familie")[1];
            if (pfad.equals(":runQuery")) {
                JSONObject q = new JSONObject(body).getJSONObject("structuredQuery");
                String s = q.getJSONArray("from").getJSONObject(0).getString("collectionId");
                JSONArray out = new JSONArray(), l = daten.optJSONArray(s);
                for (int i = 0; l != null && i < l.length(); i++)
                    if (passt(l.getJSONObject(i), q.optJSONObject("where")))
                        out.put(new JSONObject().put("document", new JSONObject().put("name", "x/" + s + "/" + l.getJSONObject(i).getString("id")).put("fields", PlanTest.felder(l.getJSONObject(i)))));
                if (out.length() == 0) out.put(new JSONObject().put("readTime", "x"));
                return new Antwort(200, out.toString());
            }
            if (body != null) andere.add(url); // Schreibzugriff
            String[] t = pfad.split("/");
            JSONArray l = daten.optJSONArray(t[1]);
            for (int i = 0; l != null && i < l.length(); i++) if (l.getJSONObject(i).getString("id").equals(t[2])) return new Antwort(200, new JSONObject().put("fields", PlanTest.felder(l.getJSONObject(i))).toString());
            return new Antwort(404, "{}");
        }
    }

    static String texte(JSONObject quelle, String jetzt, String person, int max) throws Exception {
        LocalDateTime j = LocalDateTime.parse(jetzt);
        // einmal durch JSON-Text wie im Speicher des Handys
        JSONObject d = new JSONObject(new Falsch(quelle).laden(j.toLocalDate(), 0).toString());
        StringBuilder s = new StringBuilder();
        for (Plan.Zeile z : Plan.zeilen(Plan.vorschau(d, person, j), j.toLocalDate(), max)) s.append(z.zeit.isEmpty() ? "" : z.zeit + " ").append(z.text).append('|');
        Plan.Essen e = Plan.mittag(d, j);
        return s + e.titel + "=" + e.gericht;
    }

    static void gleich(String ist, String soll) {
        ok(ist.equals(soll), "\n ist:  " + ist + "\n soll: " + soll);
    }

    public static void main(String[] a) throws Exception {
        JSONObject f = new JSONObject(new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8"));
        gleich(texte(f, "2026-12-14T08:00", "christian", 6), "Mia wird 18|09:30 Zahnarzt|Kfz-Versicherung kündigen|Mittwoch, 16.|Onkel Jens wird 60|18:00 Weihnachtsessen bei Oma|Mittagessen=Linsensuppe");
        gleich(texte(f, "2026-12-14T08:00", "", 6), "Mia wird 18|09:30 Zahnarzt|Altpapier|Kfz-Versicherung kündigen|Morgen|Messe|Mittagessen=Linsensuppe");
        gleich(texte(f, "2026-12-14T16:00", "christian", 2), "Mia wird 18|Kfz-Versicherung kündigen|Mittagessen morgen=Spaghetti");
        gleich(texte(f, "2026-12-15T08:00", "frau", 3), "19:00 Sport|Altpapier|Mittagessen=Spaghetti");
        gleich(texte(new JSONObject(), "2026-12-14T08:00", "", 6), "Heute nichts mehr|Mittagessen=");
        // läuft schon, über den Jahreswechsel, Woche 53
        JSONObject j = new JSONObject("{termine:[{id:a,titel:Skifahren,datum:'2026-12-28',bis:'2027-01-03',zeit:'09:00',wer:[],wdh:keine}],essen:[{id:'2026-W53',tage:{'4':{gericht:Raclette}}}]}");
        gleich(texte(j, "2027-01-01T12:00", "", 1), "Skifahren|Mittagessen=Raclette");
        ok(Plan.geburtstagAm(new JSONObject("{tag:29,monat:2}"), LocalDate.of(2027, 2, 28)) && Plan.geburtstagAm(new JSONObject("{tag:29,monat:2}"), LocalDate.of(2028, 2, 29)) && !Plan.geburtstagAm(new JSONObject("{tag:29,monat:2}"), LocalDate.of(2028, 2, 28)), "29. Februar");

        Falsch fb = new Falsch(f);
        LocalDate tag = LocalDate.of(2026, 12, 14);
        JSONObject d = fb.laden(tag, 5);
        ok(fb.andere.isEmpty(), "nur lesen");
        ok(fb.neuerSchluessel.equals("neu") && !d.toString().contains("geheim"), "Schlüssel");
        gleich(d.getJSONArray("einkauf").toString(), "[\"Milch\",\"Brot\"]");
        List<Plan.Zeile> l = Plan.vorschau(d, "christian", tag.atTime(9, 45));
        gleich("" + Plan.naechsterWechsel(l, tag.atTime(9, 45)), "2026-12-14T10:00");
        gleich("" + Plan.naechsterWechsel(l, tag.atTime(10, 0)), "2026-12-14T15:00");
        gleich("" + Plan.naechsterWechsel(l, tag.atTime(15, 0)), "2026-12-15T00:01");
        for (int i = 0; i < 2; i++) {
            Falsch x = new Falsch(f);
            if (i == 0) x.anmeldung = 400; else x.firestore = 403;
            try {
                x.laden(tag, 0);
                ok(false, "Fehler erwartet");
            } catch (Firebase.Zugangsfehler e) {
                gleich(e.getMessage(), i == 0 ? "Bitte neu verbinden" : "Kein Zugriff");
            }
        }
        System.out.println("PlanTest: " + n + " Prüfungen ok");
    }
}
