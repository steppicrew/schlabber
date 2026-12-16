# Schlabber 🐾 – the drinking cat

An app to track what you drink: a cat fills up with everything you drink. Goal reached ➔ happy cat.
A whole week in a row ➔ a gift with a surprise animal (18 animals).

<img src="public/icons/icon-512.png" width="120" alt="App icon: cat with a lemonade">

- **Android app:** [Schlabber on Google Play](https://play.google.com/store/apps/details?id=de.steppicrew.schlabber)
- **Website:** https://steppicrew.github.io/schlabber/ (24 languages)
- **Privacy policy:** https://steppicrew.github.io/schlabber/privacy/
- **Web app (PWA):** the same app for iPhone and browsers, private behind an access code on Netlify
  (your own instance: see below)

## Features

- **Daily goal** from sex, age, height, weight and activity; weight and height can come from Health Connect
- **46 drinks** with sourced water content (USDA FoodData Central or the label), alcohol subtracts water,
  milk options for coffee (soy milk too), your own drinks, a favourite star
- **Adding later** for past days, editing/deleting entries, "New day starts at" for night owls
- **Streaks and rewards**: a random animal for every full week, locked animals stay blurred
- **History**: calendar, days/weeks/months, full weeks, longest streak
- **Reminders**: in the Android app right on the device (the text is written when the reminder fires, with
  the current amount), in the web app via Web Push (the server only knows the times)
- **Sharing**: goal reached or a new animal as a picture (with a QR code to the website); recommend Schlabber by
  QR code or link
- **Backup** as a file, optionally protected with a password (AES-256); restore it on a new phone right at the
  first start
- **Schlabber Pro** (Android, one-time purchase): export as a table (CSV) and a report (PDF)
- **Android extras:** no internet permission, Health Connect (writes hydration), ADX to exchange drinks with
  other apps (e.g. a beer counter, Kladde), portrait and landscape, tablets
- **24 languages**, offline, dark mode

All drink data stays on each device. Details: [PRD.md](PRD.md) (German) · Web app on the iPhone:
[ANLEITUNG.md](ANLEITUNG.md) (German)

## Layout

```
src/             the app: TypeScript + React (Zustand for state), Vite builds it into dist/
  store.ts       data, saving (localStorage "schlabber.v1"), validation, all calculations
  views/         home, history, drinks, animals, settings, onboarding
  sheets/        the bottom sheets (add a drink, goal, profile, backup, export, sharing …)
  lib/           encryption, export, share picture; i18n/ texts in 24 languages
  sw.ts          service worker (web app: offline, reminder texts); data.ts drinks and animals
android/         Capacitor project; own plugins in app/src/main/java/…/schlabber/
                 (adx, health, pro, remind, share, systembars)
docs/            GitHub Pages: website (<language>.html) and privacy policy (privacy/), both generated
store-listing/   Play texts, screenshots and graphics per language; release-notes/ per language
netlify/         web app: edge-functions/ (access protection), functions/ (reminders), lib/
werkzeug/        tools (see below); dev/ serve.py (dist/ with the real CSP), gallery.html (animals & icons)
```

## Try it locally

```bash
npm ci --ignore-scripts
npm run dev                    # Vite with reload on save; /dev/gallery.html shows animals & icons
npm run lint && npm test && npm run build   # before every commit: ESLint, tests, tsc + Vite
node werkzeug/check-i18n.mjs   # are all 24 languages complete?
python3 -I dev/serve.py        # http://127.0.0.1:8765: dist/ with the real CSP (shows CSP errors)
```

## Android app

The same built app (`dist/`) runs as a native Android app (Capacitor, package `de.steppicrew.schlabber`).

Requirements: Node.js 22, JDK 21, Android SDK, `qrencode`, ImageMagick, the ADX source as a sibling checkout
`../android-apx`.

```bash
cp .env.example .env                       # tools, contact, links, signing (see the comments there)
python3 -I werkzeug/konfig.py              # src/generated/config.ts (links, QR codes) from .env
npm ci --ignore-scripts
werkzeug/android-build.sh debug            # debug APK: [D] Schlabber, package ….debug, beside the Play version
(cd android && ./gradlew testDebugUnitTest)   # Java tests (e.g. reminder times)
```

Publishing (raise `version` and `androidVersionCode` in `package.json`, notes in `release-notes/`):

```bash
werkzeug/android-build.sh                  # signed .aab (upload key from .env) into build-output/
node werkzeug/play-upload.mjs              # to the internal testing track
node werkzeug/play-upload.mjs --promote --track production
node werkzeug/play-upload.mjs --listing    # store texts, screenshots, graphics (takes >10 min)
node werkzeug/play-upload.mjs --status     # what Play holds right now
```

Store material: `node werkzeug/screenshots.mjs` (screenshots per language), `node werkzeug/store-graphics.mjs`
(icon, feature graphic), `node werkzeug/play-products.mjs` (the Pro product).

## Website and privacy policy

Both live in `docs/` and are served by GitHub Pages (branch `main`, folder `/docs`):

- `python3 -I werkzeug/website.py` builds the website from the Play texts in `store-listing/` (one page per
  language with two screenshots).
- `python3 -I werkzeug/privacy.py` builds the privacy policy from `werkzeug/privacy/POLICY.json` (German,
  English) and `werkzeug/privacy/i18n/` (other languages): [PRIVACY.md](PRIVACY.md) and one page per language in
  `docs/privacy/`. `index.html` is the English version with links to all languages at the top and no redirect
  (Google refuses redirects for the privacy policy URL). The app opens the page in its own language.

All three generators (`konfig.py`, `website.py`, `privacy.py`) check with `--check` whether their files are up
to date.

## Web app: deploy your own instance (Netlify)

Requirements: Python 3, Node.js, [Netlify CLI](https://docs.netlify.com/cli/get-started/) with `netlify login`.

```bash
npm ci --ignore-scripts                    # Vite & co. to build, @netlify/blobs for the reminders
python3 -I werkzeug/zugang.py neu          # create the access code (stays local)
python3 -I werkzeug/deploy.py              # create the project, check, upload, test live
```

`deploy.py` creates the push keys itself the first time. Never upload to Netlify by drag and drop, and do
**not** link this repo to Netlify ("Import from Git"): uploads go only through `deploy.py`, which checks
beforehand and tests live afterwards that the access protection works.

## Security

- Android app without internet permission: Android itself prevents any connection
- Web app: access code in front of every file (edge function, rate limit, only a hash on the server)
- Strict CSP without `unsafe-inline`, no third-party scripts, no tracking
- Backup files are validated (size, `__proto__`, known fields only)
- **Never in the repo:** access code, push keys, Netlify project, Play service account and upload key live in
  `.env` (template `.env.example`), plus `netlify/lib/token.js` (code hash). All in `.gitignore`; `deploy.py`
  scans before every upload.

## Contributors

- [zissis2019](https://github.com/zissis2019) – idea, web app, animals and drink data. Schlabber began in
  zissis2019's (private) repository; this one continues it, with the full history.
- [steppicrew](https://github.com/steppicrew) – Android app and ADX integration, built on zissis2019's web app

Contact: schlabber@steppicrew.de

---
License: [MIT](LICENSE). Nutrition data: USDA FoodData Central (public domain).
