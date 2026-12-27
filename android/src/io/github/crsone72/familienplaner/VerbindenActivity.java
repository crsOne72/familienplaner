package io.github.crsone72.familienplaner;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** Ziel des Knopfs „Verbinden“ im Planer: familienplaner://verbinden?code=… */
public class VerbindenActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Uri u = getIntent().getData();
        MainActivity.neuerCode = u == null || !u.isHierarchical() ? "" : String.valueOf(u.getQueryParameter("code"));
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }
}
