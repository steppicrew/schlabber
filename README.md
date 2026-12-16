# Schlabber 🐾 – die Trinkkatze

App zum Trinken-Tracken: Eine Katze füllt sich mit allem, was du trinkst. Ziel erreicht ➔ Katze glücklich.
Eine Woche am Stück ➔ Geschenk mit einem Überraschungs-Tier (18 Tiere).

<img src="public/icons/icon-512.png" width="120" alt="App-Icon: Katze mit Limo">

- **Android-App:** [Schlabber bei Google Play](https://play.google.com/store/apps/details?id=de.steppicrew.schlabber)
- **Webseite:** https://steppicrew.github.io/schlabber/ (24 Sprachen)
- **Datenschutz:** https://steppicrew.github.io/schlabber/privacy/
- **Web-App (PWA):** dieselbe App für iPhone und Browser, privat hinter einem Zugangscode auf Netlify
  (eigene Instanz: siehe unten)

## Funktionen

- **Tagesziel** aus Geschlecht, Alter, Größe, Gewicht und Aktivität, auf Wunsch mit Gewicht und Größe aus
  Health Connect
- **46 Getränke** mit belegtem Wassergehalt (USDA FoodData Central bzw. Etikett), Alkohol zieht Wasser ab,
  Milchsorten für Kaffee (auch Sojamilch), eigene Getränke, Favoriten-Stern
- **Nachtragen** für vergangene Tage, Einträge bearbeiten/löschen, „Neuer Tag beginnt um“ für Nachteulen
- **Serien und Belohnungen**: zufälliges Tier pro voller Woche, gesperrte Tiere bleiben verschwommen
- **Rückblick**: Kalender, Tage/Wochen/Monate, volle Wochen, längste Serie
- **Erinnerungen**: in der Android-App direkt auf dem Gerät (der Text entsteht erst beim Erinnern, mit der
  aktuellen Menge), in der Web-App per Web Push (der Server kennt nur die Uhrzeiten)
- **Teilen**: Ziel geschafft oder neues Tier als Bild (mit QR-Code zur Webseite); Schlabber per QR-Code oder
  Link weiterempfehlen
- **Datensicherung** als Datei, auf Wunsch mit Passwort (AES-256); auf einem neuen Handy gleich beim ersten
  Start einspielen
- **Schlabber Pro** (Android, einmaliger Kauf): Export als Tabelle (CSV) und Bericht (PDF)
- **Android extra:** ohne Internet-Berechtigung, Health Connect (Hydration schreiben), ADX für Getränke von und
  zu anderen Apps (z. B. Bierzähler, Kladde), Hoch- und Querformat, Tablets
- **24 Sprachen**, offline, Dunkelmodus

Alle Trinkdaten bleiben auf dem jeweiligen Gerät. Details: [PRD.md](PRD.md) · Web-App aufs iPhone:
[ANLEITUNG.md](ANLEITUNG.md)

## Aufbau

```
src/             die App: TypeScript + React (Zustand für den Zustand), Vite baut sie nach dist/
  store.ts       Daten, Speichern (localStorage "schlabber.v1"), Prüfung, alle Berechnungen
  views/         Startseite, Rückblick, Getränke, Tiere, Einstellungen, Einrichtung
  sheets/        die Blätter von unten (Eintragen, Ziel, Profil, Sicherung, Export, Teilen …)
  lib/           Verschlüsselung, Export, Teilen-Bild; i18n/ Texte in 24 Sprachen
  sw.ts          Service Worker (Web-App: offline, Erinnerungs-Texte); data.ts Getränke und Tiere
android/         Capacitor-Projekt; eigene Plugins in app/src/main/java/…/schlabber/
                 (adx, health, pro, remind, share, systembars)
docs/            GitHub Pages: Webseite (<sprache>.html) und Datenschutz (privacy/), beides erzeugt
store-listing/   Play-Texte, Screenshots und Grafiken je Sprache; release-notes/ je Sprache
netlify/         Web-App: edge-functions/ (Zugangsschutz), functions/ (Erinnerungen), lib/
werkzeug/        Werkzeuge (siehe unten); dev/ serve.py (dist/ mit echter CSP), gallery.html (Tiere & Icons)
```

## Lokal ausprobieren

```bash
npm ci --ignore-scripts
npm run dev                    # Vite mit Neuladen beim Speichern; /dev/gallery.html zeigt Tiere & Icons
npm run lint && npm test && npm run build   # vor jedem Commit: ESLint, Tests, tsc + Vite
node werkzeug/check-i18n.mjs   # alle 24 Sprachen vollständig?
python3 -I dev/serve.py        # http://127.0.0.1:8765: dist/ mit der echten CSP (zeigt CSP-Fehler)
```

## Android-App

Dieselbe gebaute App (`dist/`) läuft als native Android-App (Capacitor, Paket `de.steppicrew.schlabber`).

Voraussetzungen: Node.js 22, JDK 21, Android SDK, `qrencode`, ImageMagick, der ADX-Quellcode als
Nachbar-Checkout `../android-apx`.

```bash
cp .env.example .env                       # Werkzeuge, Kontakt, Links, Signatur (siehe Kommentare dort)
python3 -I werkzeug/konfig.py              # src/generated/config.ts (Links, QR-Codes) aus .env
npm ci --ignore-scripts
werkzeug/android-build.sh debug            # Debug-APK: [D] Schlabber, Paket ….debug, neben der Play-Version
(cd android && ./gradlew testDebugUnitTest)   # Java-Tests (z. B. Erinnerungs-Zeiten)
```

Veröffentlichen (Version und `androidVersionCode` in `package.json` erhöhen, Texte in `release-notes/`):

```bash
werkzeug/android-build.sh                  # signiertes .aab (Upload-Schlüssel aus .env) nach build-output/
node werkzeug/play-upload.mjs              # auf den internen Test-Track
node werkzeug/play-upload.mjs --promote --track production
node werkzeug/play-upload.mjs --listing    # Store-Texte, Screenshots, Grafiken (dauert >10 min)
node werkzeug/play-upload.mjs --status     # was Play gerade hat
```

Store-Material: `node werkzeug/screenshots.mjs` (Screenshots je Sprache), `node werkzeug/store-graphics.mjs`
(Icon, Feature-Grafik), `node werkzeug/play-products.mjs` (das Pro-Produkt).

## Webseite und Datenschutz

Beide liegen in `docs/` und laufen über GitHub Pages (Branch `main`, Ordner `/docs`):

- `python3 -I werkzeug/website.py` baut die Webseite aus den Play-Texten in `store-listing/` (je Sprache eine
  Seite mit zwei Screenshots).
- `python3 -I werkzeug/privacy.py` baut die Datenschutzerklärung aus `werkzeug/privacy/POLICY.json` (Deutsch,
  Englisch) und `werkzeug/privacy/i18n/` (weitere Sprachen): [PRIVACY.md](PRIVACY.md) und je Sprache eine Seite in
  `docs/privacy/`. `index.html` ist die englische Fassung, oben die Links zu allen Sprachen, ohne Weiterleitung
  (die lehnt Google für die Datenschutz-Adresse ab). Die App öffnet die Seite in ihrer Sprache.

Alle drei Generatoren (`konfig.py`, `website.py`, `privacy.py`) prüfen mit `--check`, ob ihre Dateien aktuell sind.

## Web-App: eigene Instanz hochladen (Netlify)

Voraussetzungen: Python 3, Node.js, [Netlify CLI](https://docs.netlify.com/cli/get-started/) mit `netlify login`.

```bash
npm ci --ignore-scripts                    # Vite & Co. zum Bauen, @netlify/blobs für die Erinnerungen
python3 -I werkzeug/zugang.py neu          # Zugangscode erzeugen (bleibt lokal)
python3 -I werkzeug/deploy.py              # Projekt anlegen, prüfen, hochladen, live testen
```

`deploy.py` legt die Push-Schlüssel beim ersten Mal selbst an. Nie per Drag-and-Drop bei Netlify
hochladen und dieses Repo **nicht** mit Netlify verknüpfen („Import from Git“): Hochgeladen wird nur
über `deploy.py`, das vorher prüft und nachher live testet, dass der Zugangsschutz greift.

## Sicherheit

- Android-App ohne Internet-Berechtigung: Android selbst verhindert jede Verbindung
- Web-App: Zugangscode vor jeder Datei (Edge Function, Rate-Limit, nur Hash auf dem Server)
- Strenge CSP ohne `unsafe-inline`, keine Fremd-Skripte, kein Tracking
- Sicherungsdateien werden geprüft (Größe, `__proto__`, nur bekannte Felder)
- **Nie im Repo:** Zugangscode, Push-Schlüssel, Netlify-Projekt, Play-Dienstkonto und Upload-Schlüssel stehen in
  `.env` (Vorlage `.env.example`), dazu `netlify/lib/token.js` (Code-Hash). Alles in `.gitignore`, `deploy.py`
  scannt vor jedem Upload.

## Mitwirkende

- [zissis2019](https://github.com/zissis2019) – Idee, Web-App, Tiere und Getränkedaten. Schlabber ist im
  (privaten) Repository von zissis2019 entstanden; dieses hier setzt es fort, mit der ganzen Geschichte.
- [steppicrew](https://github.com/steppicrew) – Android-App und ADX-Anbindung auf Grundlage der Web-App von
  zissis2019

Kontakt: schlabber@steppicrew.de

---
Lizenz: [MIT](LICENSE). Nährwertdaten: USDA FoodData Central (gemeinfrei).
