/* Customer Advisory Monitoring Unit - front end (GitHub Pages). Talks to the Apps Script API in backend/Code.gs */
(function () {
  'use strict';

  const CFG = window.CA_CONFIG || {};
  const CONFIGURED = !!(CFG.API_URL && CFG.GOOGLE_CLIENT_ID);
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const TODAY = iso(new Date()); // the page reloads when the day changes (see init)
  const addDays = (n, from) => { const d = from ? new Date(from + 'T00:00') : new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 864e5);

  // ------------------------------------------------------------ icons (lucide-style, stroke)
  const ICONS = {
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    flask: '<path d="M10 2v7.31"/><path d="M14 9.3V2"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.52 16h12.96"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    calendarCheck: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    good: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    warning: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
    serious: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    critical: '<path d="M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86z"/><path d="m15 9-6 6M9 9l6 6"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M12 3v18"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 16V9M12 16V5M17 16v-3"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    pencil: '<path d="M21.17 6.81a1 1 0 0 0-3.98-3.98L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  };
  const icon = n => `<span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg></span>`;
  const hydrateIcons = (root = document) => $$('[data-icon]', root).forEach(el => { el.outerHTML = icon(el.dataset.icon); });

  // ------------------------------------------------------------ field definitions
  const ACTIVE = ['Not Started', 'Ongoing', 'Pending', 'On Hold'];
  const FINISHED = ['Done', 'Closed', 'Not Completed'];
  const DELIVERED = ['Done', 'Closed'];
  const DECIDED = ['Won', 'Lost'];
  const RECORDED = ['Won', 'Lost', 'No Decision'];

  const FIELDS = {
    pocs: [
      { k: 'ID', ro: true, g: 'Engagement' },
      { k: 'Account', type: 'account', req: true, g: 'Engagement' },
      { k: 'Activity', ph: 'e.g. Redemo SFD, Integration', g: 'Engagement' },
      { k: 'Type', list: 'Type', req: true, g: 'Engagement' },
      { k: 'Use Case', type: 'tags', list: 'Use Case', req: true, full: true, g: 'Engagement' },
      { k: 'Region', list: 'Region', req: true, g: 'Engagement' },
      { k: 'Priority', list: 'Priority', req: true, g: 'Engagement' },
      { k: 'Owner', list: 'Owner', req: true, g: 'People' },
      { k: 'Sales Manager', g: 'People' },
      { k: 'Contact Name', g: 'People' },
      { k: 'Contact Email', type: 'email', g: 'People' },
      { k: 'Status', list: 'Status', req: true, g: 'Progress' },
      { k: 'Kickoff Date', type: 'date', g: 'Progress' },
      { k: 'Expected Date', type: 'date', g: 'Progress' },
      { k: 'Actual Date', type: 'date', reqIf: r => DELIVERED.includes(r.Status), g: 'Progress' },
      { k: 'Next Action Deadline', type: 'date', g: 'Progress' },
      { k: 'Outcome', list: 'Outcome', g: 'Result' },
      { k: 'Notes', type: 'textarea', full: true, g: 'Result' },
    ],
    presales: [
      { k: 'ID', ro: true, g: 'Request' },
      { k: 'Title', req: true, full: true, g: 'Request' },
      { k: 'Kind', list: 'Request Kind', req: true, g: 'Request' },
      { k: 'Account', type: 'account', reqIf: r => r.Kind !== 'Internal', g: 'Request' },
      { k: 'Linked PoC ID', type: 'poclink', g: 'Request' },
      { k: 'Use Case', type: 'tags', list: 'Use Case', full: true, g: 'Request' },
      { k: 'Region', list: 'Region', g: 'Request' },
      { k: 'Priority', list: 'Priority', req: true, g: 'Request' },
      { k: 'Owner', list: 'Owner', req: true, g: 'People' },
      { k: 'Sales Manager', g: 'People' },
      { k: 'Status', list: 'Status', req: true, g: 'Progress' },
      { k: 'Start Date', type: 'date', g: 'Progress' },
      { k: 'Due Date', type: 'date', reqIf: r => r.Kind !== 'Internal', g: 'Progress' },
      { k: 'Completed Date', type: 'date', g: 'Progress' },
      { k: 'Outcome', list: 'Outcome', g: 'Result' },
      { k: 'Notes', type: 'textarea', full: true, g: 'Result' },
    ],
  };
  const FILTERS = { pocs: ['Owner', 'Status', 'Type', 'Region', 'Outcome'], presales: ['Owner', 'Status', 'Kind', 'Region'] };
  const LIST_FOR = { Kind: 'Request Kind' };
  const NAMES = { pocs: 'PoCs & Demos', presales: 'Presales' };
  const SINGULAR = { pocs: 'PoC / Demo', presales: 'Presales request' };
  const PAGE_NAMES = { dashboard: 'Overview', pocs: 'PoCs & Demos', presales: 'Presales', daily: 'Daily updates', missing: 'Missing info', team: 'Team' };

  // ------------------------------------------------------------ state
  const DEFAULT_PERIOD = '30';
  const S = {
    token: null, me: null, lists: {}, pocs: [], presales: [],
    view: 'dashboard',
    f: { pocs: {}, presales: {}, missing: {} },
    sort: { pocs: ['ID', -1], presales: ['ID', -1] },
    dash: { period: DEFAULT_PERIOD, owner: '', region: '', tab: 'eng', chart: 'month' },
  };

  // ------------------------------------------------------------ rules
  // Use Case holds one or more values from the list, joined with ", "
  const UC_OLD = 'Use Case not from the list';
  const UC_OLD_BAR = 'Old value, not from the list';
  const splitTags = v => String(v || '').split(/\s*,\s*/).filter(Boolean);
  const oldTags = v => { const l = S.lists['Use Case'] || []; return l.length ? splitTags(v).filter(t => !l.includes(t)) : []; };
  const isOverdue = (r, key) => key === 'pocs'
    ? ACTIVE.includes(r.Status) && r['Expected Date'] && r['Expected Date'] < TODAY && !r['Actual Date']
    : ACTIVE.includes(r.Status) && r['Due Date'] && r['Due Date'] < TODAY;
  const overdueDays = (r, key) => daysBetween(key === 'pocs' ? r['Expected Date'] : r['Due Date'], TODAY);

  /** data gaps (not counting "overdue", which is a delivery problem, not missing data) */
  function gaps(rec, key) {
    const out = [];
    FIELDS[key].forEach(f => {
      const need = f.req || (f.reqIf && f.reqIf(rec));
      if (need && !rec[f.k]) out.push(f.k);
    });
    if (key === 'pocs' && FINISHED.includes(rec.Status) && ['PoC', 'Demo'].includes(rec.Type) && !RECORDED.includes(rec.Outcome)) out.push('Outcome');
    if (oldTags(rec['Use Case']).length) out.push(UC_OLD);
    return out;
  }
  function problems(rec, key) {
    const p = gaps(rec, key).map(g => g === UC_OLD ? g : g + ' missing');
    if (isOverdue(rec, key)) p.push(`Overdue ${overdueDays(rec, key)}d`);
    return p;
  }
  const sevOf = p => /^(Owner|Status|Type|Region|Account|Actual Date|Title)/.test(p) ? 'High' : /Overdue|Outcome|Due Date|Use Case|Priority/.test(p) ? 'Medium' : 'Low';
  const SEV_ORDER = { High: 0, Medium: 1, Low: 2 };
  const SEV_ICON = { High: 'critical', Medium: 'serious', Low: 'info' };

  function band(score) {
    if (score == null) return { cls: 'na', label: 'Not enough data', icon: 'info' };
    if (score >= 80) return { cls: 'good', label: 'Healthy', icon: 'good' };
    if (score >= 60) return { cls: 'warning', label: 'Needs attention', icon: 'warning' };
    if (score >= 40) return { cls: 'serious', label: 'At risk', icon: 'serious' };
    return { cls: 'critical', label: 'Critical', icon: 'critical' };
  }
  function statusClass(s) {
    if (DELIVERED.includes(s)) return 'good';
    if (['Ongoing', 'Pending', 'Not Started'].includes(s)) return 'active';
    if (s === 'On Hold') return 'warning';
    if (s === 'Not Completed') return 'critical';
    return 'neutral';
  }

  // ------------------------------------------------------------ api
  async function api(action, payload = {}) {
    const res = await fetch(CFG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // simple request: no CORS preflight
      body: JSON.stringify(Object.assign({ action, token: S.token, session: SESSION, device: DEVICE, page: PAGE_NAMES[S.view] || S.view }, payload)),
    });
    let body;
    try { body = await res.json(); }
    catch (e) { throw new Error(`The server did not answer properly (HTTP ${res.status}). Please try again in a minute.`); }
    if (!body.ok) { if (body.auth) signOut(body.error); throw new Error(body.error); }
    if (body.session) keepToken(body.session); // swap Google's 1-hour token for the 10-hour session
    return body.data;
  }

  // ------------------------------------------------------------ activity log
  // Everything people do in the app goes to the "Activity Log" tab of the sheet: when, who, where and exactly what.
  // The server logs every change itself (saves, team, daily updates); this sends the rest
  // (pages, filters, searches, opened records, exports) in small batches.
  const SESSION = Math.random().toString(36).slice(2, 10); // one id per open tab, to follow a visit from start to end
  const DEVICE = (() => {
    const u = navigator.userAgent;
    const b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\/|FxiOS/.test(u) ? 'Firefox' : /Chrome\/|CriOS/.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser';
    const o = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'other';
    return `${b} on ${o}`;
  })();
  let LOGQ = [];
  let logTimer = null;

  function track(action, details, record) {
    if (!S.token || !S.me) return;
    LOGQ.push({ t: new Date().toISOString(), a: action, d: String(details || '').slice(0, 1500), x: record || '', p: PAGE_NAMES[S.view] || S.view });
    clearTimeout(logTimer);
    if (LOGQ.length >= 20) flushLog(); else logTimer = setTimeout(flushLog, 4000);
  }
  function flushLog() {
    clearTimeout(logTimer);
    if (!LOGQ.length || !S.token || !CONFIGURED) return;
    const events = LOGQ.splice(0, LOGQ.length);
    const token = S.token;
    // keepalive: the request still goes out when the tab is being closed
    fetch(CFG.API_URL, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'log', token, session: SESSION, device: DEVICE, events }) })
      // offline: keep them for the next send, unless someone else has signed in since
      .catch(() => { if (S.token === token) LOGQ = events.concat(LOGQ).slice(-200); });
  }
  // search words are logged once the person stops typing
  const logSearch = debounce((where, q) => { if (q.trim()) track('Searched', `${where}: "${q.trim()}"`); }, 1500);
  const optText = sel => (sel.selectedOptions[0] || {}).text || sel.value;
  function describeFilters(f) {
    const extra = { _mine: 'Only mine', _missing: 'Has gaps' };
    return Object.keys(f || {}).filter(k => f[k]).map(k =>
      k === '_q' ? `search "${f[k]}"`
      : QUICK[k] || extra[k] || `${k === 'sev' ? 'Importance' : k === 'tab' ? 'Section' : k}: ${f[k] === '_blank' ? 'not set' : k === 'tab' ? NAMES[f[k]] : f[k]}`
    ).join(', ');
  }

  // ------------------------------------------------------------ auth
  // The token is Google's (lasts 1 hour) until the server answers with its own session (lasts 10 hours,
  // see SESSION_HOURS in Code.gs). It is kept in localStorage so closing the tab does not sign you out;
  // Sign out removes it.
  function tokenValid(t) {
    try { const p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return (p.exp || p.x) * 1000 > Date.now() + 60000; }
    catch (e) { return false; }
  }
  function keepToken(t) { S.token = t; store('ca_token', t); }
  function showLogin(msg) {
    $('#app').classList.add('hidden');
    $('#login').classList.remove('hidden');
    loading(false);
    $('#login-error').textContent = msg || '';
    if (!CONFIGURED) return;
    const init = () => {
      if (!window.google || !google.accounts) return setTimeout(init, 200);
      google.accounts.id.initialize({ client_id: CFG.GOOGLE_CLIENT_ID, auto_select: true,
        callback: r => { keepToken(r.credential); start('Signed in with Google'); } });
      google.accounts.id.renderButton($('#google-btn'), { theme: 'outline', size: 'large', shape: 'rectangular', text: 'signin_with', width: 296 });
      google.accounts.id.prompt();
    };
    init();
  }
  function signOut(msg) {
    if (!msg && S.token && S.me) { track('Signed out', `${S.me.name} clicked Sign out`); flushLog(); }
    S.token = null;
    LOGQ = []; clearTimeout(logTimer);
    store('ca_token', null);
    store('ca_token', null, true); // where older versions of the app kept it
    if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
    showLogin(msg);
  }
  function store(k, v, session) {
    try { const s = session ? sessionStorage : localStorage; v == null ? s.removeItem(k) : s.setItem(k, v); } catch (e) { /* storage blocked */ }
  }
  function read(k, session) { try { return (session ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } }

  // ------------------------------------------------------------ boot
  async function start(how) {
    $('#login').classList.add('hidden');
    loading(true);
    try {
      const d = await api('bootstrap');
      S.me = d.me; S.lists = d.lists; S.pocs = d.pocs; S.presales = d.presales;
      S.dailyPostedToday = !!d.dailyPostedToday; S.daily = D0();
      $('#me-avatar').textContent = initials(S.me.name);
      $('#me-avatar').title = `${S.me.name} · ${S.me.role || 'Member'}`;
      $('#app').classList.remove('hidden');
      const saved = read('ca_view');
      S.admin = String(S.me.role).toLowerCase() === 'admin';
      $('#nav-team').classList.toggle('hidden', !S.admin);
      paintDailyDot();
      S.view = viewFromHash() || (views().includes(saved) ? saved : S.view);
      history.replaceState(null, '', '#' + S.view);
      render();
      track(how || 'Signed in', `${S.me.role || 'Member'} · landed on ${PAGE_NAMES[S.view]}`);
    } catch (e) {
      showLogin(e.message);
    } finally { loading(false); }
  }

  function init() {
    // stylesheet failed to load (old copy from the browser cache): reload once with a fresh copy
    if (!getComputedStyle(document.documentElement).getPropertyValue('--line').trim() && !read('ca_css_retry', true)) {
      store('ca_css_retry', '1', true);
      location.reload();
      return;
    }
    store('ca_css_retry', null, true);
    // page restored from the Back/Forward cache: reload so it is never a stale copy
    window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
    window.addEventListener('popstate', () => {
      if (!S.me) return;
      closeDrawer('force');
      const v = viewFromHash() || 'dashboard';
      if (v !== S.view) go(v, null, true);
    });
    // send pending activity before the tab is hidden or closed
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushLog();
      // back to a tab left open overnight: reload so "today", overdue and due-soon are right
      else if (iso(new Date()) !== TODAY && !editing && !(S.daily && S.daily.dirty)) location.reload();
    });
    window.addEventListener('pagehide', flushLog);
    hydrateIcons();
    $$('#tabs button').forEach(b => b.addEventListener('click', () => go(b.dataset.view, null, false, 'main menu')));
    $('#brand-link').addEventListener('click', e => { e.preventDefault(); go('dashboard', null, false, 'logo'); });
    $('#signout').addEventListener('click', () => signOut());
    $('#drawer-close').addEventListener('click', () => closeDrawer());
    $('#form-cancel').addEventListener('click', () => closeDrawer());
    $('#drawer-scrim').addEventListener('click', () => closeDrawer());
    initThemeSwitch();
    $$('.drawer-tabs button').forEach(b => b.addEventListener('click', () => drawerTab(b.dataset.dtab)));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
    window.addEventListener('resize', debounce(() => { if (S.view === 'dashboard') drawCharts(); }, 150));
    paintTheme();
    if (!CONFIGURED) { showLogin('The app is not connected yet. Please contact the app administrator.'); return; }
    const t = read('ca_token');
    if (t && tokenValid(t)) { S.token = t; start('Reopened the app (still signed in)'); } else showLogin();
  }

  // theme switch: Light / System / Dark
  function currentTheme() { return document.documentElement.dataset.theme || 'system'; }
  function setTheme(t) {
    if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
    store('ca_theme', t === 'system' ? null : t);
    paintTheme();
    track('Changed theme', { light: 'Light', dark: 'Dark', system: 'System (match device)' }[t]);
    if (S.view === 'dashboard') drawCharts();
  }
  function paintTheme() {
    const t = currentTheme();
    $$('#theme-switch [data-theme-set]').forEach(b => {
      const on = b.dataset.themeSet === t;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on);
      b.tabIndex = on ? 0 : -1;
    });
  }
  function initThemeSwitch() {
    const box = $('#theme-switch');
    const order = ['light', 'system', 'dark'];
    $$('[data-theme-set]', box).forEach(b => b.addEventListener('click', () => setTheme(b.dataset.themeSet)));
    // radio-group keyboard pattern: arrows move the choice
    box.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const i = order.indexOf(currentTheme());
      const next = order[(i + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length];
      setTheme(next);
      $(`[data-theme-set="${next}"]`, box).focus();
    });
  }

  // views reachable by URL (#daily, #pocs, ...) so the browser Back/Forward buttons move between tabs
  const views = () => ['dashboard', 'pocs', 'presales', 'daily', 'missing'].concat(S.admin ? ['team'] : []);
  const viewFromHash = () => { const h = location.hash.slice(1); return views().includes(h) ? h : null; };

  function go(view, filters, fromHistory, via) {
    if (!fromHistory && location.hash !== '#' + view) history.pushState(null, '', '#' + view);
    const from = PAGE_NAMES[S.view];
    S.view = view;
    store('ca_view', view);
    if (filters) S.f[view] = filters;
    render();
    window.scrollTo(0, 0);
    const fd = filters ? describeFilters(filters) : '';
    const origin = via && via.startsWith(from) ? via : [from, via || (fromHistory ? 'browser Back/Forward' : '')].filter(Boolean).join(', ');
    track('Opened page', `${PAGE_NAMES[view]} (from ${origin})${fd ? ' · filters: ' + fd : ''}`);
  }

  function render() {
    $$('#tabs button').forEach(b => { const on = b.dataset.view === S.view; b.classList.toggle('active', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
    const nGaps = S.pocs.filter(r => problems(r, 'pocs').length).length + S.presales.filter(r => problems(r, 'presales').length).length;
    $('#n-missing').textContent = nGaps || '';
    hideTip();
    if (S.view === 'dashboard') renderDashboard();
    else if (S.view === 'missing') renderMissing();
    else if (S.view === 'team') renderTeam();
    else if (S.view === 'daily') renderDaily();
    else renderList(S.view);
    $('#view').classList.remove('fade-in'); void $('#view').offsetWidth; $('#view').classList.add('fade-in');
  }

  // ============================================================ OVERVIEW (health dashboard)
  const PERIODS = [['30', '30 days'], ['90', '90 days'], ['ytd', 'Year to date'], ['12m', '12 months'], ['all', 'All time']];
  const PREV_LABEL = { 30: 'vs prior 30 days', 90: 'vs prior 90 days', ytd: 'vs same period last year', '12m': 'vs prior 12 months' };

  function windowFor(p) {
    if (p === 'all') return { start: null, end: TODAY, prev: null };
    let start, prevStart, prevEnd;
    if (p === 'ytd') {
      const y = Number(TODAY.slice(0, 4));
      start = `${y}-01-01`; prevStart = `${y - 1}-01-01`; prevEnd = `${y - 1}${TODAY.slice(4)}`;
    } else {
      const n = p === '12m' ? 365 : Number(p);
      start = addDays(-n); prevEnd = addDays(-1, start); prevStart = addDays(-n, start);
    }
    return { start, end: TODAY, prev: { start: prevStart, end: prevEnd } };
  }
  const inWin = (d, w) => !!d && (!w || !w.start || (d >= w.start && d <= w.end));
  const refDate = (r, key) => key === 'pocs' ? (r['Actual Date'] || r['Expected Date'] || r['Kickoff Date']) : (r['Completed Date'] || r['Due Date'] || r['Start Date']);

  function scoped(key) {
    const { owner, region } = S.dash;
    return S[key].filter(r => (!owner || (owner === '_none' ? !r.Owner : r.Owner === owner)) && (!region || (region === '_none' ? !r.Region : r.Region === region)));
  }

  /** every number on the overview comes from here, so tiles, meters and tables always agree */
  function measure(pocs, pres, w) {
    const clients = pocs.filter(r => r.Account !== 'Internal');
    const inP = clients.filter(r => inWin(refDate(r, 'pocs'), w));
    const delivered = clients.filter(r => DELIVERED.includes(r.Status) && inWin(r['Actual Date'], w));
    const decided = inP.filter(r => DECIDED.includes(r.Outcome));
    const won = decided.filter(r => r.Outcome === 'Won').length;
    const finishedPD = inP.filter(r => FINISHED.includes(r.Status) && ['PoC', 'Demo'].includes(r.Type));
    const recorded = finishedPD.filter(r => RECORDED.includes(r.Outcome)).length;
    const activeP = clients.filter(r => ACTIVE.includes(r.Status));
    const activeR = pres.filter(r => ACTIVE.includes(r.Status));
    const overdueP = activeP.filter(r => isOverdue(r, 'pocs'));
    const overdueR = activeR.filter(r => isOverdue(r, 'presales'));
    const all = pocs.length + pres.length;
    const complete = pocs.filter(r => !gaps(r, 'pocs').length).length + pres.filter(r => !gaps(r, 'presales').length).length;
    const activeAll = activeP.length + activeR.length;

    const sub = {
      delivery: activeAll ? 100 * (1 - (overdueP.length + overdueR.length) / activeAll) : null,
      data: all ? 100 * complete / all : null,
      outcomes: finishedPD.length ? 100 * recorded / finishedPD.length : null,
      conversion: decided.length >= 3 ? 100 * won / decided.length : null,
    };
    const vals = Object.values(sub).filter(v => v != null);
    return {
      clients, inP, delivered, decided, won, lost: decided.length - won, finishedPD, recorded,
      activeP, activeR, overdueP, overdueR, all, complete, activeAll, sub,
      score: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null,
      winRate: decided.length ? 100 * won / decided.length : null,
    };
  }

  function last12Months() {
    const out = [];
    const d = new Date(TODAY + 'T00:00'); d.setDate(1);
    for (let i = 11; i >= 0; i--) {
      const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push({ key: iso(x).slice(0, 7), short: x.toLocaleString('en', { month: 'short' }), long: x.toLocaleString('en', { month: 'long', year: 'numeric' }) });
    }
    return out;
  }

  let CHARTS = {}; // data for charts that need the container width

  function renderDashboard() {
    const D = S.dash;
    const w = windowFor(D.period);
    const P = scoped('pocs'), R = scoped('presales');
    const m = measure(P, R, w);
    const prev = w.prev ? measure(P, R, w.prev) : null;
    const hb = band(m.score);
    const months = last12Months();
    const ownerOpts = (S.lists.Owner || []);
    const regionOpts = (S.lists.Region || []);
    const B = {};
    if (D.owner) B.Owner = D.owner === '_none' ? '_blank' : D.owner;
    if (D.region) B.Region = D.region === '_none' ? '_blank' : D.region;
    const withB = x => Object.assign({}, x, B);

    // monthly series
    const newPerMonth = months.map(mo => m.clients.filter(r => (refDate(r, 'pocs') || '').slice(0, 7) === mo.key).length);
    const delPerMonth = months.map(mo => m.clients.filter(r => DELIVERED.includes(r.Status) && (r['Actual Date'] || '').slice(0, 7) === mo.key).length);
    const TYPES = [['Demo', 'var(--s1)'], ['PoC', 'var(--s2)'], ['Discussion', 'var(--s3)'], ['Not set', 'var(--s-none)']];
    const byMonth = months.map(mo => {
      const v = {};
      TYPES.forEach(([t]) => { v[t] = 0; });
      m.clients.filter(r => DELIVERED.includes(r.Status) && (r['Actual Date'] || '').slice(0, 7) === mo.key)
        .forEach(r => { v[TYPES.some(t => t[0] === r.Type) ? r.Type : 'Not set'] += 1; });
      return Object.assign({ values: v }, mo);
    });
    const usedTypes = TYPES.filter(([t]) => byMonth.some(b => b.values[t]));
    CHARTS = { columns: { data: byMonth, series: usedTypes.length ? usedTypes : TYPES.slice(0, 3) } };

    const BUCKETS = [
      ['Active', 'var(--s1)', r => ['Not Started', 'Ongoing', 'Pending'].includes(r.Status), { _active: 1 }],
      ['Delivered', 'var(--s2)', r => DELIVERED.includes(r.Status), { _delivered: 1 }],
      ['On hold', 'var(--s3)', r => r.Status === 'On Hold', { Status: 'On Hold' }],
      ['Closed out', 'var(--s4)', r => ['Not Completed', 'Redirected', 'Redirected to Presales'].includes(r.Status), { Status: 'Not Completed' }],
      ['No status', 'var(--s-none)', r => !r.Status, { Status: '_blank' }],
    ];
    const mixRows = m.clients.filter(r => inWin(refDate(r, 'pocs'), w) || ACTIVE.includes(r.Status));
    // region / use case charts: same scope as the pipeline mix, so a short period still shows the live work
    const regionCounts = countBy(mixRows, 'Region');
    const ucList = S.lists['Use Case'] || [];
    const ucMap = {};
    let ucOld = 0, ucNone = 0;
    mixRows.forEach(r => {
      const tags = splitTags(r['Use Case']);
      if (!tags.length) { ucNone++; return; }
      if (tags.some(t => !ucList.includes(t))) { ucOld++; return; }
      tags.forEach(t => { ucMap[t] = (ucMap[t] || 0) + 1; });
    });
    const useCounts = Object.entries(ucMap).sort((a, b) => b[1] - a[1]).slice(0, 7)
      .concat(ucOld ? [[UC_OLD_BAR, ucOld]] : []).concat(ucNone ? [['(not set)', ucNone]] : []);
    const mix = BUCKETS.map(([name, color, fn, filt]) => ({ name, color, n: mixRows.filter(fn).length, filt })).filter(b => b.n);

    const team = ownerOpts.concat(['_none']).map(o => {
      const op = S.pocs.filter(r => o === '_none' ? !r.Owner : r.Owner === o);
      const or = S.presales.filter(r => o === '_none' ? !r.Owner : r.Owner === o);
      return { o, name: o === '_none' ? 'Unassigned' : o, m: measure(op, or, w), gapsN: op.filter(r => gaps(r, 'pocs').length).length + or.filter(r => gaps(r, 'presales').length).length };
    }).filter(t => t.m.all);

    const attn = [];
    P.forEach(r => {
      if (isOverdue(r, 'pocs')) attn.push({ key: 'pocs', r, sev: r.Priority === 'High' ? 'critical' : 'serious', why: `Overdue by ${overdueDays(r, 'pocs')} days`, rank: overdueDays(r, 'pocs') + (r.Priority === 'High' ? 1e4 : 0) });
      else if (ACTIVE.includes(r.Status) && !r.Owner && r.Account !== 'Internal') attn.push({ key: 'pocs', r, sev: 'serious', why: 'Live but nobody owns it', rank: 5000 });
      else if (DELIVERED.includes(r.Status) && !r['Actual Date'] && inWin(refDate(r, 'pocs') || TODAY, w)) attn.push({ key: 'pocs', r, sev: 'warning', why: 'Done, but no delivery date', rank: 10 });
    });
    const sevRank = { critical: 0, serious: 1, warning: 2 };
    attn.sort((a, b) => sevRank[a.sev] - sevRank[b.sev] || b.rank - a.rank);


    // presales
    const preOpen = R.filter(r => ACTIVE.includes(r.Status));
    const preRfp = preOpen.filter(r => r.Kind === 'RFP/Tender');
    const due14 = preOpen.filter(r => r['Due Date'] && r['Due Date'] >= TODAY && r['Due Date'] <= addDays(14));
    const upcoming = preOpen.filter(r => r['Due Date'] && r['Due Date'] >= TODAY).sort((a, b) => a['Due Date'].localeCompare(b['Due Date']));
    const overdueR = preOpen.filter(r => isOverdue(r, 'presales')).sort((a, b) => a['Due Date'].localeCompare(b['Due Date']));
    const noDue = preOpen.filter(r => !r['Due Date'] && r.Kind !== 'Internal');
    const preMix = BUCKETS.map(([name, color, fn, filt]) => ({ name, color, n: R.filter(fn).length, filt })).filter(b => b.n);
    const kindCounts = countBy(R, 'Kind');

    const meters = [
      ['delivery', 'Delivery on track', 'Live work that is not past its expected or due date', `${m.activeAll - m.overdueP.length - m.overdueR.length} of ${m.activeAll} live items on time`],
      ['data', 'Data completeness', 'Records with every required field filled', `${m.complete} of ${m.all} records complete`],
      ['outcomes', 'Outcome tracking', 'Finished PoCs and demos with a recorded result, in period', `${m.recorded} of ${m.finishedPD.length} with a result`],
      ['conversion', 'Win rate', 'Won out of decided (won + lost), in period. Needs 3 or more decided', m.decided.length ? `${m.won} won · ${m.lost} lost` : 'No decided outcomes yet'],
    ];

    // chart card with tabs: month / region / use case
    const ct = D.chart;
    const chartBody = ct === 'month'
      ? `<div class="legend">${CHARTS.columns.series.map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div><div class="chart fill-chart" id="ch-columns"></div>`
      : ct === 'region' ? hbars(regionCounts, 'Region', B) : hbars(useCounts, '_q', B);
    const chartTable = ct === 'month'
      ? dataTable(['Month'].concat(CHARTS.columns.series.map(s => s[0])).concat(['Total']), byMonth.map(b => [b.long].concat(CHARTS.columns.series.map(s => b.values[s[0]])).concat([CHARTS.columns.series.reduce((a, s) => a + b.values[s[0]], 0)])))
      : dataTable([ct === 'region' ? 'Region' : 'Use case', 'Engagements'], (ct === 'region' ? regionCounts : useCounts).map(([k, n]) => [k, n]));
    const chartTabs = `<div class="seg sm" role="tablist" aria-label="Chart">${[['month', 'By month'], ['region', 'By region'], ['use', 'By use case']].map(([k, l]) => `<button role="tab" aria-selected="${ct === k}" class="${ct === k ? 'on' : ''}" data-chart="${k}">${l}</button>`).join('')}</div>`;

    const engagementsView = `
      <div class="dash-top">
        <section class="card health" aria-label="Overall health">
          <div class="health-score">
            <div class="kicker">Overall health</div>
            ${ringSvg(m.score, hb.cls)}
            <span class="state ${hb.cls}" title="80+ healthy · 60–79 needs attention · 40–59 at risk · below 40 critical">${icon(hb.icon)}${hb.label}</span>
          </div>
          <div class="health-meters">${meters.map(([k, name, help, foot]) => meterRow(k, name, help, foot, m.sub[k])).join('')}</div>
        </section>
        <div class="tiles">
          ${tile('Engagements', m.inP.length, prev && prev.inP.length, true, newPerMonth, 'client engagements in period', { f: B })}
          ${tile('Delivered', m.delivered.length, prev && prev.delivered.length, true, delPerMonth, 'done or closed in period', { f: withB({ _delivered: 1 }) })}
          ${tile('Win rate', m.winRate == null ? '–' : Math.round(m.winRate) + '%', prev && prev.winRate != null && m.winRate != null ? { pts: m.winRate - prev.winRate } : null, true, null, `${m.won} won · ${m.lost} lost`, { f: withB({ _decided: 1 }) })}
          ${tile('Live now', m.activeP.length, null, true, null, `${m.activeP.filter(r => r.Priority === 'High').length} high priority`, { f: withB({ _active: 1 }) })}
          ${tile('Overdue now', m.overdueP.length, null, false, null, m.activeP.length ? `of ${m.activeP.length} live` : 'nothing live', { f: withB({ _overdue: 1 }), bad: m.overdueP.length > 0 })}
          ${tile('Need info', P.filter(r => gaps(r, 'pocs').length).length, null, false, null, 'records with gaps', { view: 'missing', f: { tab: 'pocs' }, bad: P.some(r => gaps(r, 'pocs').length) })}
        </div>
      </div>
      <div class="dash-bottom">
        ${card('Engagements', ct === 'month' ? 'Delivered per month, last 12 months, by type' : 'In period plus everything still live', 'chart', chartBody, chartTable, chartTabs)}
        ${card('Pipeline mix', 'In period plus everything still live', 'mix', segbar(mix, 'pocs', B), dataTable(['Group', 'Records', 'Share'], mix.map(x => [x.name, x.n, pct(x.n, sum(mix))])))}
        ${card('Needs attention', attn.length ? `${attn.length} item${attn.length > 1 ? 's' : ''}, most urgent first` : 'Nothing urgent', 'attn', attnList(attn), null)}
        ${card('Team health', 'Click a person to open their records', 'team', teamTable(team), null)}
      </div>`;

    const presalesView = `
      <div class="dash-top pre">
        <div class="tiles">
          ${tile('Open requests', preOpen.length, null, true, null, `${R.length} requests in scope`, { view: 'presales', f: withB({ _active: 1 }) })}
          ${tile('Open RFPs / tenders', preRfp.length, null, true, null, 'awaiting submission or decision', { view: 'presales', f: withB({ _active: 1, Kind: 'RFP/Tender' }) })}
          ${tile('Due in 14 days', due14.length, null, true, null, due14.length ? 'next on ' + due14.map(r => r['Due Date']).sort()[0] : 'nothing due soon', { view: 'presales', f: withB({ _active: 1 }) })}
          ${tile('Overdue', overdueR.length, null, false, null, 'due date passed, still open', { view: 'presales', f: withB({ _overdue: 1 }), bad: overdueR.length > 0 })}
          ${tile('No due date', noDue.length, null, false, null, 'open client work without a deadline', { view: 'presales', f: withB({ _active: 1 }), bad: noDue.length > 0 })}
          ${tile('Need info', R.filter(r => gaps(r, 'presales').length).length, null, false, null, 'records with gaps', { view: 'missing', f: { tab: 'presales' }, bad: R.some(r => gaps(r, 'presales').length) })}
        </div>
      </div>
      <div class="dash-bottom">
        ${card('Upcoming deadlines', 'Open requests by due date', 'upcoming', upcomingList(upcoming, 'No upcoming deadlines.'), null)}
        ${card('Overdue requests', overdueR.length ? 'Oldest first' : 'Nothing overdue', 'overdue', upcomingList(overdueR, 'Nothing overdue. Nice.'), null)}
        ${card('Presales pipeline', 'All requests in scope, by status', 'premix', segbar(preMix, 'presales', B), dataTable(['Group', 'Requests', 'Share'], preMix.map(x => [x.name, x.n, pct(x.n, sum(preMix))])))}
        ${card('By kind', 'Client requests, RFPs and internal work', 'kind', hbars(kindCounts, 'Kind', B, 'presales'), dataTable(['Kind', 'Requests'], kindCounts))}
      </div>`;

    $('#view').innerHTML = `
      <div class="page-head">
        <div class="ph-title">
          <h1>Division health</h1>
          <div class="seg" role="tablist" aria-label="Section">${[['eng', 'Engagements', 'flask'], ['pre', 'Presales', 'briefcase']].map(([k, l, ic]) => `<button role="tab" aria-selected="${D.tab === k}" class="${D.tab === k ? 'on' : ''}" data-dtab="${k}">${icon(ic)}${l}</button>`).join('')}</div>
        </div>
        <div class="filters" role="group" aria-label="Filters">
          <div class="seg" role="radiogroup" aria-label="Period">${PERIODS.map(([k, l]) => `<button role="radio" aria-checked="${D.period === k}" class="${D.period === k ? 'on' : ''}" data-period="${k}">${l}</button>`).join('')}</div>
          <select class="select ${D.owner ? 'on' : ''}" id="d-owner" aria-label="Owner"><option value="">Whole team</option>${ownerOpts.map(o => `<option value="${esc(o)}" ${D.owner === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}<option value="_none" ${D.owner === '_none' ? 'selected' : ''}>Unassigned</option></select>
          <select class="select ${D.region ? 'on' : ''}" id="d-region" aria-label="Region"><option value="">All regions</option>${regionOpts.map(o => `<option value="${esc(o)}" ${D.region === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}<option value="_none" ${D.region === '_none' ? 'selected' : ''}>No region</option></select>
          ${D.owner || D.region || D.period !== DEFAULT_PERIOD ? '<button class="link-btn" id="d-reset">Reset</button>' : ''}
          <button class="btn primary" id="new-poc">${icon('plus')}${D.tab === 'pre' ? 'New request' : 'New PoC / Demo'}</button>
        </div>
      </div>
      <div class="dash">${D.tab === 'pre' ? presalesView : engagementsView}</div>`;

    bindDashboard();
    drawCharts();
  }

  function bindDashboard() {
    const v = $('#view');
    const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
    const cardTitle = el => txt(el.closest('.card') && el.closest('.card').querySelector('h3'));
    $$('[data-period]', v).forEach(b => b.onclick = () => { S.dash.period = b.dataset.period; track('Changed overview period', txt(b)); renderDashboard(); });
    $$('[data-dtab]', v).forEach(b => b.onclick = () => { S.dash.tab = b.dataset.dtab; track('Switched overview section', txt(b)); renderDashboard(); });
    $$('[data-chart]', v).forEach(b => b.onclick = () => { S.dash.chart = b.dataset.chart; track('Switched chart', `${cardTitle(b)}: ${txt(b)}`); renderDashboard(); });
    $('#d-owner').onchange = e => { S.dash.owner = e.target.value; track('Filtered overview', 'Owner: ' + optText(e.target)); renderDashboard(); };
    $('#d-region').onchange = e => { S.dash.region = e.target.value; track('Filtered overview', 'Region: ' + optText(e.target)); renderDashboard(); };
    if ($('#d-reset')) $('#d-reset').onclick = () => { Object.assign(S.dash, { period: DEFAULT_PERIOD, owner: '', region: '' }); track('Reset overview filters', 'Back to 30 days, whole team, all regions'); renderDashboard(); };
    $('#new-poc').onclick = () => openDrawer(S.dash.tab === 'pre' ? 'presales' : 'pocs', null, 'Overview');
    $$('[data-go]', v).forEach(el => {
      // what was clicked, e.g. "Overview · Pipeline mix › Active" or "Overview · Overdue now"
      const what = () => {
        const name = el.dataset.tipTitle || txt(el.querySelector('.label, .mrow-name, .who, span')) || txt(el);
        return 'Overview' + (el.closest('.dcard') ? ' · ' + cardTitle(el) + ' › ' : ' · ') + name;
      };
      const fire = () => go(el.dataset.go, JSON.parse(el.dataset.f), false, what());
      el.addEventListener('click', fire);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fire(); } });
    });
    $$('[data-open]', v).forEach(el => {
      const fire = () => { const [k, id] = el.dataset.open.split('|'); openDrawer(k, S[k].find(r => r.ID === id), 'Overview · ' + cardTitle(el)); };
      el.addEventListener('click', fire);
      el.addEventListener('keydown', e => { if (e.key === 'Enter') fire(); });
    });
    $$('.toggle-table', v).forEach(b => b.onclick = () => {
      const c = b.closest('.card');
      const showTable = c.querySelector('.table-view').classList.contains('hidden');
      c.querySelector('.table-view').classList.toggle('hidden', !showTable);
      c.querySelector('.chart-view').classList.toggle('hidden', showTable);
      b.innerHTML = showTable ? icon('chart') + 'Chart' : icon('table') + 'Table';
      b.setAttribute('aria-pressed', showTable);
      track('Switched chart / table', `${cardTitle(b)}: showing ${showTable ? 'table' : 'chart'}`);
      if (!showTable) drawCharts();
    });
    $$('.segbar > div, .hbar', v).forEach(el => {
      el.addEventListener('mouseenter', e => showTip(e, el.dataset.tipTitle, JSON.parse(el.dataset.tipRows || '[]')));
      el.addEventListener('mousemove', moveTip);
      el.addEventListener('mouseleave', hideTip);
    });
  }

  // ---- building blocks
  function card(title, sub, id, body, table, extra) {
    return `<section class="card dcard" aria-labelledby="t-${id}">
      <div class="card-head"><div class="ch-text"><h3 id="t-${id}">${esc(title)}</h3><p class="sub">${esc(sub)}</p></div>
      <div class="ch-tools">${extra || ''}${table ? `<button class="toggle-table" aria-pressed="false" title="Show the numbers as a table">${icon('table')}Table</button>` : ''}</div></div>
      <div class="card-body"><div class="chart-view">${body}</div>${table ? `<div class="table-view hidden">${table}</div>` : ''}</div>
    </section>`;
  }

  function ringSvg(score, cls) {
    const r = 80, c = 2 * Math.PI * r;
    const v = score == null ? 0 : Math.max(0, Math.min(100, score));
    const color = cls === 'na' ? 'var(--ink-3)' : `var(--${cls})`;
    return `<div class="ring" role="img" aria-label="Health score ${score == null ? 'not available' : Math.round(score) + ' out of 100'}">
      <svg viewBox="0 0 188 188" aria-hidden="true">
        <circle cx="94" cy="94" r="${r}" fill="none" stroke-width="16" style="stroke:color-mix(in srgb, ${color} 16%, var(--surface))"/>
        <circle cx="94" cy="94" r="${r}" fill="none" stroke-width="16" stroke-linecap="round" style="stroke:${color}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - v / 100)).toFixed(1)}"/>
      </svg>
      <div class="val"><div class="score">${score == null ? '–' : Math.round(score)}</div><div class="of">/ 100</div></div>
    </div>`;
  }

  function meterRow(key, name, help, foot, score) {
    const b = band(score);
    const color = b.cls === 'na' ? 'var(--ink-3)' : `var(--${b.cls})`;
    const go = { delivery: ['pocs', { _overdue: 1 }], data: ['missing', {}], outcomes: ['pocs', { _noOutcome: 1 }], conversion: ['pocs', { _decided: 1 }] }[key];
    return `<div class="mrow" role="button" tabindex="0" data-go="${go[0]}" data-f='${esc(JSON.stringify(go[1]))}' title="${esc(help)}. Click to see the records.">
      <div class="mrow-top"><span class="mrow-name">${esc(name)}</span><span class="mrow-val">${score == null ? '–' : Math.round(score)}</span></div>
      <div class="meter-bar" style="background:color-mix(in srgb, ${color} 16%, var(--surface))"><span style="width:${score == null ? 0 : Math.max(2, score)}%;background:${color}"></span></div>
      <div class="mrow-foot"><span>${esc(foot)}</span><span class="state sm ${b.cls}">${icon(b.icon)}${b.label}</span></div>
    </div>`;
  }

  function tile(label, value, prevVal, upGood, spark, foot, opt) {
    let delta = '';
    const prevLabel = PREV_LABEL[S.dash.period];
    if (prevVal && typeof prevVal === 'object' && prevLabel) {
      const d = Math.round(prevVal.pts);
      delta = deltaHtml(d, upGood, `${d > 0 ? '+' : ''}${d} pts`, prevLabel);
    } else if (typeof prevVal === 'number' && prevVal > 0 && prevLabel && typeof value === 'number') {
      // no baseline (prev = 0) -> no delta: "+100%" from nothing says nothing
      const d = value - prevVal;
      delta = deltaHtml(d, upGood, `${d > 0 ? '+' : ''}${Math.round(100 * d / prevVal)}%`, `${prevLabel}: ${prevVal}`);
    }
    return `<div class="card tile" role="button" tabindex="0" data-go="${opt.view || 'pocs'}" data-f='${esc(JSON.stringify(opt.f || {}))}'>
      <div class="label">${esc(label)}</div>
      <div class="row"><div class="value" ${opt.bad ? 'style="color:var(--critical-ink)"' : ''}>${typeof value === 'number' ? value.toLocaleString() : value}</div>${spark ? sparkSvg(spark) : ''}</div>
      <div class="foot">${delta}${delta ? ' ' : ''}${esc(foot)}</div>
    </div>`;
  }
  function deltaHtml(d, upGood, txt, title) {
    const cls = d === 0 ? 'flat' : (d > 0) === upGood ? (d > 0 ? 'up-good' : 'down-good') : (d > 0 ? 'up-bad' : 'down-bad');
    return `<span class="delta ${cls}" title="${esc(title)}">${d === 0 ? '' : icon(d > 0 ? 'up' : 'down')}${esc(txt)}</span>`;
  }

  function sparkSvg(values) {
    const W = 84, H = 30, max = Math.max(1, ...values);
    const pts = values.map((v, i) => [2 + i * (W - 6) / (values.length - 1), H - 4 - (v / max) * (H - 8)]);
    const last = pts[pts.length - 1];
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      <polyline points="${pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" fill="none" style="stroke:var(--axis)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="4" style="fill:var(--s1);stroke:var(--surface)" stroke-width="2"/>
    </svg>`;
  }

  function segbar(parts, view, base) {
    const total = sum(parts);
    if (!total) return '<div class="empty">No records in this scope</div>';
    const blocks = parts.map(p => {
      const share = 100 * p.n / total;
      const label = share >= 9 ? Math.round(share) + '%' : '';
      const dark = p.color === 'var(--s-none)';
      return `<div class="${dark ? 'dark-text' : ''}" style="flex:${p.n} 1 0;background:${p.color}" data-go="${view}" data-f='${esc(JSON.stringify(Object.assign({}, base, p.filt)))}' role="button" tabindex="0"
        aria-label="${esc(p.name)}: ${p.n} (${Math.round(share)}%)" data-tip-title="${esc(p.name)}" data-tip-rows='${esc(JSON.stringify([{ c: p.color, l: 'Records', v: p.n }, { l: 'Share', v: Math.round(share) + '%' }]))}'>${label}</div>`;
    }).join('');
    const list = parts.map(p => `<button data-go="${view}" data-f='${esc(JSON.stringify(Object.assign({}, base, p.filt)))}'><i style="background:${p.color}"></i><span>${esc(p.name)}</span><span class="n">${p.n}</span><span class="p">${Math.round(100 * p.n / total)}%</span></button>`).join('');
    return `<div class="segbar" role="img" aria-label="${esc(parts.map(p => `${p.name} ${p.n}`).join(', '))}">${blocks}</div><div class="seglist">${list}</div>`;
  }

  function hbars(entries, field, base, view = 'pocs') {
    if (!entries.length) return '<div class="empty">No data in this scope</div>';
    const grey = k => k === '(not set)' || k === UC_OLD_BAR;
    const top = entries.filter(e => !grey(e[0])).slice(0, 7);
    const rows = top.concat(entries.filter(e => grey(e[0])));
    const max = Math.max(1, ...rows.map(e => e[1]));
    return `<div class="hbars">${rows.map(([k, n]) => {
      const f = Object.assign({}, base);
      if (k === UC_OLD_BAR) f._missing = 1; else if (field === '_q') f[k === '(not set)' ? 'Use Case' : '_q'] = k === '(not set)' ? '_blank' : k; else f[field] = k === '(not set)' ? '_blank' : k;
      return `<div class="hbar" role="button" tabindex="0" data-go="${view}" data-f='${esc(JSON.stringify(f))}' data-tip-title="${esc(k)}" data-tip-rows='${esc(JSON.stringify([{ c: k === '(not set)' ? 'var(--s-none)' : 'var(--s1)', l: 'Records', v: n }]))}'>
        <span class="name">${esc(k)}</span><span class="track"><span class="fill ${k === '(not set)' ? 'none' : ''}" style="width:${(100 * n / max).toFixed(1)}%"></span></span><span class="n">${n}</span></div>`;
    }).join('')}</div>`;
  }

  function teamTable(team) {
    if (!team.length) return '<div class="empty">No records in this scope</div>';
    return `<div style="overflow-x:auto"><table class="team">
      <thead><tr><th>Owner</th><th title="Live engagements and presales requests">Live</th><th>Overdue</th><th title="Records with missing information">Gaps</th><th>Health</th></tr></thead>
      <tbody>${team.map(t => {
        const b = band(t.m.score);
        const od = t.m.overdueP.length + t.m.overdueR.length;
        return `<tr tabindex="0" data-go="pocs" data-f='${esc(JSON.stringify({ Owner: t.o === '_none' ? '_blank' : t.o }))}'>
          <td><span class="who">${t.o === '_none' ? '<span class="avatar none">?</span>' : `<span class="avatar">${esc(initials(t.name))}</span>`}${esc(t.name)}</span></td>
          <td>${t.m.activeP.length + t.m.activeR.length}</td>
          <td class="${od ? 'warnv' : 'zero'}">${od}</td>
          <td class="${t.gapsN ? '' : 'zero'}">${t.gapsN}</td>
          <td><span class="state ${b.cls}" title="${b.label}">${icon(b.icon)}${t.m.score == null ? '–' : Math.round(t.m.score)}</span></td>
        </tr>`;
      }).join('')}</tbody></table></div>`;
  }

  function attnList(items) {
    if (!items.length) return `<div class="empty">${icon('good')}<div>All clear: nothing overdue or unowned.</div></div>`;
    return `<ul class="attn">${items.map(a => `<li tabindex="0" data-open="${a.key}|${esc(a.r.ID)}">
      <span class="sev-ico ${a.sev}" aria-label="${a.sev}">${icon(a.sev === 'warning' ? 'warning' : a.sev === 'critical' ? 'critical' : 'clock')}</span>
      <span style="min-width:0"><div class="t">${esc(a.r.Account || a.r.Title || a.r.ID)}${a.r.Activity ? ` <span class="muted" style="font-weight:400">· ${esc(a.r.Activity)}</span>` : ''}</div><div class="m">${esc(a.why)} · ${esc(a.r.ID)}</div></span>
      <span class="when">${a.r.Owner ? `<span class="who-cell"><span class="avatar">${esc(initials(a.r.Owner))}</span>${esc(a.r.Owner)}</span>` : '<span class="muted">Unassigned</span>'}</span>
    </li>`).join('')}</ul>`;
  }

  function upcomingList(items, emptyMsg) {
    if (!items.length) return `<div class="empty">${icon('good')}<div>${esc(emptyMsg || 'Nothing here.')}</div></div>`;
    return `<ul class="attn">${items.map(r => {
      const d = daysBetween(TODAY, r['Due Date']);
      const sev = d < 0 ? 'critical' : d <= 7 ? 'warning' : 'good';
      const when = d < 0 ? `${-d}d overdue` : d === 0 ? 'Today' : `in ${d}d`;
      return `<li tabindex="0" data-open="presales|${esc(r.ID)}">
        <span class="sev-ico ${sev}">${icon(d < 0 ? 'critical' : 'clock')}</span>
        <span style="min-width:0"><div class="t">${esc(r.Title)}</div><div class="m">${esc([r.Kind, r.Account !== 'Internal' && r.Account, r.Owner || 'Unassigned'].filter(Boolean).join(' · '))}</div></span>
        <span class="when"><b>${esc(when)}</b><div class="m">${esc(r['Due Date'])}</div></span>
      </li>`;
    }).join('')}</ul>`;
  }

  function dataTable(head, rows) {
    return `<div style="overflow-x:auto"><table class="data-table"><thead><tr>${head.map((h, i) => `<th class="${i ? 'n' : ''}">${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td class="${i ? 'n' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  // ---- stacked column chart (SVG sized to its container)
  function drawCharts() {
    const el = $('#ch-columns');
    if (!el || !CHARTS.columns || el.closest('.hidden')) return;
    const { data, series } = CHARTS.columns;
    const W = el.clientWidth, H = el.clientHeight;
    const m = { l: 30, r: 6, t: 20, b: 26 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const totals = data.map(d => series.reduce((a, [s]) => a + d.values[s], 0));
    const { top, step } = niceScale(Math.max(...totals));
    const y = v => m.t + ih - (v / top) * ih;
    const bandW = iw / data.length;
    const bw = Math.min(24, bandW * 0.56);
    const peak = totals.indexOf(Math.max(...totals));
    let svg = `<svg width="${W}" height="${H}" role="img" aria-label="Delivered per month, last 12 months. Total ${sum(totals.map(n => ({ n })))}.">`;
    for (let v = 0; v <= top; v += step) {
      svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" style="stroke:${v === 0 ? 'var(--axis)' : 'var(--grid)'}" stroke-width="1" shape-rendering="crispEdges"/>`;
      svg += `<text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    }
    data.forEach((d, i) => {
      svg += `<rect class="band" data-i="${i}" x="${m.l + i * bandW}" y="${m.t}" width="${bandW}" height="${ih}" rx="6"/>`;
    });
    data.forEach((d, i) => {
      const x = m.l + i * bandW + (bandW - bw) / 2;
      let cursor = y(0);
      const drawn = series.filter(([s]) => d.values[s] > 0);
      drawn.forEach(([s, color], j) => {
        const h = (d.values[s] / top) * ih;
        const gap = j > 0 ? 2 : 0;
        const segTop = cursor - h;
        const segH = Math.max(0, h - gap);
        const isTop = j === drawn.length - 1;
        svg += `<path d="${colPath(x, segTop, bw, segH, isTop ? 4 : 0)}" style="fill:${color}" pointer-events="none"/>`;
        cursor = segTop;
      });
      if (totals[i] && (i === peak || i === data.length - 1)) svg += `<text class="cap" x="${x + bw / 2}" y="${y(totals[i]) - 6}" text-anchor="middle" pointer-events="none">${totals[i]}</text>`;
      if (bandW >= 30 || i % 2 === (data.length - 1) % 2) svg += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" pointer-events="none">${esc(d.short)}</text>`;
    });
    svg += '</svg>';
    el.innerHTML = svg;
    $$('.band', el).forEach(b => {
      const d = data[Number(b.dataset.i)];
      const rows = series.map(([s, c]) => ({ c, l: s, v: d.values[s] })).reverse();
      rows.push({ l: 'Total', v: totals[Number(b.dataset.i)], total: true });
      b.addEventListener('mouseenter', e => showTip(e, d.long, rows));
      b.addEventListener('mousemove', moveTip);
      b.addEventListener('mouseleave', hideTip);
    });
  }
  function colPath(x, y, w, h, r) {
    if (h <= 0) return '';
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }
  function niceScale(max) {
    if (!max) return { top: 4, step: 1 };
    const raw = max / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map(k => k * mag).find(s => s >= raw);
    const s = Math.max(1, step);
    return { top: Math.ceil(max / s) * s, step: s };
  }

  // ---- tooltip (labels are data: built with textContent)
  function showTip(e, title, rows) {
    const t = $('#tip');
    t.textContent = '';
    if (title) { const h = document.createElement('div'); h.className = 'tt'; h.textContent = title; t.appendChild(h); }
    rows.forEach(r => {
      const row = document.createElement('div');
      row.className = 'tr' + (r.total ? ' total' : '');
      const key = document.createElement('i'); if (r.c) key.style.background = r.c;
      const l = document.createElement('span'); l.textContent = r.l;
      const v = document.createElement('b'); v.textContent = r.v;
      row.append(key, l, v);
      t.appendChild(row);
    });
    t.classList.add('show');
    moveTip(e);
  }
  function moveTip(e) {
    const t = $('#tip');
    const x = Math.min(e.clientX + 14, window.innerWidth - t.offsetWidth - 8);
    const y = e.clientY + 14 + t.offsetHeight > window.innerHeight ? e.clientY - t.offsetHeight - 10 : e.clientY + 14;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }
  function hideTip() { $('#tip').classList.remove('show'); }

  // ============================================================ LISTS
  function applyFilters(key) {
    const f = S.f[key];
    const q = (f._q || '').toLowerCase();
    const rows = S[key].filter(r => {
      for (const k of FILTERS[key]) {
        if (!f[k]) continue;
        if (f[k] === '_blank' ? r[k] : r[k] !== f[k]) return false;
      }
      if (f['Use Case'] === '_blank' && r['Use Case']) return false;
      if (f._mine && r.Owner !== S.me.name) return false;
      if (f._missing && !gaps(r, key).length) return false;
      if (f._active && !ACTIVE.includes(r.Status)) return false;
      if (f._delivered && !DELIVERED.includes(r.Status)) return false;
      if (f._decided && !DECIDED.includes(r.Outcome)) return false;
      if (f._overdue && !isOverdue(r, key)) return false;
      if (f._noOutcome && !(FINISHED.includes(r.Status) && ['PoC', 'Demo'].includes(r.Type) && !RECORDED.includes(r.Outcome))) return false;
      if (q && !Object.values(r).join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
    const [col, dir] = S.sort[key];
    rows.sort((a, b) => String(a[col] || '￿').localeCompare(String(b[col] || '￿'), undefined, { numeric: true }) * dir);
    return rows;
  }

  const QUICK = { _active: 'Live only', _delivered: 'Delivered', _decided: 'Won or lost', _overdue: 'Overdue', _noOutcome: 'Missing outcome' };

  const COLS = {
    pocs: [
      ['ID', 'ID', r => `<span class="id">${esc(r.ID)}</span>`],
      ['Account', 'Account', r => `<div class="acc">${esc(r.Account) || '<span class="unassigned">No account</span>'}${r.Activity ? `<small>${esc(r.Activity)}</small>` : ''}</div>`],
      ['Type', 'Type', r => esc(r.Type) || '<span class="unassigned">—</span>'],
      ['Use Case', 'Use case', r => esc(r['Use Case'])],
      ['Region', 'Region', r => esc(r.Region) || '<span class="unassigned">—</span>'],
      ['Owner', 'Owner', r => ownerCell(r.Owner)],
      ['Status', 'Status', r => r.Status ? `<span class="pill ${statusClass(r.Status)}">${esc(r.Status)}</span>` : '<span class="unassigned">—</span>'],
      ['Priority', 'Priority', r => `<span class="prio ${esc(r.Priority)}">${esc(r.Priority) || '—'}</span>`],
      ['Actual Date', 'Delivered', r => `<span class="date">${esc(r['Actual Date'])}</span>`],
      ['Outcome', 'Outcome', r => r.Outcome ? `<span class="pill ${r.Outcome === 'Won' ? 'good' : r.Outcome === 'Lost' ? 'critical' : 'neutral'}">${esc(r.Outcome)}</span>` : ''],
      ['Notes', 'Notes', r => `<div class="notes" title="${esc(r.Notes)}">${esc(r.Notes)}</div>`],
    ],
    presales: [
      ['ID', 'ID', r => `<span class="id">${esc(r.ID)}</span>`],
      ['Title', 'Request', r => `<div class="acc" style="max-width:360px;white-space:normal">${esc(r.Title)}<small>${esc(r.Account || '')}</small></div>`],
      ['Kind', 'Kind', r => esc(r.Kind)],
      ['Owner', 'Owner', r => ownerCell(r.Owner)],
      ['Status', 'Status', r => r.Status ? `<span class="pill ${statusClass(r.Status)}">${esc(r.Status)}</span>` : '<span class="unassigned">—</span>'],
      ['Priority', 'Priority', r => `<span class="prio ${esc(r.Priority)}">${esc(r.Priority) || '—'}</span>`],
      ['Due Date', 'Due', r => `<span class="date" ${isOverdue(r, 'presales') ? 'style="color:var(--critical-ink);font-weight:600"' : ''}>${esc(r['Due Date'])}</span>`],
      ['Outcome', 'Outcome', r => esc(r.Outcome)],
      ['Notes', 'Notes', r => `<div class="notes" title="${esc(r.Notes)}">${esc(r.Notes)}</div>`],
    ],
  };

  function ownerCell(o) {
    return o ? `<span class="who-cell"><span class="avatar">${esc(initials(o))}</span>${esc(o)}</span>` : '<span class="unassigned">Unassigned</span>';
  }

  function renderList(key) {
    const f = S.f[key];
    const rows = applyFilters(key);
    const [sc, sd] = S.sort[key];
    const active = Object.keys(f).filter(k => f[k]);
    const v = $('#view');
    v.innerHTML = `
      <div class="page-head">
        <div><h1>${NAMES[key]}</h1><p class="sub">${key === 'pocs' ? 'Every demo, PoC and discussion with a client.' : 'Presales requests, RFPs, tenders and internal presales work.'}</p></div>
        <div class="actions">
          <button class="btn" id="export">${icon('download')}Export</button>
          <button class="btn primary" id="new">${icon('plus')}New ${key === 'pocs' ? 'PoC / Demo' : 'request'}</button>
        </div>
      </div>
      <div class="filters">
        <div class="search-wrap">${icon('search')}<input type="search" class="search" id="q" placeholder="Search account, notes, anything…" value="${esc(f._q || '')}" aria-label="Search"></div>
        ${FILTERS[key].map(k => {
          const opts = S.lists[LIST_FOR[k] || k] || [];
          return `<select class="select ${f[k] ? 'on' : ''}" data-f="${k}" aria-label="${k}"><option value="">${k === 'Kind' ? 'Any kind' : 'Any ' + k.toLowerCase()}</option>${opts.map(o => `<option ${f[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}<option value="_blank" ${f[k] === '_blank' ? 'selected' : ''}>${k}: not set</option></select>`;
        }).join('')}
        <label class="check"><input type="checkbox" id="mine" ${f._mine ? 'checked' : ''}> Only mine</label>
        <label class="check"><input type="checkbox" id="miss" ${f._missing ? 'checked' : ''}> Has gaps</label>
        ${Object.keys(QUICK).filter(k => f[k]).map(k => `<span class="pill active" style="padding-right:4px">${QUICK[k]}<button class="icon-btn" style="width:20px;height:20px" data-unquick="${k}" aria-label="Remove ${QUICK[k]} filter">${icon('x')}</button></span>`).join('')}
        ${active.length ? '<button class="link-btn" id="clear">Clear all</button>' : ''}
      </div>
      <section class="card table-card">
        <div class="table-scroll">
          <table class="list">
            <thead><tr><th aria-label="Data gaps" style="width:1%"></th>${COLS[key].map(([k, label]) => `<th data-sort="${esc(k)}" aria-sort="${k === sc ? (sd > 0 ? 'ascending' : 'descending') : 'none'}">${esc(label)}${k === sc ? `<span class="arrow">${sd > 0 ? '↑' : '↓'}</span>` : ''}</th>`).join('')}<th class="th-actions"><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>${rows.map(r => {
              const g = problems(r, key);
              return `<tr tabindex="0" data-id="${esc(r.ID)}"><td class="td-gap">${g.length ? `<span class="gap-flag" title="${esc(g.join('\n'))}">${icon('warning')}${g.length}</span>` : ''}</td>${COLS[key].map(c => `<td data-col="${esc(c[0])}" data-label="${esc(c[1])}">${c[2](r)}</td>`).join('')}<td class="td-actions"><button class="btn sm edit-btn" data-edit="${esc(r.ID)}" aria-label="Edit ${esc(r.ID)}">${icon('pencil')}Edit</button></td></tr>`;
            }).join('')}</tbody>
          </table>
          ${rows.length ? '' : `<div class="empty">${icon('search')}<div>No records match these filters.</div></div>`}
        </div>
        <div class="table-foot"><span>Showing ${rows.length} of ${S[key].length}</span><span>Click Edit (or any row) to update it · ${icon('warning').replace('class="ico"', 'class="ico" style="width:12px;height:12px;vertical-align:-2px;color:var(--warning-ink)"')} = has gaps or is overdue</span></div>
      </section>`;

    const q = $('#q');
    const page = NAMES[key];
    q.addEventListener('input', debounce(() => { f._q = q.value; logSearch(page, q.value); renderList(key); const n = $('#q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250));
    $$('select[data-f]', v).forEach(s => s.onchange = () => {
      f[s.dataset.f] = s.value;
      track('Filtered list', `${page} · ${s.dataset.f}: ${s.value === '_blank' ? 'not set' : s.value || 'any'}`);
      renderList(key);
    });
    $('#mine').onchange = e => { f._mine = e.target.checked; track('Filtered list', `${page} · Only mine: ${e.target.checked ? 'on' : 'off'}`); renderList(key); };
    $('#miss').onchange = e => { f._missing = e.target.checked; track('Filtered list', `${page} · Has gaps: ${e.target.checked ? 'on' : 'off'}`); renderList(key); };
    $$('[data-unquick]', v).forEach(b => b.onclick = () => { track('Removed filter', `${page} · ${QUICK[b.dataset.unquick]}`); delete f[b.dataset.unquick]; renderList(key); });
    if ($('#clear')) $('#clear').onclick = () => { track('Cleared filters', `${page} · removed: ${describeFilters(S.f[key])}`); S.f[key] = {}; renderList(key); };
    $('#new').onclick = () => openDrawer(key, null, page);
    $('#export').onclick = () => exportCsv(key, rows);
    $$('th[data-sort]', v).forEach(th => th.onclick = () => {
      const c = th.dataset.sort;
      S.sort[key] = [c, S.sort[key][0] === c ? -S.sort[key][1] : 1];
      track('Sorted list', `${page} by ${c}, ${S.sort[key][1] > 0 ? 'ascending' : 'descending'}`);
      renderList(key);
    });
    $$('tbody tr', v).forEach(tr => {
      const open = () => openDrawer(key, S[key].find(r => r.ID === tr.dataset.id), page + ' list');
      tr.onclick = open;
      tr.onkeydown = e => { if (e.key === 'Enter') open(); };
    });
  }

  // ============================================================ MISSING INFO
  function renderMissing() {
    const f = S.f.missing;
    let all = [];
    ['pocs', 'presales'].forEach(key => S[key].forEach(r => {
      const p = problems(r, key);
      if (!p.length) return;
      const sev = p.map(sevOf).sort((a, b) => SEV_ORDER[a] - SEV_ORDER[b])[0];
      all.push({ key, r, p, sev });
    }));
    const byOwner = o => all.filter(x => o === '_none' ? !x.r.Owner : x.r.Owner === o);
    const cards = [['', 'Everyone', all]].concat((S.lists.Owner || []).map(o => [o, o, byOwner(o)])).concat([['_none', 'Unassigned', byOwner('_none')]]);

    let rows = all;
    if (f.Owner) rows = byOwner(f.Owner === '_blank' ? '_none' : f.Owner);
    if (f._mine) rows = rows.filter(x => x.r.Owner === S.me.name);
    if (f.sev) rows = rows.filter(x => x.sev === f.sev);
    if (f.tab) rows = rows.filter(x => x.key === f.tab);
    rows.sort((a, b) => SEV_ORDER[a.sev] - SEV_ORDER[b.sev] || (a.r.Owner || '~').localeCompare(b.r.Owner || '~') || a.r.ID.localeCompare(b.r.ID));
    const ownerKey = f.Owner === '_blank' ? '_none' : (f.Owner || '');

    const v = $('#view');
    v.innerHTML = `
      <div class="page-head">
        <div><h1>Missing info</h1><p class="sub">Records that cannot be fully reported yet. Pick a person, then open each record and complete it.</p></div>
      </div>
      <div class="owner-cards">${cards.map(([k, name, list]) => {
        const high = list.filter(x => x.sev === 'High').length;
        return `<button class="owner-card ${ownerKey === k ? 'on' : ''}" data-owner="${esc(k)}">
          <div class="top">${k === '' ? `<span class="avatar">${icon('clipboard').replace('class="ico"', 'class="ico" style="width:14px;height:14px"')}</span>` : k === '_none' ? '<span class="avatar none">?</span>' : `<span class="avatar">${esc(initials(name))}</span>`}${esc(name)}</div>
          <div class="big">${list.length}</div>
          <div class="small">${list.length ? `${high} high importance` : 'All complete'}</div>
        </button>`;
      }).join('')}</div>
      <div class="filters">
        <div class="seg" role="radiogroup" aria-label="Importance">${[['', 'All'], ['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low']].map(([k, l]) => `<button role="radio" aria-checked="${(f.sev || '') === k}" class="${(f.sev || '') === k ? 'on' : ''}" data-sev="${k}">${l}</button>`).join('')}</div>
        <div class="seg" role="radiogroup" aria-label="Tab">${[['', 'Both'], ['pocs', 'PoCs & Demos'], ['presales', 'Presales']].map(([k, l]) => `<button role="radio" aria-checked="${(f.tab || '') === k}" class="${(f.tab || '') === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
        <label class="check"><input type="checkbox" id="m-mine" ${f._mine ? 'checked' : ''}> Only mine</label>
      </div>
      <section class="card table-card">
        <div class="table-scroll"><table class="list">
          <thead><tr><th>Importance</th><th>ID</th><th>Record</th><th>Owner</th><th>Status</th><th>What to fill or fix</th><th class="th-actions"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${rows.map(x => `<tr tabindex="0" data-k="${x.key}" data-id="${esc(x.r.ID)}">
            <td data-col="Importance" data-label="Importance"><span class="sev ${x.sev}">${icon(SEV_ICON[x.sev])}${x.sev}</span></td>
            <td data-col="ID" data-label="ID"><span class="id">${esc(x.r.ID)}</span></td>
            <td data-col="Account" data-label="Record"><div class="acc">${esc(x.r.Account || x.r.Title || '—')}<small>${NAMES[x.key]}${x.r.Activity ? ' · ' + esc(x.r.Activity) : ''}</small></div></td>
            <td data-col="Owner" data-label="Owner">${ownerCell(x.r.Owner)}</td>
            <td data-col="Status" data-label="Status">${x.r.Status ? `<span class="pill ${statusClass(x.r.Status)}">${esc(x.r.Status)}</span>` : '<span class="unassigned">—</span>'}</td>
            <td class="issues" data-col="Issues" data-label="What to fill or fix">${x.p.map(p => `<span class="issue-chip">${esc(p)}</span>`).join('')}</td>
            <td class="td-actions"><button class="btn sm edit-btn" aria-label="Fix ${esc(x.r.ID)}">${icon('pencil')}Fix</button></td>
          </tr>`).join('')}</tbody>
        </table>${rows.length ? '' : `<div class="empty">${icon('good')}<div>Nothing missing here. Nice work.</div></div>`}</div>
        <div class="table-foot"><span>${rows.length} record${rows.length === 1 ? '' : 's'} need attention</span><span>Click a row to complete it</span></div>
      </section>`;

    $$('[data-owner]', v).forEach(b => b.onclick = () => { f.Owner = b.dataset.owner === '_none' ? '_blank' : b.dataset.owner; track('Filtered missing info', 'Person: ' + $('.top', b).textContent.trim()); renderMissing(); });
    $$('[data-sev]', v).forEach(b => b.onclick = () => { f.sev = b.dataset.sev; track('Filtered missing info', 'Importance: ' + b.textContent.trim()); renderMissing(); });
    $$('[data-tab]', v).forEach(b => b.onclick = () => { f.tab = b.dataset.tab; track('Filtered missing info', 'Section: ' + b.textContent.trim()); renderMissing(); });
    $('#m-mine').onchange = e => { f._mine = e.target.checked; track('Filtered missing info', `Only mine: ${e.target.checked ? 'on' : 'off'}`); renderMissing(); };
    $$('tbody tr', v).forEach(tr => {
      const open = () => openDrawer(tr.dataset.k, S[tr.dataset.k].find(r => r.ID === tr.dataset.id), 'Missing info');
      tr.onclick = open;
      tr.onkeydown = e => { if (e.key === 'Enter') open(); };
    });
  }

  // ============================================================ DAILY UPDATES
  // Everyone writes their own update; who can read others is decided by the server (DAILY_VISIBILITY).
  const D0 = () => ({ entries: null, today: TODAY, seesOthers: false, missingToday: [], days: '30', person: '', q: '',
                      form: { date: TODAY, plan: '', done: '', blockers: '' }, dirty: false,
                      mode: read('ca_daily_mode') === 'team' ? 'team' : 'post', blockersOnly: false, open: {}, sort: ['Date', -1] });

  const DAILY_FIELDS = [
    ['plan', 'Plan', 'Plan for today', 'What will you work on today?'],
    ['done', 'Done', 'Done', 'What did you finish or move forward?'],
    ['blockers', 'Blockers', 'Blockers / notes', 'Anything blocking you, or worth flagging? (optional)'],
  ];

  let dailyReq = 0;
  async function loadDaily() {
    const mine = ++dailyReq; // only the latest request counts when the period is switched quickly
    const d = await api('dailyList', { days: S.daily.days });
    if (mine !== dailyReq) throw Object.assign(new Error('superseded'), { superseded: true });
    Object.assign(S.daily, { entries: d.entries, today: d.today || TODAY, seesOthers: !!d.seesOthers, missingToday: d.missingToday || [] });
  }

  const myEntry = date => (S.daily.entries || []).find(e => e.Email === S.me.email && e.Date === date);

  function fillForm(date) {
    const e = myEntry(date);
    S.daily.form = { date, plan: e ? e.Plan : '', done: e ? e.Done : '', blockers: e ? e.Blockers : '' };
    S.daily.dirty = false;
  }

  function dayLabel(d) {
    const diff = daysBetween(d, S.daily.today);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff === -1) return 'Tomorrow';
    return new Date(d + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: diff > 300 ? 'numeric' : undefined });
  }

  async function renderDaily() {
    const v = $('#view');
    const st = S.daily;
    if (!st.entries) {
      v.innerHTML = dailySkeleton(st.mode);
      try { await loadDaily(); fillForm(st.form.date); } catch (e) { if (!e.superseded && S.view === 'daily') v.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
      if (S.view !== 'daily') return;
    }
    if (st.mode === 'team' && st.seesOthers) return renderDailyTeam();
    const f = st.form;
    const existing = myEntry(f.date);
    const q = st.q.toLowerCase();
    const people = [...new Set(st.entries.map(e => e.Person))].sort();
    const shown = st.entries.filter(e => (!st.person || e.Person === st.person) &&
      (!q || [e.Plan, e.Done, e.Blockers, e.Person].join(' ').toLowerCase().includes(q)));
    const groups = [];
    shown.forEach(e => { const g = groups[groups.length - 1]; if (g && g.date === e.Date) g.items.push(e); else groups.push({ date: e.Date, items: [e] }); });
    const postedToday = !!myEntry(st.today);

    v.innerHTML = `
      <div class="page-head">
        <div class="ph-title"><div><h1>Daily updates</h1><p class="sub">${st.seesOthers ? 'Post your update, and see the team’s.' : 'Post your update. Only you and the admins can see it.'}</p></div>${dailyModeSwitch()}</div>
      </div>
      <div class="daily">
        <section class="card daily-form" aria-labelledby="df-title">
          <div class="card-head"><div class="ch-text"><h3 id="df-title">${existing ? 'Edit your update' : 'Your update'}</h3>
            <p class="sub">${existing ? `Last saved ${esc(existing.Updated || '')}` : f.date === st.today ? (postedToday ? '' : 'You haven’t posted today yet') : 'Nothing posted for this day'}</p></div>
            <input type="date" id="df-date" class="select date-input" value="${esc(f.date)}" max="${addDays(1, st.today)}" aria-label="Date of the update">
          </div>
          <form id="daily-form" class="card-body" novalidate>
            ${DAILY_FIELDS.map(([k, , label, ph]) => `<div class="field"><label for="df-${k}">${label}</label>
              <textarea id="df-${k}" name="${k}" rows="${k === 'blockers' ? 2 : 4}" placeholder="${esc(ph)}">${esc(f[k])}</textarea></div>`).join('')}
            <p class="form-error" id="df-error" role="alert"></p>
            <div class="daily-actions">
              ${existing ? `<button type="button" class="btn" id="df-delete">Delete</button>` : ''}
              <span class="spacer"></span>
              <button type="submit" class="btn primary" id="df-save">${icon('check')}${existing ? 'Save changes' : 'Post update'}</button>
            </div>
          </form>
        </section>

        <section class="card daily-feed" aria-labelledby="dl-title">
          <div class="card-head"><div class="ch-text"><h3 id="dl-title">${st.seesOthers ? 'Team updates' : 'My updates'}</h3>
            <p class="sub">${shown.length} update${shown.length === 1 ? '' : 's'}</p></div>
            <div class="ch-tools">
              <div class="seg sm" role="radiogroup" aria-label="Period">${[['7', '7 days'], ['30', '30 days'], ['90', '90 days']].map(([k, l]) => `<button role="radio" aria-checked="${st.days === k}" class="${st.days === k ? 'on' : ''}" data-ddays="${k}">${l}</button>`).join('')}</div>
              ${st.seesOthers ? `<select class="select ${st.person ? 'on' : ''}" id="dl-person" aria-label="Person"><option value="">Everyone</option>${people.map(p => `<option ${st.person === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>` : ''}
            </div>
          </div>
          <div class="card-body">
            <div class="search-wrap daily-search">${icon('search')}<input type="search" class="search" id="dl-q" placeholder="Search updates…" value="${esc(st.q)}" aria-label="Search updates"></div>
            ${st.seesOthers ? (st.missingToday.length
              ? `<div class="callout warn missing-today">${icon('clock')}<div><b>Not posted today:</b> ${st.missingToday.map(n => `<span class="who-cell"><span class="avatar">${esc(initials(n))}</span>${esc(n)}</span>`).join(' ')}</div></div>`
              : `<div class="callout ok-today">${icon('good')}<div>Everyone has posted today.</div></div>`) : ''}
            ${groups.length ? groups.map(g => `
              <div class="day-group">
                <div class="day-head">${esc(dayLabel(g.date))}<span>${esc(g.date)}</span></div>
                ${g.items.map(e => {
                  const mine = e.Email === S.me.email;
                  return `<article class="update ${mine ? 'mine' : ''}">
                    <header><span class="who-cell"><span class="avatar">${esc(initials(e.Person))}</span><b>${esc(e.Person)}</b>${mine ? ' <span class="muted">(you)</span>' : ''}</span>
                      <span class="when">${esc((e.Updated || '').slice(11))}</span>
                      ${mine ? `<button class="btn sm edit-btn" data-dedit="${esc(e.Date)}" aria-label="Edit your update for ${esc(e.Date)}">${icon('pencil')}Edit</button>` : ''}</header>
                    ${DAILY_FIELDS.map(([k, key, label]) => e[key] ? `<div class="u-block u-${k}"><div class="u-label">${label}</div><div class="u-text">${esc(e[key])}</div></div>` : '').join('')}
                  </article>`;
                }).join('')}
              </div>`).join('')
              : `<div class="empty">${icon('clipboard')}<div>${st.q || st.person ? 'No updates match.' : 'No updates in this period yet.'}</div></div>`}
          </div>
        </section>
      </div>`;

    bindDailyMode();
    // form
    const form = $('#daily-form');
    form.oninput = e => { if (e.target.name) { f[e.target.name] = e.target.value; st.dirty = true; } };
    $('#df-date').onchange = e => {
      if (st.dirty && !confirmDiscard()) { e.target.value = f.date; return; }
      fillForm(e.target.value || st.today);
      track('Picked date for own update', `${f.date} → ${S.daily.form.date}${myEntry(S.daily.form.date) ? ' (has an update, opened it to edit)' : ' (nothing posted yet)'}`);
      renderDaily();
    };
    form.onsubmit = async e => {
      e.preventDefault();
      const err = $('#df-error');
      if (![f.plan, f.done, f.blockers].some(x => String(x).trim())) { err.textContent = 'Write at least one of: Plan for today, Done, or Blockers / notes.'; track('Save blocked', `Daily update for ${f.date}: all fields empty`); return; }
      const btn = $('#df-save'); btn.disabled = true; err.textContent = '';
      try {
        const { entry } = await api('dailySave', { entry: f });
        const i = st.entries.findIndex(x => x.ID === entry.ID);
        if (i >= 0) st.entries[i] = entry; else st.entries.unshift(entry);
        st.entries.sort((a, b) => a.Date === b.Date ? String(b.Updated).localeCompare(String(a.Updated)) : (a.Date < b.Date ? 1 : -1));
        if (entry.Date === st.today) { S.dailyPostedToday = true; st.missingToday = st.missingToday.filter(n => n !== S.me.name); paintDailyDot(); }
        st.dirty = false;
        toast(existing ? 'Update saved' : 'Update posted');
        renderDaily();
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
    };
    const del = $('#df-delete');
    if (del) del.onclick = async () => {
      if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Confirm delete'; del.classList.add('danger'); setTimeout(() => { if (document.contains(del)) { delete del.dataset.armed; del.textContent = 'Delete'; del.classList.remove('danger'); } }, 4000); return; }
      del.disabled = true;
      try {
        await api('dailyDelete', { id: existing.ID });
        st.entries = st.entries.filter(x => x.ID !== existing.ID);
        if (existing.Date === st.today) { S.dailyPostedToday = false; paintDailyDot(); }
        fillForm(f.date); toast('Update deleted'); renderDaily();
      } catch (ex) { $('#df-error').textContent = ex.message; del.disabled = false; }
    };

    // feed
    $$('[data-ddays]', v).forEach(b => b.onclick = async () => { st.days = b.dataset.ddays; track('Changed daily period', b.textContent.trim()); st.entries = null; renderDaily(); });
    if ($('#dl-person')) $('#dl-person').onchange = e => { st.person = e.target.value; track('Filtered daily updates', 'Person: ' + (e.target.value || 'Everyone')); renderDaily(); };
    const qi = $('#dl-q');
    qi.oninput = debounce(() => { st.q = qi.value; logSearch('Daily updates', qi.value); renderDaily(); const n = $('#dl-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250);
    $$('[data-dedit]', v).forEach(b => b.onclick = () => {
      if (st.dirty && !confirmDiscard()) return;
      track('Opened own update to edit', `Update for ${b.dataset.dedit}`, (myEntry(b.dataset.dedit) || {}).ID);
      fillForm(b.dataset.dedit); renderDaily();
      const t = $('#df-plan'); if (t) { t.focus(); t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    });
  }

  // ---- Team view: read-only, compact list of everyone's updates (people who can see others only)
  // placeholder shaped like the page while the updates load
  function dailySkeleton(mode) {
    const sk = (w, h = 12, cls = '') => `<span class="sk ${cls}" style="width:${w};height:${h}px"></span>`;
    const head = `<div class="page-head"><div><h1>Daily updates</h1><p class="sub">Loading updates…</p></div></div>`;
    if (mode === 'team') {
      const rows = Array.from({ length: 8 }, (_, i) => `<div class="sk-row">${sk('84px')}${sk('110px')}${sk(['70%', '55%', '80%', '62%'][i % 4])}${sk(['48%', '65%', '40%', '58%'][i % 4])}${sk('40px')}</div>`).join('');
      return `${head}<section class="card sk-wrap" aria-busy="true" aria-label="Loading">
        <div class="sk-toolbar">${sk('220px', 34, 'sk-box')}${sk('120px', 34, 'sk-box')}${sk('140px', 34, 'sk-box')}</div>${rows}</section>`;
    }
    const field = h => `<div class="sk-field">${sk('90px', 10)}${sk('100%', h, 'sk-box')}</div>`;
    const item = i => `<div class="sk-item"><span class="sk sk-avatar"></span><div class="sk-lines">${sk('120px')}${sk(['90%', '75%', '85%'][i % 3])}${sk(['60%', '70%', '45%'][i % 3])}</div></div>`;
    return `${head}<div class="daily" aria-busy="true" aria-label="Loading">
      <section class="card sk-wrap"><div class="sk-head">${sk('140px', 16)}${sk('130px', 34, 'sk-box')}</div>
        ${field(92)}${field(92)}${field(64)}<div class="sk-actions">${sk('110px', 36, 'sk-box')}</div></section>
      <section class="card sk-wrap">${sk('100%', 36, 'sk-box')}
        ${[0, 1, 2].map(i => `<div class="sk-group">${sk('90px', 10)}${item(i)}${i < 2 ? item(i + 1) : ''}</div>`).join('')}</section>
    </div>`;
  }

  function dailyModeSwitch() {
    if (!S.daily.seesOthers) return '';
    const m = S.daily.mode;
    return `<div class="seg" role="tablist" aria-label="Daily updates view">
      <button role="tab" aria-selected="${m === 'post'}" class="${m === 'post' ? 'on' : ''}" data-dmode="post">${icon('pencil')}Post &amp; feed</button>
      <button role="tab" aria-selected="${m === 'team'}" class="${m === 'team' ? 'on' : ''}" data-dmode="team">${icon('table')}Team view</button>
    </div>`;
  }

  function bindDailyMode() {
    $$('[data-dmode]').forEach(b => b.onclick = () => {
      if (S.daily.mode === b.dataset.dmode) return;
      if (S.daily.mode === 'post' && S.daily.dirty && !confirmDiscard()) return;
      S.daily.mode = b.dataset.dmode;
      store('ca_daily_mode', S.daily.mode);
      track('Switched daily view', b.textContent.trim());
      renderDaily();
    });
  }

  function renderDailyTeam() {
    const st = S.daily;
    const v = $('#view');
    const q = st.q.toLowerCase();
    const people = [...new Set(st.entries.map(e => e.Person))].sort();
    let rows = st.entries.filter(e => (!st.person || e.Person === st.person) &&
      (!st.blockersOnly || String(e.Blockers || '').trim()) &&
      (!q || [e.Plan, e.Done, e.Blockers, e.Person].join(' ').toLowerCase().includes(q)));
    const [sc, sd] = st.sort;
    rows = rows.slice().sort((a, b) => {
      const k = sc === 'Person' ? String(a.Person).localeCompare(String(b.Person)) : (a.Date < b.Date ? -1 : a.Date > b.Date ? 1 : 0);
      return (k || String(a.Updated).localeCompare(String(b.Updated))) * sd;
    });
    const postedToday = new Set(st.entries.filter(e => e.Date === st.today).map(e => e.Email)).size;
    const teamSize = postedToday + st.missingToday.length;
    const blockers = st.entries.filter(e => String(e.Blockers || '').trim()).length;
    const cols = [['Date', 'Date'], ['Person', 'Person'], ['Plan', 'Plan for today'], ['Done', 'Done'], ['Blockers', 'Blockers / notes'], ['Updated', 'Time']];
    const cell = (e, k) => {
      if (k === 'Date') return `<span class="dl-date"><b>${esc(dayLabel(e.Date))}</b><small>${esc(e.Date)}</small></span>`;
      if (k === 'Person') return `<span class="who-cell"><span class="avatar">${esc(initials(e.Person))}</span>${esc(e.Person)}</span>`;
      if (k === 'Updated') return `<span class="date">${esc((e.Updated || '').slice(11))}</span>`;
      const t = String(e[k] || '').trim();
      return t ? `<div class="clamp">${esc(t)}</div>` : '<span class="unassigned">—</span>';
    };

    v.innerHTML = `
      <div class="page-head">
        <div class="ph-title"><h1>Daily updates</h1>${dailyModeSwitch()}</div>
        <div class="actions"><button class="btn" id="dt-export">${icon('download')}Export</button></div>
      </div>
      <div class="dt-summary">
        <div class="dt-chip ${postedToday === teamSize && teamSize ? 'good' : ''}">${icon('good')}<span><b>${postedToday} of ${teamSize}</b> posted today</span></div>
        <div class="dt-chip ${st.missingToday.length ? 'warn' : ''}">${icon('clock')}<span>${st.missingToday.length ? `<b>Not posted:</b> ${esc(st.missingToday.join(', '))}` : 'Everyone has posted today'}</span></div>
        <div class="dt-chip ${blockers ? 'warn' : ''}">${icon('warning')}<span><b>${blockers}</b> update${blockers === 1 ? '' : 's'} with blockers in period</span></div>
        <span class="dt-readonly">${icon('info')}View only</span>
      </div>
      <div class="filters">
        <div class="search-wrap">${icon('search')}<input type="search" class="search" id="dt-q" placeholder="Search updates…" value="${esc(st.q)}" aria-label="Search updates"></div>
        <div class="seg" role="radiogroup" aria-label="Period">${[['7', '7 days'], ['30', '30 days'], ['90', '90 days']].map(([k, l]) => `<button role="radio" aria-checked="${st.days === k}" class="${st.days === k ? 'on' : ''}" data-ddays="${k}">${l}</button>`).join('')}</div>
        <select class="select ${st.person ? 'on' : ''}" id="dt-person" aria-label="Person"><option value="">Everyone</option>${people.map(p => `<option ${st.person === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
        <label class="check"><input type="checkbox" id="dt-blk" ${st.blockersOnly ? 'checked' : ''}> Only with blockers</label>
        ${st.q || st.person || st.blockersOnly ? '<button class="link-btn" id="dt-clear">Clear</button>' : ''}
      </div>
      <section class="card table-card">
        <div class="table-scroll">
          <table class="list dlist">
            <thead><tr>${cols.map(([k, l]) => `<th ${['Date', 'Person'].includes(k) ? `data-dsort="${k}" aria-sort="${sc === k ? (sd > 0 ? 'ascending' : 'descending') : 'none'}"` : 'class="nosort"'}>${l}${sc === k ? `<span class="arrow">${sd > 0 ? '↑' : '↓'}</span>` : ''}</th>`).join('')}</tr></thead>
            <tbody>${rows.map(e => `<tr tabindex="0" data-did="${esc(e.ID)}" class="${st.open[e.ID] ? 'open' : ''}" aria-expanded="${!!st.open[e.ID]}">
              ${cols.map(([k, l]) => `<td data-col="${k}" data-label="${l}">${cell(e, k)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
          ${rows.length ? '' : `<div class="empty">${icon('clipboard')}<div>No updates match.</div></div>`}
        </div>
        <div class="table-foot"><span>Showing ${rows.length} of ${st.entries.length} updates</span><span>Click a row to read it in full</span></div>
      </section>`;

    bindDailyMode();
    const qi = $('#dt-q');
    qi.oninput = debounce(() => { st.q = qi.value; logSearch('Daily updates, team view', qi.value); renderDailyTeam(); const n = $('#dt-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250);
    $$('[data-ddays]', v).forEach(b => b.onclick = () => { st.days = b.dataset.ddays; track('Changed daily period', `Team view: ${b.textContent.trim()}`); st.entries = null; renderDaily(); });
    $('#dt-person').onchange = e => { st.person = e.target.value; track('Filtered daily updates', 'Team view · Person: ' + (e.target.value || 'Everyone')); renderDailyTeam(); };
    $('#dt-blk').onchange = e => { st.blockersOnly = e.target.checked; track('Filtered daily updates', `Team view · Only with blockers: ${e.target.checked ? 'on' : 'off'}`); renderDailyTeam(); };
    if ($('#dt-clear')) $('#dt-clear').onclick = () => { st.q = ''; st.person = ''; st.blockersOnly = false; track('Cleared filters', 'Daily updates, team view'); renderDailyTeam(); };
    $$('th[data-dsort]', v).forEach(th => th.onclick = () => {
      const k = th.dataset.dsort;
      st.sort = [k, st.sort[0] === k ? -st.sort[1] : (k === 'Date' ? -1 : 1)];
      track('Sorted list', `Daily updates, team view by ${k}, ${st.sort[1] > 0 ? 'ascending' : 'descending'}`);
      renderDailyTeam();
    });
    $$('tbody tr[data-did]', v).forEach(tr => {
      const toggle = () => {
        const id = tr.dataset.did; st.open[id] = !st.open[id]; tr.classList.toggle('open', st.open[id]); tr.setAttribute('aria-expanded', st.open[id]);
        const e = st.entries.find(x => x.ID === id);
        if (st.open[id] && e) track('Read daily update', `${e.Person}'s update for ${e.Date}`, id);
      };
      tr.onclick = toggle;
      tr.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } };
    });
    $('#dt-export').onclick = () => {
      const head = ['Date', 'Person', 'Plan for today', 'Done', 'Blockers / notes', 'Updated'];
      const qv = csvCell;
      const csv = [head.map(qv).join(',')].concat(rows.map(e => [e.Date, e.Person, e.Plan, e.Done, e.Blockers, e.Updated].map(qv).join(','))).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
      a.download = `Daily_updates_${st.today}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      track('Exported CSV', `Daily updates: ${rows.length} updates, last ${st.days} days, file ${a.download}` +
        [st.person && `person ${st.person}`, st.blockersOnly && 'only with blockers', st.q && `search "${st.q}"`].filter(Boolean).map(x => ' · ' + x).join(''));
      toast(`Exported ${rows.length} updates`);
    };
  }

  function confirmDiscard() {
    const err = $('#df-error');
    if (err && err.dataset.warned !== '1') { err.textContent = 'You have unsaved text. Click again to discard it, or save first.'; err.dataset.warned = '1'; return false; }
    return true;
  }

  function paintDailyDot() {
    const b = $('#n-daily');
    if (b) b.classList.toggle('hidden', !!S.dailyPostedToday);
  }

  // ============================================================ TEAM (admins only)
  let TEAM = null;

  async function renderTeam() {
    const v = $('#view');
    if (!S.admin) { go('dashboard'); return; }
    v.innerHTML = `
      <div class="page-head">
        <div><h1>Team</h1><p class="sub">People who can sign in to the app. Names are also the Owner choices. Only admins see this page.</p></div>
      </div>
      <section class="card" style="margin-bottom:20px">
        <form id="team-form" class="card-body team-form" novalidate>
          <div class="field"><label for="t-email">Google email</label><input id="t-email" type="email" placeholder="name@example.com" autocomplete="off" required></div>
          <div class="field"><label for="t-name">Name</label><input id="t-name" type="text" placeholder="e.g. Sara" autocomplete="off" required></div>
          <div class="field"><label for="t-role">Role</label><select id="t-role"><option>Member</option><option>Admin</option></select></div>
          <button class="btn primary" type="submit" id="t-add">${icon('plus')}Add person</button>
        </form>
        <p class="form-error" id="t-error" role="alert" style="margin:0 18px 14px"></p>
      </section>
      <section class="card table-card"><div class="table-scroll" id="team-list"><div class="sk-wrap" aria-busy="true" aria-label="Loading team">${Array.from({ length: 5 }, () => '<div class="sk-row sk-row-team"><span class="sk sk-avatar"></span><span class="sk" style="width:160px;height:12px"></span><span class="sk" style="width:200px;height:12px"></span><span class="sk" style="width:70px;height:12px"></span></div>').join('')}</div></div></section>`;

    $('#team-form').onsubmit = async e => {
      e.preventDefault();
      const person = { email: $('#t-email').value.trim(), name: $('#t-name').value.trim(), role: $('#t-role').value };
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(person.email)) return teamError('Please enter a valid email.');
      if (!person.name) return teamError('Please enter a name.');
      await teamCall('teamAdd', { person }, `Added ${person.name}`, $('#t-add'));
      if (!$('#t-error').textContent) { $('#t-email').value = ''; $('#t-name').value = ''; $('#t-role').value = 'Member'; $('#t-email').focus(); }
    };
    if (TEAM) drawTeam();
    try { applyTeam(await api('team')); } catch (e) { teamError(e.message); }
  }

  function applyTeam(d) {
    TEAM = d.team;
    S.lists.Owner = d.owners;
    if (S.view === 'team') drawTeam();
  }

  function teamError(msg) { const el = $('#t-error'); if (el) el.textContent = msg || ''; }

  async function teamCall(action, payload, okMsg, btn) {
    teamError('');
    if (btn) btn.disabled = true;
    try { applyTeam(await api(action, payload)); toast(okMsg); }
    catch (e) { teamError(e.message); if (TEAM) drawTeam(); } // redraw = undo a dropdown change that failed
    finally { if (btn && document.contains(btn)) btn.disabled = false; }
  }

  function drawTeam() {
    const box = $('#team-list');
    if (!box) return;
    const admins = TEAM.filter(p => p.role.toLowerCase() === 'admin').length;
    box.innerHTML = `<table class="list">
      <thead><tr><th>Name</th><th>Google email</th><th>Role</th><th style="text-align:right">Access</th></tr></thead>
      <tbody>${TEAM.map(p => {
        const me = p.email && p.email === S.me.email;
        const lastAdmin = p.role.toLowerCase() === 'admin' && admins <= 1;
        const why = me ? 'You cannot remove yourself' : lastAdmin ? 'The last admin cannot be removed' : '';
        return `<tr style="cursor:default">
          <td data-col="Account" data-label="Name"><span class="who-cell"><span class="avatar">${esc(initials(p.name))}</span><b>${esc(p.name)}</b>${me ? ' <span class="muted">(you)</span>' : ''}</span></td>
          <td data-col="Email" data-label="Google email">${p.email ? esc(p.email) : '<span class="unassigned">No email yet: cannot sign in</span>'}</td>
          <td data-col="Role" data-label="Role">${me || lastAdmin
            ? `<span class="pill ${p.role.toLowerCase() === 'admin' ? 'active' : 'neutral'}" title="${me ? 'You cannot change your own role' : 'The last admin must stay Admin'}">${esc(p.role)}</span>`
            : `<select class="select role-select" data-role="${esc(p.email || p.name)}" data-name="${esc(p.name)}" aria-label="Role of ${esc(p.name)}">${['Member', 'Admin'].map(r => `<option ${r === p.role ? 'selected' : ''}>${r}</option>`).join('')}</select>`}</td>
          <td class="td-actions" data-col="Access">${why ? `<span class="muted" style="font-size:12px">${why}</span>`
            : `<button class="btn" data-remove="${esc(p.email || p.name)}" data-name="${esc(p.name)}">Remove</button>`}</td>
        </tr>`;
      }).join('')}</tbody></table>`;
    $$('[data-role]', box).forEach(sel => sel.onchange = () =>
      teamCall('teamRole', { key: sel.dataset.role, role: sel.value }, `${sel.dataset.name} is now ${sel.value}`, sel));
    $$('[data-remove]', box).forEach(b => b.onclick = () => {
      if (b.dataset.armed) return teamCall('teamRemove', { key: b.dataset.remove }, `Removed ${b.dataset.name}`, b);
      b.dataset.armed = '1';
      b.textContent = `Confirm: remove ${b.dataset.name}?`;
      b.classList.add('danger');
      setTimeout(() => { if (document.contains(b)) { delete b.dataset.armed; b.textContent = 'Remove'; b.classList.remove('danger'); } }, 4000);
    });
  }

  // ============================================================ RECORD DRAWER
  let editing = null;
  let lastFocus = null;

  function accounts() {
    const set = new Set();
    S.pocs.concat(S.presales).forEach(r => r.Account && set.add(r.Account));
    return [...set].sort((a, b) => a.localeCompare(b));
  }
  const norm = s => String(s || '').toLowerCase().replace(/[\W_]+/g, '');

  /** rec: the record, or null for a new one (undefined = it was not found) */
  function openDrawer(key, rec, via) {
    if (rec === undefined) { toast('That record is no longer there. Reload the page to get the latest data.'); return; }
    lastFocus = document.activeElement;
    editing = { key, orig: rec || {} };
    const isNew = !rec;
    const src = via ? ` (from ${via})` : '';
    if (isNew) track('Started new record', `New ${SINGULAR[key].toLowerCase()} form opened${src}`);
    else track('Opened record', `${NAMES[key]} ${rec.ID} · ${[rec.Account || rec.Title, rec.Activity, rec.Status, rec.Owner || 'Unassigned'].filter(Boolean).join(' · ')}${src}`, rec.ID);
    const r = rec ? Object.assign({}, rec) : {
      Owner: (S.lists.Owner || []).includes(S.me.name) ? S.me.name : '',
      Status: key === 'pocs' ? 'Not Started' : 'Ongoing',
      [key === 'pocs' ? 'Kickoff Date' : 'Start Date']: TODAY,
    };
    $('#drawer-kicker').innerHTML = isNew ? esc('New ' + SINGULAR[key].toLowerCase()) : `${esc(rec.ID)} · ${esc(NAMES[key])}${rec.Status ? ` · <span class="pill ${statusClass(rec.Status)}">${esc(rec.Status)}</span>` : ''}`;
    $('#drawer-title').textContent = isNew ? (key === 'pocs' ? 'New PoC / Demo' : 'New presales request') : (rec.Account || rec.Title || rec.ID) + (rec.Activity ? ' · ' + rec.Activity : '');
    $('#form-error').textContent = '';

    const p = isNew ? [] : problems(rec, key);
    $('#gap-note').classList.toggle('hidden', !p.length);
    $('#gap-note').innerHTML = p.length ? `${icon('warning')}<div><b>This record needs attention:</b> ${esc(p.join(', '))}. Fields to fill are marked in red.</div>` : '';

    const accs = accounts();
    const groups = [...new Set(FIELDS[key].map(f => f.g))];
    $('#form-fields').innerHTML = groups.map(g => `<div class="fgroup"><h4>${esc(g)}</h4><div class="fgrid">${FIELDS[key].filter(f => f.g === g && !(isNew && f.ro)).map(f => fieldHtml(f, r)).join('')}</div></div>`).join('') +
      `<datalist id="acc-list">${accs.map(a => `<option value="${esc(a)}">`).join('')}</datalist>` +
      `<datalist id="poc-list">${S.pocs.slice().reverse().map(x => `<option value="${esc(x.ID)}">${esc(x.Account + (x.Activity ? ' - ' + x.Activity : ''))}</option>`).join('')}</datalist>`;

    const form = $('#form');
    form.oninput = form.onchange = e => { if (e.target.closest('.field')) e.target.closest('.field').dataset.touched = '1'; markRequired(key); };
    const acc = form.querySelector('[name="Account"]');
    if (acc) acc.addEventListener('change', () => accountHint(acc, accs));
    $$('.tags', form).forEach(box => box.addEventListener('click', e => {
      const b = e.target.closest('.tag');
      if (!b) return;
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
      const field = box.closest('.field');
      // picking replaces any old free-text value with the chosen list values
      field.querySelector('input[type="hidden"]').value = $$('.tag[aria-pressed="true"]', box).map(x => x.dataset.tag).join(', ');
      const note = field.querySelector('.tags-old');
      if (note) note.remove();
      field.dataset.touched = '1';
      markRequired(key);
    }));
    if (!isNew) { $$('.field', form).forEach(b => { b.dataset.touched = '1'; }); }
    markRequired(key);
    editing.start = formValues(); // to tell real edits from the form's starting values
    form.onsubmit = e => { e.preventDefault(); submit(); };

    $('#form-save').textContent = isNew ? 'Create' : 'Save changes';
    $('#history-tab').classList.toggle('hidden', isNew);
    drawerTab('details');
    $('#drawer-scrim').classList.remove('hidden');
    const d = $('#drawer');
    d.classList.add('open');
    d.setAttribute('aria-hidden', 'false');
    $('.drawer-body', d).scrollTop = 0;
    setTimeout(() => { const first = form.querySelector('input:not([readonly]), select, textarea'); if (first) first.focus(); }, 60);
  }

  function drawerTab(which) {
    $$('.drawer-tabs button').forEach(b => { const on = b.dataset.dtab === which; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
    $('#form').classList.toggle('hidden', which !== 'details');
    $('#history-body').classList.toggle('hidden', which !== 'history');
    $('.drawer-foot').classList.toggle('hidden', which !== 'details');
    if (which === 'history' && editing && editing.orig.ID) { track('Viewed record history', `${NAMES[editing.key]} ${editing.orig.ID}`, editing.orig.ID); loadHistory(editing.orig.ID); }
  }

  async function loadHistory(id) {
    const box = $('#history-body');
    box.innerHTML = '<p class="muted">Loading history…</p>';
    try {
      const rows = await api('history', { id });
      box.innerHTML = rows.length ? `<ul class="timeline">${rows.map(x => `<li>
          <div class="when">${esc(x.when)} · <b>${esc(x.by)}</b></div>
          <div class="what">${x.field === '(created)' ? 'Created the record' : `<b>${esc(x.field)}</b>: ${x.from ? `<span class="from">${esc(x.from)}</span> → ` : ''}${esc(x.to) || '<i class="muted">cleared</i>'}`}</div>
        </li>`).join('')}</ul>`
        : `<div class="empty">${icon('clock')}<div>No changes yet. Every edit made in the app is recorded here.</div></div>`;
    } catch (e) { box.innerHTML = `<p class="form-error">${esc(e.message)}</p>`; }
  }

  function fieldHtml(f, r) {
    const v = r[f.k] == null ? '' : String(r[f.k]);
    const req = f.req ? '<span class="req" aria-hidden="true">*</span>' : f.reqIf ? '<span class="req cond" aria-hidden="true">*</span>' : '';
    const id = 'f-' + f.k.replace(/\W/g, '');
    let input;
    if (f.type === 'tags' && (S.lists[f.list] || []).length) {
      const opts = S.lists[f.list] || [];
      const on = splitTags(v);
      const old = on.filter(t => !opts.includes(t));
      input = `<input type="hidden" id="${id}" name="${esc(f.k)}" value="${esc(v)}">
        <div class="tags" role="group" aria-labelledby="${id}-l">${opts.map(o => `<button type="button" class="tag" aria-pressed="${on.includes(o)}" data-tag="${esc(o)}">${icon('check')}${esc(o)}</button>`).join('')}</div>
        ${old.length ? `<p class="tags-old">${icon('warning')}<span>Old value: <b>${esc(old.join(', '))}</b>. Pick the matching use cases above. The old text stays in the History tab.</span></p>` : ''}`;
      return `<div class="field ${f.full ? 'full' : ''}" data-k="${esc(f.k)}"><label id="${id}-l">${esc(f.k)}${req}<span class="label-note">Pick one or more</span></label>${input}<span class="hint" aria-live="polite"></span></div>`;
    }
    if (f.list) {
      const opts = S.lists[f.list] || [];
      const extra = v && !opts.includes(v) ? `<option selected>${esc(v)}</option>` : '';
      input = `<select id="${id}" name="${esc(f.k)}" ${f.req ? 'aria-required="true"' : ''}><option value="">Select…</option>${extra}${opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
      input = `<textarea id="${id}" name="${esc(f.k)}" placeholder="What happened, what is next, who is waiting on whom…">${esc(v)}</textarea>`;
    } else {
      const type = f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : 'text';
      const list = f.type === 'account' ? 'list="acc-list" autocomplete="off"' : f.type === 'poclink' ? 'list="poc-list" autocomplete="off"' : '';
      input = `<input id="${id}" name="${esc(f.k)}" type="${type}" value="${esc(v)}" ${list} ${f.ro ? 'readonly' : ''} ${f.req ? 'aria-required="true"' : ''} placeholder="${esc(f.ph || (f.type === 'account' ? 'Start typing and pick from the list' : f.type === 'poclink' ? 'e.g. ENG-0123' : ''))}">`;
    }
    return `<div class="field ${f.full ? 'full' : ''}" data-k="${esc(f.k)}"><label for="${id}">${esc(f.k === 'Actual Date' ? 'Actual (delivery) date' : f.k)}${req}</label>${input}<span class="hint" aria-live="polite"></span></div>`;
  }

  function accountHint(input, accs) {
    const hint = input.parentElement.querySelector('.hint');
    const val = input.value.trim();
    hint.innerHTML = '';
    if (!val || accs.includes(val)) return;
    const n = norm(val);
    const match = accs.find(a => norm(a) === n) || accs.find(a => n.length > 2 && norm(a).length > 2 && (norm(a).includes(n) || n.includes(norm(a))));
    hint.innerHTML = match ? `This looks like <b>${esc(match)}</b>. <button type="button">Use it</button>` : 'New account: please double-check the spelling.';
    const b = hint.querySelector('button');
    if (b) b.onclick = () => { input.value = match; hint.innerHTML = ''; markRequired(editing.key); };
  }

  function formValues() {
    const out = {};
    $$('[name]', $('#form')).forEach(el => { out[el.name] = typeof el.value === 'string' ? el.value.trim() : el.value; });
    return out;
  }

  function markRequired(key) {
    const vals = Object.assign({}, editing.orig, formValues());
    FIELDS[key].forEach(f => {
      const box = $(`.field[data-k="${f.k}"]`, $('#form'));
      if (!box) return;
      const need = f.req || (f.reqIf && f.reqIf(vals));
      const star = box.querySelector('.req.cond');
      if (star) star.style.visibility = need ? 'visible' : 'hidden';
      box.classList.toggle('invalid', box.dataset.touched === '1' && !!need && !vals[f.k]);
    });
  }

  async function submit() {
    const { key, orig } = editing;
    const vals = formValues();
    const merged = Object.assign({}, orig, vals);
    $$('.field', $('#form')).forEach(b => { b.dataset.touched = '1'; });
    markRequired(key);
    const missing = FIELDS[key].filter(f => (f.req || (f.reqIf && f.reqIf(merged))) && !merged[f.k]).map(f => f.k);
    const which = orig.ID ? `${NAMES[key]} ${orig.ID}` : `New ${SINGULAR[key].toLowerCase()}`;
    if (missing.length) {
      track('Save blocked', `${which}: required fields empty: ${missing.join(', ')}`, orig.ID);
      $('#form-error').textContent = 'Please fill: ' + missing.join(', ');
      const first = $('.field.invalid input, .field.invalid select, .field.invalid textarea', $('#form'));
      if (first) first.focus();
      return;
    }
    if (merged['Contact Email'] && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(merged['Contact Email'])) { track('Save blocked', `${which}: Contact email "${merged['Contact Email']}" is not valid`, orig.ID); $('#form-error').textContent = 'Contact email is not valid'; return; }

    // send only what changed, so two people editing different fields do not overwrite each other
    const diff = {};
    changedFields().forEach(k => { diff[k] = vals[k]; });
    if (orig.ID && !Object.keys(diff).length) { closeDrawer('force'); return; }
    if (orig.ID) diff.ID = orig.ID;

    const btn = $('#form-save');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const res = await api('save', { sheet: key, record: diff });
      const i = S[key].findIndex(r => r.ID === res.record.ID);
      if (i >= 0) S[key][i] = res.record; else S[key].push(res.record);
      closeDrawer(true); // the save itself is logged by the server, with every changed value
      toast(orig.ID ? `Saved ${res.record.ID}` : `Created ${res.record.ID}`);
      render();
    } catch (e) {
      $('#form-error').textContent = e.message;
    } finally { btn.disabled = false; btn.textContent = orig.ID ? 'Save changes' : 'Create'; }
  }

  /** form fields whose value differs from the stored record */
  function changedFields() {
    const vals = formValues();
    return Object.keys(vals).filter(k => k !== 'ID' && String(editing.orig[k] || '') !== vals[k]);
  }

  /** how: true = just saved, 'force' = close even with unsaved edits (Back button), nothing = the person asked to close */
  function closeDrawer(how) {
    const d = $('#drawer');
    if (!d.classList.contains('open')) return;
    if (how !== true && editing) {
      const { key, orig } = editing;
      const ch = changedFields();
      // first close with unsaved edits only warns; the second one discards
      const now = formValues();
      const dirty = Object.keys(now).some(k => now[k] !== (editing.start || {})[k]);
      if (!how && dirty && !editing.warned) {
        editing.warned = true;
        $('#form-error').textContent = 'You have unsaved changes. Close again to discard them, or Save.';
        return;
      }
      if (!orig.ID) track('Closed new record without creating it', `New ${SINGULAR[key].toLowerCase()}` + (ch.length ? `; had filled: ${ch.join(', ')}` : ''));
      else if (ch.length) track('Closed record without saving', `${NAMES[key]} ${orig.ID}: unsaved changes to ${ch.map(k => `${k} ("${orig[k] || ''}" → "${formValues()[k]}")`).join(', ')}`, orig.ID);
      else track('Closed record', `${NAMES[key]} ${orig.ID}, no changes`, orig.ID);
    }
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
    $('#drawer-scrim').classList.add('hidden');
    editing = null;
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  // ============================================================ utils
  function countBy(rows, field) {
    const m = {};
    rows.forEach(r => { const k = r[field] || '(not set)'; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }
  const sum = parts => parts.reduce((a, p) => a + p.n, 0);
  const pct = (n, t) => t ? Math.round(100 * n / t) + '%' : '–';
  const initials = n => String(n || '?').split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();

  function exportCsv(key, rows) {
    const cols = FIELDS[key].map(f => f.k);
    const q = csvCell;
    const csv = [cols.map(q).join(',')].concat(rows.map(r => cols.map(c => q(r[c])).join(','))).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${NAMES[key].replace(/\W+/g, '_')}_${TODAY}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    const fd = describeFilters(S.f[key]);
    track('Exported CSV', `${NAMES[key]}: ${rows.length} of ${S[key].length} rows, file ${a.download}${fd ? ' · filters: ' + fd : ' · no filters'}`);
    toast(`Exported ${rows.length} rows`);
  }

  /** one CSV cell; text starting with = + - @ gets a leading ' so a spreadsheet shows it instead of running it */
  function csvCell(v) {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  function loading(on) { $('#loading').classList.toggle('hidden', !on); }
  function toast(msg) {
    const t = $('#toast');
    t.innerHTML = icon('good') + esc(msg);
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 2400);
  }

  init();
})();
