# Play Console: Health Connect declaration

Play Console → Policy → App content → "Health apps" declaration and the Health Connect permissions
declaration. The review is in English, so the texts are English.
Prepared 2026-12-15 for WRITE_HYDRATION (1.0.1); updated 2026-12-16 for READ_WEIGHT and READ_HEIGHT
(from 1.0.3 on): the declaration has to list all three permissions.

## Health apps declaration (feature categories)

Tick only: **Nutrition and weight management** (hydration tracking) — done 2026-12-16 („Ernährungs- und Gewichtskontrolle“). If the form offers it separately,
also **Activity and fitness → wellness tracking** is acceptable, but one category is enough. Not a
medical device, no medical claims, not for clinical use.

## Permissions

- `android.permission.health.WRITE_HYDRATION` (write hydration)
- `android.permission.health.READ_WEIGHT` (read weight)
- `android.permission.health.READ_HEIGHT` (read height)

## Core functionality / what the app does

> Schlabber is a hydration tracker. Users log the drinks they have; the app calculates how much water
> each drink provides (from its water content, minus the dehydrating effect of alcohol) and shows
> progress toward a personal daily hydration goal, with streaks and reminders. The daily goal is
> calculated from the user's weight, height, age and activity level.

Category: the closest offered, e.g. "Nutrition / hydration tracking", else "Fitness and wellness".

## How the app uses Write Hydration

> This is an optional feature and off by default. Only when the user turns on "Write to Health
> Connect" (in the first-start questions or in Schlabber's settings) and grants the permission does
> Schlabber write each drink the user logs to Health Connect as a hydration record (time and amount
> of water). When the user edits or deletes an entry in Schlabber, the matching record in Health
> Connect is updated or deleted; drinks that provide no water (e.g. spirits) are not written. Turning
> the switch off stops writing; records already written stay in Health Connect, where the user can
> delete them. If the permission is revoked, Schlabber stops writing, turns the switch off and shows
> how to allow it again. This lets users see their hydration in Health Connect and in other health
> apps they choose. No data leaves the device: the app has no internet permission.

### Short version (for fields with a character limit)

> Optional, off by default. When the user turns on "Write to Health Connect" and grants the permission,
> Schlabber writes each logged drink as a hydration record (time and water amount) and updates or
> deletes it when the user edits or deletes the entry. Drinks without water are not written. No data
> leaves the device (no internet permission).

## How the app uses Read Weight and Read Height

> The personal daily hydration goal is calculated from body weight and height (about 30–35 ml per kg,
> adjusted for age and activity). Instead of typing them in, the user can tap "Take weight and height"
> in the first-start questions, or "Take from Health Connect" in their profile (which the app also
> suggests updating once a year). Only then, and only after the user grants the permission, Schlabber
> reads the single most recent weight record and the single most recent height record and fills them
> into the profile, where the user can still change them before saving. Nothing else is read, there
> is no background reading, and the values are stored only in the app's private storage on the device
> as part of the profile. They are never shared and never leave the device: the app has no internet
> permission.

### Short version (for fields with a character limit)

> Used to calculate the personal daily hydration goal. Only when the user taps "Take from Health
> Connect" (first start or profile) and grants the permission, Schlabber reads the latest weight and
> height once and fills them into the profile. No background reading, nothing else read, stored only
> on the device, never shared (no internet permission).

### German texts as entered in the Console (2026-12-16, release 1.0.4)

The form asked only about the two read permissions, one text each:

- READ_WEIGHT: „Schlabber berechnet aus dem Körpergewicht das persönliche Trinkziel (etwa 30–35 ml pro kg,
  angepasst an Alter und Aktivität). Nur wenn die Nutzerin oder der Nutzer bei den Startfragen auf „Gewicht
  und Größe übernehmen“ oder im Profil auf „Aus Health Connect übernehmen“ tippt und die Berechtigung
  erteilt, liest die App einmalig den neuesten Gewichtswert und trägt ihn ins Profil ein, wo er vor dem
  Speichern noch geändert werden kann. Es gibt kein Lesen im Hintergrund. Der Wert bleibt auf dem Gerät und
  wird nie weitergegeben (die App hat keine Internet-Berechtigung).“
- READ_HEIGHT: „Die Körpergröße verfeinert das Trinkziel: Zusammen mit dem Gewicht schätzt Schlabber daraus
  den Körperbau, damit das Ziel bei großen oder kleinen Menschen nicht zu hoch oder zu niedrig ausfällt.
  Gelesen wird nur auf Wunsch, nämlich beim Tippen auf „Gewicht und Größe übernehmen“ (Startfragen) oder
  „Aus Health Connect übernehmen“ (Profil), und nur nach erteilter Berechtigung: einmalig der neueste
  Größenwert, der ins Profil eingetragen wird und dort änderbar bleibt. Kein Lesen im Hintergrund, keine
  Weitergabe, die Daten verlassen das Gerät nie.“

### User-visible places of the features

- First-start questions → step "Take it from Health Connect?" (shown only where Health Connect is
  available): button "Take weight and height" and switch "Add drinks to Health Connect".
- Profile (Settings → You) → button "Take from Health Connect".
- Settings → section "Health Connect" → switch "Write to Health Connect", with a line explaining that
  hydration is written and only weight and height are read, on request.

The Health Connect permission dialog opens on these actions; its privacy link goes to the policy below
(`ViewPermissionUsageActivity` / rationale screen in the app).

### Android versions

minSdk 26. On Android 14+ Health Connect is part of the system; on Android 8–13 the app shows a button
to install or update the Health Connect app from Play if it is missing or outdated.

## Privacy policy

https://steppicrew.github.io/schlabber-privacy/ — its "Health Connect" section covers writing hydration
and reading weight and height, with the Limited Use sentence ("The use of information received from
Health Connect will adhere to the Health Connect Permissions policy, including the Limited Use
requirements.").

## Data safety form

No change: data written to or read from Health Connect stays on the device; Play counts only data
that leaves the device as collected or shared.

## If Google asks for a video

A short screen recording: first start → "Take weight and height" → Health Connect permission dialog →
the values in the next steps; then settings → "Write to Health Connect" → permission dialog → a drink
logged → the hydration record visible in Health Connect.
