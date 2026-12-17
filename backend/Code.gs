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
const HISTORY_SHEET = 'History'; // hidden: field-by-field changes of PoC / Presales records, newest first
// The team's time zone: every date and time is read and written in it, whatever the
// script's or the sheet's own setting (Google defaults both to US Pacific time).
// Run fixTimeZone() once after changing it.
const TIME_ZONE = 'Asia/Riyadh';
// Tab order in the sheet (tidySheets() applies it; tabs not listed go after these)
const TAB_ORDER = ['PoCs & Demos', 'Presales', 'Daily Updates', 'Team', 'Activity Log', 'History'];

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
  let user = null, req = {};
  try {
    req = JSON.parse(e.postData.contents);
    REQ_ = { session: String(req.session || ''), device: String(req.device || ''), page: String(req.page || '') };
    user = authenticate_(req.token);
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
      case 'log':         result = logEvents_(user, req.events); break;
      default: throw new Error('Unknown action');
    }
    const out = { ok: true, data: result };
    if (REQ_.issued) out.session = REQ_.issued; // just signed in with Google: the app keeps this instead
    return json_(out);
  } catch (err) {
    // a signed-in person's failed action is logged too, with the reason
    if (user && req.action !== 'log') {
      const target = (req.record && req.record.ID) || req.id || req.key || '';
      const what = (FAILED_LABELS[req.action] || req.action) + (req.sheet && SHEETS[req.sheet] ? ' (' + SHEETS[req.sheet].name + ')' : '');
      activity_([activityRow_(user, 'Failed: ' + what, target, String(err.message || err))], false);
    }
    return json_({ ok: false, error: String(err.message || err), auth: !!err.auth });
  }
}
const FAILED_LABELS = {
  bootstrap: 'open the app', save: 'save record', history: 'load history', team: 'load team', teamAdd: 'add team member',
  teamRemove: 'remove team member', teamRole: 'change role', dailyList: 'load daily updates',
  dailySave: 'save daily update', dailyDelete: 'delete daily update',
};

function doGet() {
  return json_({ ok: true, data: 'Customer Advisory Monitoring Unit API is running' });
}

// ------------------------------------------------------------------ auth
// Google's sign-in token lasts only 1 hour. After a Google sign-in the server gives the app its own
// session, signed with a secret kept in Script Properties, that lasts SESSION_HOURS.
// The Team tab is still checked on every request: removing someone locks them out at once.
// To sign everyone out: delete the SESSION_SECRET script property (Project settings > Script properties).
const SESSION_HOURS = 10;
const SESSION_PREFIX = 'ca1.';

function authenticate_(token) {
  if (!token) throw authError_('Please sign in');
  token = String(token);
  const cache = CacheService.getScriptCache();
  const key = 'tok_' + Utilities.base64EncodeWebSafe(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  const fromGoogle = token.indexOf(SESSION_PREFIX) !== 0;
  let email = fromGoogle ? cache.get(key) : readSession_(token);
  if (fromGoogle && !email) {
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
  if (!member) {
    const refusedKey = 'refused_' + key;
    if (!cache.get(refusedKey)) {
      cache.put(refusedKey, '1', 600);
      activity_([activityRow_({ name: '(not on team)', email: email }, 'Sign-in refused', '', 'This Google account is not on the team list')], false);
    }
    throw authError_('Your account (' + email + ') is not on the team list. Ask an admin to add you.');
  }
  if (fromGoogle) REQ_.issued = makeSession_(email);
  return member;
}

function authError_(msg) { const e = new Error(msg); e.auth = true; return e; }

/** session = "ca1." + payload + "." + signature; payload = { e: email, x: expiry in seconds } */
function makeSession_(email) {
  const payload = Utilities.base64EncodeWebSafe(JSON.stringify({ e: email, x: Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600 }));
  return SESSION_PREFIX + payload + '.' + sign_(payload);
}

function readSession_(token) {
  const p = token.slice(SESSION_PREFIX.length).split('.');
  if (p.length !== 2 || !sameText_(sign_(p[0]), p[1])) throw authError_('Please sign in again.');
  let data;
  try { data = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p[0])).getDataAsString()); }
  catch (e) { throw authError_('Please sign in again.'); }
  if (!(Number(data.x) * 1000 > Date.now())) throw authError_('Your session ended (sign-ins last ' + SESSION_HOURS + ' hours). Please sign in again.');
  return String(data.e || '').toLowerCase();
}

