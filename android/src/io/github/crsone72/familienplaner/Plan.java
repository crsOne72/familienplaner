package io.github.crsone72.familienplaner;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.IsoFields;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Was steht an? Dieselben Regeln wie im iPhone-Widget (widget/familienplaner-widget.js): Wer dort etwas ändert, ändert es auch hier.
 * Ohne Android-Klassen, damit test/PlanTest.java es am Computer prüfen kann.
 */
final class Plan {
    static final int TAGE = 7; // so weit schaut das Widget voraus
    static final String[] WD = {"Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"};
    static final String[] WDL = {"Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"};
    static final String[] MON = {"Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"};

    enum Art { TERMIN, ERINNERUNG, GEBURTSTAG, KOPF, LEER }

    static final class Zeile {
        final Art art;
        final LocalDate tag;
        final String zeit, text, farbe, bis;

        Zeile(Art art, LocalDate tag, String zeit, String text, String farbe, String bis) {
            this.art = art;
            this.tag = tag;
            this.zeit = zeit;
            this.text = text;
            this.farbe = farbe;
            this.bis = bis;
        }
    }

    static final class Essen {
        final String titel, kurz, gericht;

        Essen(String titel, String kurz, String gericht) {
            this.titel = titel;
            this.kurz = kurz;
            this.gericht = gericht;
        }
    }

    private Plan() {}

    /* ---------- Werte lesen ---------- */
    static String text(JSONObject o, String k) {
        return o == null || o.isNull(k) ? "" : o.optString(k, "").trim();
    }

    /** Datum JJJJ-MM-TT oder null */
    static LocalDate datum(JSONObject o, String k) {
        String s = text(o, k);
        if (!s.matches("\\d{4}-\\d{2}-\\d{2}")) return null;
        try {
            return LocalDate.parse(s);
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** Uhrzeit HH:MM oder leer */
    static String zeit(JSONObject o, String k) {
        String s = text(o, k);
        return s.matches("([01]\\d|2[0-3]):[0-5]\\d") ? s : "";
    }

    /** „wer“ ist bei Terminen eine Liste, bei Erinnerungen ein einzelnes Kürzel. */
    static List<String> wer(JSONObject o) {
        List<String> out = new ArrayList<>();
        JSONArray a = o.optJSONArray("wer");
        if (a == null) {
            if (!text(o, "wer").isEmpty()) out.add(text(o, "wer"));
            return out;
        }
        for (int i = 0; i < a.length(); i++) if (!a.isNull(i) && !a.optString(i).isEmpty()) out.add(a.optString(i));
        return out;
    }

    private static List<JSONObject> liste(JSONObject daten, String k) {
        List<JSONObject> out = new ArrayList<>();
        JSONArray a = daten.optJSONArray(k);
        for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) out.add(a.optJSONObject(i));
        return out;
    }

    static String pad(int n) {
        return n < 10 ? "0" + n : "" + n;
    }

    static String hm(LocalTime t) {
        return pad(t.getHour()) + ":" + pad(t.getMinute());
    }

    /** Dokument-Name im Essensplan, z. B. 2026-W52 (wie wkId() in js/core/util.js) */
    static String woche(LocalDate d) {
        return d.get(IsoFields.WEEK_BASED_YEAR) + "-W" + pad(d.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR));
    }

    /* ---------- Regeln ---------- */
    private static String wdh(JSONObject e) {
        String w = text(e, "wdh");
        return w.isEmpty() ? "keine" : w;
    }

    /** wie occ() in js/core/termine.js */
    static boolean findetStatt(JSONObject e, LocalDate d) {
        LocalDate a = datum(e, "datum"), bis = datum(e, "bis");
        if (a == null || d.isBefore(a)) return false;
        switch (wdh(e)) {
            case "keine":
                return !d.isAfter(bis != null && !bis.isBefore(a) ? bis : a);
            case "woche":
                return a.getDayOfWeek() == d.getDayOfWeek();
            case "monat":
                return a.getDayOfMonth() == d.getDayOfMonth();
            case "jahr":
                return a.getDayOfMonth() == d.getDayOfMonth() && a.getMonth() == d.getMonth();
            default:
                return false;
        }
    }

    /** Der 29. Februar zählt in anderen Jahren als 28. (wie bdIn() in js/core/geburtstage.js) */
    static boolean geburtstagAm(JSONObject b, LocalDate d) {
        int tag = b.optInt("tag"), monat = b.optInt("monat");
        if (tag == 29 && monat == 2 && !d.isLeapYear()) tag = 28;
        return d.getDayOfMonth() == tag && d.getMonthValue() == monat;
    }

    /** Ende als Uhrzeit; ohne Ende eine Stunde nach Beginn. Geht er über Mitternacht, gilt er bis 24 Uhr. */
    private static String endzeit(JSONObject e, String beginn) {
        String ende = zeit(e, "ende");
        if (!ende.isEmpty()) return ende.compareTo(beginn) > 0 ? ende : "24:00";
        int h = Integer.parseInt(beginn.substring(0, 2)) + 1;
        return h > 23 ? "24:00" : pad(h) + beginn.substring(2);
    }

    private static boolean fuer(JSONObject o, String person) {
        List<String> w = wer(o);
        return person.isEmpty() || w.isEmpty() || w.contains(person);
    }

    private static String farbe(JSONObject daten, JSONObject e) {
        List<String> w = wer(e);
        if (w.size() == 1) for (JSONObject p : liste(daten, "personen")) if (w.get(0).equals(text(p, "k"))) return text(p, "col");
        return "";
    }

