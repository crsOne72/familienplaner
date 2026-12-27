package io.github.crsone72.familienplaner;

import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.DialogInterface;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.CompoundButton;
import android.widget.FrameLayout;
import android.widget.Switch;
import android.widget.TextView;
import java.time.LocalDateTime;
import org.json.JSONObject;

/** Verbinden, Vorschau, Widget hinzufügen, trennen. */
public class MainActivity extends Activity implements View.OnClickListener {
    /** Code aus VerbindenActivity, nur im Arbeitsspeicher; null = keiner */
    static String neuerCode;

    private Speicher s;
    private boolean laedt;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        s = new Speicher(this);
        setContentView(R.layout.main);
        for (int id : new int[] {R.id.planer, R.id.einsetzen, R.id.hinzufuegen, R.id.aktualisieren, R.id.trennen}) findViewById(id).setOnClickListener(this);
        Switch alle = findViewById(R.id.alle);
        alle.setChecked(s.alle());
        alle.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override
            public void onCheckedChanged(CompoundButton v, boolean an) {
                s.alle(an);
                WidgetProvider.zeichnen(MainActivity.this);
                zeigen();
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        zeigen();
        String code = neuerCode;
        neuerCode = null;
        if (code != null) fragen(code);
    }

    private void zeigen() {
        boolean verbunden = s.zugang() != null;
        findViewById(R.id.nicht_verbunden).setVisibility(verbunden ? View.GONE : View.VISIBLE);
        findViewById(R.id.verbunden).setVisibility(verbunden ? View.VISIBLE : View.GONE);
        findViewById(R.id.aktualisieren).setEnabled(!laedt);
        if (!verbunden) return;
        boolean neu = !s.fehler().isEmpty();
        ((TextView) findViewById(R.id.status)).setText(laedt ? "Einträge werden geladen …" : neu ? s.fehler() + ": Öffne den Planer und tippe dort unter Familie auf „Verbinden“." : "Verbunden. So sieht dein Widget aus:");
        findViewById(R.id.hinzufuegen).setVisibility(getSystemService(AppWidgetManager.class).isRequestPinAppWidgetSupported() ? View.VISIBLE : View.GONE);
        FrameLayout v = findViewById(R.id.vorschau);
        v.removeAllViews();
        float d = getResources().getDisplayMetrics().density;
        int breite = Math.min(360, getResources().getConfiguration().screenWidthDp - 40);
        View w = new Zeichner(this, LocalDateTime.now(), laedt).bauen(breite, 170).apply(getApplicationContext(), v);
        v.addView(w, new ViewGroup.LayoutParams(Math.round(breite * d), Math.round(170 * d)));
    }

    @Override
    public void onClick(View v) {
        int id = v.getId();
        if (id == R.id.planer) oeffnen(Zeichner.PLANER);
        else if (id == R.id.einsetzen) {
            ClipboardManager z = getSystemService(ClipboardManager.class);
            ClipData c = z.getPrimaryClip();
            CharSequence t = c == null || c.getItemCount() == 0 ? "" : c.getItemAt(0).coerceToText(this);
            if (Speicher.codeLesen(String.valueOf(t)) != null) {
                // Der Code soll nicht in der Zwischenablage liegen bleiben.
                if (Build.VERSION.SDK_INT >= 28) z.clearPrimaryClip();
                else z.setPrimaryClip(ClipData.newPlainText("", ""));
            }
            fragen(String.valueOf(t));
        } else if (id == R.id.hinzufuegen) getSystemService(AppWidgetManager.class).requestPinAppWidget(new ComponentName(this, WidgetProvider.class), null, null);
        else if (id == R.id.aktualisieren) laden(false);
        else if (id == R.id.trennen) {
            new AlertDialog.Builder(this).setTitle("Verbindung trennen?").setMessage("Zugang und gemerkte Einträge werden von diesem Handy gelöscht. Im Planer ändert sich nichts.")
                .setNegativeButton("Abbrechen", null).setPositiveButton("Trennen", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        s.trennen();
                        ((Switch) findViewById(R.id.alle)).setChecked(false);
                        WidgetProvider.zeichnen(MainActivity.this);
                        zeigen();
                    }
                }).show();
        }
    }

    /** Vor dem Verbinden nachfragen: Den Aufruf aus dem Browser könnte auch eine fremde Seite auslösen. */
    private void fragen(String code) {
        final JSONObject z = Speicher.codeLesen(code);
        if (z == null) {
            meldung("Kein Code gefunden", "Öffne im Planer „Familie“ und tippe dort beim Widget noch einmal auf „Verbinden“ oder „Code kopieren“.");
            return;
        }
        new AlertDialog.Builder(this).setTitle("Mit dem Planer verbinden?").setMessage("Nur bestätigen, wenn du gerade selbst im Familienplaner auf „Verbinden“ oder „Code kopieren“ getippt hast.")
            .setNegativeButton("Abbrechen", null).setPositiveButton("Verbinden", new DialogInterface.OnClickListener() {
                @Override
                public void onClick(DialogInterface d, int w) {
                    s.verbinden(z);
                    laden(true);
                }
            }).show();
    }

    private void laden(final boolean erstesMal) {
        laedt = true;
        zeigen();
        new Thread(new Runnable() {
            @Override
            public void run() {
                final String fehler = LadeJob.laden(getApplicationContext());
                WidgetProvider.zeichnen(getApplicationContext());
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        laedt = false;
                        if (isFinishing() || isDestroyed()) return;
                        zeigen();
                        if (!fehler.isEmpty()) meldung("Das hat nicht geklappt", fehler);
                        else if (erstesMal) meldung("Verbunden", "Tippe jetzt auf „Zum Startbildschirm hinzufügen“.");
                    }
                });
            }
        }).start();
    }

    private void meldung(String titel, String text) {
        new AlertDialog.Builder(this).setTitle(titel).setMessage(text).setPositiveButton("OK", null).show();
    }

    private void oeffnen(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException e) {
            meldung("Kein Browser gefunden", url);
        }
    }
}