function sign_(text) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text, sessionSecret_()));
}

/** created the first time it is needed; never leaves the server */
function sessionSecret_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('SESSION_SECRET');
  if (s) return s;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    s = props.getProperty('SESSION_SECRET');
    if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SESSION_SECRET', s); }
    return s;
  } finally { lock.releaseLock(); }
}

/** compares two strings in the same time whatever they hold */
function sameText_(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** people who can sign in (rows with an email) */
function team_() {
  return teamRows_().filter(function (p) { return p.email; });
}

// ------------------------------------------------------------------ team management (admins only)
const ROLES = ['Admin', 'Member'];
const isAdmin_ = function (p) { return String(p.role).toLowerCase() === 'admin'; };

function requireAdmin_(user) {
  if (!isAdmin_(user)) throw new Error('Only admins can manage the team.');
}

/** every filled row of the Team tab, including people whose email is not set yet.
 *  Read once per request: sign-in, the Owner list and team changes all use it. */
let TEAM_ROWS_ = null;
function teamRows_(fresh) {
  if (TEAM_ROWS_ && !fresh) return TEAM_ROWS_;
  const sh = SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET);
  if (!sh) throw new Error('Team tab missing - run setup() once from the Apps Script editor');
  return TEAM_ROWS_ = sh.getDataRange().getValues().map(function (r, i) {
    return { row: i + 1, email: String(r[0]).trim().toLowerCase(), name: String(r[1]).trim(), role: String(r[2] || 'Member').trim() };
  }).slice(1).filter(function (p) { return p.email || p.name; });
}

function teamView_() {
  return { team: teamRows_(true).map(function (p) { return { email: p.email, name: p.name, role: p.role }; }), owners: lists_().Owner };
}

