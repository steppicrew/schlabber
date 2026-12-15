<!-- Erzeugt von werkzeug/konfig.py aus werkzeug/privacy.template.md und .env. Dort ändern, nicht hier. -->

# Schlabber · Datenschutzerklärung

*Stand: 2026-12-15* · [English version below](#schlabber--privacy-policy)

Schlabber ist eine Trink-App mit Katze: Du trägst ein, was du trinkst, und die Katze füllt sich. Schlabber
stammt von [zissis2019](https://github.com/zissis2019); die Android-App baut darauf auf. Was du einträgst,
bleibt auf deinem Gerät.

## Android-App: deine Daten verlassen das Gerät nicht

Die Android-App hat keine Internet-Berechtigung. Das ist nicht nur ein Versprechen: Android selbst verhindert,
dass die App eine Netzwerkverbindung aufbaut. Es gibt keinen Server, der deine Daten empfangen könnte, und
keinerlei Analyse-, Tracking-, Absturzberichts- oder Werbecode.

## Was gespeichert wird, und wo

Dein Profil (Name, Geschlecht, Alter, Größe, Gewicht, Aktivität), dein Tagesziel, deine Einträge (Getränk,
Menge, Uhrzeit), eigene Getränke, Tiere und Einstellungen liegen nur im privaten Speicher der App auf deinem
Gerät. Andere Apps kommen nicht heran. Die Android-Sicherung in die Cloud ist für die App ausgeschaltet, es
wird also nichts in ein Online-Backup kopiert.

## Daten aus anderen Apps und an andere Apps

Schlabber kann Getränke mit anderen Apps auf deinem Gerät austauschen, zum Beispiel einem Bierzähler oder
einem Tagebuch wie Kladde. Dafür nutzt es ADX (App Data Exchange), einen Austausch nur auf dem Gerät, ohne
Netzwerk.

- **Empfangen:** Eine andere App kann erst Getränke in Schlabber eintragen, wenn du sie in Schlabber erlaubt
  hast; die Erlaubnis gilt nur für diese App mit ihrem Signaturzertifikat. Sie kann nur ihre eigenen Einträge
  anlegen, ändern und löschen und nie etwas aus Schlabber lesen. Schlabber merkt sich, welche Apps du erlaubt
  hast, welche ihrer Getränke welchem Schlabber-Getränk entsprechen und von welcher App ein Eintrag stammt. Du
  kannst eine App jederzeit wieder trennen; was sie geschickt hat, bleibt in Schlabber.
- **Senden:** Nur wenn du es für eine App einschaltest, schickt Schlabber ihr deine Einträge: Getränk, Uhrzeit,
  Menge, Wasserwirkung und, falls ein Eintrag aus einer anderen App kam, deren Paketnamen. Die empfangende App
  muss Schlabber vorher ebenfalls erlauben. Ausschalten stoppt das Senden; was schon angekommen ist, bleibt dort
  und unterliegt der Datenschutzerklärung dieser App.

## Health Connect

Nur wenn du es einschaltest und in Health Connect erlaubst, schreibt Schlabber deine Einträge als „Flüssigkeitszufuhr“
in Health Connect, Androids Speicher für Gesundheitsdaten auf deinem Gerät: pro Eintrag die Uhrzeit und die
Wassermenge, die er dir bringt. Ändert oder löschst du einen Eintrag, ändert bzw. löscht Schlabber ihn dort ebenfalls.
Schlabber fragt nur nach der Erlaubnis zum Schreiben von Flüssigkeitszufuhr, liest nichts aus Health Connect und gibt
nichts davon weiter. Andere Apps, denen du in Health Connect das Lesen erlaubst, können diese Einträge lesen. Die
Erlaubnis kannst du in Health Connect jederzeit zurücknehmen und dort auch löschen, was Schlabber geschrieben hat.
Die Verwendung von Informationen aus Health Connect hält sich an die Health-Connect-Berechtigungsrichtlinie
einschließlich der Anforderungen zur eingeschränkten Nutzung.

## Erinnerungen

Schaltest du Erinnerungen ein, fragt die App nach der Erlaubnis für Mitteilungen und plant sie auf deinem Gerät
ein. Auch das geschieht nur auf dem Gerät.

## Sicherung

Nur wenn du es auslöst, schreibt Schlabber alle Daten in eine Datei an den Ort, den du wählst; Schlabber selbst
schickt sie nirgendwohin. Die Datei ist nicht verschlüsselt. Was danach mit ihr geschieht, liegt bei dir und
dem Ort, an dem du sie gespeichert hast. Beim Einspielen liest Schlabber nur die Datei, die du auswählst.

## Web-Version

Die Web-Version (PWA) speichert alles ebenso nur im Browser deines Geräts. Ausnahme sind die Erinnerungen per
Web Push: Dafür speichert der Server (gehostet bei Netlify) pro Gerät nur eine verschlüsselte Push-Adresse,
deine Zeitzone, das Erinnerungsfenster und ob dein Tagesziel heute erreicht ist – keine Getränke, Mengen oder
Namen. Ein Zugangscode schützt die Web-Version; dafür setzt der Server ein Cookie. Netlify verarbeitet dabei
als Hoster technisch notwendige Verbindungsdaten wie die IP-Adresse.

## Keine Weitergabe

Deine Daten werden an niemanden weitergegeben, auch nicht an die Entwickler. Die Android-App enthält keinen
Code Dritter, der sie empfängt.

## Du behältst die Kontrolle

Die App zu deinstallieren oder ihren Speicher in den Android-Einstellungen zu löschen, entfernt alles, was sie
gespeichert hat. In der App löscht „Alle Daten löschen“ ebenfalls alles.

## Änderungen

Sollte die App deine Daten je anders verarbeiten, steht es zuerst hier, mit neuem Datum.

## Kontakt

Fragen bitte per E-Mail an schlabber@steppicrew.de.

---

# Schlabber · Privacy policy

*Last updated: 2026-12-15*

Schlabber is a drinking tracker with a cat: you log what you drink and the cat fills up. Schlabber was created
by [zissis2019](https://github.com/zissis2019); the Android app builds on it. What you record stays on your
device.

## Android app: your data never leaves your device

The Android app has no internet permission. This is not just a promise: Android itself prevents the app from
making any network connection. There is no server that could receive your data, and no analytics, tracking,
crash reporting or advertising code of any kind.

## What is stored, and where

Your profile (name, sex, age, height, weight, activity), your daily goal, your entries (drink, amount, time),
your own drinks, animals and settings are stored only in the app's private storage on your device. Other apps
cannot read it. Android cloud backup is turned off for the app, so nothing is copied to an online backup.

## Data from and to other apps

Schlabber can exchange drinks with other apps on your device, such as a beer counter or a diary like Kladde. It
uses ADX (App Data Exchange), which works on the device only, without any network.

- **Receiving:** another app can log drinks into Schlabber only after you approve it in Schlabber; the approval
  is tied to that app and its signing certificate. It can add, change and delete only its own entries and can
  never read anything from Schlabber. Schlabber remembers which apps you approved, which of their drinks match
  which Schlabber drink, and which app each entry came from. You can disconnect an app at any time; what it sent
  stays in Schlabber.
- **Sending:** only if you turn it on for an app, Schlabber sends it your entries: drink, time, amount, hydration
  effect and, for an entry that came from another app, that app's package name. The receiving app has to approve
  Schlabber first. Turning it off stops sending; what has already arrived stays there and is covered by that
  app's privacy policy.

## Health Connect

Only if you turn it on and allow it in Health Connect, Schlabber writes your entries as "hydration" to Health
Connect, Android's store for health data on your device: for each entry its time and the amount of water it gives
you. If you change or delete an entry, Schlabber changes or deletes it there too. Schlabber asks only for permission
to write hydration, reads nothing from Health Connect and shares none of it. Other apps you allow in Health Connect
to read hydration can read these entries. You can take the permission back in Health Connect at any time and delete
there what Schlabber wrote. The use of information received from Health Connect will adhere to the Health Connect
Permissions policy, including the Limited Use requirements.

## Reminders

If you turn on reminders, the app asks for permission to show notifications and schedules them on your device.
This too happens on your device only.

## Backup

Only when you ask for it, Schlabber writes all its data into one file at the place you pick; Schlabber itself
sends it nowhere. The file is not encrypted. What happens to it after that is up to you and the place you saved
it to. Restoring reads only the file you pick.

## Web version

The web version (PWA) likewise keeps everything in your device's browser only. The exception is reminders via
Web Push: for these, the server (hosted by Netlify) keeps per device only an encrypted push address, your time
zone, the reminder window and whether today's goal is reached – no drinks, amounts or names. An access code
protects the web version, for which the server sets a cookie. As the host, Netlify processes technically
necessary connection data such as your IP address.

## No sharing

Your data is never shared with anyone, including the developers. The Android app contains no third-party code
that receives it.

## You stay in control

Uninstalling the app, or clearing its storage in Android's settings, deletes everything it holds. In the app,
"Alle Daten löschen" (delete all data) does the same.

## Changes

If the app ever handles your data differently, this page will say so first, with a new date.

## Contact

Questions can be sent by email to schlabber@steppicrew.de.