    /**
     * Liste ab jetzt, je Tag Geburtstage, Termine, Erinnerungen. Vergangenes von heute fällt weg.
     * person: Kürzel oder leer für die ganze Familie
     */
    static List<Zeile> vorschau(JSONObject daten, String person, LocalDateTime jetzt) {
        LocalDate heute = jetzt.toLocalDate();
        String uhr = hm(jetzt.toLocalTime());
        List<JSONObject> erinnerungen = liste(daten, "erinnerungen");
        Collections.sort(erinnerungen, new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject a, JSONObject b) {
                return text(a, "faellig").compareTo(text(b, "faellig"));
            }
        });
        List<Zeile> out = new ArrayList<>();
        for (int i = 0; i < TAGE; i++) {
            LocalDate d = heute.plusDays(i);
            for (JSONObject b : liste(daten, "geburtstage"))
                if (!text(b, "name").isEmpty() && geburtstagAm(b, d)) {
                    int jahr = b.optInt("jahr"), alter = jahr > 1800 ? d.getYear() - jahr : 0;
                    out.add(new Zeile(Art.GEBURTSTAG, d, "", text(b, "name") + (alter > 0 ? " wird " + alter : " hat Geburtstag"), "", ""));
                }
            List<Zeile> termine = new ArrayList<>();
            for (JSONObject e : liste(daten, "termine")) {
                if (text(e, "titel").isEmpty() || !findetStatt(e, d) || !fuer(e, person)) continue;
                LocalDate von = datum(e, "datum"), bis = datum(e, "bis");
                boolean mehrtaegig = wdh(e).equals("keine") && bis != null && bis.isAfter(von);
                String zeit = !e.optBoolean("ganz") && (!mehrtaegig || d.equals(von)) ? zeit(e, "zeit") : "";
                String ende = !zeit.isEmpty() && !mehrtaegig ? endzeit(e, zeit) : "";
                if (i == 0 && !ende.isEmpty() && ende.compareTo(uhr) <= 0) continue;
                termine.add(new Zeile(Art.TERMIN, d, zeit, text(e, "titel"), farbe(daten, e), ende));
            }
            Collections.sort(termine, new Comparator<Zeile>() {
                @Override
                public int compare(Zeile a, Zeile b) {
                    return a.zeit.compareTo(b.zeit);
                }
            });
            out.addAll(termine);
            for (JSONObject r : erinnerungen) {
                LocalDate f = datum(r, "faellig");
                if (r.optBoolean("erledigt") || f == null || !fuer(r, person)) continue;
                if (i == 0 ? f.isAfter(d) : !f.equals(d)) continue;
                out.add(new Zeile(Art.ERINNERUNG, d, f.equals(d) ? zeit(r, "zeit") : "", text(r, "text"), "", ""));
            }
        }
        return out;
    }

    /** Bis 15 Uhr das Essen von heute, danach das von morgen */
    static Essen mittag(JSONObject daten, LocalDateTime jetzt) {
        boolean morgen = jetzt.getHour() >= 15;
        LocalDate d = jetzt.toLocalDate().plusDays(morgen ? 1 : 0);
        JSONObject essen = daten.optJSONObject("essen"), w = essen == null ? null : essen.optJSONObject(woche(d)), tage = w == null ? null : w.optJSONObject("tage");
        JSONObject m = tage == null ? null : tage.optJSONObject("" + (d.getDayOfWeek().getValue() - DayOfWeek.MONDAY.getValue()));
        return new Essen(morgen ? "Mittagessen morgen" : "Mittagessen", morgen ? "Morgen" : "Mittags", text(m, "gericht"));
    }

    static String tagName(LocalDate d, LocalDate heute) {
        if (d.equals(heute)) return "Heute";
        if (d.equals(heute.plusDays(1))) return "Morgen";
        return WDL[d.getDayOfWeek().getValue() - 1] + ", " + d.getDayOfMonth() + ".";
    }

    /** Zeilen mit Tagesüberschriften, höchstens max. Eine Überschrift steht nie allein am Ende. */
    static List<Zeile> zeilen(List<Zeile> liste, LocalDate heute, int max) {
        List<Zeile> out = new ArrayList<>();
        LocalDate tag = heute;
        if (liste.isEmpty() || !liste.get(0).tag.equals(heute)) out.add(new Zeile(Art.LEER, heute, "", "Heute nichts mehr", "", ""));
        for (Zeile x : liste) {
            boolean neu = !x.tag.equals(tag);
            if (out.size() + (neu ? 2 : 1) > max) break;
            if (neu) out.add(new Zeile(Art.KOPF, x.tag, "", tagName(x.tag, heute), "", ""));
            tag = x.tag;
            out.add(x);
        }
        return out;
    }

    /** Wann ändert sich die Anzeige von selbst? Wenn ein Termin endet, um 15 Uhr (Essen) oder kurz nach Mitternacht. */
    static LocalDateTime naechsterWechsel(List<Zeile> liste, LocalDateTime jetzt) {
        LocalDate heute = jetzt.toLocalDate();
        LocalDateTime t = heute.plusDays(1).atTime(0, 1), drei = heute.atTime(15, 0);
        if (drei.isAfter(jetzt)) t = drei;
        for (Zeile x : liste)
            if (x.tag.equals(heute) && !x.bis.isEmpty() && !x.bis.equals("24:00")) {
                LocalDateTime e = heute.atTime(LocalTime.parse(x.bis));
                if (e.isAfter(jetzt) && e.isBefore(t)) t = e;
            }
        return t;
    }
}