function teamAdd_(user, person) {
  const email = String(person.email || '').trim().toLowerCase();
  const name = String(person.name || '').replace(/\s+/g, ' ').trim();
  if (/^[=+\-@]/.test(name)) throw new Error('A name cannot start with = + - or @.');
  const role = ROLES.indexOf(person.role) >= 0 ? person.role : 'Member';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter a valid email.');
  if (!name) throw new Error('Please enter a name.');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET);
    const rows = teamRows_(true);
    if (rows.some(function (p) { return p.email === email; })) throw new Error(email + ' is already on the team.');
    const sameName = rows.find(function (p) { return p.name.toLowerCase() === name.toLowerCase(); });
    if (sameName && sameName.email) throw new Error('The name "' + name + '" is already used by ' + sameName.email + '. Use a different name.');
    if (sameName) {
      // name was listed without an email yet: complete that row instead of adding a duplicate
      sh.getRange(sameName.row, 1, 1, 3).setValues([[email, sameName.name, role]]);
    } else {
      sh.appendRow([email, name, role]);
    }
    activity_([activityRow_(user, 'Added team member', '', name + ' <' + email + '> as ' + role +
      (sameName ? ' (filled in the email on the existing row for ' + sameName.name + ')' : ''))], true);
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
    const rows = teamRows_(true);
    const p = rows.find(function (x) { return (x.email && x.email === key) || (!x.email && x.name.toLowerCase() === key); });
    if (!p) throw new Error('That person is no longer on the team.');
    if (p.email && p.email === user.email) throw new Error('You cannot remove yourself.');
    if (isAdmin_(p) && rows.filter(isAdmin_).length <= 1) throw new Error('You cannot remove the last admin.');
    SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET).deleteRow(p.row);
    activity_([activityRow_(user, 'Removed team member', '', p.name + (p.email ? ' <' + p.email + '>' : ' (no email)') + ', was ' + p.role)], true);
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
    const rows = teamRows_(true);
    const p = rows.find(function (x) { return (x.email && x.email === key) || (!x.email && x.name.toLowerCase() === key); });
    if (!p) throw new Error('That person is no longer on the team.');
    if (p.role === role) return teamView_();
    if (p.email && p.email === user.email) throw new Error('You cannot change your own role.');
    if (isAdmin_(p) && role !== 'Admin' && rows.filter(isAdmin_).length <= 1) throw new Error('You cannot remove the last admin.');
    SpreadsheetApp.getActive().getSheetByName(TEAM_SHEET).getRange(p.row, 3).setValue(role);
    activity_([activityRow_(user, 'Changed role', '', p.name + (p.email ? ' <' + p.email + '>' : '') + ': role moved from ' + p.role + ' to ' + role)], true);
    return teamView_();
  } finally {
    lock.releaseLock();
  }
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
    placeTabs_(ss);
    sh.appendRow(DAILY_HEADERS);
    sh.getRange(1, 1, 1, DAILY_HEADERS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function todayStr_() { return Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd'); }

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
  const cutoff = Utilities.formatDate(new Date(Date.now() - days * 864e5), TIME_ZONE, 'yyyy-MM-dd');
  const rows = dailyRows_();
  const entries = rows.filter(function (e) { return e.Date >= cutoff && canSeeDaily_(user, e); })
    .sort(function (a, b) { return a.Date === b.Date ? String(b.Updated).localeCompare(String(a.Updated)) : (a.Date < b.Date ? 1 : -1); })
    .map(publicDaily_);
  // people who can see others also get "who has not posted today"
  const seesOthers = DAILY_VISIBILITY === 'everyone' || (DAILY_VISIBILITY === 'admins' && isAdmin_(user));
  let missingToday = [];
  if (seesOthers) {
    const posted = rows.filter(function (e) { return e.Date === today; }).map(function (e) { return e.Email; });
    missingToday = teamRows_().filter(function (p) { return p.email && posted.indexOf(p.email) < 0; })
      .map(function (p) { return p.name; });
  }
  return { entries: entries, today: today, seesOthers: seesOthers, missingToday: missingToday };
}

function dailySave_(user, input) {
  const date = String(input.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Please pick a date.');
  const tomorrow = Utilities.formatDate(new Date(Date.now() + 864e5), TIME_ZONE, 'yyyy-MM-dd');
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
    const dateVal = Utilities.parseDate(date, TIME_ZONE, 'yyyy-MM-dd');
    let id;
    if (mine) {
      id = mine.ID;
      sh.getRange(mine.row, 3, 1, 6).setValues([[user.name, user.email, safe_(plan), safe_(done), safe_(blockers), now]]);
      const before = { Plan: mine.Plan, Done: mine.Done, 'Blockers / Notes': mine.Blockers };
      const after = { Plan: plan, Done: done, 'Blockers / Notes': blockers };
      const fields = ['Plan', 'Done', 'Blockers / Notes'];
      const changed = fields.filter(function (k) { return String(before[k] || '') !== after[k]; });
      activity_([activityRow_(user, 'Edited daily update', id, 'Update for ' + date + ': ' +
        (changed.length ? changed.map(function (k) { return change_(k, before[k], after[k]); }).join('; ') : 'saved with no changes'))], true);
    } else {
      id = nextId_(sh.getDataRange().getValues(), 'DAY-');
      sh.appendRow([id, dateVal, user.name, user.email, safe_(plan), safe_(done), safe_(blockers), now]);
      activity_([activityRow_(user, 'Posted daily update', id, 'Update for ' + date + '. ' +
        [['Plan', plan], ['Done', done], ['Blockers / Notes', blockers]].filter(function (x) { return x[1]; })
          .map(function (x) { return x[0] + ': "' + short_(x[1]) + '"'; }).join('; '))], true);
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
    activity_([activityRow_(user, 'Deleted daily update', id, 'Update for ' + e.Date + ' deleted. It said: ' +
      [['Plan', e.Plan], ['Done', e.Done], ['Blockers / Notes', e.Blockers]].filter(function (x) { return x[1]; })
        .map(function (x) { return x[0] + ': "' + short_(x[1]) + '"'; }).join('; '))], true);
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
    dailyPostedToday: (function (today) {
      return dailyRows_().some(function (e) { return e.Email === user.email && e.Date === today; });
    })(todayStr_()),
  };
}

function lists_() {
  const out = JSON.parse(JSON.stringify(LISTS));
  // Owner dropdown = every name in the Team tab (also people without an email yet)
  out.Owner = teamRows_().map(function (p) { return p.name; })
    .filter(function (n, i, a) { return n && a.indexOf(n) === i; });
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
  // only records that exist in the PoCs & Demos or Presales tab, whatever their ID looks like:
  // older History rows also hold daily updates (their full text) and team changes (emails),
  // which members must not be able to read through this
  id = String(id || '');
  const ok = id && Object.keys(SHEETS).some(function (k) {
    const sh = sheet_(k);
    if (sh.getLastRow() < 2) return false;
    return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues() // the ID column only
      .some(function (r) { return String(r[0]) === id; });
  });
  if (!ok) throw new Error('Unknown record');
  const sh = SpreadsheetApp.getActive().getSheetByName(HISTORY_SHEET);
  return sh.getDataRange().getValues().slice(1)
    .filter(function (r) { return r[1] === id; })
    .sort(function (a, b) { return new Date(b[0]) - new Date(a[0]); })
    .map(function (r) { return { when: out_(r[0], true), id: r[1], by: r[2], field: r[3], from: out_(r[4]), to: out_(r[5]) }; });
}

// ------------------------------------------------------------------ write
const MAX_FIELD_TEXT = 20000; // a Sheets cell holds at most 50,000 characters

function save_(user, key, incoming) {
  if (!SHEETS[key]) throw new Error('Unknown sheet');
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new Error('Nothing to save');
  Object.keys(incoming).forEach(function (k) {
    const v = incoming[k];
    if (v != null && typeof v !== 'string' && typeof v !== 'number') throw new Error(k + ' is not a valid value');
    if (String(v == null ? '' : v).length > MAX_FIELD_TEXT) throw new Error(k + ' is too long (max ' + MAX_FIELD_TEXT + ' characters)');
  });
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
    let rowNumber;
    if (rowIndex > 0) {
      rowNumber = rowIndex + 1;
      sh.getRange(rowNumber, 1, 1, headers.length).setValues([row]);
    } else {
      sh.appendRow(row);
      rowNumber = sh.getLastRow();
    }
    logChanges_(user, merged.ID, current, merged, headers, rowIndex < 1);
    activity_([activityRow_.apply(null, [user].concat(recordActivity_(key, current, merged, headers, rowIndex < 1)))], true);
    return { record: readRow_(sh, rowNumber, headers) };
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
    if (!isNew && a !== b) rows.push([now, id, user.name, h, safe_(a), safe_(b)]);
  });
  if (rows.length && sh) addTop_(sh, rows, 6);
}

