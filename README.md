# Familienplaner

Ein ruhiger, heller Familienplaner in Schwarz, Weiß und Orange: Wochentafel mit Mittagessen, Terminen je Person, Einkauf und Erinnerungen auf einen Blick, Kalender mit Monats- und Jahresansicht, Schulferien und Feiertage NRW, Urlaubsplanung mit Urlaubsanträgen beim Arbeitgeber, Essensplan, Einkaufszettel, Erinnerungen, Notizen, Geburtstage und wichtige Kontakte.

Der Planer ist reines HTML, CSS und JavaScript ohne Build-Schritt. Er läuft direkt über GitHub Pages. Gemeinsame Daten liegen in Firebase (Firestore), angemeldet wird mit Google.

## Aufbau

```
index.html                 Seite und Grundgerüst
css/style.css              Design „Ruhig und luftig“ (Schwarz, Weiß, Orange)
js/app.js                  Einstieg: lädt die Module und startet den Speicher
js/core/                   Grundlagen, von allen Bereichen genutzt
  util.js                  Datum, Formatierung, HTML-Schutz
  kalender.js              Schulferien und Feiertage NRW, Arbeitstage
  data.js                  Daten im Speicher der Seite, Schreiben über store.js
  ui.js                    Anzeige-Zustand (offener Bereich, Woche, Filter …)
  personen.js              Familienmitglieder, Farben, „Wer bin ich?“
  termine.js               Termine, Reisen und Urlaub je Tag; Dialog „Termin“
  dialog.js                Dialogfenster und Formular-Bausteine
  events.js                Klick-Aktionen und Eingabezeilen (Anmeldung je Modul)
  nav.js                   Navigation, Handy-Leiste, Plus-Knopf
js/views/                  ein Modul pro Bereich (Woche, Monat, Urlaub, Essen, Einkauf, Erinnerungen & Notizen, Geburtstage, Kontakte, Mehr)
js/features/               größere Funktionen: Unterkünfte, Push, „Mein Tag“, Familie & Sicherung, iPhone-Widget
js/store.js                Speicher: lokal im Browser oder Firebase
js/config.js               Deine Einstellungen (Firebase-Zugang, Familienname)
js/icons.js                Handgezeichnete Symbole an Knöpfen und Menü
js/update.js               Lädt die installierte App neu, wenn eine neue Fassung online ist
js/dateien.js              Liste aller Dateien (für Offline-Speicher und Update)
sw.js                      Offline-Speicher und Anzeige der Push-Nachrichten
firestore.rules            Wer auf die Daten zugreifen darf
push/                      Versand der Push-Nachrichten (läuft auf GitHub, nicht im Browser)
widget/                    Skript für das iPhone-Widget (läuft in der App Scriptable)
tests/                     Kurztest mit Beispieldaten
.github/workflows/         push.yml: Push-Versand alle 15 Minuten · test.yml: Kurztest bei jedem Pull Request
```

Solange in `js/config.js` kein Firebase-Zugang eingetragen ist, speichert der Planer nur im Browser des jeweiligen Geräts. So kannst du ihn sofort ausprobieren.

## 1. Lokal ausprobieren

Wegen der JavaScript-Module funktioniert ein Doppelklick auf `index.html` nicht. Starte im Projektordner einen kleinen Webserver:

```
python3 -m http.server 8000
```

Dann im Browser `http://localhost:8000` öffnen.

## 2. GitHub Pages einschalten

1. Im Repository auf **Settings > Pages** gehen.
2. Unter **Build and deployment** bei **Source** „Deploy from a branch“ wählen, Branch `main`, Ordner `/ (root)`, speichern.
3. Nach ein bis zwei Minuten ist der Planer unter `https://<dein-github-name>.github.io/<repository-name>/` erreichbar.

Hinweis: Mit einem kostenlosen GitHub-Konto funktioniert GitHub Pages nur für **öffentliche** Repositories. Öffentlich ist dann nur der Programmcode. Eure Termine und Listen liegen in Firebase und sind nur für die freigeschalteten Google-Konten lesbar.

## 3. Firebase einrichten (einmalig, ca. 15 Minuten)

