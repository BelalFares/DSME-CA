# Customer Advisory Monitoring Unit

A web app for the Customer Advisory division to track **PoCs, demos and presales requests** and see how the division is doing on one dashboard.

**Live app:** https://belalfares.github.io/DSME-CA/

---

## What it does

| Page | What you get |
|---|---|
| **Overview** | Division health score (0–100), key numbers, charts, overdue items and team health. Switch between **Engagements** and **Presales**. Default period: last 30 days. |
| **PoCs & Demos** | All client engagements. Search, filter, export to CSV, add and edit. |
| **Presales** | Presales requests, RFPs/tenders and internal presales work. Same tools as above. |
| **Missing info** | Every record with gaps, grouped by person. Click **Fix** to complete it. |
| **Team** *(Admins only)* | Add or remove people and change their role. |

Works on desktop and phone, in light or dark theme.

### Health score
The average of 4 checks. 80+ is healthy, 60–79 needs attention, 40–59 at risk, below 40 critical.

1. **Delivery on track:** live work that isn't past its due date.
2. **Data completeness:** records with all required fields filled.
3. **Outcome tracking:** finished PoCs and demos with Won, Lost or No decision recorded.
4. **Win rate:** won out of won + lost.

---

## How it works

```
Phone / browser  →  GitHub Pages (the app)  →  Apps Script (the connector)  →  Google Sheet in Drive
```

- **Free:** GitHub Pages and Google Apps Script, with no time limit.
- **Data lives only in the Google Sheet.** Nothing about clients is stored on GitHub.
- The connector runs under the sheet owner's Google account, so the team never needs access to the sheet itself.

---

## Who can access it

- Anyone can open the link, but **only people listed in the Team tab can sign in** and see data.
- **Admin:** everything, plus the Team page (add or remove people, change roles).
- **Member:** view, add and edit records.
- Safety rules: you can't remove yourself or change your own role, and the last Admin can't be removed.

## History

Every save made in the app is recorded in the hidden **History** tab of the sheet: who made it, when, which field changed, and the old → new value. Team changes are recorded too.
It does **not** record viewing, searching, exporting, or edits made directly in the Google Sheet.

## Data rules

The app keeps the data clean so the old spreadsheet problems don't come back:
- Required fields must be filled before saving. "Done" needs a delivery date.
- Status, Owner, Region, Type and Priority are dropdowns only.
- Typing an account that already exists under another spelling shows *"This looks like X. Use it?"*

---

## Project structure

```
DSME-CA/
├── docs/                 The web app (GitHub Pages publishes this folder)
│   ├── index.html
│   ├── config.js         Connector URL + Google sign-in ID
│   ├── css/style.css
│   ├── js/app.js
│   └── assets/           logo.jpg (browser tab icon), logo-mark.png (logo without frame)
├── backend/
│   └── Code.gs           The connector: copy of the code inside Apps Script
├── data/                 Local spreadsheet copy only, never uploaded to GitHub
├── SETUP.md              How to set it up from scratch, and how to fix common problems
└── README.md
```

---

## Making changes

| I want to… | Do this |
|---|---|
| Add or remove a person, change a role | Admin: **Team** page in the app. |
| Add a dropdown value (region, status…) | Edit the `LISTS` block at the top of `backend/Code.gs`, paste it into Apps Script, then **deploy a new version** (see SETUP.md). |
| Change the connector code | Paste the new `backend/Code.gs` into Apps Script, then **Deploy → Manage deployments → ✏️ → New version → Deploy**. The link stays the same. |
| Change the app's look or pages | Edit files in `docs/`, then **update the `?v=` number** on `style.css`, `app.js` and `config.js` in `index.html` so browsers load the new files. Push to `main`; it's live in 1–2 minutes. |

Setup from scratch and troubleshooting: see **[SETUP.md](SETUP.md)**.