// ------------------------------------------------------------------ activity log
// Every action in the web app, one row each: when (to the second), who, what, on which record,
// and the full details (old -> new values, filters used, search words, ...).
// Changes are logged here by the server; page visits, filters, searches, opened records and
// exports are sent by the app in small batches (action 'log').
const ACTIVITY_SHEET = 'Activity Log';
const ACTIVITY_HEADERS = ['When', 'Person', 'Email', 'Action', 'Record', 'Details', 'Page', 'Device', 'Session'];
const ACTIVITY_MAX_BATCH = 50;
let REQ_ = { session: '', device: '', page: '' }; // filled by doPost for each request

function activitySheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(ACTIVITY_SHEET);
  if (!sh) { // created automatically the first time; no setup step needed
    sh = ss.insertSheet(ACTIVITY_SHEET, ss.getNumSheets());
    placeTabs_(ss);
    sh.appendRow(ACTIVITY_HEADERS);
    sh.getRange(1, 1, 1, ACTIVITY_HEADERS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A2:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sh.setColumnWidth(1, 150); sh.setColumnWidth(4, 190); sh.setColumnWidth(6, 560);
  }
  return sh;
}

function activityRow_(user, action, record, details, when) {
  return [when || new Date(), cell_(user.name, 80), cell_(user.email, 120), cell_(action, 100), cell_(record, 40),
          cell_(details, 5000), cell_(REQ_.page, 40), cell_(REQ_.device, 60), cell_(REQ_.session, 20)];
}

