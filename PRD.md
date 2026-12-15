# PRD: Schlabber – die Trinkkatze

Stand: 5. 11. 2026 · Privatprojekt für zwei Personen · Version 1.0

> **Schlabber** (Katzen schlabbern ihr Wasser): Eine iPhone-App, in der eine Katze sich mit allem
> füllt, was du über den Tag trinkst. Ziel erreicht → Katze voll und glücklich. Eine Woche
> durchgehalten → Überraschungs-Tier im Geschenk.

## 1. Zweck und Zielgruppe

- Zwei Personen, jede mit eigenem iPhone und eigenen Daten.
- Problem: Man trinkt zu wenig und vergisst es. Bestehende Apps (z. B. Waterllama) sind voll mit
  Werbung, Abo-Sperren („🔒 Kaffee“) und Social-Media-Bannern.
- Schlabber macht das Gleiche ohne Sperren, ohne Konto, ohne Tracking, auf Deutsch.

## 2. Plattform-Entscheidung

| Option | Entscheidung |
|---|---|
| Web-App (PWA) auf Netlify, „Zum Home-Bildschirm“ | **gewählt** – läuft auf beiden iPhones sofort, kein Apple-Developer-Konto, kein Neuinstallieren alle 7 Tage, offline nutzbar, Updates automatisch |
| Native SwiftUI-App über Xcode | verworfen – mit kostenlosem Apple-Konto läuft sie nur 7 Tage |

Datenmodell: **jedes Gerät speichert nur seine eigenen Daten lokal** (localStorage). Es gibt kein
Konto und keine Synchronisierung. Einzige Ausnahme: Für Erinnerungen (4.9) speichert der Server pro
iPhone eine verschlüsselte Push-Adresse und die Erinnerungszeiten – keine Trinkdaten. Sicherung/Umzug per Datei (AirDrop) oder Text.

## 3. Ziele und Nicht-Ziele

**Ziele (v1)**
1. Getränke in 2 Taps eintragen, Katze füllt sich sichtbar und animiert.
2. Viele Getränke mit belegtem Wassergehalt (USDA/Etikett), Alkohol zieht Wasser ab.
3. Vergessene Getränke für vergangene Tage nachtragen und bearbeiten.
4. Persönliches Tagesziel aus Geschlecht, Alter, Größe, Gewicht und Aktivität.
5. Serien (Streaks) und Belohnungen: jede volle 7-Tage-Serie schaltet ein zufälliges Überraschungs-Tier frei.
6. Rückblick: Kalender, Tage/Wochen/Monate, volle Wochen, längste Serie.
7. Privat und abgesichert wie der Inselkatalog (Zugangscode, strenge Header, kein Fremd-Code).

8. Erinnerungen per Push-Mitteilung (seit 5. 11. 2026, siehe 4.9), datensparsam.

**Nicht-Ziele (v1)**
- Gegenseitiges Sehen der Daten, Konten, Cloud-Sync.
- Apple Health, Widgets, Apple Watch (nur nativ möglich).
- Medizinische Beratung. Das Ziel ist eine Orientierung, kein ärztlicher Rat.

## 4. Funktionen

### 4.1 Einrichtung (Onboarding)
Name → Geschlecht (Frau/Mann/divers) → Alter → Größe → Gewicht → Aktivität (wenig/mittel/viel).
Ergebnis: vorgeschlagenes Tagesziel, mit ± anpassbar. Alles später in den Einstellungen änderbar.

**Formel** (Trinkmenge aus Getränken, nicht Gesamtwasser; gerundet auf 50 ml, begrenzt 1 500–4 000 ml):

```
Bezugsgewicht = Gewicht, aber bei BMI > 25: Gewicht bei BMI 25 + 25 % des Überschusses
ml pro kg     = 30 (unter 30 J.) · 28 (30–55 J.) · 26 (über 55 J.)
Faktor        = 1,0 Mann · 0,92 Frau · 0,96 divers
Ziel          = Bezugsgewicht × ml/kg × Faktor + Aktivität (0 / +250 / +500 ml)
```
Beispiele: Frau, 25 J., 168 cm, 60 kg, mittel → 1 900 ml · Mann, 27 J., 182 cm, 80 kg, mittel → 2 650 ml.
Grundlage: Faustregel 30–35 ml/kg (DGE/EFSA-Größenordnung: Frauen ≈ 1,6 L, Männer ≈ 2,0 L aus
Getränken bei wenig Bewegung), Größe geht über den BMI ein, damit hohes Gewicht das Ziel nicht übertreibt.

