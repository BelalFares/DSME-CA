/**
 * Customer Advisory Monitoring Unit - connector (Google Apps Script) attached to the Google Sheet.
 * The GitHub Pages app talks to this; the team never needs access to the sheet.
 *
 * Setup: see the admin's setup guide (kept locally, not in the repo)
 */

// Paste the OAuth Client ID from Google Cloud (same value as docs/config.js)
const GOOGLE_CLIENT_ID = '407595713405-06118a4csuh0v4c6lic4825a8snkbu5d.apps.googleusercontent.com';

const SHEETS = {
  pocs:     { name: 'PoCs & Demos', prefix: 'ENG-' },
  presales: { name: 'Presales',     prefix: 'PRE-' },
};
const TEAM_SHEET = 'Team';       // hidden: Email | Name | Role
const HISTORY_SHEET = 'History'; // hidden: every change, who and when
const OLD_LISTS_SHEET = 'Lists'; // no longer used; setup() removes it

// Dropdown values used by the app. Owner names come from the Team tab.
const LISTS = {
  Region: ['UAE', 'KSA', 'Egypt', 'Qatar', 'Oman', 'Kuwait', 'Jordan', 'Iraq', 'Yemen', 'Palestine',
           'Turkey', 'South Africa', 'Kenya', 'Ethiopia', 'Ghana', 'Tanzania', 'Thailand', 'EU',
           'Multi-country (META)'],
  Type: ['Demo', 'PoC', 'Discussion'],
  Status: ['Not Started', 'Ongoing', 'Pending', 'On Hold', 'Done', 'Closed', 'Not Completed',
           'Redirected to Presales', 'Redirected'],
  Priority: ['High', 'Medium', 'Low'],
  Outcome: ['Open', 'Won', 'Lost', 'No Decision'],
  'Request Kind': ['Client Request', 'RFP/Tender', 'Internal'],
  // a record can have several, stored as "AML, Fraud (SFD)"
  'Use Case': ['AML', 'Fraud (SFD)', 'Sanctions & Screening', 'CDD/KYC', 'FATCA/CRS', 'FCA',
               'TBML / Trade Finance', 'Case Management', 'Credit & Risk', 'GRC', 'AI / GenAI',
               'Analytics & ML', 'BI & Visualisation', 'Data Governance', 'Data Platform',
               'Modernisation & Upgrade', 'Automation', 'Healthcare', 'Other'],
};

// Fields that must be filled before a record can be saved.
const REQUIRED = {
  pocs: ['Account', 'Type', 'Use Case', 'Region', 'Owner', 'Priority', 'Status'],
  presales: ['Title', 'Kind', 'Owner', 'Priority', 'Status'],
};
const DATE_FIELDS = ['Kickoff Date', 'Expected Date', 'Actual Date', 'Next Action Deadline',
                     'Start Date', 'Due Date', 'Completed Date'];

// ------------------------------------------------------------------ entry point
function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const user = authenticate_(req.token);
    let result;
    switch (req.action) {
      case 'bootstrap': result = bootstrap_(user); break;
      case 'save':      result = save_(user, req.sheet, req.record); break;
      case 'history':   result = history_(req.id); break;
      case 'team':       requireAdmin_(user); result = teamView_(); break;
      case 'teamAdd':    requireAdmin_(user); result = teamAdd_(user, req.person || {}); break;
      case 'teamRemove': requireAdmin_(user); result = teamRemove_(user, req.key); break;
      case 'teamRole':   requireAdmin_(user); result = teamRole_(user, req.key, req.role); break;
      case 'dailyList':   result = dailyList_(user, req.days); break;
      case 'dailySave':   result = dailySave_(user, req.entry || {}); break;
      case 'dailyDelete': result = dailyDelete_(user, req.id); break;
      default: throw new Error('Unknown action');
    }
    return json_({ ok: true, data: result });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err), auth: !!err.auth });
  }
}

function doGet() {
  return json_({ ok: true, data: 'Customer Advisory Monitoring Unit API is running' });
}