1. [console.firebase.google.com](https://console.firebase.google.com) öffnen und mit deinem Google-Konto anmelden.
2. **Projekt erstellen**, z. B. „familienplaner“. Google Analytics wird nicht gebraucht.
3. **Anmeldung einschalten:** Links **Build > Authentication > Jetzt starten**, dann bei den Anbietern **Google** aktivieren und speichern.
4. **Eigene Seite erlauben:** In **Authentication > Einstellungen > Autorisierte Domains** die Domain `crsone72.github.io` hinzufügen.
5. **Datenbank anlegen:** **Build > Firestore Database > Datenbank erstellen**. Standort `europe-west3 (Frankfurt)`, Modus „Produktion“.
6. **Zugriff festlegen:** In Firestore auf den Reiter **Regeln** gehen, den Inhalt von `firestore.rules` hineinkopieren, die E-Mail-Adressen eurer Familie eintragen und **Veröffentlichen** klicken.
7. **Zugangsdaten holen:** Zahnrad > **Projekteinstellungen > Allgemein**, unten bei „Deine Apps“ auf das Web-Symbol `</>` klicken, einen Namen vergeben (Hosting nicht anhaken). Aus dem angezeigten `firebaseConfig` die Werte `apiKey`, `authDomain`, `projectId` und `appId` in `js/config.js` eintragen.
8. Änderungen ins Repository hochladen. Fertig: Beim Öffnen fragt der Planer nach der Google-Anmeldung.

**Was vorher nur lokal eingetragen war, geht nicht verloren:** Meldet man sich auf einem Gerät zum ersten Mal an, lädt der Planer die bisher nur in diesem Browser gespeicherten Einträge einmalig nach Firebase hoch. Einträge, die es dort schon gibt, bleiben unverändert. Die lokale Kopie bleibt als Sicherung im Browser.

Der `apiKey` darf im öffentlichen Code stehen. Er ist kein Passwort, den Zugriff regeln allein die Firestore-Regeln aus Schritt 6.

Der kostenlose Firebase-Tarif („Spark“) reicht für eine Familie bei Weitem: 50.000 Lesevorgänge und 20.000 Schreibvorgänge pro Tag.

### Weitere Person freischalten

Neue E-Mail-Adresse in den Firestore-Regeln (Firebase-Konsole > Firestore > Regeln) ergänzen und veröffentlichen. Zur Dokumentation am besten auch in `firestore.rules` im Repository nachtragen.

## Unterkünfte suchen und Buchungen festhalten

Jede Reise hat den Reiter **Unterkünfte**. Dort sammelt ihr Links von Booking.com, Fewo-direkt, Airbnb oder anderen Seiten, stimmt mit „Gefällt mir“ / „Eher nicht“ ab und kommentiert. Mit **Gebucht** wird daraus eine Buchung mit Check-in, Check-out, Adresse, Buchungsnummer, Preis, Storno-Frist und Bestätigung.

- Plattform und Zeitraum werden aus dem Link gelesen. Name und Bild holt der Planer über den freien Dienst microlink.io (bis 50 Abrufe am Tag, es wird nur der Link der Unterkunft übertragen). Klappt das nicht, trägt man den Namen selbst ein.
- Teilen aus der App: Auf Android erscheint der installierte Planer im Teilen-Menü (`share_target` im Manifest). Auf dem iPhone geht das nur über einen Kurzbefehl, der `…/familienplaner/?text=<Link>` öffnet; die Anleitung steht im Reiter Unterkünfte.
- Anhänge (PDF, Fotos) liegen in Firestore in der Sammlung `dateien`, weil Firebase Storage den kostenpflichtigen Blaze-Tarif braucht. Ein Anhang darf daher höchstens ca. 700 KB groß sein; Fotos werden automatisch verkleinert. Anhänge sind nicht Teil der Sicherungsdatei.
- Storno-Frist und Restzahlung werden als Erinnerung angelegt (3 Tage vorher fällig), der Preis landet im Budget der Reise, die Aufgabe „Unterkunft buchen“ wird abgehakt. Check-in und Check-out stehen im Kalender.

## Geburtstage

Der Bereich **Geburtstage** (`#geburtstage`, am Handy unter „Mehr“) zeigt den nächsten Geburtstag groß mit Countdown, darunter die folgenden und das ganze Jahr nach Monaten. Pro Person: Tag, Monat, Jahr (freiwillig, dann steht das Alter dabei), Gruppe, Geschenkideen und Notiz. Mit „Geschenk besorgen“ hakt man das Geschenk für dieses Jahr ab. Dazu Sternzeichen und ein augenzwinkerndes Mini-Horoskop zum Geburtstag (aus festen Bausteinen, jedes Jahr neu). Runde Geburtstage sind orange markiert, der 29. Februar wird in anderen Jahren am 28. gefeiert.

- Geburtstage erscheinen in der Wochentafel (Zeile „Gemeinsam“), im Monat und im Jahr (oranger Ring), rechts in der Woche und in „Mein Tag“.
- Gespeichert in der Sammlung `geburtstage`: `{name, tag, monat, jahr, gruppe, ideen, notiz, push, besorgt}`.
- Jährliche Termine mit „Geburtstag“ im Titel bietet der Bereich zur Übernahme an; die Termine werden dabei ersetzt.

## Push-Nachrichten aufs Handy

Fällige Erinnerungen und Termine kommen als Push-Nachricht aufs Handy, auch wenn der Planer geschlossen ist. Das kostet nichts und braucht keinen Blaze-Tarif:

- **Firebase Cloud Messaging** stellt die Nachrichten zu (kostenlos, ohne Mengenlimit).
- **GitHub Actions** schaut alle 15 Minuten nach, was fällig ist (`.github/workflows/push.yml` startet `push/send.mjs`). Für öffentliche Repositories ist das kostenlos.
- Jedes Gerät, auf dem Push eingeschaltet ist, legt in Firestore unter `push/<geraet>` seine Kennung und die Person ab. Was verschickt wurde, steht 14 Tage lang in `pushlog`, damit nichts doppelt kommt.

**Wann kommt was?**
- Erinnerungen: am Fälligkeitstag zur eingetragenen Uhrzeit, ohne Uhrzeit um 8 Uhr.
- Termine: wie beim Termin unter „Push-Erinnerung“ gewählt (zum Beginn, 15/30/60/120 Minuten vorher oder am Vortag um 18 Uhr). Ganztägige Termine um 8 Uhr. Neue Termine stehen auf „1 Stunde vorher“, ältere Termine bekommen erst eine Nachricht, wenn man es dort einstellt.
- Geburtstage: um 8 Uhr am Tag und, wenn gewählt, 1, 3, 7 oder 14 Tage vorher (mit Geschenkidee, solange das Geschenk nicht abgehakt ist). Geht an alle.
- Jede Person bekommt nur, was sie selbst betrifft oder niemandem zugeordnet ist.
- GitHub startet zeitgesteuerte Aufträge nicht auf die Minute genau. Eine Nachricht kann daher bis zu etwa 15 Minuten, selten auch später ankommen. Was über 3 Stunden zu spät wäre, wird nicht mehr verschickt.

### Einrichten (einmalig, ca. 10 Minuten)

1. **Web-Push-Schlüssel erzeugen:** Firebase-Konsole > Zahnrad > **Projekteinstellungen > Cloud Messaging**. Ganz unten bei **Web-Konfiguration / Web-Push-Zertifikate** auf **Schlüsselpaar generieren** klicken. Den angezeigten Schlüssel (beginnt meist mit `B`, ca. 88 Zeichen) in `js/config.js` bei `vapidKey` eintragen. Er ist öffentlich und darf im Code stehen.
2. **Schlüssel für den Versand holen:** Firebase-Konsole > Zahnrad > **Projekteinstellungen > Dienstkonten** > **Neuen privaten Schlüssel generieren**. Es wird eine JSON-Datei heruntergeladen. **Diese Datei ist geheim** und gehört nicht ins Repository.
3. **Als GitHub-Secret hinterlegen:** Im Repository **Settings > Secrets and variables > Actions > New repository secret**. Name: `FIREBASE_SERVICE_ACCOUNT`, Wert: den kompletten Inhalt der JSON-Datei hineinkopieren, speichern. Danach die heruntergeladene Datei löschen.
4. **Ausprobieren:** Unter **Actions > Push-Nachrichten > Run workflow** einmal von Hand starten. Im Protokoll steht z. B. „0 Gerät(e) mit Push“.
5. **Auf jedem Handy einschalten:** Planer öffnen (iPhone: als App vom Home-Bildschirm, ab iOS 16.4), **Familie > Push-Nachrichten > Auf diesem Gerät einschalten**, Mitteilungen erlauben. Mit **Probe-Nachricht schicken** testen: Eine Nachricht kommt sofort, eine zweite über den Server in den nächsten 15 Minuten.

Hinweis: GitHub schaltet Zeitpläne in öffentlichen Repositories ab, wenn es 60 Tage lang keine Änderung gab. Der Auftrag schaltet sich deshalb einmal pro Woche selbst wieder ein. Sollte er trotzdem einmal stehen bleiben, steht unter **Actions** ein Hinweis mit Knopf zum Wiedereinschalten.

Lokal ohne Senden ansehen, was gerade fällig wäre: im Ordner `push` `npm ci` und dann `FIREBASE_SERVICE_ACCOUNT="$(cat schluessel.json)" node send.mjs --trocken`.

## iPhone-Widget

Web-Apps können auf dem iPhone kein eigenes Widget anbieten. Das Widget läuft deshalb in der kostenlosen App [Scriptable](https://apps.apple.com/de/app/scriptable/id1405459188), das Skript dazu ist `widget/familienplaner-widget.js`. Es zeigt Termine, fällige Erinnerungen, Geburtstage und das Mittagessen in den Größen klein, mittel und groß (groß auch den Einkaufszettel) sowie auf dem Sperrbildschirm.

**Einrichten:** Planer auf dem iPhone öffnen, **Familie > iPhone-Widget**, dort den vier Schritten folgen. Jede Person verbindet ihr eigenes iPhone mit ihrem eigenen Konto.

**So kommt es an die Daten:**
- „Code kopieren“ übergibt den Anmeldeschlüssel (Refresh-Token) des angemeldeten Kontos an Scriptable. Dort liegt er im Schlüsselbund, nicht im Skript und nicht im Repository.
- Bei jedem Aktualisieren tauscht das Skript ihn bei Firebase gegen einen Ausweis, der eine Stunde gilt, und fragt damit Firestore ab. Die Firestore-Regeln gelten unverändert.
- Das Skript liest nur. Der Schlüssel selbst kann aber so viel wie das Konto im Planer, deshalb den Code nicht weitergeben. Trennen: Skript in Scriptable starten, **Verbindung trennen**. Ist das iPhone weg, das Konto in der Firebase-Konsole unter **Authentication** deaktivieren.

**Gut zu wissen:**
- Das Skript bittet alle 30 Minuten um neue Daten, den genauen Zeitpunkt bestimmt iOS. Ohne Netz bleibt der letzte Stand stehen (bis zu 3 Tage), ab 2 Stunden mit Hinweis „Stand …“.
- Standard sind die eigenen und gemeinsamen Einträge. Für die ganze Familie beim Widget unter **Widget bearbeiten > Parameter** `alle` eintragen.
- Antippen öffnet den Planer in Safari, nicht in der App vom Home-Bildschirm.
- Wird der Firebase-API-Schlüssel später auf die Webadresse beschränkt, kann sich das Widget nicht mehr anmelden.
- Nach Änderungen am Skript muss es in Scriptable neu eingesetzt werden.

## Samsung- und Android-Widget

Auch auf Android kann eine Web-App kein eigenes Widget anbieten. Dafür gibt es eine kleine App im Ordner `android/`, die nur das Widget mitbringt. Sie kommt nicht aus dem Play Store, sondern als Datei `android/familienplaner-widget.apk` (rund 50 KB, ab Android 8). Inhalt und Regeln sind dieselben wie beim iPhone-Widget. In der Größe 2×2 zeigt es das Wichtigste, in 4×2 dazu das Mittagessen, ab 4×3 auch den Einkaufszettel; je höher, desto mehr Tage.

**Einrichten:** Planer auf dem Handy öffnen, **Familie > Widget für Samsung und andere Android-Handys**, dort den Schritten folgen. Jede Person verbindet ihr Handy mit ihrem eigenen Konto. Blockiert Samsung die Installation, unter **Einstellungen > Sicherheit und Datenschutz > Automatische Sperre** kurz ausschalten und danach wieder einschalten.

**So kommt es an die Daten:** wie das iPhone-Widget (siehe oben). „Verbinden“ übergibt den Anmeldeschlüssel direkt an die App, ohne Zwischenablage. Dort liegt er im privaten Speicher der App und ist von Sicherungen ausgenommen. **Verbindung trennen** in der App löscht ihn samt den gemerkten Einträgen.

**Gut zu wissen:**
- Android lädt etwa alle 30 Minuten neu, der Kreispfeil im Widget sofort. Bleibt es länger auf einem alten Stand, bei **Einstellungen > Apps > Familienplaner-Widget > Akku** auf „Nicht eingeschränkt“ stellen.
- In der App lässt sich auf die Einträge der ganzen Familie umschalten.
- Google will ab 2027 weltweit nur noch Apps von [registrierten Entwicklern](https://support.google.com/android-developer-console/answer/16561738) ohne Umweg installieren lassen. Für Familie und Hobby gibt es dafür ein kostenloses Konto (bis 50 Geräte).

**Neue Fassung bauen** (Linux, ohne Android Studio): `android:versionCode` in `android/AndroidManifest.xml` erhöhen, dann `android/bauen.sh` mit dem Signaturschlüssel starten (Anleitung oben in der Datei). Der Schlüssel gehört nicht ins Repository. Nur mit demselben Schlüssel lässt sich die App auf den Handys aktualisieren. Regeln für Termine und Geburtstage stehen doppelt, in `widget/familienplaner-widget.js` und in `android/src/…/Plan.java`; `android/bauen.sh test` prüft die Android-Seite. Bei Änderungen unter `android/` startet GitHub die App zusätzlich in einem Android-Emulator und legt Bildschirmfotos beim Lauf ab.

## Daten sichern

Unter **Familie > Daten** lädst du eine Sicherung als JSON-Datei herunter oder spielst eine Sicherung wieder ein. Das funktioniert lokal und mit Firebase, zum Beispiel um vom lokalen Ausprobieren auf Firebase umzuziehen.

## Weiterentwickeln

Kein Build-Schritt, keine Bibliotheken im Browser außer Firebase: Die Dateien unter `js/` sind normale JavaScript-Module und laufen so, wie sie im Repository liegen.

- **Neuer Bereich:** Modul unter `js/views/` anlegen, das eine Funktion `vName()` (liefert das HTML) und `initName()` (meldet Klick-Aktionen mit `actions({...})` an) exportiert. Den Bereich in `js/core/nav.js` eintragen, `initName()` in `js/app.js` aufrufen und die Datei in `js/dateien.js` ergänzen.
- **Knöpfe:** `<button data-act="name" data-id="…" data-k="…">` im HTML, die Aktion dazu im selben Modul mit `actions({ name: (knopf, id, k) => … })`. Eingabezeilen: `<form class="add" data-form="name">` mit Feld `name="t"` und `forms({ name: (form, text, daten) => … })`.
- **Daten:** `S.sammlung` lesen, mit `put('sammlung', objekt)` und `del('sammlung', id)` ändern (`js/core/data.js`). Neue Sammlungen in `COLS` in `js/store.js` eintragen. Bestehende Felder nicht umbenennen, nur neue ergänzen, damit gespeicherte Daten gültig bleiben.
- **Testen:** Im Ordner `tests` einmal `npm ci` und `npx playwright install chromium`, dann `node smoke.mjs`. Der Test öffnet alle Bereiche und Dialoge mit Beispieldaten (`tests/fixture.json`) auf Computer- und Handybreite und meldet JavaScript-Fehler. Mit `--save ORDNER` und später `--compare ORDNER` lässt sich prüfen, ob ein Umbau die Anzeige verändert hat.
- **Widget testen:** `node --test tests/widget.test.mjs` führt das Skript mit nachgebauter Scriptable-Umgebung und Beispieldaten aus.
- **Schulferien** stehen in `js/core/kalender.js` in der Liste `FERIEN` (Quelle: [Ferienordnung des Schulministeriums NRW](https://www.schulministerium.nrw/service/ferienordnung-fuer-nrw-bis-2029-30)). Hinterlegt sind sie bis Ostern 2028. Weitere Jahre einfach ergänzen.
- **Feiertage NRW** werden automatisch berechnet (Funktion `hols`).
- **Farben und Schriften** stehen oben in `css/style.css` als Variablen.
- **Datenmodell** (Sammlungen in Firestore unter `planer/<familie>/…`):
  - `termine` {titel, datum, bis, ganz, zeit, ende, wer[], ort, wdh, notiz, push}
  - `essen` (Dokument pro Kalenderwoche, z. B. `2026-W50`) {tage: {0..6: {gericht, zutaten}}}
  - `einkauf` {text, erledigt, ts}
  - `erinnerungen` {text, faellig, zeit, wer, erledigt}
  - `notizen` {titel, text, angeheftet, ts}
  - `kontakte` {name, kat, tel, tel2, mail, adr, notiz}
  - `urlaub` {titel, ziel, von, bis, teilnehmer[], farbe, packliste[], aufgaben[], budget{posten[]}, notizen}
  - `arbeitsurlaub` {wer, von, bis, status, beantragtAm, genehmigtAm, notiz}
  - `familie/personen` {list: [{k, name, col, anspruch}]}
  - `push` (ein Dokument pro Gerät) {person, token, uid, geraet, ts, probe, probeGesendet}
  - `pushlog` (vom Versand geschrieben) {ts}
