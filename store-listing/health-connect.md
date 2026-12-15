# Play Console: Health Connect declaration

To fill in once a build that requests `android.permission.health.WRITE_HYDRATION` is uploaded
(Play Console → App content → Health apps / Health Connect). The review is in English.
Prepared 2026-12-15.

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
> that provide no water (e.g. spirits) are not written. Turning the switch off stops writing. This
> lets users see their hydration in Health Connect and in other health apps they choose. Schlabber
> does not request any read permission and never reads data from Health Connect. No data leaves the
> device: the app has no internet permission.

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