// ------------------------------------------------------------------ auth
function authenticate_(token) {
  if (!token) throw authError_('Please sign in');
  const cache = CacheService.getScriptCache();
  const key = 'tok_' + Utilities.base64EncodeWebSafe(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  let email = cache.get(key);
  if (!email) {
    const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' +
                                  encodeURIComponent(token), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw authError_('Session expired, sign in again');
    const info = JSON.parse(res.getContentText());
    if (info.aud !== GOOGLE_CLIENT_ID) {
      throw authError_('Server setup: the Client ID in Code.gs does not match the app. Update GOOGLE_CLIENT_ID and deploy a new version.');
    }
    if (String(info.email_verified) !== 'true') throw authError_('Your Google email is not verified.');
    email = String(info.email).toLowerCase();
    const secondsLeft = Number(info.exp) - Math.floor(Date.now() / 1000);
    cache.put(key, email, Math.max(1, Math.min(secondsLeft, 3000)));
  }
  const member = team_().find(function (m) { return m.email === email; });
  if (!member) throw authError_('Your account (' + email + ') is not on the team list. Ask Tasneem to add you.');
  return member;
}

function authError_(msg) { const e = new Error(msg); e.auth = true; return e; }

function team_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET);
  if (!sh) throw new Error('Team tab missing - run setup() once from the Apps Script editor');
  return sh.getDataRange().getValues().slice(1)
    .filter(function (r) { return r[0]; })
    .map(function (r) { return { email: String(r[0]).trim().toLowerCase(), name: String(r[1]).trim(), role: String(r[2] || 'Member').trim() }; });
}

// ------------------------------------------------------------------ team management (admins only)
const ROLES = ['Admin', 'Member'];
const isAdmin_ = function (p) { return String(p.role).toLowerCase() === 'admin'; };

function requireAdmin_(user) {
  if (!isAdmin_(user)) throw new Error('Only admins can manage the team.');
}

/** every filled row of the Team tab, including people whose email is not set yet */
function teamRows_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET);
  return sh.getDataRange().getValues().map(function (r, i) {
    return { row: i + 1, email: String(r[0]).trim().toLowerCase(), name: String(r[1]).trim(), role: String(r[2] || 'Member').trim() };
  }).slice(1).filter(function (p) { return p.email || p.name; });
}

function teamView_() {
  return { team: teamRows_().map(function (p) { return { email: p.email, name: p.name, role: p.role }; }), owners: lists_().Owner };
}

function teamAdd_(user, person) {
  const email = String(person.email || '').trim().toLowerCase();
  const name = String(person.name || '').replace(/\s+/g, ' ').trim();
  const role = ROLES.indexOf(person.role) >= 0 ? person.role : 'Member';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter a valid email.');
  if (!name) throw new Error('Please enter a name.');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET);
    const rows = teamRows_();
    if (rows.some(function (p) { return p.email === email; })) throw new Error(email + ' is already on the team.');
    const sameName = rows.find(function (p) { return p.name.toLowerCase() === name.toLowerCase(); });
    if (sameName && sameName.email) throw new Error('The name "' + name + '" is already used by ' + sameName.email + '. Use a different name.');
    if (sameName) {
      // name was listed without an email yet: complete that row instead of adding a duplicate
      sh.getRange(sameName.row, 1, 1, 3).setValues([[email, sameName.name, role]]);
    } else {
      sh.appendRow([email, name, role]);
    }
    logTeam_(user, '(added)', '', email + ' · ' + name + ' · ' + role);
    return teamView_();
  } finally {
    lock.releaseLock();
  }
}

function teamRemove_(user, key) {
  key = String(key || '').trim().toLowerCase();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const rows = teamRows_();
    const p = rows.find(function (x) { return (x.email && x.email === key) || (!x.email && x.name.toLowerCase() === key); });
    if (!p) throw new Error('That person is no longer on the team.');
    if (p.email && p.email === user.email) throw new Error('You cannot remove yourself.');
    if (isAdmin_(p) && rows.filter(isAdmin_).length <= 1) throw new Error('You cannot remove the last admin.');
    SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET).deleteRow(p.row);
    logTeam_(user, '(removed)', p.email + ' · ' + p.name + ' · ' + p.role, '');
    return teamView_();
  } finally {
    lock.releaseLock();
  }
}

