package io.github.crsone72.familienplaner;

import android.app.Activity;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.FrameLayout;
import java.time.LocalDateTime;

/** Nur in der Testfassung: zeigt das Widget in allen Größen, damit emulator.sh sie fotografieren kann. */
public class Galerie extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        FrameLayout f = new FrameLayout(this);
        f.setBackgroundColor(0xff7d8a99);
        float d = getResources().getDisplayMetrics().density;
        // Breite, Höhe, links, oben (dp)
        int[][] g = {{180, 170, 10, 50}, {160, 120, 210, 50}, {380, 170, 10, 235}, {380, 360, 10, 420}};
        for (int[] x : g) {
            FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(Math.round(x[0] * d), Math.round(x[1] * d), Gravity.TOP | Gravity.START);
            p.leftMargin = Math.round(x[2] * d);
            p.topMargin = Math.round(x[3] * d);
            f.addView(new Zeichner(this, LocalDateTime.now(), false).bauen(x[0], x[1]).apply(getApplicationContext(), f), p);
        }
        setContentView(f);
    }
}
