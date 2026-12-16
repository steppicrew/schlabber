# PRD: Schlabber – the drinking cat

As of 5 Nov 2026 · private project for two people · version 1.0

> This is the original requirements document for the web app (PWA). Everything since – the Android app on
> Google Play, 24 languages, Health Connect, ADX, Schlabber Pro, sharing – is described in the
> [README](README.md).

> **Schlabber** (German for the way cats lap up their water): an iPhone app in which a cat fills up with
> everything you drink during the day. Goal reached → cat full and happy. A week kept up → a surprise animal in
> a gift.

## 1. Purpose and audience

- Two people, each with their own iPhone and their own data.
- Problem: you drink too little and forget about it. Existing apps (e.g. Waterllama) are full of ads,
  subscription locks ("🔒 coffee") and social media banners.
- Schlabber does the same without locks, without an account, without tracking, in German.

## 2. Platform decision

| Option | Decision |
|---|---|
| Web app (PWA) on Netlify, "Add to Home Screen" | **chosen** – runs on both iPhones right away, no Apple developer account, no reinstalling every 7 days, works offline, automatic updates |
| Native SwiftUI app via Xcode | rejected – with a free Apple account it runs for only 7 days |

Data model: **each device stores only its own data locally** (localStorage). There is no account and no
sync. The only exception: for reminders (4.9) the server stores, per iPhone, an encrypted push address and the
reminder times – no drink data. Backup/moving by file (AirDrop) or text.

## 3. Goals and non-goals

**Goals (v1)**
1. Log drinks in 2 taps; the cat fills up visibly and animated.
2. Many drinks with sourced water content (USDA/label); alcohol subtracts water.
3. Add and edit forgotten drinks for past days.
4. A personal daily goal from sex, age, height, weight and activity.
5. Streaks and rewards: every full 7-day streak unlocks a random surprise animal.
6. History: calendar, days/weeks/months, full weeks, longest streak.
7. Private and secured like the Inselkatalog (access code, strict headers, no third-party code).

8. Reminders by push notification (since 5 Nov 2026, see 4.9), data-sparing.

**Non-goals (v1)**
- Seeing each other's data, accounts, cloud sync.
- Apple Health, widgets, Apple Watch (only possible natively).
- Medical advice. The goal is a guideline, not medical advice.

## 4. Features

### 4.1 Setup (onboarding)
Name → sex (female/male/diverse) → age → height → weight → activity (low/medium/high).
Result: a suggested daily goal, adjustable with ±. Everything can be changed later in the settings.

**Formula** (amount to drink from beverages, not total water; rounded to 50 ml, limited to 1,500–4,000 ml):

```
reference weight = weight, but with BMI > 25: weight at BMI 25 + 25 % of the excess
ml per kg        = 30 (under 30 yrs) · 28 (30–55 yrs) · 26 (over 55 yrs)
factor           = 1.0 male · 0.92 female · 0.96 diverse
goal             = reference weight × ml/kg × factor + activity (0 / +250 / +500 ml)
```
Examples: woman, 25 yrs, 168 cm, 60 kg, medium → 1,900 ml · man, 27 yrs, 182 cm, 80 kg, medium → 2,650 ml.
Basis: the rule of thumb of 30–35 ml/kg (DGE/EFSA order of magnitude: women ≈ 1.6 L, men ≈ 2.0 L from
beverages with little exercise); height enters through the BMI so that a high weight does not inflate the goal.

A changed goal applies **from today**. Past days keep the goal they had.

### 4.2 Home screen
- A big number "1,250 ml", below it "Hydration · 62 % of your goal".
- The active animal as a silhouette, filled from below with animated water (fill level = % of the goal).
  The face reacts: normal → happy from 100 %.
- Top left a streak badge ("🐾 5 days"), top right history and settings.
- At the bottom a quick choice (scrolls horizontally) with the favourite drinks + "All".
- In the morning (until 11 a.m.), if yesterday's goal was narrowly missed: the hint "Forgot something
  yesterday? Add it".
- If a reward is waiting: a yellow banner "Collect your reward".