Ändert man das Ziel, gilt es **ab heute**. Vergangene Tage behalten ihr damaliges Ziel.

### 4.2 Startseite
- Große Zahl „1 250 ml“, darunter „Hydrierung · 62 % deines Ziels“.
- Das aktive Tier als Silhouette, von unten mit animiertem Wasser gefüllt (Füllhöhe = % vom Ziel).
  Gesicht reagiert: normal → glücklich ab 100 %.
- Oben links Serien-Abzeichen („🐾 5 Tage“), oben rechts Rückblick und Einstellungen.
- Unten Schnellauswahl (horizontal scrollbar) mit den Lieblingsgetränken + „Alle“.
- Morgens (bis 11 Uhr), wenn das Ziel gestern knapp verfehlt wurde: Hinweis „Gestern noch was vergessen? Nachtragen“.
- Liegt eine Belohnung bereit: gelbes Banner „Belohnung abholen“.

### 4.3 Getränk eintragen
Tippen auf ein Getränk öffnet ein Blatt mit: Menge (Schnellwahl-Chips + ±), bei Milchgetränken
Kuhmilch/Hafermilch/ohne, Tag und Uhrzeit (Standard: jetzt), Vorschau der Hydrierung
(„+225 ml“; bei einem Shot z. B. „−19 ml · Alkohol entzieht Wasser“). Nach dem Eintragen: Tropfen-Animation, Zahl
zählt hoch, Hinweis mit „Rückgängig“. Erreicht man das Ziel: Konfetti + glückliches Tier.

### 4.4 Getränke und Hydrierung (seit 8. 11. 2026 nach Wassergehalt)
**Formel:** Hydrierung = Wassergehalt − Alkohol-Effekt. Der Wert wird **beim Eintragen** gespeichert;
spätere Änderungen verfälschen die Vergangenheit nicht. Jeder Wert ist in „Getränke“ änderbar,
eigene Getränke lassen sich anlegen. In der App steht bei jedem Getränk die Quelle.

- **Wassergehalt:** USDA FoodData Central (SR Legacy, Nährstoff „Water“, g/100 g). Deutsche Produkte und
  Mischgetränke sind aus dem Etikett berechnet: 100 − Zucker − Alkohol (g) − übrige Trockenmasse.
- **Koffein:** kein Abzug. Kaffee, Tee, Cola und Lagerbier halten im Körper gleich viel Flüssigkeit
  wie Wasser (Maughan et al. 2016, *Am J Clin Nutr*, Beverage Hydration Index, n = 72).
- **Milch:** zählt mit ihrem Wassergehalt (89 %). Früher stand dort 110 %: Das war der „Beverage
  Hydration Index“ (Milch bleibt länger im Körper, BHI ≈ 1,5), aber nicht ihr Wassergehalt.
- **Alkohol:** ca. **5 ml zusätzlicher Urin pro Gramm Alkohol** (Hobson & Maughan 2010: 1 L Bier 4 % →
  +158 ml gegenüber alkoholfreiem Bier). 1 ml Alkohol = 0,789 g → Abzug = Vol.-% × 3,95 Prozentpunkte.
  Polhuis et al. 2017 (*Nutrients*): Bier wirkt kaum harntreibend, Wein und Schnaps kurz und
  schwach. Die früher verwendeten 10 ml/g (Eggleton 1942) überschätzen den Effekt. Folge: Bier zählt
  jetzt positiv (72 %), nur Schnaps zieht netto Wasser ab.
- Einträge, die noch mit den alten Standardwerten gespeichert waren, werden einmalig umgerechnet
  (Datenversion 2). Selbst angepasste Getränke bleiben unangetastet.