/** Writes rows to the Activity Log. locked = the caller already holds the script lock. Never throws. */
function activity_(rows, locked) {
  if (!rows.length) return;
  const lock = LockService.getScriptLock();
  try {
    if (!locked) lock.waitLock(10000);
    const sh = activitySheet_();
    addTop_(sh, rows.slice().sort(function (a, b) { return b[0] - a[0]; }), ACTIVITY_HEADERS.length);
  } catch (err) {
    Logger.log('Activity log not written: ' + err); // the log must never block the real action
  } finally {
    if (!locked) lock.releaseLock();
  }
}

/** events sent by the app: [{ t: ISO time, a: action, x: record, d: details, p: page }] */
function logEvents_(user, events) {
  if (!Array.isArray(events)) return { logged: 0 };
  const now = Date.now();
  const rows = events.slice(0, ACTIVITY_MAX_BATCH).filter(function (e) { return e && e.a; }).map(function (e) {
    const t = new Date(e.t);
    // trust the browser's time (events are sent in batches) only if it is plausible
    const ok = !isNaN(t.getTime()) && t.getTime() <= now + 5 * 60000 && t.getTime() >= now - 24 * 3600000;
    REQ_.page = String(e.p || '');
    return activityRow_(user, e.a, e.x, e.d, ok ? t : new Date());
  });
  activity_(rows, false);
  return { logged: rows.length };
}

/** [action, record, details] for a created or edited record, in plain words */
function recordActivity_(key, before, after, headers, isNew) {
  const name = after.Account || after.Title;
  const label = SHEETS[key].name + ' record ' + after.ID + (name ? ' (' + name + ')' : '');
  if (isNew) {
    const filled = headers.filter(function (h) { return h !== 'ID' && after[h] !== '' && after[h] != null; })
      .map(function (h) { return h + ': ' + short_(after[h]); });
    return ['Created record', after.ID, 'Created ' + label + '. ' + filled.join('; ')];
  }
  const changed = headers.filter(function (h) { return str_(before[h]) !== str_(after[h]); });
  const only = function (list) { return changed.length > 0 && changed.every(function (h) { return list.indexOf(h) >= 0; }); };
  const action = only(['Owner']) ? (after.Owner ? 'Assigned owner' : 'Removed owner')
    : only(['Status', 'Actual Date', 'Completed Date']) && changed.indexOf('Status') >= 0 ? 'Moved status'
    : only(['Outcome']) ? 'Recorded outcome'
    : 'Edited record';
  return [action, after.ID, label + ': ' + (changed.length
    ? changed.map(function (h) { return change_(h, before[h], after[h]); }).join('; ')
    : 'saved with no changes')];
}

/** one field change in plain words */
function change_(field, from, to) {
  const f = short_(from), t = short_(to);
  if (field === 'Owner') return t ? 'Assigned to ' + t + ' (was ' + (f || 'unassigned') + ')' : 'Owner removed (was ' + f + ')';
  if (field === 'Status') return 'Status moved from ' + (f || 'not set') + ' to ' + (t || 'not set');
  if (!f) return field + ' set to "' + t + '"';
  if (!t) return field + ' cleared (was "' + f + '")';
  return field + ' changed from "' + f + '" to "' + t + '"';
}

function str_(v) { return v == null ? '' : String(v); }
function short_(v) { const s = str_(v).replace(/\s+/g, ' ').trim(); return s.length > 400 ? s.slice(0, 399) + '…' : s; }
/** text for a log cell: length-capped, and never read by Sheets as a formula */
function cell_(v, max) {
  let s = str_(v);
  if (s.length > max) s = s.slice(0, max - 1) + '…';
  return safe_(s);
}
/** Text typed in the app is stored as text, never run as a formula: Sheets treats a value
 *  starting with = + - @ as a formula (e.g. =IMPORTDATA(...) could send sheet data out).
 *  The leading ' is not part of the value: getValues() reads it back without it. */
