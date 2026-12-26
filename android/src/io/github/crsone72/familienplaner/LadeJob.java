package io.github.crsone72.familienplaner;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.util.Log;
import java.time.LocalDate;
import org.json.JSONObject;

/** Holt im Hintergrund neue Daten und zeichnet danach alle Widgets neu. */
public class LadeJob extends JobService {
    private static final Object SPERRE = new Object();

    /** sofort: jemand hat auf „Aktualisieren“ getippt. Dann auch ohne Netz nach ein paar Sekunden antworten. */
    static void planen(Context c, boolean sofort) {
        JobInfo.Builder b = new JobInfo.Builder(sofort ? 2 : 1, new ComponentName(c, LadeJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
        if (sofort) b.setOverrideDeadline(8000);
        c.getSystemService(JobScheduler.class).schedule(b.build());
    }

    @Override
    public boolean onStartJob(final JobParameters params) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                laden(LadeJob.this);
                WidgetProvider.zeichnen(LadeJob.this);
                jobFinished(params, false);
            }
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }

    /** Leer, wenn alles geklappt hat, sonst der Grund. Nicht im Hauptthread aufrufen. */
    static String laden(Context c) {
        synchronized (SPERRE) {
            Speicher s = new Speicher(c);
            JSONObject z = s.zugang();
            if (z == null) return "Noch nicht verbunden";
            Firebase f = new Firebase(z);
            try {
                JSONObject daten = f.laden(LocalDate.now(), System.currentTimeMillis());
                if (gleicherZugang(s, z)) s.merken(daten);
                return "";
            } catch (Firebase.Zugangsfehler e) {
                if (gleicherZugang(s, z)) s.fehler(e.getMessage());
                return e.getMessage();
            } catch (Exception e) {
                Log.w("Familienplaner", "Laden: " + e.getClass().getSimpleName());
                return "Keine Verbindung";
            } finally {
                if (!f.neuerSchluessel.isEmpty())
                    try {
                        s.schluesselErneuern(z, f.neuerSchluessel);
                    } catch (org.json.JSONException e) {
                        Log.w("Familienplaner", "Schlüssel nicht erneuert");
                    }
            }
        }
    }

    /** Während des Ladens kann neu verbunden oder getrennt worden sein; dann gehören die Daten nicht mehr hierher. */
    private static boolean gleicherZugang(Speicher s, JSONObject z) {
        JSONObject jetzt = s.zugang();
        return jetzt != null && jetzt.optString("token").equals(z.optString("token"));
    }
}
