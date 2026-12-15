# Play Console: Health Connect declaration

To fill in now that a build requesting `android.permission.health.WRITE_HYDRATION` is on the internal
track (1.0.1, versionCode 2): Play Console → Policy → App content → "Health apps" declaration and the
Health Connect permissions declaration. The review is in English, so the texts are English.
Prepared 2026-12-15, updated for the switch as built (1.0.1).

## Health apps declaration (feature categories)

Tick only: **Nutrition and weight management** (hydration tracking). If the form offers it separately,
also **Activity and fitness → wellness tracking** is acceptable, but one category is enough. Not a
medical device, no medical claims, not for clinical use.

## Permission

`android.permission.health.WRITE_HYDRATION` (write hydration) — the only one. No read permission.

## Core functionality / what the app does

> Schlabber is a hydration tracker. Users log the drinks they have; the app calculates how much water
> each drink provides (from its water content, minus the dehydrating effect of alcohol) and shows
> progress toward a personal daily hydration goal, with streaks and reminders.

Category: the closest offered, e.g. "Nutrition / hydration tracking", else "Fitness and wellness".

## How the app uses Write Hydration

> This is an optional feature and off by default. Only when the user turns on "Write to Health
> Connect" in Schlabber's settings and grants the permission does Schlabber write each drink the user
> logs to Health Connect as a hydration record (time and amount of water). When the user edits or
> deletes an entry in Schlabber, the matching record in Health Connect is updated or deleted; drinks
> that provide no water (e.g. spirits) are not written. Turning the switch off stops writing; records already written stay in Health Connect, where the user
> can delete them. If the permission is revoked, Schlabber stops writing, turns the switch off and
> shows how to allow it again. This lets users see their hydration in Health Connect and in other
> health apps they choose. Schlabber
> does not request any read permission and never reads data from Health Connect. No data leaves the
> device: the app has no internet permission.

### Short version (for fields with a character limit: 398 characters)

> Optional, off by default. When the user turns on "Write to Health Connect" and grants the permission,
> Schlabber writes each logged drink as a hydration record (time and water amount) and updates or
> deletes it when the user edits or deletes the entry. Drinks without water are not written. No read
> permission, nothing is read from Health Connect, no data leaves the device (no internet permission).

### User-visible place of the feature

Settings → section "Health Connect" → switch "Write to Health Connect" (German UI: "In Health Connect
schreiben"), with a line explaining that only hydration is written and nothing is read. The Health
Connect permission dialog opens when the switch is turned on; its privacy link goes to the policy below
(`ViewPermissionUsageActivity` / rationale screen in the app).

### Android versions

minSdk 26. On Android 14+ Health Connect is part of the system; on Android 8–13 the app shows a button
to install or update the Health Connect app from Play if it is missing or outdated.

## Privacy policy

https://steppicrew.github.io/schlabber-privacy/ — has a "Health Connect" section with the Limited Use
sentence ("The use of information received from Health Connect will adhere to the Health Connect
Permissions policy, including the Limited Use requirements.").

## Data safety form

No change: data written to Health Connect stays on the device; Play counts only data that leaves the
device as collected or shared.

## If Google asks for a video

A short screen recording: settings → "Write to Health Connect" switch → Health Connect permission
dialog → a drink logged → the hydration record visible in Health Connect.