| Getränk | Wasser | Alk. | Hydrierung | Quelle |
|---|---|---|---|---|
| Wasser, Sprudel | 100 % | – | 100 % | USDA 99,9 % |
| Kräuter-/Kamillen-/Fenchel-/Früchtetee | 100 % | – | 100 % | USDA 99,7 % |
| Grüner / Schwarzer Tee | 100 % | – | 100 % | USDA 99,9 / 99,7 % |
| Schwarzer Kaffee, Americano | 99 % | – | 99 % | USDA 99,4 % |
| Espresso | 98 % | – | 98 % | USDA 97,8 % |
| Filterkaffee mit Milch | 97 % | – | 97 % | 200 ml Kaffee + 50 ml Milch |
| Latte Macchiato, Cappuccino | 90 % | – | 90 % | Espresso + Milch (88,6 %) |
| Matcha / Matcha Latte | 99 / 89 % | – | 99 / 89 % | wie Tee / überwiegend Milch |
| Kakao (mit Milch) | 81 % | – | 81 % | USDA 80,8 % |
| Milch | 89 % | – | 89 % | USDA Vollmilch 88,1 %, fettarm 89,5 % |
| Apfelsaft / Orangensaft | 88 % | – | 88 % | USDA 88,2 / 88,3 % |
| Schorlen (Apfel, Rhabarber, Johannisbeer, Maracuja) | 94 % | – | 94 % | halb Saft, halb Wasser |
| Traubenschorle | 92 % | – | 92 % | Traubensaft 84 % + Wasser |
| Cola / Cola Zero | 89 / 100 % | – | 89 / 100 % | USDA 89,4 / 99,7 % |
| Fanta / Sprite / Club-Mate / Eistee | 92 / 93 / 95 / 94 % | – | gleich | Etikett: 7,6 / ~6,6 / 5 / ~5,5 g Zucker |
| Smoothie | 86 % | – | 86 % | ~12 g Zucker + 1,5 g Ballaststoffe |
| Bier | 92 % | 5 % | 72 % | USDA 92,0 % |
| Radler | 91 % | 2,5 % | 81 % | halb Bier, halb Limo |
| Alkoholfreies Bier | 94 % | 0,5 % | 92 % | ~5 g Kohlenhydrate |
| Aperol Spritz | 81 % | 9 % | 45 % | 3 Prosecco : 2 Aperol (11 %, 26 g Zucker) : 1 Soda |
| Lillet Wild Berry | 86 % | 6 % | 62 % | 5 cl Lillet (17 %) + 10 cl Wild Berry |
| Sekt | 86 % | 11 % | 43 % | wie Wein |
| Weißwein / Rosé | 87 % | 12 % | 40 % | USDA 86,9 / 86,6 % |
| Rotwein | 86 % | 13 % | 35 % | USDA 86,5 % |
| Glühwein | 80 % | 10 % | 41 % | 9–12 % Vol., 7–15 g Zucker |
| Gin Tonic | 84 % | 10 % | 45 % | 4 cl Gin + 12 cl Tonic (91 %) |
| Shot (Schnaps) | 63 % | 40 % | −95 % | USDA 66,6 g/100 g |
| Shot (Likör) | 56 % | 20 % | −23 % | ~25–30 g Zucker |

### 4.5 Nachtragen und Bearbeiten
- Im Eintragen-Blatt Tag und Uhrzeit frei wählbar (bis 1 Jahr zurück, nicht in der Zukunft).
- Im Rückblick: Tag im Kalender wählen → „Eintrag nachtragen“; jeden Eintrag antippen → Menge,
  Uhrzeit ändern oder löschen.
- Einstellung „Neuer Tag beginnt um“ (0–5 Uhr, Standard 0 Uhr): Wer um 1 Uhr nachts noch trinkt,
  kann es so automatisch dem Vortag zuordnen.

### 4.6 Serien und Belohnungen
- Serie = aufeinanderfolgende Tage mit erreichtem Ziel. Heute zählt mit, sobald erreicht; die Serie
  reißt erst, wenn ein Tag vorbei ist, ohne das Ziel zu schaffen.
