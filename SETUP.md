# Setup

The app is **already set up and live**. Use this guide only to rebuild it from scratch (for example, moving it to a company account) or to fix a problem.

Time needed: about 20 minutes. Everything is free.

---

## 1. Put the sheet in Google Drive
1. drive.google.com → **New → File upload** → choose `data/CA_Tracker_v2.0.xlsx`.
2. Open it → **File → Save as Google Sheets**. It must be a Google Sheet, not an .xlsx.
3. Delete the uploaded .xlsx copy. Don't share the sheet with the team; they use the app instead.

## 2. Add the connector to the sheet
1. In the Google Sheet: **Extensions → Apps Script**. Always open it from inside the sheet.
2. Delete what's there, paste all of `backend/Code.gs`, and click **Save**.
3. In the dropdown next to **▷ Run**, choose **`setup`** (not `doPost`), then click **Run**.
   - If Google asks: **Review permissions → your account → Advanced → Go to … (unsafe) → Allow**. This warning is normal for your own scripts.
4. Back in the sheet you'll now see a **Team** tab. Type each person's Google email in column A next to their name.
   - `setup` also creates a hidden **History** tab and removes the old **Lists** tab. It never touches PoC or Presales data.

## 3. Create the Google sign-in ID
1. Go to console.cloud.google.com → create a project, e.g. "CA Monitoring".
2. **APIs & Services → OAuth consent screen** → **External** → fill in the app name and your email → save → **Publish app**.
3. **Credentials → Create credentials → OAuth client ID → Web application**.
   - **Authorized JavaScript origins:** `https://belalfares.github.io`
4. Copy the **Client ID** (ends with `.apps.googleusercontent.com`).

## 4. Connect everything
1. In Apps Script, line 9: paste the Client ID into `GOOGLE_CLIENT_ID`, then click **Save**.
2. **Deploy → New deployment → ⚙ → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**. This is safe: every request is checked against Google sign-in and the Team tab.
3. Copy the **Web app URL** (ends with `/exec`).
4. In `docs/config.js`, fill in `API_URL` (the /exec link) and `GOOGLE_CLIENT_ID`.

## 5. Publish the app
1. Push the project to GitHub (branch `main`).
2. Repo **Settings → Pages** → Source: **Deploy from a branch** → Branch **main**, folder **/docs** → **Save**.
3. After 1–2 minutes, open https://belalfares.github.io/DSME-CA/ and sign in.

---

## Updating the connector later

Whenever `Code.gs` changes:
1. Paste the new code into Apps Script and click **Save**.
2. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**.

Use **New version**, not "New deployment": a new deployment creates a different link, and the app won't find it.

---

## Troubleshooting

| What you see | Why | Fix |
|---|---|---|
| "The app is not connected yet" | `docs/config.js` is empty | Do step 4. |
| "Server setup: the Client ID … does not match" | Apps Script has an old or missing Client ID | Fix line 9 in Apps Script, then deploy a **New version**. |
| "Your account (…) is not on the team list" | That email isn't in the Team tab | An Admin adds it on the **Team** page, or type it in the Team tab. |
| "Session expired, sign in again" | Google sign-in lasts about 1 hour | Sign in again. |
| No **Team** tab after running setup | `doPost` was run instead of `setup`, or the script was opened outside the sheet | Choose **setup** in the dropdown and run it from **Extensions → Apps Script**. |
| Page looks broken or old after an update | The browser is using old files | **Ctrl+F5** on desktop; reopen the tab on a phone. When editing files, update the `?v=` numbers in `index.html`. |
| A save says "Please fill: …" | Required fields are empty | Fill the fields marked in red. This is intended. |

## Good to know
- Everything runs under **the sheet owner's Google account**. If that account is closed, the app stops. When possible, move the sheet and script to a long-lived company account by repeating this setup there.
- The GitHub repo is **public** (required for free GitHub Pages). It contains code only, never client data.