function teamRole_(user, key, role) {
  key = String(key || '').trim().toLowerCase();
  if (ROLES.indexOf(role) < 0) throw new Error('Role must be Admin or Member.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const rows = teamRows_();
    const p = rows.find(function (x) { return (x.email && x.email === key) || (!x.email && x.name.toLowerCase() === key); });
    if (!p) throw new Error('That person is no longer on the team.');
    if (p.role === role) return teamView_();
    if (p.email && p.email === user.email) throw new Error('You cannot change your own role.');
    if (isAdmin_(p) && role !== 'Admin' && rows.filter(isAdmin_).length <= 1) throw new Error('You cannot remove the last admin.');
    SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET).getRange(p.row, 3).setValue(role);
    logTeam_(user, '(role changed) ' + (p.email || p.name), p.role, role);
    return teamView_();
  } finally {
    lock.releaseLock();
  }
}

function logTeam_(user, what, from, to) {
  const sh = SpreadsheetApp.getActive().getSheetByName(HISTORY_SHEET);
  if (sh) sh.appendRow([new Date(), 'TEAM', user.name, what, from, to]);
}

// ------------------------------------------------------------------ daily updates
// Who can read daily updates:
//   'admins'   = each person sees their own; Admins see everyone's (default)
//   'everyone' = the whole team sees everyone's updates
//   'own'      = each person sees only their own (Admins too)
const DAILY_VISIBILITY = 'admins';
const DAILY_SHEET = 'Daily Updates';
const DAILY_HEADERS = ['ID', 'Date', 'Person', 'Email', 'Plan', 'Done', 'Blockers / Notes', 'Updated At'];
const DAILY_MAX_TEXT = 4000;

function dailySheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(DAILY_SHEET);
  if (!sh) { // created automatically the first time; no setup step needed
    sh = ss.insertSheet(DAILY_SHEET, ss.getNumSheets());
    sh.appendRow(DAILY_HEADERS);
    sh.getRange(1, 1, 1, DAILY_HEADERS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function todayStr_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }

function dailyRows_() {
  const values = dailySheet_().getDataRange().getValues();
  return values.slice(1).map(function (r, i) {
    return { row: i + 2, ID: r[0], Date: out_(r[1]), Person: r[2], Email: String(r[3]).toLowerCase(),
             Plan: r[4], Done: r[5], Blockers: r[6], Updated: out_(r[7], true) };
  }).filter(function (e) { return e.ID; });
}

function canSeeDaily_(user, e) {
  if (e.Email === user.email) return true;
  if (DAILY_VISIBILITY === 'everyone') return true;
  return DAILY_VISIBILITY === 'admins' && isAdmin_(user);
}

function publicDaily_(e) {
  return { ID: e.ID, Date: e.Date, Person: e.Person, Email: e.Email, Plan: e.Plan, Done: e.Done, Blockers: e.Blockers, Updated: e.Updated };
}

function dailyList_(user, days) {
  days = Math.max(1, Math.min(Number(days) || 30, 366));
  const today = todayStr_();
  const cutoff = Utilities.formatDate(new Date(Date.now() - days * 864e5), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const rows = dailyRows_();
  const entries = rows.filter(function (e) { return e.Date >= cutoff && canSeeDaily_(user, e); })
    .sort(function (a, b) { return a.Date === b.Date ? String(b.Updated).localeCompare(String(a.Updated)) : (a.Date < b.Date ? 1 : -1); })
    .map(publicDaily_);
  // people who can see others also get "who has not posted today"
  let missingToday = [];
  if (DAILY_VISIBILITY === 'everyone' || (DAILY_VISIBILITY === 'admins' && isAdmin_(user))) {
    const posted = rows.filter(function (e) { return e.Date === today; }).map(function (e) { return e.Email; });
    missingToday = teamRows_().filter(function (p) { return p.email && posted.indexOf(p.email) < 0; })
      .map(function (p) { return p.name; });
  }
  return { entries: entries, today: today, visibility: DAILY_VISIBILITY, seesOthers: missingToday.length > 0 || DAILY_VISIBILITY === 'everyone' || (DAILY_VISIBILITY === 'admins' && isAdmin_(user)), missingToday: missingToday };
}

function dailySave_(user, input) {
  const date = String(input.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Please pick a date.');
  const tomorrow = Utilities.formatDate(new Date(Date.now() + 864e5), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  if (date > tomorrow) throw new Error('You can only add updates up to tomorrow.');
  const text = function (v) { return String(v || '').replace(/\r\n/g, '\n').trim().slice(0, DAILY_MAX_TEXT); };
  const plan = text(input.plan), done = text(input.done), blockers = text(input.blockers);
  if (!plan && !done && !blockers) throw new Error('Write at least one of: Plan for today, Done, or Blockers / notes.');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = dailySheet_();
    const rows = dailyRows_();
    const mine = rows.find(function (e) { return e.Email === user.email && e.Date === date; });
    const now = new Date();
    const p = date.split('-');
    const dateVal = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    let id;
    if (mine) {
      id = mine.ID;
      sh.getRange(mine.row, 3, 1, 6).setValues([[user.name, user.email, plan, done, blockers, now]]);
      logChanges_(user, id, { Plan: mine.Plan, Done: mine.Done, 'Blockers / Notes': mine.Blockers },
                  { Plan: plan, Done: done, 'Blockers / Notes': blockers }, ['Plan', 'Done', 'Blockers / Notes'], false);
    } else {
      id = nextId_(sh.getDataRange().getValues(), 'DAY-');
      sh.appendRow([id, dateVal, user.name, user.email, plan, done, blockers, now]);
      logChanges_(user, id, {}, {}, [], true);
    }
    const saved = dailyRows_().find(function (e) { return e.ID === id; });
    return { entry: publicDaily_(saved) };
  } finally {
    lock.releaseLock();
  }
}

function dailyDelete_(user, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const e = dailyRows_().find(function (x) { return x.ID === id; });
    if (!e) throw new Error('That update no longer exists.');
    if (e.Email !== user.email) throw new Error('You can only delete your own updates.');
    dailySheet_().deleteRow(e.row);
    const hist = SpreadsheetApp.getActive().getSheetByName(HISTORY_SHEET);
    if (hist) hist.appendRow([new Date(), id, user.name, '(deleted)', e.Date, '']);
    return { deleted: id };
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ read
function bootstrap_(user) {
  return {
    me: { name: user.name, email: user.email, role: user.role },
    lists: lists_(),
    pocs: readAll_('pocs'),
    presales: readAll_('presales'),
    dailyPostedToday: dailyRows_().some(function (e) { return e.Email === user.email && e.Date === todayStr_(); }),
  };
}

function lists_() {
  const out = JSON.parse(JSON.stringify(LISTS));
  // Owner dropdown = every name in the Team tab (also people without an email yet)
  const sh = SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET);
  out.Owner = sh ? sh.getDataRange().getValues().slice(1)
    .map(function (r) { return String(r[1]).trim(); })
    .filter(function (n, i, a) { return n && a.indexOf(n) === i; }) : [];
  return out;
}

function readAll_(key) {
  const sh = sheet_(key);
  const values = sh.getDataRange().getValues();
  const headers = values[0];
  return values.slice(1).filter(function (r) { return r[0]; }).map(function (r) {
    const rec = {};
    headers.forEach(function (h, i) { rec[h] = out_(r[i]); });
    return rec;
  });
}

function history_(id) {
  const sh = SpreadsheetApp.getActive().getSheetByName(HISTORY_SHEET);
  return sh.getDataRange().getValues().slice(1)
    .filter(function (r) { return r[1] === id; })
    .map(function (r) { return { when: out_(r[0], true), id: r[1], by: r[2], field: r[3], from: out_(r[4]), to: out_(r[5]) }; })
    .reverse();
}

// ------------------------------------------------------------------ write
function save_(user, key, incoming) {
  if (!SHEETS[key]) throw new Error('Unknown sheet');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(key);
    const values = sh.getDataRange().getValues();
    const headers = values[0];
    const lists = lists_();
    let rowIndex = -1, current = {};

    if (incoming.ID) {
      rowIndex = values.findIndex(function (r) { return r[0] === incoming.ID; });
      if (rowIndex < 1) throw new Error('Record ' + incoming.ID + ' not found');
      headers.forEach(function (h, i) { current[h] = out_(values[rowIndex][i]); });
    } else {
      incoming.ID = nextId_(values, SHEETS[key].prefix);
    }

    // only the fields the user changed are sent; merge them onto the stored row
    const merged = Object.assign({}, current, clean_(incoming));
    validate_(key, merged, lists);
    // checked only when changed, so old records can still be edited until someone picks new use cases
    if (incoming['Use Case']) {
      const bad = splitTags_(incoming['Use Case']).filter(function (t) { return lists['Use Case'].indexOf(t) < 0; });
      if (bad.length) throw new Error('Use Case "' + bad.join(', ') + '" is not in the list. Pick from the list.');
    }

    const row = headers.map(function (h) { return in_(h, merged[h]); });
    if (rowIndex > 0) {
      sh.getRange(rowIndex + 1, 1, 1, headers.length).setValues([row]);
    } else {
      sh.appendRow(row);
    }
    logChanges_(user, merged.ID, current, merged, headers, rowIndex < 1);
    return { record: readRow_(sh, merged.ID, headers) };
  } finally {
    lock.releaseLock();
  }
}

function validate_(key, r, lists) {
  const missing = REQUIRED[key].filter(function (f) { return !r[f]; });
  if (key === 'presales' && r['Kind'] !== 'Internal' && !r['Account']) missing.push('Account');
  if (key === 'pocs' && (r['Status'] === 'Done' || r['Status'] === 'Closed') && !r['Actual Date']) {
    missing.push('Actual Date (status is ' + r['Status'] + ')');
  }
  if (missing.length) throw new Error('Please fill: ' + missing.join(', '));

  const checks = { Owner: 'Owner', Region: 'Region', Type: 'Type', Status: 'Status',
                   Priority: 'Priority', Outcome: 'Outcome', Kind: 'Request Kind' };
  Object.keys(checks).forEach(function (f) {
    const allowed = lists[checks[f]];
    if (r[f] && allowed && allowed.indexOf(r[f]) < 0) throw new Error(f + ' "' + r[f] + '" is not an allowed value');
  });
  if (r['Contact Email'] && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r['Contact Email'])) {
    throw new Error('Contact Email is not a valid email');
  }
  DATE_FIELDS.forEach(function (f) {
    if (r[f] && !/^\d{4}-\d{2}-\d{2}$/.test(r[f])) throw new Error(f + ' must be a date');
  });
}

function logChanges_(user, id, before, after, headers, isNew) {
  const sh = SpreadsheetApp.getActive().getSheetByName(HISTORY_SHEET);
  const now = new Date();
  const rows = [];
  if (isNew) rows.push([now, id, user.name, '(created)', '', '']);
  headers.forEach(function (h) {
    const a = before[h] == null ? '' : String(before[h]);
    const b = after[h] == null ? '' : String(after[h]);
    if (!isNew && a !== b) rows.push([now, id, user.name, h, a, b]);
  });
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, 6).setValues(rows);
}

