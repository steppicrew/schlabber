# Schlabber 🐾 – die Trinkkatze

Private Web-App (PWA) zum Trinken-Tracken für iPhone und Android: Eine Katze füllt sich mit allem, was
du trinkst. Ziel erreicht → Katze glücklich. Eine Woche am Stück → Geschenk mit einem
Überraschungs-Tier (18 Tiere).

<img src="public/icons/icon-512.png" width="120" alt="App-Icon: Katze mit Limo">

## Funktionen

- **Tagesziel** aus Geschlecht, Alter, Größe, Gewicht und Aktivität
- **46 Getränke** mit belegtem Wassergehalt (USDA FoodData Central bzw. Etikett), Alkohol zieht Wasser ab,
  eigene Getränke möglich
- **Nachtragen** für vergangene Tage, Einträge bearbeiten/löschen, „Neuer Tag beginnt um“ für Nachteulen
- **Serien und Belohnungen**: zufälliges Tier pro voller Woche, gesperrte Tiere bleiben verschwommen
- **Rückblick**: Kalender, Tage/Wochen/Monate, volle Wochen, längste Serie
- **Erinnerungen** per Web Push, datensparsam (der Server kennt nur die Uhrzeiten)
- **Offline** nach dem ersten Öffnen, Dunkelmodus, Sicherung per Datei

Alle Trinkdaten bleiben auf dem jeweiligen Gerät. Details: [PRD.md](PRD.md) · Bedienung: [ANLEITUNG.md](ANLEITUNG.md)

## Aufbau

```
src/          die App: TypeScript + React (Zustand für den Zustand), Vite baut sie nach dist/
  store.ts    Daten, Speichern (localStorage "schlabber.v1"), Prüfung, alle Berechnungen
  views/      Startseite, Rückblick, Getränke, Tiere, Einstellungen, Einrichtung
  sheets/     die Blätter von unten (Getränk eintragen, Getränk bearbeiten, Ziel, Profil …)
  sw.ts       Service Worker (offline, Erinnerungs-Texte), data.ts Getränke und Tiere, i18n/ Texte
index.html    Einstieg für Vite; public/ Icons, Manifest, _headers (CSP), robots.txt
netlify/      edge-functions/ (Zugangsschutz), functions/ (Erinnerungen), lib/
werkzeug/     zugang.py (Zugangscode), deploy.py (prüfen, bauen, hochladen, live testen), push_keys.mjs
dev/          serve.py (gebaute App mit denselben Sicherheits-Headern), gallery.html (Tiere & Icons)
```

## Lokal ausprobieren

```bash
npm ci --ignore-scripts
npm run dev                    # Vite mit Neuladen beim Speichern; /dev/gallery.html zeigt Tiere & Icons
npm run lint && npm test && npm run build   # vor jedem Commit: ESLint, Store-Tests, tsc + Vite
python3 -I dev/serve.py        # http://127.0.0.1:8765: dist/ mit der echten CSP (zeigt CSP-Fehler)
```

## Eigene Instanz hochladen (Netlify)

Voraussetzungen: Python 3, Node.js, [Netlify CLI](https://docs.netlify.com/cli/get-started/) mit `netlify login`.

```bash
npm ci --ignore-scripts                    # Vite & Co. zum Bauen, @netlify/blobs für die Erinnerungen
python3 -I werkzeug/zugang.py neu          # Zugangscode erzeugen (bleibt lokal)
python3 -I werkzeug/deploy.py              # Projekt anlegen, prüfen, hochladen, live testen
```

`deploy.py` legt die Push-Schlüssel beim ersten Mal selbst an. Nie per Drag-and-Drop bei Netlify
hochladen und dieses Repo **nicht** mit Netlify verknüpfen („Import from Git“): Hochgeladen wird nur
über `deploy.py`, das vorher prüft und nachher live testet, dass der Zugangsschutz greift.

## Android-App (Branch `android`)

Dieselbe gebaute App (`dist/`) läuft auch als native Android-App (Capacitor, Paket `de.steppicrew.schlabber`),
ohne Internet-Berechtigung, mit Erinnerungen direkt auf dem Gerät. Über
ADX (App Data Exchange) tauscht sie Getränke mit anderen Apps auf dem Handy aus: Sie empfängt
Getränke vom Bierzähler (Steppi's Beer Counter) und schickt Menge und Wasserwirkung an Kladde.

Voraussetzungen: Node.js 22, JDK 21, Android SDK, der ADX-Quellcode als Nachbar-Checkout `../android-apx`.

```bash
cp .env.example .env                       # Werkzeuge, Kontakt, Links (siehe Kommentare dort)
python3 -I werkzeug/konfig.py              # src/generated/config.ts aus .env erzeugen
python3 -I werkzeug/privacy.py             # Datenschutzerklärung (alle Sprachen) erzeugen
npm ci --ignore-scripts
werkzeug/android-build.sh debug            # baut dist/, cap sync, → [D] Schlabber, Paket ….debug
```

Datenschutzerklärung: öffentlich unter https://steppicrew.github.io/schlabber/privacy/ (GitHub Pages aus `docs/`),
Kopie in [PRIVACY.md](PRIVACY.md). Der Text steht pro Sprache in `werkzeug/privacy/POLICY.json` (eine Sprache
mehr = ein Eintrag mehr); `werkzeug/privacy.py` erzeugt daraus PRIVACY.md und je Sprache eine Seite in
`docs/privacy/`; `index.html` ist die englische Fassung (ohne Weiterleitung: die lehnt Google ab), oben die Links zu allen Sprachen.

Webseite: https://steppicrew.github.io/schlabber/ – `werkzeug/website.py` baut sie aus den Play-Texten in
`store-listing/` (je Sprache eine Seite in `docs/`).

## Sicherheit

- Zugangscode vor jeder Datei (Edge Function, Rate-Limit, nur Hash auf dem Server)
- Strenge CSP ohne `unsafe-inline`, keine Fremd-Skripte, kein Tracking
- Sicherungsdateien werden geprüft (Größe, `__proto__`, nur bekannte Felder)
- **Nie im Repo:** Zugangscode, Push-Schlüssel und Netlify-Projekt stehen in `.env` (Vorlage
  `.env.example`), dazu `netlify/lib/token.js` (Code-Hash). Alles in `.gitignore`, `deploy.py` scannt vor
  jedem Upload.

## Mitwirkende

- [zissis2019](https://github.com/zissis2019) – Idee, Web-App, Tiere und Getränkedaten. Schlabber ist in
  seinem (privaten) Repository entstanden; dieses hier setzt es fort, mit der ganzen Geschichte.
- [steppicrew](https://github.com/steppicrew) – Android-App und ADX-Anbindung auf Grundlage der Web-App von
  zissis2019

Android-App: [Schlabber bei Google Play](https://play.google.com/store/apps/details?id=de.steppicrew.schlabber)

Kontakt: schlabber@steppicrew.de

---
Lizenz: [MIT](LICENSE). Nährwertdaten: USDA FoodData Central (gemeinfrei).
