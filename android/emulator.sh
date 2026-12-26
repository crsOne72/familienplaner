#!/usr/bin/env bash
# Startet die App im laufenden Emulator (adb), prüft die wichtigsten Abläufe und legt Bildschirmfotos in bilder/ ab.
# Aufruf durch .github/workflows/android.yml nach „./bauen.sh probe“.
set -euo pipefail
cd "$(dirname "$0")"
APP=io.github.crsone72.familienplaner
mkdir -p bilder

foto() { sleep "${2:-2}"; adb exec-out screencap -p > "bilder/$1.png"; echo "Foto $1"; }
oberflaeche() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || true; adb exec-out cat /sdcard/u.xml; }
# wartet, bis der Text zu sehen ist
sehen() { local o; for _ in $(seq 20); do o="$(oberflaeche)"; [[ "$o" == *"$1"* ]] && { echo "ok: $1"; return; }; sleep 1; done; foto fehler 0; echo "nicht gefunden: $1" >&2; oberflaeche >&2; exit 1; }
# tippt auf das Element mit genau diesem Text (Groß/klein egal)
tippen() {
  sehen "$1"
  adb shell input tap $(oberflaeche | python3 -c '
import re, sys
for m in re.finditer(r"<node [^>]*>", sys.stdin.read()):
    t = re.search(r"text=\"([^\"]*)\"", m[0])[1]
    if t.lower() == sys.argv[1].lower():
        a, b, c, d = map(int, re.findall(r"\d+", re.search(r"bounds=\"([^\"]*)\"", m[0])[1]))
        print((a + c) // 2, (b + d) // 2)
        break
' "$1")
}

# Ein frisch gestarteter Emulator ist zäh: keine Meldungen „App reagiert nicht“, und kurz zur Ruhe kommen lassen
adb shell settings put global hide_error_dialogs 1
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null || true
adb shell settings put system screen_off_timeout 1800000
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard
sleep 20
if [[ "$(oberflaeche)" == *'text="Wait"'* ]]; then tippen Wait; fi

echo "== 1. Fertige APK: installieren, über den Knopf im Planer verbinden"
adb install -r familienplaner-widget.apk
CODE="FPW1.$(printf '{"token":"falsch","apiKey":"falsch","projekt":"p","familie":"familie","person":"a"}' | base64 -w0 | sed 's/+/%2B/g; s/=/%3D/g; s|/|%2F|g')"
adb shell am start -W -n $APP/.MainActivity
sehen "Planer öffnen"
foto start
adb shell "am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'familienplaner://verbinden?code=$CODE'"
sehen "Mit dem Planer verbinden?"
foto verbinden
tippen "Verbinden"
# Falscher Schlüssel: Firebase lehnt ihn ab. Damit ist auch der Netzzugriff geprüft.
sehen "Bitte neu verbinden"
foto abgelehnt
adb uninstall $APP

echo "== 2. Testfassung mit Beispieldaten"
adb install -r probe.apk
adb shell svc wifi disable; adb shell svc data disable # sonst würde der falsche Schlüssel abgelehnt
python3 - > /tmp/widget.xml <<'PY'
import datetime, html, json, time
h = datetime.date.today()
t = lambda n: (h + datetime.timedelta(n)).isoformat()
b = lambda n: {"tag": (h + datetime.timedelta(n)).day, "monat": (h + datetime.timedelta(n)).month}
wochen = {}
for n, g in [(0, "Linsensuppe"), (1, "Spaghetti Bolognese")]:
    j, w, d = (h + datetime.timedelta(n)).isocalendar()
    wochen.setdefault(f"{j}-W{w:02d}", {"tage": {}})["tage"][str(d - 1)] = {"gericht": g}
daten = {
    "stand": int(time.time() * 1000),
    "personen": [{"k": "a", "col": "#2f6fdd"}, {"k": "b", "col": "#12a594"}],
    "geburtstage": [{"id": "1", "name": "Mia", "jahr": h.year - 18, **b(0)}, {"id": "2", "name": "Onkel Jens", "jahr": 1966, **b(2)}],
    "termine": [
        {"id": "1", "titel": "Zahnarzt", "datum": t(0), "zeit": "22:30", "ende": "23:59", "wer": ["a"]},
        {"id": "2", "titel": "Elternabend in der Schule, bitte pünktlich", "datum": t(1), "zeit": "19:00", "wer": ["b"]},
        {"id": "3", "titel": "Essen bei Oma", "datum": t(2), "zeit": "18:00", "wer": ["a", "b"]},
        {"id": "4", "titel": "Sport", "datum": t(-4), "zeit": "20:00", "wer": ["b"], "wdh": "woche"}],
    "erinnerungen": [{"id": "1", "text": "Geschenke einpacken", "faellig": t(0), "wer": ""}],
    "einkauf": ["Milch", "Brot", "Äpfel", "Kaffee", "Butter"],
    "essen": wochen}
zugang = {"token": "x", "apiKey": "x", "projekt": "p", "familie": "familie", "person": ""}
s = lambda k, v: f'<string name="{k}">{html.escape(json.dumps(v))}</string>'
print("<?xml version='1.0' encoding='utf-8' standalone='yes' ?><map>" + s("zugang", zugang) + s("daten", daten) + "</map>")
PY
adb push /tmp/widget.xml /data/local/tmp/widget.xml >/dev/null
adb shell "run-as $APP mkdir -p shared_prefs; run-as $APP cp /data/local/tmp/widget.xml shared_prefs/widget.xml"
for modus in no yes; do
  adb shell cmd uimode night $modus
  adb shell am start -W -S -n $APP/.Galerie
  foto galerie-$modus 3
done
adb shell cmd uimode night no
adb shell settings put system font_scale 1.3
adb shell am start -W -S -n $APP/.Galerie
foto galerie-gross 3
adb shell settings put system font_scale 1.0

echo "== 3. Widget auf den Startbildschirm legen"
adb shell am start -W -S -n $APP/.MainActivity
sehen "Mia wird 18"
foto app
tippen "Zum Startbildschirm hinzufügen"
sleep 3; foto anheften
tippen "Add to home screen"
sleep 2; adb shell input keyevent KEYCODE_HOME; sleep 3
sehen "Zahnarzt"
foto startbildschirm
echo "== 4. Aktualisieren ohne Netz: Stand bleibt, Anzeige kommt zurück"
adb logcat -d -b crash | tee bilder/abstuerze.txt
if grep -q "$APP" bilder/abstuerze.txt; then echo "Absturz" >&2; exit 1; fi
adb shell am broadcast -n $APP/.WidgetProvider -a $APP.NEU
sleep 15
sehen "Zahnarzt"
foto nach-aktualisieren 0
adb shell cmd uimode night yes
foto startbildschirm-dunkel 4
