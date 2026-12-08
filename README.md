# Familienplaner

Ein ruhiger, heller Familienplaner in Schwarz, Weiß und Orange: Kalender mit Monats- und Jahresansicht, Schulferien und Feiertage NRW, Urlaubsplanung mit Urlaubsanträgen beim Arbeitgeber, Essensplan, Einkaufszettel, Erinnerungen, Notizen und wichtige Kontakte.

Der Planer ist reines HTML, CSS und JavaScript ohne Build-Schritt. Er läuft direkt über GitHub Pages. Gemeinsame Daten liegen in Firebase (Firestore), angemeldet wird mit Google.

## Aufbau

```
index.html          Seite und Grundgerüst
css/style.css       Design "Karoheft"
js/app.js           Ansichten und Bedienung
js/store.js         Speicher: lokal im Browser oder Firebase
js/config.js        Deine Einstellungen (Firebase-Zugang, Familienname)
firestore.rules     Wer auf die Daten zugreifen darf
favicon.svg         Symbol im Browser-Tab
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

## Daten sichern

Unter **Familie > Daten** lädst du eine Sicherung als JSON-Datei herunter oder spielst eine Sicherung wieder ein. Das funktioniert lokal und mit Firebase, zum Beispiel um vom lokalen Ausprobieren auf Firebase umzuziehen.

## Weiterentwickeln

- **Schulferien** stehen in `js/app.js` in der Liste `FERIEN` (Quelle: [Ferienordnung des Schulministeriums NRW](https://www.schulministerium.nrw/service/ferienordnung-fuer-nrw-bis-2029-30)). Hinterlegt sind sie bis Ostern 2028. Weitere Jahre einfach ergänzen.
- **Feiertage NRW** werden automatisch berechnet (Funktion `hols`).
- **Farben und Schriften** stehen oben in `css/style.css` als Variablen.
- **Datenmodell** (Sammlungen in Firestore unter `planer/<familie>/…`):
  - `termine` {titel, datum, bis, ganz, zeit, ende, wer[], ort, wdh, notiz}
  - `essen` (Dokument pro Kalenderwoche, z. B. `2026-W50`) {tage: {0..6: {gericht, zutaten}}}
  - `einkauf` {text, erledigt, ts}
  - `erinnerungen` {text, faellig, wer, erledigt}
  - `notizen` {titel, text, angeheftet, ts}
  - `kontakte` {name, kat, tel, tel2, mail, adr, notiz}
  - `urlaub` {titel, ziel, von, bis, teilnehmer[], farbe, packliste[], aufgaben[], budget{posten[]}, notizen}
  - `arbeitsurlaub` {wer, von, bis, status, beantragtAm, genehmigtAm, notiz}
  - `familie/personen` {list: [{k, name, col, anspruch}]}
