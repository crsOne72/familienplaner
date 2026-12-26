package io.github.crsone72.familienplaner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Uhr oder Zeitzone umgestellt: „heute“ kann ein anderer Tag sein. */
public class UhrReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        WidgetProvider.zeichnen(c);
    }
}