### 4.3 Logging a drink
Tapping a drink opens a sheet with: amount (quick-choice chips + ±), for milk drinks cow's milk/oat milk/none,
day and time (default: now), a preview of the hydration ("+225 ml"; for a shot e.g. "−19 ml · alcohol draws
water"). After logging: a drop animation, the number counts up, a hint with "Undo". Reaching the goal: confetti +
a happy animal.

### 4.4 Drinks and hydration (by water content since 8 Nov 2026)
**Formula:** hydration = water content − alcohol effect. The value is stored **when logging**; later changes do
not alter the past. Every value can be changed under "Drinks", and you can create your own drinks. The app
shows the source with each drink.

- **Water content:** USDA FoodData Central (SR Legacy, nutrient "Water", g/100 g). German products and mixed
  drinks are calculated from the label: 100 − sugar − alcohol (g) − other dry matter.
- **Caffeine:** no deduction. Coffee, tea, cola and lager keep as much fluid in the body as water
  (Maughan et al. 2016, *Am J Clin Nutr*, Beverage Hydration Index, n = 72).
- **Milk:** counts with its water content (89 %). It used to say 110 %: that was the "Beverage Hydration Index"
  (milk stays in the body longer, BHI ≈ 1.5), but not its water content.
- **Alcohol:** about **5 ml of extra urine per gram of alcohol** (Hobson & Maughan 2010: 1 L of 4 % beer →
  +158 ml compared with alcohol-free beer). 1 ml of alcohol = 0.789 g → deduction = % ABV × 3.95 percentage
  points. Polhuis et al. 2017 (*Nutrients*): beer is hardly diuretic, wine and spirits briefly and weakly. The
  10 ml/g used before (Eggleton 1942) overestimates the effect. Consequence: beer now counts positively (72 %),
  only spirits draw water net.
- Entries still stored with the old default values are converted once (data version 2). Drinks you adjusted
  yourself stay untouched.

| Drink | Water | Alc. | Hydration | Source |
|---|---|---|---|---|
| Water, sparkling water | 100 % | – | 100 % | USDA 99.9 % |
| Herbal/chamomile/fennel/fruit tea | 100 % | – | 100 % | USDA 99.7 % |
| Green / black tea | 100 % | – | 100 % | USDA 99.9 / 99.7 % |
| Black coffee, Americano | 99 % | – | 99 % | USDA 99.4 % |
| Espresso | 98 % | – | 98 % | USDA 97.8 % |
| Filter coffee with milk | 97 % | – | 97 % | 200 ml coffee + 50 ml milk |
| Latte macchiato, cappuccino | 90 % | – | 90 % | espresso + milk (88.6 %) |
| Matcha / matcha latte | 99 / 89 % | – | 99 / 89 % | like tea / mostly milk |
| Cocoa (with milk) | 81 % | – | 81 % | USDA 80.8 % |
| Milk | 89 % | – | 89 % | USDA whole milk 88.1 %, low-fat 89.5 % |
| Apple juice / orange juice | 88 % | – | 88 % | USDA 88.2 / 88.3 % |
| Spritzers (apple, rhubarb, currant, passion fruit) | 94 % | – | 94 % | half juice, half water |
| Grape spritzer | 92 % | – | 92 % | grape juice 84 % + water |
| Cola / Cola Zero | 89 / 100 % | – | 89 / 100 % | USDA 89.4 / 99.7 % |
| Fanta / Sprite / Club-Mate / iced tea | 92 / 93 / 95 / 94 % | – | same | label: 7.6 / ~6.6 / 5 / ~5.5 g sugar |
| Smoothie | 86 % | – | 86 % | ~12 g sugar + 1.5 g fibre |
| Beer | 92 % | 5 % | 72 % | USDA 92.0 % |
| Radler (shandy) | 91 % | 2.5 % | 81 % | half beer, half lemonade |
| Alcohol-free beer | 94 % | 0.5 % | 92 % | ~5 g carbohydrates |
| Aperol Spritz | 81 % | 9 % | 45 % | 3 prosecco : 2 Aperol (11 %, 26 g sugar) : 1 soda |
| Lillet Wild Berry | 86 % | 6 % | 62 % | 5 cl Lillet (17 %) + 10 cl Wild Berry |
| Sparkling wine | 86 % | 11 % | 43 % | like wine |
| White wine / rosé | 87 % | 12 % | 40 % | USDA 86.9 / 86.6 % |
| Red wine | 86 % | 13 % | 35 % | USDA 86.5 % |
| Mulled wine | 80 % | 10 % | 41 % | 9–12 % ABV, 7–15 g sugar |
| Gin and tonic | 84 % | 10 % | 45 % | 4 cl gin + 12 cl tonic (91 %) |
| Shot (spirits) | 63 % | 40 % | −95 % | USDA 66.6 g/100 g |
| Shot (liqueur) | 56 % | 20 % | −23 % | ~25–30 g sugar |

### 4.5 Adding later and editing
- In the logging sheet, day and time can be chosen freely (up to 1 year back, not in the future).
- In the history: pick a day in the calendar → "Add entry"; tap any entry → change the amount or time, or
  delete it.
- The setting "New day starts at" (0–5 a.m., default midnight): whoever still drinks at 1 a.m. can have it
  counted for the day before automatically.

### 4.6 Streaks and rewards
- Streak = consecutive days with the goal reached. Today counts as soon as it is reached; the streak breaks
  only once a day is over without reaching the goal.
- For **every full week** (7, 14, 21 … days in a row) there is a reward. It is counted over the whole history
  (including days added later); rewards already received are never taken away.
- Reward: tap the gift → a **blurred silhouette** ("Who could that be?") turns sharp → a **random** still-locked
  animal is unlocked (randomness via `crypto.getRandomValues`). Once all are collected, there is a paw trophy.
- Locked animals appear in the collection only **blurred** with "???", so you don't know what's coming.
- 18 animals: cat (start), sleeping cat, waving cat, box cat, rabbit, penguin, fox, panda, hedgehog, duck,
  whale, owl, wombat, meerkat, koala, otter, capybara, frog. The active animal can be chosen any time under
  "Animals".

### 4.7 History
- Month calendar: days reached are filled, streaks shown as connected bands, today marked.
- Day view: a mini animal with its fill level, the total, % of the goal, all entries.
- Chart with a switch **Days** (7 days, pageable) · **Weeks** (average per day + "5/7 reached") ·
  **Months** (average per day). Goal line dashed.
- Key figures: current streak, longest streak, **full weeks** (Mon–Sun all reached), average per day, goal
  reached on X of Y days.

### 4.8 Settings
Profile + recalculate the goal, daily goal by hand, start of day, sound on/off, drinks, animals, backup (share a
file / copy text), restore (file / text), delete all data.

### 4.9 Reminders (Web Push, iOS ≥ 16.4, only from the Home Screen app)
- Settings → Reminders: on/off, from (5–14 h), until (15–23 h), every 1 / 1½ / 2 / 3 hours, "Send a test
  notification". Tapping the notification opens Schlabber directly.
- Once the daily goal is reached, no more reminders come that day.
- The text is written **on the iPhone**: "Anna, time for a sip 💧 – 800 ml to go to your goal 🐾" (name from
  the profile). Apple rejects the `Topic` header (BadWebPushTopic), so it is not sent. The push itself is
  empty; the service worker reads the name and amounts from a local IndexedDB snapshot.

**Data sparing (what Netlify gets and what it doesn't)**

| On the server (Netlify Blobs) | Never on the server |
|---|---|
| Apple's push address, **AES-GCM encrypted** (key only as a Netlify environment variable) | Name, profile, weight, age |
| Time zone, reminder window (from/until/interval) | Drinks, amounts, goal, history |
| The date "goal reached today" (nothing else) | Animals, streaks |
| Date of last use | IP addresses are not stored |

- The storage key is a hash of a random device ID: no link to a person.
- Pushes without content → Apple sees no text either. Signed with VAPID (ES256).
- Deletion: switching reminders off or "Delete all data" deletes the record at once; unused iPhones are
  deleted automatically after 60 days; expired push addresses (404/410) too.
- At most 10 devices; only iPhones with the access code reach `/api/push`.
- Legally: purely private use (GDPR household exemption, Art. 2(2)(c)); built for data minimisation anyway.
  Netlify only processes as the host.

## 5. Security requirements

Threat: strangers find the address (e.g. via certificate logs), open the app, inject code or steal data.

| # | Requirement | Implementation |
|---|---|---|
| S1 | Only the two people get in | An edge function in front of every file except the app icons (iOS loads the Home Screen icon without a cookie): without a valid cookie only the code page (no app content, no scripts). The code is never stored in plain text on the server, only `sha256(sha256(code))`. Cookie `HttpOnly; Secure; SameSite=Lax`, 400 days, renewed on use |
| S2 | No guessing the code | Rate limit 10 attempts/minute/IP + 800 ms delay on a wrong code; code of 12 characters from 31 characters (≈ 59 bits) |
| S3 | No injected scripts (XSS) | CSP `script-src 'self'` and `style-src 'self'` without `unsafe-inline`, no `eval`, no third-party domains. All texts (name, own drinks) are escaped when shown |
| S4 | No data leaks | `connect-src 'self'`, no analytics, no CDNs, no external fonts. Health data leaves the device only through a backup made by the user |
| S5 | Tampered backups | Max. 2 MB, `__proto__`/`constructor`/`prototype` are discarded, known fields only, numbers limited, unknown drink IDs cleaned up. A faulty file changes nothing |
| S6 | No embedding / clickjacking, no search engines | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Robots-Tag: noindex`, `robots.txt: Disallow: /` |
| S7 | Transport | HTTPS enforced, HSTS, `Referrer-Policy: no-referrer`, `Permissions-Policy` blocks camera/microphone/location |
| S8 | No secrets in the upload | `deploy.py` scans for tokens, keys and the access code before every upload and aborts |
| S10 | The push server cannot be abused | `/api/push` only with the access code, only POST with JSON ≤ 4 KB, origin check; push addresses only from Apple/Google/Mozilla/Microsoft (no calls to arbitrary URLs); secrets (VAPID keys, BLOB_KEY) only locally in `.env` and as Netlify environment variables, never in uploaded files |
| S9 | Uploading safely | Only through `deploy.py` (it bundles the access protection). Drag and drop at Netlify is forbidden |

## 6. Technical design

```
schlabber/
  src/            the app: TypeScript + React 19, Zustand; sw.ts (service worker), i18n/, store.ts
  public/         manifest, icons, _headers (CSP), robots.txt; index.html = entry for Vite
  netlify/        edge-functions/ (zugang.js = gate, zugang-pruefen.js = code form), lib/
  netlify.toml    tells Netlify where the edge functions are
  werkzeug/       zugang.py (manage the code), deploy.py (check, upload, test live), icons.swift
```
- Built with Vite (`npm run build`: tsc + Vite into `dist/`; the service worker via vite-plugin-pwa,
  injectManifest). `deploy.py` builds, checks the build (no inline script/style, no `eval`, no foreign
  addresses, no secret) and uploads with the Netlify CLI.
- Data format unchanged: `store.ts` writes the same JSON as the earlier version without a build; Zustand only
  holds a counter that redraws the interface.
- Service worker: all files cached in advance → offline; a new version → the hint "Update".
- Storage: one JSON object in `localStorage` (key `schlabber.v1`), plus `navigator.storage.persist()`.
- Font: the system font SF Pro Rounded (`ui-rounded`), no font files.

## 7. Acceptance criteria (checked automatically by `deploy.py` after every upload; all met on 5 Nov 2026)

- [x] Without a cookie, `/`, `/index.html`, all JS files, CSS and the manifest return status 403 without app
      content.
- [x] The icons (`/apple-touch-icon.png`, `/icons/*`) can be reached without a cookie, otherwise iOS shows only
      an "S".
- [x] `/robots.txt` reachable with `Disallow: /`.
- [x] Wrong code → 403; right code → 303 + cookie; GET on `/zugang` → redirect; PUT → 405.
- [x] With a cookie: home page 200 with CSP (without `unsafe-inline`), `X-Frame-Options`, `X-Robots-Tag`,
      `Referrer-Policy`, HSTS; the app script (`assets/index-….js`) live identical to the upload.
- [x] The secret scan finds nothing; no `eval`, no external addresses in the app code.
- [x] Checked locally: no CSP errors in the console; a drink named `<img onerror=…>` is shown as text; a backup
      with `__proto__`, junk values, a wrong format and > 2 MB is rejected or cleaned up, existing data stays.
- [x] Reminders: `/api/push` without the code 403, with the code the right public key; an invalid ID, a foreign
      push address, a wrong type and > 4 KB are rejected; schedule `*/15 * * * *` active.
- [x] Push checked end to end (Chrome/FCM) and confirmed on the iPhone (Apple); title e.g. "Anna, time for a
      sip 💧", text "800 ml to go to your goal 🐾".
- [x] Checked offline (headless Chrome): after the first load all files are cached; with the server switched
      off the app starts, and logging and saving work.
- [x] Checked locally: setup, logging, adding later, delete/undo, goal confetti, streak, reward, choosing an
      animal, history (calendar, days/weeks), dark mode.

Netlify setting: new projects of the team sit behind a Netlify login. For Schlabber it applies only to preview
deploys (`sso_login_context: non_production`); the live site is protected by its own access code – otherwise the
second person could not get in without a Netlify account.

## 8. Operation
- Address: see [GUIDE.md](GUIDE.md). Show/change the code: `werkzeug/zugang.py`.
- Updates: change files in `src/` → `python3 -I werkzeug/deploy.py`.
- Emergency: delete the project at Netlify; the apps keep running offline, the data stays on the devices.

## 9. Remaining risks
- Whoever has the unlocked iPhone sees the data (as with any app).
- iOS may delete website data if the Home Screen app is not opened for a long time or is deleted → make a
  "backup" regularly (the app reminds you every 30 days).
- The access code protects the app files, not the data; that lives only on the device anyway.
- The values are averages; individual brands and recipes differ by a few percent.