// ------------------------------------------------------------------ helpers
function splitTags_(v) { return String(v || '').split(/\s*,\s*/).filter(function (t) { return t; }); }
function sheet_(key) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEETS[key].name);
  if (!sh) throw new Error('Tab "' + SHEETS[key].name + '" not found');
  return sh;
}

function readRow_(sh, id, headers) {
  const values = sh.getDataRange().getValues();
  const r = values.find(function (row) { return row[0] === id; });
  const rec = {};
  headers.forEach(function (h, i) { rec[h] = out_(r[i]); });
  return rec;
}

function nextId_(values, prefix) {
  let max = 0;
  values.slice(1).forEach(function (r) {
    const m = String(r[0]).match(/(\d+)$/);
    if (String(r[0]).indexOf(prefix) === 0 && m) max = Math.max(max, Number(m[1]));
  });
  return prefix + ('0000' + (max + 1)).slice(-4);
}

function clean_(rec) {
  const out = {};
  Object.keys(rec).forEach(function (k) {
    let v = rec[k];
    if (typeof v === 'string') v = v.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
    if (k === 'Notes' && typeof rec[k] === 'string') v = rec[k].trim(); // keep line breaks in notes
    if (k === 'Contact Email' && v) v = v.toLowerCase();
    out[k] = v;
  });
  return out;
}