- Für **jede volle Woche** (7, 14, 21 … Tage am Stück) gibt es eine Belohnung. Gezählt wird über die
  ganze Historie (auch nachgetragene Tage), bereits erhaltene Belohnungen werden nie wieder entzogen.
- Belohnung: Geschenk antippen → eine **verschwommene Silhouette** („Wer ist das wohl?“) wird scharf →
  ein **zufälliges** noch gesperrtes Tier ist freigeschaltet (Zufall per `crypto.getRandomValues`).
  Sind alle gesammelt, gibt es einen Pfoten-Pokal.
- Gesperrte Tiere sind in der Sammlung nur **verschwommen** mit „???“ zu sehen, damit man nicht weiß, was kommt.
- 18 Tiere: Katze (Start), Schlafkatze, Winkekatze, Kartonkatze, Hase, Pinguin, Fuchs, Panda, Igel,
  Ente, Wal, Eule, Wombat, Erdmännchen, Koala, Otter, Capybara, Frosch. Aktives Tier jederzeit unter
  „Tiere“ wählbar.

### 4.7 Rückblick
- Monatskalender: erreichte Tage gefüllt, Serien als verbundene Bänder, heute markiert.
- Tagesansicht: Mini-Tier mit Füllstand, Summe, % vom Ziel, alle Einträge.
- Diagramm mit Umschalter **Tage** (7 Tage, blätterbar) · **Wochen** (Ø pro Tag + „5/7 geschafft“) ·
  **Monate** (Ø pro Tag). Ziellinie gestrichelt.
- Kennzahlen: aktuelle Serie, längste Serie, **volle Wochen** (Mo–So alle erreicht), Ø pro Tag, Ziel
  erreicht an X von Y Tagen.

### 4.8 Einstellungen
Profil + Ziel neu berechnen, Tagesziel manuell, Tagesbeginn, Ton an/aus, Getränke, Tiere,
Sicherung (Datei teilen / Text kopieren), Wiederherstellen (Datei / Text), alle Daten löschen.

### 4.9 Erinnerungen (Web Push, iOS ≥ 16.4, nur aus der Home-Bildschirm-App)
- Einstellungen → Erinnerungen: an/aus, von (5–14 Uhr), bis (15–23 Uhr), alle 1 / 1½ / 2 / 3 Stunden,
  „Test-Mitteilung senden“. Tippen auf die Mitteilung öffnet direkt Schlabber.
- Ist das Tagesziel erreicht, kommen an dem Tag keine Erinnerungen mehr.
- Text entsteht **auf dem iPhone**: „Anna, Zeit für einen Schluck 💧 – Noch 800 ml bis zu deinem Ziel 🐾“ (Name aus dem Profil). Apple lehnt den `Topic`-Header ab (BadWebPushTopic), er wird nicht gesendet. Der Push selbst ist leer;
  der Service Worker liest Name und Mengen aus einem lokalen IndexedDB-Schnappschuss.

**Datensparsamkeit (was Netlify bekommt und was nicht)**

| Auf dem Server (Netlify Blobs) | Nie auf dem Server |
|---|---|
| Push-Adresse von Apple, **AES-GCM-verschlüsselt** (Schlüssel nur als Netlify-Umgebungsvariable) | Name, Profil, Gewicht, Alter |
| Zeitzone, Erinnerungsfenster (von/bis/Abstand) | Getränke, Mengen, Ziel, Verlauf |
| Datum „Ziel heute erreicht“ (sonst nichts) | Tiere, Serien |
| Datum der letzten Nutzung | IP-Adressen werden nicht gespeichert |

- Speicher-Schlüssel ist ein Hash einer zufälligen Geräte-ID: kein Bezug zu einer Person.
- Pushes ohne Inhalt → auch Apple sieht keinen Text. Signiert per VAPID (ES256).
- Löschen: Erinnerungen ausschalten oder „Alle Daten löschen“ löscht den Eintrag sofort; ungenutzte
  iPhones werden nach 60 Tagen automatisch gelöscht; abgelaufene Push-Adressen (404/410) ebenso.
