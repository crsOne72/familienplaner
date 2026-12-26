package io.github.crsone72.familienplaner;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.time.LocalDateTime;
import java.time.ZoneId;

/**
 * Android ruft onUpdate alle 30 Minuten auf (res/xml/widget_info.xml), dazu nach dem Hinzufügen und nach einem Neustart.
 * Dann wird sofort der gemerkte Stand gezeichnet und im Hintergrund neu geladen.
 */
public class WidgetProvider extends AppWidgetProvider {
    static final String NEU = "io.github.crsone72.familienplaner.NEU", ZEICHNEN = "io.github.crsone72.familienplaner.ZEICHNEN";

    @Override
    public void onReceive(Context c, Intent i) {
        if (NEU.equals(i.getAction())) {
            zeichnen(c, true);
            LadeJob.planen(c, true);
        } else if (ZEICHNEN.equals(i.getAction())) zeichnen(c);
        else super.onReceive(c, i);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        zeichnen(c);
        LadeJob.planen(c, false);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        zeichnen(c);
    }

    @Override
    public void onDisabled(Context c) {
        c.getSystemService(AlarmManager.class).cancel(wecker(c));
    }

    static void zeichnen(Context c) {
        zeichnen(c, false);
    }

    private static void zeichnen(Context c, boolean laedt) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetProvider.class));
        if (ids.length == 0) return;
        LocalDateTime jetzt = LocalDateTime.now();
        Zeichner z = new Zeichner(c, jetzt, laedt);
        for (int id : ids) {
            Bundle o = m.getAppWidgetOptions(id);
            int minW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), maxW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH);
            int minH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT), maxH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            if (minW <= 0 || maxW <= 0 || minH <= 0 || maxH <= 0) m.updateAppWidget(id, z.bauen(320, 150)); // Größe noch unbekannt
            // Querformat ist breit und niedrig, Hochformat schmal und hoch. Der Startbildschirm nimmt, was gerade passt.
            else m.updateAppWidget(id, new RemoteViews(z.bauen(maxW, minH), z.bauen(minW, maxH)));
        }
        // Weckt das Handy nicht auf: Ist es aus, wird beim nächsten Einschalten gezeichnet.
        c.getSystemService(AlarmManager.class).set(AlarmManager.RTC, z.wechsel.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), wecker(c));
    }

    private static PendingIntent wecker(Context c) {
        return PendingIntent.getBroadcast(c, 1, new Intent(c, WidgetProvider.class).setAction(ZEICHNEN), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
