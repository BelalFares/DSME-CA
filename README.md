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
| **Daily updates** | Each person posts their plan for today, what they finished, and any blockers. People see their own updates; Admins see the whole team and who hasn't posted today. |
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
- A sign-in lasts **10 hours**, also after closing the tab (`SESSION_HOURS` in `backend/Code.gs`). Removing someone from the Team tab locks them out at once. To sign everyone out, delete the `SESSION_SECRET` script property in Apps Script (Project settings).

## Daily updates

One update per person per day (editing the same date updates it). Only the author can edit or delete an update.
Who can read them is one setting at the top of the daily section in `backend/Code.gs`: `DAILY_VISIBILITY = 'admins'` (default: own + Admins see all), `'everyone'`, or `'own'`.

## History and activity log

The sheet keeps two records of what happens in the app:

- **Activity Log** tab: everything people do in the app, one row per action. Each row has the time to the second, the person and their email, the action, the record ID, the full details, the page, the device (for example "Chrome on Windows") and a session ID that ties one visit together. It covers:
  - signing in and out, and refused sign-ins
  - moving between pages, including where the move came from (for example "from Overview · Overdue now")
  - every filter, sort and search, opening, closing and viewing the history of a record, and saves blocked by empty fields
  - every change with its real values, for example *"Status moved from Ongoing to Done; Actual Date set to 2026-12-09"* or *"Assigned to Sara (was Malik)"*
  - team changes, daily updates, CSV exports (with row count and filters), and failed actions with the reason
- **History** tab (hidden): field-by-field changes of PoC and Presales records only. The record's **History** tab in the app shows this.

Both tabs show the **newest first**: new rows are added right under the header, so there is no need to sort. The Activity Log tab is created automatically the first time something is logged. Edits made directly in the Google Sheet are not logged.

Times are in Riyadh time (`TIME_ZONE` at the top of `backend/Code.gs`). Google defaults new sheets to US Pacific time, so on a new sheet, or after changing `TIME_ZONE`, run `fixTimeZone()` once from the Apps Script editor. It sets the sheet's time zone and corrects the times already logged.

Tab order: PoCs & Demos, Presales, Daily Updates, Team, Activity Log, History (hidden). To apply it to an existing sheet, run `tidySheets()` once from the Apps Script editor. It also sorts both log tabs newest first and moves old team and daily-update changes from History to the Activity Log (nothing is deleted).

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
└── README.md
```
