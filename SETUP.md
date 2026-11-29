# Setup (one time, about 20 minutes)

## 1. Put the sheet in Drive
1. Drive → **New → File upload** → `data/CA_Tracker_v2.0.xlsx`
2. Right-click it → **Open with → Google Sheets** → **File → Save as Google Sheets**.
3. Delete the uploaded .xlsx copy, and stop sharing the old file with the team.

## 2. Add the API to the sheet
1. In the Google Sheet: **Extensions → Apps Script**.
2. Delete what is there, paste everything from `backend/Code.gs`, and save.
3. At the top choose the function **setup** → **Run** → allow the permissions.
   It creates a **Team** tab and removes the old **Lists** tab (it never touches your data).
4. Back in the sheet, open the **Team** tab. Your email is already in row 2.
   Type the Google email of Tasneem, Fakhr and Malik in column A next to their names.
   The names in column B are also the Owner dropdown in the app.

## 3. Create the Google sign-in ID (free)
1. Open https://console.cloud.google.com → create a project (e.g. "CA Tracker").
2. **APIs & Services → OAuth consent screen** → Internal (or External + add the team as test users) → fill the app name and save.
3. **Credentials → Create credentials → OAuth client ID → Web application**.
   - Authorised JavaScript origins: `https://belalfares.github.io` (and `http://localhost:8765` for testing)
4. Copy the **Client ID**.

## 4. Connect everything
1. In Apps Script, paste the Client ID into `GOOGLE_CLIENT_ID` at the top of Code.gs and save.
2. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**. This is safe: every request is checked against Google sign-in and the Team list.
3. Copy the **Web app URL** (ends with `/exec`).
4. In `docs/config.js`, fill `API_URL` (the /exec URL) and `GOOGLE_CLIENT_ID`.

## 5. Publish on GitHub Pages
1. Push the repo to GitHub.
2. Repo **Settings → Pages → Branch: main, folder: /docs** → Save.
3. Open `https://belalfares.github.io/DSME-CA/`.

## Later changes
- **New team member:** an Admin opens the **Team** page in the app and adds them (or removes them). Members do not see that page.
- **New dropdown value** (region, status...): edit the `LISTS` block at the top of `backend/Code.gs`, then redeploy (below).
- **Changed Code.gs:** Deploy → Manage deployments → edit → Version: **New version** (the URL stays the same).