function safe_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

// ------------------------------------------------------------------ helpers
/** Writes rows (already newest first) just under the header, so the newest is always on top. */
function addTop_(sh, rows, width) {
  if (sh.getMaxRows() < 2) sh.insertRowsAfter(1, rows.length); else sh.insertRowsBefore(2, rows.length);
  const range = sh.getRange(2, 1, rows.length, width);
  range.setFontWeight('normal').setBackground(null).setFontColor(null); // not the header's style
  range.setValues(rows);
  sh.getRange(2, 1, rows.length, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
}

/** puts the tabs in TAB_ORDER; tabs not in the list keep their order after these */
function placeTabs_(ss) {
  try {
    const active = ss.getActiveSheet();
    const hidden = [];
    let pos = 1;
    TAB_ORDER.forEach(function (name) {
      const sh = ss.getSheetByName(name);
      if (!sh) return;
      if (sh.isSheetHidden()) hidden.push(sh);
      ss.setActiveSheet(sh); // moving a tab needs it active, which also shows a hidden one
      ss.moveActiveSheet(pos++);
    });
    const back = active && !active.isSheetHidden() && hidden.indexOf(active) < 0 ? active : ss.getSheets()[0];
    ss.setActiveSheet(back);
    hidden.forEach(function (sh) { sh.hideSheet(); });
  } catch (err) {
    Logger.log('Tabs not reordered: ' + err); // the order is cosmetic: never block a save for it
  }
}

function splitTags_(v) { return String(v || '').split(/\s*,\s*/).filter(function (t) { return t; }); }
function sheet_(key) {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEETS[key].name);
  if (!sh) throw new Error('Tab "' + SHEETS[key].name + '" not found');
  return sh;
}

/** one saved row, read back so the app gets exactly what the sheet stored (dates, numbers) */
function readRow_(sh, rowNumber, headers) {
  const r = sh.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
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
    return Utilities.formatDate(v, TIME_ZONE, withTime ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd');
  }
  return v === null || v === undefined ? '' : v;
}

