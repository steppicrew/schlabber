# Schlabber aufs iPhone

Die App läuft unter der Adresse eurer Netlify-Seite (`WEB_URL` in `.env`) und ist **privat**: Ohne Zugangscode sieht man
nur eine Code-Seite. Nach dem ersten Öffnen läuft sie auch offline. Deine Trinkdaten bleiben immer
auf deinem Handy, die der anderen Person auf ihrem.

## 1. Zugangscode

Anzeigen (im Terminal, im Ordner `schlabber`):

```
python3 -I werkzeug/zugang.py zeigen
```

- Nur persönlich oder per privater Nachricht weitergeben.
- Einmal pro Gerät eingeben (in der Home-Bildschirm-App ggf. noch einmal, iOS trennt das von Safari).
- Groß-/Kleinschreibung, Leerzeichen und Bindestriche sind egal.
- Code wechseln: `python3 -I werkzeug/zugang.py neu --ersetzen`, danach `python3 -I werkzeug/deploy.py`.
  Beide geben einmal den neuen Code ein, die Daten bleiben.

## 2. Installieren (bei dir und bei der anderen Person)

1. Die Adresse der App (`WEB_URL`) in **Safari** öffnen, Code eingeben.
2. Teilen-Symbol → **„Zum Home-Bildschirm“** → Hinzufügen.
3. Schlabber vom Home-Bildschirm öffnen (ggf. Code noch einmal eingeben) und die Einrichtung
   durchgehen: Name, Geschlecht, Alter, Größe, Gewicht, Aktivität → Tagesziel.

Wichtig: Immer die App vom Home-Bildschirm benutzen, nicht den Safari-Tab – die beiden haben
getrennte Speicher.

## 3. So funktioniert’s

- **Trinken eintragen:** Unten auf ein Getränk tippen → Menge wählen → „Hinzufügen“. „Alle Getränke“
  zeigt die ganze Liste. Mit ★ unter Einstellungen → Getränke holst du Lieblinge nach unten.
- **Vergessen?** Im Eintragen-Blatt „Gestern“ oder „Anderer Tag“ + Uhrzeit wählen. Oder Rückblick
  (Wellen-Symbol) → Tag antippen → „Eintrag nachtragen“. Einträge antippen zum Ändern/Löschen.
- **Werte = Wassergehalt** (USDA-Nährwertdaten bzw. Etikett, Quelle steht beim Getränk). Koffein zieht nichts ab, Alkohol ca. 5 ml pro Gramm: Bier 0,5 L zählt +360 ml, ein Schnaps-Shot −19 ml. Alle Prozente sind änderbar.
- **Serie & Tiere:** 7 Tage am Stück Ziel geschafft → Geschenk → ein zufälliges Überraschungs-Tier
  (18 insgesamt, gesperrte sind verschwommen). Unter „Tiere“ wechselst du jederzeit.
- **Ohne Internet:** Nach dem ersten Öffnen läuft alles offline (Eintragen, Rückblick, Tiere).
  Internet braucht es nur fürs allererste Öffnen/Code-Eingeben und um Updates zu bekommen.
- **Nachteule?** Einstellungen → „Neuer Tag beginnt um“ z. B. 3:00, dann zählt der Drink um 1 Uhr
  noch zum Vortag.
- **Erinnerungen:** In Schlabber (vom Home-Bildschirm geöffnet!) → Einstellungen → Erinnerungen →
  einschalten → „Erlauben“. Zeiten wählen, mit „Test-Mitteilung senden“ ausprobieren. Antippen der
  Mitteilung öffnet Schlabber. Ist dein Ziel erreicht, ist für den Tag Ruhe. Eine alte
  Kurzbefehle-Automation kannst du löschen.

## 4. Daten sichern

Einstellungen → **„Sichern (Datei)“** (z. B. per AirDrop an dich oder in „Dateien“) oder
„Als Text kopieren“. Wiederherstellen: Einstellungen → „Wiederherstellen“ – wird zusammengeführt,
nichts geht verloren. Die App erinnert ca. alle 30 Tage daran.

Wenn du die App vom Home-Bildschirm löschst, löscht iOS auch ihre Daten. Also vorher sichern.

## 5. Updates hochladen

Dateien in `src/` (oder `public/`) ändern, dann:

```
python3 -I werkzeug/deploy.py
```

Das Skript prüft alles (inkl. Geheimnis-Scan), lädt App + Zugangsschutz hoch und testet danach live,
dass ohne Code nichts erreichbar ist. **Nie per Drag-and-Drop bei Netlify hochladen** – dann fehlt
der Zugangsschutz. Auf den iPhones erscheint beim nächsten Öffnen „Neue Version verfügbar →
Aktualisieren“. (Falls `netlify` sich beschwert: einmal `netlify login`.)

Lokal ausprobieren: `npm run dev` (Vite). Die gebaute App mit denselben Sicherheits-Headern: `npm run build`,
dann `python3 -I dev/serve.py` → http://127.0.0.1:8765. Offline-Modus lokal: `python3 -I dev/serve.py --dist`
→ http://localhost:8766.

## 6. Geheimnisse

- Zugangscode und Push-Schlüssel stehen nur in `.env` (`ACCESS_CODE`, `VAPID_*`, `BLOB_KEY`), liegen nur
  auf dem Rechner und werden nie hochgeladen. Nicht weitergeben. Ältere `werkzeug/zugang.txt`,
  `push-keys.json` und `netlify-site.json` übernehmen die Werkzeuge beim nächsten Aufruf in `.env`.
- Push-Schlüssel tauschen: die Zeilen `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_JWK` und `BLOB_KEY` aus `.env`
  löschen, dann `python3 -I werkzeug/deploy.py` (legt neue an).
  Danach auf beiden iPhones Erinnerungen einmal aus- und wieder einschalten.

## 7. Notfall

Netlify → Projekt **schlabber** → *Project configuration → General* → löschen. Die Apps laufen
offline weiter, Sicherungen funktionieren weiterhin.
