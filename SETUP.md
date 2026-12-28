# Keeping your tracker in a Google Sheet

What you get: your log lives in a spreadsheet you own, opens on any device, and
nothing here runs on a server you have to pay for or maintain.

Three files go with this guide:

- `index.html` — the tracker (same app as before, now with a sync layer)
- `Code.gs` — the script that sits behind your sheet
- `SETUP.md` — this page

Setup is about five minutes. Do the steps in order.

---

## Step 1 — put the new `index.html` on GitHub Pages

1. Open your tracker repository on GitHub.
2. Open `index.html`, click the pencil (Edit), select everything, delete it.
3. Paste the whole of the new `index.html`. Commit.
4. Wait about a minute, then open your Pages URL (`https://<you>.github.io/<repo>/`).

Use the live Pages URL on your phone, not a downloaded file. A file opened from
your Files app cannot store data reliably.

The app works before you do any of this — it just saves to the browser only.
Finish the rest when you want it on more than one device.

---

## Step 2 — make the sheet

1. Go to **sheets.new**.
2. Name it `SSC CGL tracker`.
3. Do not add tabs or headers. The script builds them on its first run.

---

## Step 3 — paste the script

1. In the sheet: **Extensions → Apps Script**.
2. Delete whatever is in the editor (the `function myFunction() {}` stub).
3. Paste all of `Code.gs`.
4. Find the line near the top that reads:

   ```js
   var SECRET = 'REPLACE_WITH_YOUR_OWN_SECRET';
   ```

   Replace the text in the quotes with your own secret. Anything long and random,
   no spaces. For example `var SECRET = 'ssc-tracker-9f3k2m7q';`
5. Save (⌘S / Ctrl+S). Name the project `SSC tracker` if it asks.

The script refuses to run while the secret still says `REPLACE_WITH`.

---

## Step 4 — deploy it as a web app

1. **Deploy → New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Fill it in exactly like this:
   - **Description:** tracker
   - **Execute as:** Me (your address)
   - **Who has access:** **Anyone**
4. **Deploy**.
5. Google asks for permission. Choose your account → "Google hasn't verified this
   app" → **Advanced** → **Go to SSC tracker (unsafe)** → **Allow**. That warning
   is normal for a script you wrote yourself; you are granting it access to the
   one spreadsheet it lives in.
6. Copy the **Web app URL**. It ends in `/exec`.

### What "Anyone" actually means

This is the setting that decides whether sync works, so it is worth being precise.

- **Anyone** means anyone who has the URL can call the script. It does **not**
  make the spreadsheet public, it does not list it anywhere, and nobody can open
  the sheet itself without your Google login.
- The script only does two things: add or update one row for a date, and hand back
  the history. That is all a stranger could ever ask it to do.
- The secret is what actually gates it. A request without the right secret gets
  nothing back. So: keep the URL and the secret to yourself. Don't paste either
  into a group chat or a public repo.
- If you pick **Anyone with a Google account** instead — the safer-sounding
  option — the page's requests get redirected to a Google login and every sync
  fails. That is the single most common way this setup breaks.

---

## Step 5 — connect the page

1. Open your tracker.
2. Tap the gear, top right.
3. Paste the `/exec` URL and the secret.
4. **Save and test.**

You should see "Connected. N days here, all sent." Open the sheet: a **Days** tab
with a header row, then one row per day you have logged.

Anything you had already saved in the browser is pushed up on that first connect.

---

## Step 6 — your other devices

On your laptop, open the same Pages URL, gear, paste the same URL and secret.
It pulls the whole history down. From then on both devices read and write the
same sheet, and the newer copy of a date wins.

---

## What the sheet looks like

**Days** — one row per date, oldest to newest as you add them:

`date, hours, sleep, energy, gym, diet, mock_total, mock_english, mock_reasoning,
mock_maths, mock_gk, mock_negatives, mock_paper, err_concept, err_calculation,
err_silly, err_time, weak_topic, tomorrow_first_block, maths_hours, maths_pyq,
maths_topic, maths_revised, reasoning_…, english_…, gk_…, notes, updated_at,
synced_at`

**Weekly review** — one row per week you save: the week start, the label, your
three answers, and the timestamps.

You can read and edit the sheet by hand. If you edit a cell, the app picks up
your change next time it syncs — as long as the `updated_at` value on that row is
newer than what the app has. Simplest way to be safe: don't hand-edit, use the app.

---

## When something goes wrong

**"Saved on this device, not yet in your sheet."**
Your entry is safe. Tap **Retry now**, or Settings → Sync now. Then check:
the URL ends in `/exec`; the secret matches Code.gs character for character; the
deployment access is **Anyone**.

**"Saved, but the sheet did not answer. Wrong or missing secret."**
The secret in the app and the secret in Code.gs differ. Fix it in Settings and
press Save and test again.

**You changed Code.gs and nothing changed.**
A deployment is a frozen copy. After editing the script you must publish a new
version: **Deploy → Manage deployments → pencil icon → Version: New version →
Deploy**. Keep the same URL; it stays the same. This catches almost everyone
once.

**The sheet looks shifted or duplicated.**
The header row was edited. Either restore it exactly as it appears in `Code.gs`,
or delete the whole tab — the script rebuilds it, headers included.

**You deleted a day in the app and it came back.**
The delete never reached the sheet. Press Sync now while you have a connection;
it will be removed from the sheet too.

---

## Two honest limits

- The secret travels in the request URL. It stops a stranger from writing to your
  sheet; it is not encryption. Anyone who has both the URL and the secret can read
  and write the log.
- If two devices save the same date while both are offline, the one that saves
  later wins. Nothing is merged field by field.

If you ever want to stop syncing, clear the URL in Settings. The app goes back to
storing everything on the device, and the sheet keeps whatever it already has.