function out_(v, withTime) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), withTime ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd');
  }
  return v === null || v === undefined ? '' : v;
}

function in_(header, v) {
  if (v === undefined || v === null || v === '') return '';
  if (DATE_FIELDS.indexOf(header) >= 0) {
    const p = String(v).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  return v;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ------------------------------------------------------------------ one-time setup
/**
 * Run once from the Apps Script editor (Extensions > Apps Script inside the Google Sheet).
 * - creates the "Team" tab (left visible so you can fill it) and the hidden "History" tab
 * - removes the old "Lists" tab and the dropdown rules that pointed at it
 * Safe to run again: it never deletes your PoC / Presales data.
 */
function setup() {
  const ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Open this script from the Google Sheet: Extensions > Apps Script. It must be attached to the sheet.');
  ['pocs', 'presales'].forEach(function (k) {
    if (!ss.getSheetByName(SHEETS[k].name)) throw new Error('Tab "' + SHEETS[k].name + '" not found. Is this the Customer Advisory Monitoring Unit sheet?');
  });

  // 1. Team tab
  let team = ss.getSheetByName(TEAM_SHEET);
  if (!team) {
    team = ss.insertSheet(TEAM_SHEET, ss.getNumSheets());
    const me = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail();
    team.getRange(1, 1, 5, 3).setValues([
      ['Email', 'Name', 'Role'],
      [me, 'Belal', 'Admin'],
      ['', 'Tasneem', 'Admin'],
      ['', 'Fakhr', 'Member'],
      ['', 'Malik', 'Member'],
    ]);
    team.getRange('A1:C1').setFontWeight('bold').setBackground('#1F3A5F').setFontColor('#FFFFFF');
    team.setColumnWidth(1, 280); team.setColumnWidth(2, 140); team.setColumnWidth(3, 100);
    team.setFrozenRows(1);
    Logger.log('Created the "Team" tab. Fill in the missing emails in column A.');
  } else {
    Logger.log('"Team" tab already exists - left as is.');
  }

  // 2. History tab (hidden)
  let hist = ss.getSheetByName(HISTORY_SHEET);
  if (!hist) {
    hist = ss.insertSheet(HISTORY_SHEET, ss.getNumSheets());
    hist.appendRow(['When', 'Record ID', 'By', 'Field', 'Old Value', 'New Value']);
    hist.getRange('A1:F1').setFontWeight('bold');
    Logger.log('Created the hidden "History" tab.');
  }
  hist.hideSheet();

  // 3. Remove the old Lists tab: clear the dropdown rules that reference it first
  const lists = ss.getSheetByName(OLD_LISTS_SHEET);
  if (lists) {
    ['pocs', 'presales'].forEach(function (k) {
      const sh = ss.getSheetByName(SHEETS[k].name);
      sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), sh.getMaxColumns()).clearDataValidations();
    });
    ss.deleteSheet(lists);
    Logger.log('Removed the "Lists" tab and its dropdown rules (the app has its own dropdowns).');
  }

  team.showSheet();
  ss.setActiveSheet(team);
  Logger.log('Setup done. Open the "Team" tab and add each person\'s Google email in column A.');
}

