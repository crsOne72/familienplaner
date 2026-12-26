package io.github.crsone72.familienplaner;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Baut die Anzeige: schmal (ab 2×2 Felder), breit (4×2) und hoch (4×3 und größer). Farben und Dunkelmodus stehen in res/values. */
final class Zeichner {
    static final String PLANER = "https://crsone72.github.io/familienplaner/";
    /** Zeilenhöhe im Verhältnis zur Schriftgröße, mit etwas Luft für andere Schriftarten */
    private static final float ZEILE = 1.2f;
    private static final int RAND = 14;

    private final Context c;
    private final LocalDateTime jetzt;
    private final JSONObject daten;
    private final List<Plan.Zeile> liste;
    private final String fehler, stand;
    private final boolean verbunden, laedt;
    /** Große Schrift aus den Handy-Einstellungen gilt auch hier, bis zu einem Drittel größer. */
    private final float f;
    /** Zeitpunkt, zu dem neu gezeichnet werden muss */
    final LocalDateTime wechsel;

    Zeichner(Context c, LocalDateTime jetzt, boolean laedt) {
        this.c = c;
        this.jetzt = jetzt;
        this.laedt = laedt;
        f = Math.max(0.85f, Math.min(1.3f, c.getResources().getConfiguration().fontScale));
        Speicher s = new Speicher(c);
        JSONObject d = s.daten();
        long ms = jetzt.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), alt = d == null ? 0 : ms - d.optLong("stand");
        verbunden = s.zugang() != null && s.fehler().isEmpty();
        String grund = "";
        if (s.zugang() == null) grund = "Noch nicht verbunden";
        else if (!s.fehler().isEmpty()) grund = s.fehler();
        else if (d == null) grund = "Wird geladen …";
        else if (alt > Speicher.GUELTIG) grund = "Keine Verbindung";
        fehler = grund;
        daten = grund.isEmpty() ? d : null;
        liste = daten == null ? new ArrayList<Plan.Zeile>() : Plan.vorschau(daten, s.person(), jetzt);
        wechsel = Plan.naechsterWechsel(liste, jetzt);
        String t = "";
        if (laedt) t = "Lädt …";
        else if (daten != null && alt > 2 * 3600000L) {
            LocalDateTime von = LocalDateTime.ofInstant(Instant.ofEpochMilli(d.optLong("stand")), ZoneId.systemDefault());
            t = "Stand " + (von.toLocalDate().equals(jetzt.toLocalDate()) ? "" : Plan.WD[von.getDayOfWeek().getValue() - 1] + " ") + Plan.hm(von.toLocalTime());
        }
        stand = t;
    }

    /** Breite und Höhe in dp */
    RemoteViews bauen(int w, int h) {
        if (daten == null) return hinweis();
        Plan.Essen essen = Plan.mittag(daten, jetzt);
        String gericht = essen.gericht.isEmpty() ? "noch offen" : essen.gericht;
        float platz = h - 2 * RAND;
        RemoteViews v;
        if (h >= 260 && w >= 180) {
            v = new RemoteViews(c.getPackageName(), R.layout.widget_hoch);
            kopf(v, 40);
            text(v, R.id.monat, stand.isEmpty() ? Plan.MON[jetzt.getMonthValue() - 1] + " " + jetzt.getYear() : stand, 12);
            JSONArray z = daten.optJSONArray("einkauf");
            int n = z == null ? 0 : z.length();
            StringBuilder zettel = new StringBuilder();
            for (int i = 0; i < n; i++) zettel.append(i > 0 ? ", " : "").append(z.optString(i));
            text(v, R.id.essen_titel, essen.titel, 11);
            text(v, R.id.essen, gericht, 14);
            text(v, R.id.einkauf_titel, n > 0 ? "Einkaufszettel · " + n : "Einkaufszettel", 11);
            text(v, R.id.einkauf, n > 0 ? zettel.toString() : "Alles eingekauft", 14);
            v.setOnClickPendingIntent(R.id.essen_feld, planer("#essen", 11));
            v.setOnClickPendingIntent(R.id.einkauf_feld, planer("#einkauf", 12));
            tage(v, platz - (12 + 40 + 11 + 14 + 11 + 14) * f * ZEILE - 26, 14, 6);
        } else if (w >= 250) {
            v = new RemoteViews(c.getPackageName(), R.layout.widget_breit);
            kopf(v, 38);
            text(v, R.id.essen_titel, stand.isEmpty() ? essen.titel : stand, 11);
            text(v, R.id.essen, gericht, 13);
            v.setOnClickPendingIntent(R.id.essen_feld, planer("#essen", 11));
            tage(v, platz, 13, 5);
        } else {
            v = new RemoteViews(c.getPackageName(), R.layout.widget_schmal);
            kopf(v, 30);
            String unten = !stand.isEmpty() ? stand : essen.gericht.isEmpty() ? "" : essen.kurz + ": " + essen.gericht;
            float rest = platz - (12 + 30) * f * ZEILE - 4;
            // Wird es eng (große Schrift, kleines Feld), sind die Termine wichtiger als das Essen.
            if (rest - 11 * f * ZEILE - 4 < 12 * f * ZEILE) unten = "";
            text(v, R.id.essen, unten, 11);
            v.setViewVisibility(R.id.essen, unten.isEmpty() ? View.GONE : View.VISIBLE);
            tage(v, unten.isEmpty() ? rest : rest - 11 * f * ZEILE - 4, 12, 4);
        }
        v.setOnClickPendingIntent(android.R.id.background, planer("", 10));
        v.setOnClickPendingIntent(R.id.neu, PendingIntent.getBroadcast(c, 2, new Intent(c, WidgetProvider.class).setAction(WidgetProvider.NEU), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }

    private RemoteViews hinweis() {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_hinweis);
        v.setTextViewText(R.id.text, laedt ? "Lädt …" : fehler);
        v.setTextViewText(R.id.tipp, verbunden ? "Antippen zum Aktualisieren" : "Antippen zum Einrichten");
        v.setOnClickPendingIntent(android.R.id.background, verbunden
            ? PendingIntent.getBroadcast(c, 2, new Intent(c, WidgetProvider.class).setAction(WidgetProvider.NEU), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)
            : PendingIntent.getActivity(c, 3, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }

    private void kopf(RemoteViews v, int gross) {
        text(v, R.id.wochentag, Plan.WDL[jetzt.getDayOfWeek().getValue() - 1], 12);
        text(v, R.id.tag, "" + jetzt.getDayOfMonth(), gross);
    }

    private void text(RemoteViews v, int id, String t, float dp) {
        v.setTextViewText(id, t);
        v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, dp * f);
    }

    private void tage(RemoteViews v, float platz, int dp, int abstand) {
        int max = Math.max(1, (int) ((platz + abstand) / (dp * f * ZEILE + abstand)));
        v.removeAllViews(R.id.liste);
        for (Plan.Zeile x : Plan.zeilen(liste, jetzt.toLocalDate(), max)) v.addView(R.id.liste, zeile(x, dp, abstand));
    }

    private RemoteViews zeile(Plan.Zeile x, int dp, int abstand) {
        RemoteViews r;
        if (x.art == Plan.Art.KOPF || x.art == Plan.Art.LEER) {
            r = new RemoteViews(c.getPackageName(), x.art == Plan.Art.KOPF ? R.layout.zeile_kopf : R.layout.zeile_leer);
            text(r, R.id.text, x.text, x.art == Plan.Art.KOPF ? dp - 1 : dp);
        } else {
            r = new RemoteViews(c.getPackageName(), R.layout.zeile);
            // Punkt: Farbe der Person, schwarz = gemeinsam, orange = Geburtstag; Ring = Erinnerung
            if (x.art == Plan.Art.GEBURTSTAG) r.setImageViewResource(R.id.punkt, R.drawable.punkt_orange);
            else if (x.art == Plan.Art.ERINNERUNG) r.setImageViewResource(R.id.punkt, R.drawable.ring);
            else if (x.farbe.matches("#[0-9a-fA-F]{6}")) r.setInt(R.id.punkt, "setColorFilter", Color.parseColor(x.farbe));
            r.setViewVisibility(R.id.zeit, x.zeit.isEmpty() ? View.GONE : View.VISIBLE);
            text(r, R.id.zeit, x.zeit, dp);
            text(r, R.id.text, x.text, dp);
        }
        r.setViewPadding(R.id.zeile, 0, 0, 0, Math.round(abstand * c.getResources().getDisplayMetrics().density));
        return r;
    }

    private PendingIntent planer(String bereich, int nr) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(PLANER + bereich)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, nr, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