- Höchstens 10 Geräte; nur iPhones mit Zugangscode erreichen `/api/push`.
- Rechtlich: rein privater Gebrauch (DSGVO-Haushaltsausnahme, Art. 2 Abs. 2 c); trotzdem nach
  Datenminimierung gebaut. Netlify verarbeitet nur als Hoster.

## 5. Sicherheitsanforderungen

Bedrohung: Fremde finden die Adresse (z. B. über Zertifikats-Logs), rufen die App auf, schleusen
Code ein oder klauen Daten.

| # | Anforderung | Umsetzung |
|---|---|---|
| S1 | Nur die beiden Personen kommen hinein | Edge Function vor jeder Datei außer den App-Icons (iOS lädt das Home-Bildschirm-Icon ohne Cookie): ohne gültiges Cookie nur die Code-Seite (ohne App-Inhalt, ohne Skripte). Code nie im Klartext auf dem Server, nur `sha256(sha256(code))`. Cookie `HttpOnly; Secure; SameSite=Lax`, 400 Tage, bei Nutzung erneuert |
| S2 | Kein Code-Erraten | Rate-Limit 10 Versuche/Minute/IP + 800 ms Verzögerung bei falschem Code; Code 12 Zeichen aus 31 Zeichen (≈ 59 Bit) |
| S3 | Keine eingeschleusten Skripte (XSS) | CSP `script-src 'self'` und `style-src 'self'` ohne `unsafe-inline`, kein `eval`, keine Fremd-Domains. Alle Texte (Name, eigene Getränke) werden beim Anzeigen escaped |
| S4 | Keine Datenabflüsse | `connect-src 'self'`, keine Analytics, keine CDNs, keine Schriften von außen. Gesundheitsdaten verlassen das Gerät nur per Sicherung durch die Nutzerin selbst |
| S5 | Manipulierte Sicherungen | Max. 2 MB, `__proto__`/`constructor`/`prototype` werden verworfen, nur bekannte Felder, Zahlen begrenzt, unbekannte Getränke-IDs bereinigt. Fehlerhafte Datei ändert nichts |
| S6 | Kein Einbetten / Clickjacking, keine Suchmaschine | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Robots-Tag: noindex`, `robots.txt: Disallow: /` |
| S7 | Transport | HTTPS erzwungen, HSTS, `Referrer-Policy: no-referrer`, `Permissions-Policy` sperrt Kamera/Mikro/Standort |
| S8 | Keine Geheimnisse im Upload | `deploy.py` scannt vor jedem Upload nach Tokens, Schlüsseln und dem Zugangscode und bricht ab |
| S10 | Push-Server kann nicht missbraucht werden | `/api/push` nur mit Zugangscode, nur POST mit JSON ≤ 4 KB, Origin-Prüfung; Push-Adressen nur von Apple/Google/Mozilla/Microsoft (kein Aufruf beliebiger URLs); Geheimnisse (VAPID-Schlüssel, BLOB_KEY) nur lokal in `werkzeug/push-keys.json` und als Netlify-Umgebungsvariablen, nie in hochgeladenen Dateien |
| S9 | Sicher hochladen | Nur über `deploy.py` (bündelt den Zugangsschutz). Drag-and-Drop bei Netlify ist verboten |

## 6. Technischer Aufbau

```
schlabber/
  src/            die App: TypeScript + React 19, Zustand; sw.ts (Service Worker), i18n/, store.ts
  public/         Manifest, Icons, _headers (CSP), robots.txt; index.html = Einstieg für Vite
  netlify/        edge-functions/ (zugang.js = Tor, zugang-pruefen.js = Code-Formular), lib/
  netlify.toml    sagt Netlify, wo die Edge Functions liegen
  werkzeug/       zugang.py (Code verwalten), deploy.py (prüfen, hochladen, live testen), icons.swift