// ------------------------------------------------------------------ one-time: unify old use cases
// Keyword rules that turn old free-text use cases into values from LISTS['Use Case'].
const USE_CASE_RULES = [
  ['AML', /\baml\b|anti.?money|money launder|go ?aml|transa?c?tion monit|\btm\b|threshold ?tun|ale?r?t adjud|smart investigation|swift ?investig|swiftmx/],
  ['Fraud (SFD)', /sfd|fraud|fruad|signature|document authenticity|facial recog/],
  ['Sanctions & Screening', /sanction|screening/],
  ['CDD/KYC', /\bcdd\b|\bsdd\b|kyc|due diligence/],
  ['FATCA/CRS', /fatca|\bcrs\b/],
  ['FCA', /\bfca\b|fcra/],
  ['TBML / Trade Finance', /tbml|trade ?(finance|based)|\bucp\b|traedname|tradename/],
  ['Case Management', /case ?management|case narration/],
  ['Credit & Risk', /credit|risk|ifrs|scoring|\bgcm\b|decisioning/],
  ['GRC', /\bgrc/],
  ['AI / GenAI', /\bai\b|genai|gen ai|\bllm|\brag\b|chatbot|chat ?with|\bagent|multiagent|copilot|assistant|vectara|anthro|summari[sz]/],
  ['Analytics & ML', /\bml\b|machine learning|datarobot|churn|forecast|analytics|data ?science|optimi[sz]ation|research/],
  ['BI & Visualisation', /dashboard|visuali[sz]|tableau|power ?bi|qlik|\bva\b|report/],
  ['Data Governance', /govern|goverenance|ataccama|data quality|catalog/],
  ['Data Platform', /data ?(platform|lake|warehouse)|lakehouse|\bedw\b|cloudera|databricks|snowflake|kafka|confluent|\bcdp\b|\betl\b|stream|parquet|data mapping|informatica|cloud/],
  ['Modernisation & Upgrade', /moderni|upgrade|migrat|environment setup|linux/],
  ['Automation', /automat|\bmom\b|outsystems|portal|regist(e)?ration/],
  ['Healthcare', /health|patient|clinic|diabet|kidney|kideny|cancer|emergen|hospital/],
];

/**
 * Run once from the Apps Script editor (select unifyUseCases, click Run).
 * - Old use cases are matched to the list, e.g. "aml SFD" becomes "AML, Fraud (SFD)".
 * - The old text is added to Notes ("Old use case: ...") and to the History tab, so nothing is lost.
 * - Values it cannot match are left as they are; the app lists them under Missing info
 *   ("Use Case not from the list") so someone can pick the right ones.
 * Safe to run again: values already from the list are skipped.
 */
function unifyUseCases() {
  const list = LISTS['Use Case'];
  const hist = SpreadsheetApp.getActive().getSheetByName(HISTORY_SHEET);
  const now = new Date();
  const log = [];
  let changed = 0, left = 0;
  ['pocs', 'presales'].forEach(function (key) {
    const sh = sheet_(key);
    const values = sh.getDataRange().getValues();
    const h = values[0];
    const cUse = h.indexOf('Use Case'), cNotes = h.indexOf('Notes');
    if (cUse < 0) return;
    for (let i = 1; i < values.length; i++) {
      const row = values[i];
      const old = String(row[cUse] || '').trim();
      if (!row[0] || !old) continue;
      if (splitTags_(old).every(function (t) { return list.indexOf(t) >= 0; })) continue;
      const text = old.toLowerCase();
      const tags = USE_CASE_RULES.filter(function (r) { return r[1].test(text); }).map(function (r) { return r[0]; });
      if (!tags.length) { left++; continue; }
      const now_ = tags.join(', ');
      row[cUse] = now_;
      log.push([now, row[0], 'Use case cleanup', 'Use Case', old, now_]);
      if (cNotes >= 0) {
        const n = String(row[cNotes] || '');
        if (n.indexOf('Old use case:') < 0) {
          const nn = (n ? n + '\n' : '') + 'Old use case: ' + old;
          log.push([now, row[0], 'Use case cleanup', 'Notes', n, nn]);
          row[cNotes] = nn;
        }
      }
      changed++;
    }
    // write back only the two columns, so dates and other cells are untouched
    if (values.length > 1) {
      sh.getRange(2, cUse + 1, values.length - 1, 1).setValues(values.slice(1).map(function (r) { return [r[cUse]]; }));
      if (cNotes >= 0) sh.getRange(2, cNotes + 1, values.length - 1, 1).setValues(values.slice(1).map(function (r) { return [r[cNotes]]; }));
    }
  });
  if (log.length) hist.getRange(hist.getLastRow() + 1, 1, log.length, 6).setValues(log);
  Logger.log('Updated ' + changed + ' records. ' + left + ' could not be matched: they show in the app under Missing info as "Use Case not from the list".');
}
