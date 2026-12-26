#!/usr/bin/env bash
# Baut familienplaner-widget.apk ohne Android Studio, nur mit Paketen aus Ubuntu und einer Datei von Maven Central.
#   einmalig: sudo apt-get install aapt apksigner zipalign dalvik-exchange openjdk-21-jdk-headless
#   ./bauen.sh test   nur übersetzen und die Regeln prüfen
#   ./bauen.sh probe  Testfassung probe.apk mit Galerie.java für emulator.sh, mit Wegwerfschlüssel
#   ./bauen.sh        zusätzlich die signierte APK schreiben; braucht SCHLUESSEL (Pfad zur .p12) und SCHLUESSEL_PASS
# Kein Lambda und keine Methodenreferenz im Code: dalvik-exchange kann sie nicht übersetzen.
set -euo pipefail
cd "$(dirname "$0")"
V=13-robolectric-9030017
SHA=6f1de3639fb19379abaa68b9f29d10cd6653047f
JAR="${XDG_CACHE_HOME:-$HOME/.cache}/fp-android/android-all-$V.jar"   # Android 13: Klassen und Ressourcen (neuere kann aapt nicht lesen)
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

if ! echo "$SHA  $JAR" | sha1sum -c --status 2>/dev/null; then
  mkdir -p "$(dirname "$JAR")"
  curl -fsSL --retry 8 --retry-all-errors --retry-delay 8 -o "$JAR" "https://repo1.maven.org/maven2/org/robolectric/android-all/$V/android-all-$V.jar"
  echo "$SHA  $JAR" | sha1sum -c --status
fi

mkdir -p "$OUT"/{gen,classes,test}
ZIEL=familienplaner-widget.apk QUELLEN=src DEBUG= MANIFEST=AndroidManifest.xml
if [ "${1:-}" = probe ]; then
  ZIEL=probe.apk QUELLEN="src test/Galerie.java" DEBUG=--debug-mode MANIFEST="$OUT/AndroidManifest.xml"
  sed 's|</application>|<activity android:name=".Galerie" android:exported="true" /></application>|' AndroidManifest.xml > "$MANIFEST"
  SCHLUESSEL="$OUT/probe.p12" SCHLUESSEL_PASS=probeprobe
  keytool -genkeypair -storetype PKCS12 -keystore "$SCHLUESSEL" -storepass "$SCHLUESSEL_PASS" -alias probe -keyalg RSA -validity 30 -dname CN=Probe
fi
aapt package $DEBUG -f -m -J "$OUT/gen" -M "$MANIFEST" -S res -I "$JAR" -F "$OUT/roh.apk" -0 arsc
javac -nowarn -Xlint:-options --release 8 -encoding UTF-8 -cp "$JAR" -d "$OUT/classes" $(find $QUELLEN "$OUT/gen" -name '*.java')
if javap -c -p -cp "$OUT/classes" $(cd "$OUT/classes" && find . -name '*.class' | sed 's|^\./||; s|\.class$||; s|/|.|g') | grep -q invokedynamic; then
  echo "Lambda oder Methodenreferenz gefunden, bitte durch eine anonyme Klasse ersetzen." >&2
  exit 1
fi
javac -encoding UTF-8 -cp "$OUT/classes:$JAR" -d "$OUT/test" test/PlanTest.java
java -Dstdout.encoding=UTF-8 -Duser.timezone=Europe/Berlin -cp "$OUT/test:$OUT/classes:$JAR" io.github.crsone72.familienplaner.PlanTest ../tests/fixture.json
[ "${1:-}" = test ] && exit 0

dalvik-exchange --dex --min-sdk-version=26 --output="$OUT/classes.dex" "$OUT/classes"
(cd "$OUT" && aapt add roh.apk classes.dex >/dev/null)
zipalign -f -p 4 "$OUT/roh.apk" "$OUT/gerade.apk"
export SCHLUESSEL_PASS
apksigner sign --ks "$SCHLUESSEL" --ks-type PKCS12 --ks-pass env:SCHLUESSEL_PASS --v4-signing-enabled false --out "$ZIEL" "$OUT/gerade.apk"
apksigner verify --min-sdk-version 26 "$ZIEL"
ls -l "$ZIEL"