```
- Gebaut mit Vite (`npm run build`: tsc + Vite nach `dist/`; der Service Worker per vite-plugin-pwa,
  injectManifest). `deploy.py` baut, prüft den Build (kein Inline-Skript/-Stil, kein `eval`, keine fremden
  Adressen, kein Geheimnis) und lädt mit der Netlify-CLI hoch.
- Datenformat unverändert: `store.ts` schreibt dasselbe JSON wie die frühere Version ohne Build,
  Zustand trägt nur einen Zähler, der die Oberfläche neu zeichnet.
- Service Worker: alle Dateien vorab im Cache → offline; neue Version → Hinweis „Aktualisieren“.
- Speicher: ein JSON-Objekt in `localStorage` (Schlüssel `schlabber.v1`), dazu `navigator.storage.persist()`.
- Schrift: Systemschrift SF Pro Rounded (`ui-rounded`), keine Font-Dateien.

## 7. Akzeptanzkriterien (prüft `deploy.py` nach jedem Upload automatisch; alle erfüllt am 5. 11. 2026)

- [x] Ohne Cookie liefern `/`, `/index.html`, alle JS-Dateien, CSS und Manifest Status 403 ohne App-Inhalt.
- [x] Die Icons (`/apple-touch-icon.png`, `/icons/*`) sind ohne Cookie erreichbar, sonst zeigt iOS nur ein „S“.
- [x] `/robots.txt` erreichbar mit `Disallow: /`.
- [x] Falscher Code → 403; richtiger Code → 303 + Cookie; GET auf `/zugang` → Umleitung; PUT → 405.
- [x] Mit Cookie: Startseite 200 mit CSP (ohne `unsafe-inline`), `X-Frame-Options`, `X-Robots-Tag`,
      `Referrer-Policy`, HSTS; das App-Skript (`assets/index-….js`) live identisch mit dem Upload.
- [x] Geheimnis-Scan findet nichts; kein `eval`, keine externen Adressen im App-Code.
- [x] Lokal geprüft: keine CSP-Fehler in der Konsole; Getränkename `<img onerror=…>` wird als Text
      angezeigt; Sicherung mit `__proto__`, Müllwerten, falschem Format und > 2 MB wird abgewiesen
      oder bereinigt, vorhandene Daten bleiben.
- [x] Erinnerungen: `/api/push` ohne Code 403, mit Code richtiger öffentlicher Schlüssel; ungültige ID,
      fremde Push-Adresse, falscher Typ und > 4 KB werden abgewiesen; Zeitplan `*/15 * * * *` aktiv.
- [x] Push Ende-zu-Ende geprüft (Chrome/FCM) und auf dem iPhone (Apple) bestätigt; Überschrift z. B. „Anna, Zeit für einen Schluck 💧“, Text „Noch 800 ml bis zu deinem Ziel 🐾“.
- [x] Offline geprüft (headless Chrome): nach dem ersten Laden alle Dateien im Cache; bei abgeschaltetem
      Server startet die App, Eintragen und Speichern funktionieren.
- [x] Lokal geprüft: Einrichtung, Eintragen, Nachtragen, Löschen/Rückgängig, Ziel-Konfetti, Serie,
      Belohnung, Tierwahl, Rückblick (Kalender, Tage/Wochen), Dunkelmodus.

Netlify-Einstellung: Neue Projekte des Teams liegen hinter einem Netlify-Login. Für Schlabber gilt
er nur für Vorschau-Deploys (`sso_login_context: non_production`), die Live-Seite schützt der eigene
Zugangscode – sonst käme die zweite Person ohne Netlify-Konto nicht hinein.

## 8. Betrieb
- Adresse: siehe ANLEITUNG.md. Code anzeigen/wechseln: `werkzeug/zugang.py`.
- Updates: Dateien in `src/` ändern → `python3 -I werkzeug/deploy.py`.
- Notfall: Projekt bei Netlify löschen; die Apps laufen offline weiter, Daten bleiben auf den Geräten.

## 9. Restrisiken
- Wer das entsperrte iPhone hat, sieht die Daten (wie bei jeder App).
- iOS kann Website-Daten löschen, wenn die Home-Bildschirm-App lange nicht geöffnet wird oder man sie
  löscht → regelmäßig „Sicherung“ machen (die App erinnert alle 30 Tage).
- Der Zugangscode schützt die App-Dateien, nicht die Daten; die liegen ohnehin nur auf dem Gerät.
- Die Werte sind Durchschnitte; einzelne Marken und Rezepte weichen ein paar Prozent ab.
