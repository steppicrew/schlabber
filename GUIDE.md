# Schlabber on the iPhone (web app)

This guide is about the web app on Netlify. The Android app comes from
[Google Play](https://play.google.com/store/apps/details?id=de.steppicrew.schlabber) and needs none of this.

The app runs at the address of your Netlify site (`WEB_URL` in `.env`) and is **private**: without the access
code you only see a code page. After the first visit it also works offline. Your drink data always stays on
your phone, and the other person's on theirs.

## 1. Access code

Show it (in a terminal, in the `schlabber` folder):

```
python3 -I werkzeug/zugang.py zeigen
```

- Pass it on only in person or by private message.
- Enter it once per device (in the Home Screen app possibly once more: iOS keeps it separate from Safari).
- Upper/lower case, spaces and hyphens don't matter.
- Change the code: `python3 -I werkzeug/zugang.py neu --ersetzen`, then `python3 -I werkzeug/deploy.py`.
  Both of you enter the new code once; the data stays.

## 2. Install (on your phone and the other person's)

1. Open the app's address (`WEB_URL`) in **Safari** and enter the code.
2. Share icon ➔ **"Add to Home Screen"** ➔ Add.
3. Open Schlabber from the Home Screen (enter the code again if asked) and go through the setup:
   name, sex, age, height, weight, activity ➔ daily goal.

Important: always use the app from the Home Screen, not the Safari tab – the two have separate storage.

## 3. How it works

- **Log a drink:** tap a drink at the bottom ➔ choose the amount ➔ "Add". "All drinks" shows the whole list.
  The ★ in the add dialog (or under Settings ➔ Drinks) puts a favourite into the drink bar.
- **Forgot one?** In the add dialog choose "Yesterday" or "Other day" + time. Or History (calendar icon) ➔
  tap a day ➔ "＋ Add entry". Tap an entry to change or delete it.
- **Values = water content** (USDA nutrition data or the label; the source is shown with each drink).
  Caffeine subtracts nothing, alcohol about 5 ml per gram: 0.5 L of beer counts +360 ml, a shot of spirits
  −19 ml. Every percentage can be changed.
- **Streak & animals:** reach your goal 7 days in a row ➔ gift ➔ a random surprise animal (18 in total, locked
  ones are blurred). Switch animals any time under "Animals".
- **No internet:** after the first visit everything works offline (logging, history, animals). Internet is
  needed only for the very first visit/code entry and to get updates.
- **Night owl?** Settings ➔ "New day starts at", e.g. 3:00; then a drink at 1 a.m. still counts for the day
  before.
- **Reminders:** in Schlabber (opened from the Home Screen!) ➔ Settings ➔ Reminders ➔ "Remind me to drink" ➔
  "Allow". Choose the times and try them with "Send a test notification". Tapping the notification opens
  Schlabber. Once your goal is reached, the day is quiet. An old Shortcuts automation can be deleted.

## 4. Back up your data

Settings ➔ **"Backup …"** ➔ "Back up (file)" (e.g. by AirDrop to yourself or into "Files"), optionally
protected with a password, or "Copy as text". Restore: Settings ➔ "Restore" – it is merged, nothing gets lost.
The app reminds you about every 30 days.

If you delete the app from the Home Screen, iOS deletes its data too. So back up first.

## 5. Upload updates

Change files in `src/` (or `public/`), then:

```
python3 -I werkzeug/deploy.py
```

The script checks everything (including a secret scan), uploads the app and the access protection, and then
tests live that nothing can be reached without the code. **Never upload to Netlify by drag and drop** – the
access protection would be missing. On the iPhones, "New version available ➔ Update" appears the next time the
app is opened. (If `netlify` complains: run `netlify login` once.)

Try it locally: `npm run dev` (Vite). The built app with the same security headers: `npm run build`, then
`python3 -I dev/serve.py` ➔ http://127.0.0.1:8765. Offline mode locally: `python3 -I dev/serve.py --dist`
➔ http://localhost:8766.

## 6. Secrets

- The access code and push keys live only in `.env` (`ACCESS_CODE`, `VAPID_*`, `BLOB_KEY`), stay on your
  computer and are never uploaded. Don't pass them on. Older `werkzeug/zugang.txt`, `push-keys.json` and
  `netlify-site.json` are moved into `.env` by the tools the next time they run.
- Replace the push keys: delete the lines `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_JWK` and `BLOB_KEY` from `.env`,
  then run `python3 -I werkzeug/deploy.py` (creates new ones). Afterwards switch reminders off and on again once
  on both iPhones.

## 7. Emergency

Netlify ➔ project **schlabber** ➔ *Project configuration ➔ General* ➔ delete. The apps keep running offline,
and backups keep working.