function in_(header, v) {
  if (v === undefined || v === null || v === '') return '';
  if (DATE_FIELDS.indexOf(header) >= 0) {
    return Utilities.parseDate(String(v), TIME_ZONE, 'yyyy-MM-dd');
  }
  return safe_(v);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ------------------------------------------------------------------ one-time setup
/**
 * Run once from the Apps Script editor (Extensions > Apps Script inside the Google Sheet).
 * - creates the "Team" tab (left visible so you can fill it) and the hidden "History" tab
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
    // the person running setup becomes the first Admin; add everyone else from the app's Team page
    team.getRange(1, 1, 2, 3).setValues([['Email', 'Name', 'Role'], [me, me.split('@')[0], 'Admin']]);
    team.getRange('A1:C1').setFontWeight('bold').setBackground('#1F3A5F').setFontColor('#FFFFFF');
    team.setColumnWidth(1, 280); team.setColumnWidth(2, 140); team.setColumnWidth(3, 100);
    team.setFrozenRows(1);
    Logger.log('Created the "Team" tab with you as Admin. Change your name in column B if needed.');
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

  team.showSheet();
  tidySheets();
  ss.setActiveSheet(team);
  Logger.log('Setup done. Add the rest of the team from the app (Team page) or in the "Team" tab.');
}

// ------------------------------------------------------------------ one-time: time zone
/**
 * Run once from the Apps Script editor (select fixTimeZone, click Run). Safe to run again.
 * Sets the sheet's time zone to TIME_ZONE and moves the times already written (Activity Log,
 * History, Daily Updates "Updated At") so they show the real time in that zone.
 * Date-only columns (Kickoff Date, Due Date, ...) keep their dates and are not touched.
 */
function fixTimeZone() {
  const ss = SpreadsheetApp.getActive();
  const old = ss.getSpreadsheetTimeZone();
  if (old === TIME_ZONE) { Logger.log('The sheet is already on ' + TIME_ZONE + '. Nothing to do.'); return; }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    // [tab, header of its time column]
    const cols = [[ACTIVITY_SHEET, 'When'], [HISTORY_SHEET, null], [DAILY_SHEET, 'Updated At']];
    // read every time while the sheet is still on the old zone: getValues() gives the real moment
    const saved = cols.map(function (c) {
      const sh = ss.getSheetByName(c[0]);
      if (!sh || sh.getLastRow() < 2) return null;
      const col = c[1] ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].indexOf(c[1]) + 1 : 1;
      if (col < 1) return null;
      const range = sh.getRange(2, col, sh.getLastRow() - 1, 1);
      return { range: range, values: range.getValues() };
    });
    ss.setSpreadsheetTimeZone(TIME_ZONE);
    SpreadsheetApp.flush();
    let n = 0;
    saved.forEach(function (s) {
      if (!s) return;
      n += s.values.filter(function (r) { return r[0] instanceof Date; }).length;
      s.range.setValues(s.values); // written back in the new zone: same moment, right clock time
    });
    Logger.log('Sheet time zone changed from ' + old + ' to ' + TIME_ZONE + '. ' + n + ' times corrected.');
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ one-time: tidy the sheet
/**
 * Run once from the Apps Script editor (select tidySheets, click Run). Safe to run again.
 * - puts the tabs in order: PoCs & Demos, Presales, Daily Updates, Team, Activity Log, History (hidden)
 * - moves old team and daily-update changes from History into the Activity Log
 *   (History is now only for PoC / Presales records; nothing is deleted)
 * - sorts History and the Activity Log newest first (new rows are added at the top from now on)
 */
function tidySheets() {
  const ss = SpreadsheetApp.getActive();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const act = activitySheet_();
    const hist = ss.getSheetByName(HISTORY_SHEET);
    let moved = 0;
    if (hist && hist.getLastRow() > 1) {
      const values = hist.getDataRange().getValues();
      // only team and daily-update rows move; every other row is a record's history and stays,
      // whatever its ID looks like
      const isRecord = function (r) { return r[1] !== 'TEAM' && String(r[1]).indexOf('DAY-') !== 0; };
      const keep = values.slice(1).filter(isRecord);
      const move = values.slice(1).filter(function (r) { return r[0] && !isRecord(r); });
      if (move.length) {
        const rows = move.map(function (r) {
          const team = r[1] === 'TEAM';
          const details = (team ? '' : 'Daily update ' + r[1] + ' · ') + str_(r[3]) +
            (str_(r[4]) || str_(r[5]) ? ': ' + (str_(r[4]) ? '"' + short_(r[4]) + '" → ' : '') + '"' + short_(r[5]) + '"' : '');
          return [r[0] instanceof Date ? r[0] : new Date(r[0]), cell_(r[2], 80), '', team ? 'Team change (from old History)' : 'Daily update change (from old History)',
                  team ? '' : cell_(r[1], 40), cell_(details, 5000), '', '', ''];
        });
        act.getRange(act.getLastRow() + 1, 1, rows.length, ACTIVITY_HEADERS.length).setValues(rows);
        moved = rows.length;
      }
      // rewrite History with only the record changes, newest first
      // (safe_: text read back has lost its protecting ' and must not turn into a formula)
      keep.sort(function (a, b) { return new Date(b[0]) - new Date(a[0]); });
      hist.getRange(2, 1, values.length - 1, values[0].length).clearContent();
      if (keep.length) hist.getRange(2, 1, keep.length, keep[0].length).setValues(keep.map(function (r) { return r.map(safe_); }));
      hist.getRange(2, 1, Math.max(keep.length, 1), 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
      hist.setFrozenRows(1);
      hist.hideSheet();
    }
    if (act.getLastRow() > 2) {
      act.getRange(2, 1, act.getLastRow() - 1, ACTIVITY_HEADERS.length).sort({ column: 1, ascending: false });
    }
    placeTabs_(ss);
    Logger.log('Tabs ordered. ' + moved + ' old team / daily-update changes moved from History to the Activity Log. ' +
               'History and Activity Log now show the newest first.');
  } finally {
    lock.releaseLock();
  }
}
