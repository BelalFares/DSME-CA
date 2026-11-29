# Customer Advisory Monitoring Unit

Web app for the Customer Advisory division: track PoCs, demos and presales requests, and see the division's health on one dashboard.

## Project structure

```
DSME-CA/
├── docs/                  Web app (GitHub Pages serves this folder)
│   ├── index.html
│   ├── config.js          API URL + Google Client ID (fill after setup)
│   ├── css/style.css
│   ├── js/app.js
│   └── assets/            logo.jpg (icon) + logo-mark.png (frameless mark)
├── backend/
│   └── Code.gs            Google Apps Script API that reads/writes the Google Sheet
├── data/                  Local spreadsheets only, never pushed (see .gitignore)
│   └── CA_Tracker_v2.0.xlsx   cleaned tracker, upload to Drive as a Google Sheet
├── SETUP.md               One-time setup steps
└── README.md
```

## How it works

```
Browser (GitHub Pages)  →  Apps Script web app (runs as the sheet owner)  →  Google Sheet in Drive
```

- Team members sign in with Google; only emails in the sheet's **Team** tab are allowed.
- The team never needs direct access to the sheet.
- Every change is logged in the hidden **History** tab.

The folder must be named `docs/`: it is one of the two folders GitHub Pages can publish from on the free tier.

Setup: see [SETUP.md](SETUP.md).
