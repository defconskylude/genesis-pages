/**
 * Genesis listicle tracker · Google Apps Script web app bound to a Google Sheet.
 * Counts headline views, offer-box views and button clicks; serves stats to listicle.js and a dashboard.
 * Setup steps are in the repo README. Stores no names, emails, IPs or health answers.
 */
var SHEET = 'events';
var EVENTS = ['view', 'offer', 'click', 'convert'];
var KEY_RE = /^[a-z0-9_-]{1,30}$/;
// Change this before using the conversion postback (?event=convert&v=<variant>&key=<this>).
var POSTBACK_KEY = 'change-me-to-a-long-random-string';

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(['time', 'event', 'variant', 'source', 'campaign', 'session']);
  sh.setFrozenRows(1);
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('prune').timeBased().everyDays(1).atHour(3).create();
}

function sheet_() { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET); }

function log_(event, variant, source, campaign, session) {
  if (EVENTS.indexOf(event) < 0 || !KEY_RE.test(variant || '')) return false;
  sheet_().appendRow([new Date(), event, variant,
    String(source || '').slice(0, 40), String(campaign || '').slice(0, 60), String(session || '').slice(0, 20)]);
  return true;
}

// listicle.js sends events here with navigator.sendBeacon (text/plain JSON).
function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.e === 'convert') return text_('no');            // conversions only via the keyed postback
    log_(d.e, d.v, d.s, d.c, d.sid);
  } catch (err) {}
  return text_('ok');
}

function doGet(e) {
  var p = e.parameter || {};
  if (p.event === 'convert') {                          // server or GHL-workflow postback for real conversions
    return text_(p.key === POSTBACK_KEY && log_('convert', p.v, p.source, p.campaign, '') ? 'ok' : 'no');
  }
  var days = Math.min(90, Math.max(1, parseInt(p.days, 10) || 14));
  if (p.view === 'dashboard') return dashboard_(days);
  var cache = CacheService.getScriptCache(), ck = 'stats_' + days;
  var hit = cache.get(ck);
  if (!hit) { hit = JSON.stringify(stats_(days)); cache.put(ck, hit, 600); }
  return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
}

function text_(t) { return ContentService.createTextOutput(t); }

function rows_(days) {
  var sh = sheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var cutoff = Date.now() - days * 864e5;
  return sh.getRange(2, 1, n, 3).getValues().filter(function (r) { return r[0] instanceof Date && r[0].getTime() >= cutoff; });
}

function tally_(rows) {
  var out = {};
  rows.forEach(function (r) {
    var v = r[2], ev = r[1];
    if (!out[v]) out[v] = { views: 0, offers: 0, clicks: 0, converts: 0 };
    if (ev === 'view') out[v].views++;
    else if (ev === 'offer') out[v].offers++;
    else if (ev === 'click') out[v].clicks++;
    else if (ev === 'convert') out[v].converts++;
  });
  return out;
}

function stats_(days) {
  return { days: days, updated: new Date().toISOString(), variants: tally_(rows_(days)) };
}

function pct_(a, b) { return b ? (100 * a / b).toFixed(1) + '%' : '–'; }

function dashboard_(days) {
  var rows = rows_(days), all = tally_(rows);
  var recentCut = Date.now() - 3 * 864e5;
  var recent = tally_(rows.filter(function (r) { return r[0].getTime() >= recentCut; }));
  var keys = Object.keys(all).sort(function (a, b) {
    return (all[b].clicks / Math.max(1, all[b].views)) - (all[a].clicks / Math.max(1, all[a].views));
  });
  var totalViews = keys.reduce(function (s, k) { return s + all[k].views; }, 0);
  var leader = keys.filter(function (k) { return all[k].views >= 100; })[0];
  var body = keys.map(function (k) {
    var a = all[k], r = recent[k] || { views: 0, clicks: 0 };
    var ctr = a.clicks / Math.max(1, a.views), rctr = r.clicks / Math.max(1, r.views);
    var status = a.views < 100 ? 'Learning' : (r.views >= 50 && rctr < 0.75 * ctr ? 'Dipping' : (k === leader ? 'Leading' : 'Testing'));
    return '<tr><td><b>' + k + '</b></td><td>' + a.views + '</td><td>' + pct_(a.views, totalViews) + '</td><td>' + a.clicks +
      '</td><td><b>' + pct_(a.clicks, a.views) + '</b></td><td>' + pct_(r.clicks, r.views) + '</td><td>' + pct_(a.offers, a.views) +
      '</td><td>' + a.converts + '</td><td class="s ' + status.toLowerCase() + '">' + status + '</td></tr>';
  }).join('');
  var html = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Genesis listicle stats</title>' +
    '<style>body{font:15px/1.5 -apple-system,Segoe UI,Arial,sans-serif;margin:20px;color:#111}table{border-collapse:collapse;width:100%;max-width:980px}' +
    'th,td{padding:8px 10px;border-bottom:1px solid #e5e3dc;text-align:left}th{background:#eef1fe;font-size:12px;text-transform:uppercase;letter-spacing:.05em}' +
    '.s{font-weight:700}.leading{color:#16a34a}.dipping{color:#b42318}.learning{color:#5a5a63}p{color:#5a5a63;max-width:760px}</style>' +
    '<h1>Genesis "7 Things" listicle · last ' + days + ' days</h1>' +
    '<p>Click rate = visitors who clicked an intake button ÷ visitors who saw the headline (each counted once per visit). ' +
    'Last 3 days shows dips early. The page sends more traffic to headlines with a higher click rate on its own. ' +
    'Change the window: add &amp;days=7 or &amp;days=30 to this URL.</p>' +
    '<table><tr><th>Headline</th><th>Views</th><th>Traffic share</th><th>Clicks</th><th>Click rate</th><th>Last 3 days</th><th>Saw offer</th><th>Intakes*</th><th>Status</th></tr>' +
    (body || '<tr><td colspan="9">No data yet.</td></tr>') + '</table>' +
    '<p>* Intakes only count if a conversion postback is set up (see README). Updated ' + new Date().toLocaleString() + '.</p>';
  return HtmlService.createHtmlOutput(html).setTitle('Genesis listicle stats');
}

// Daily: delete rows older than 120 days so the sheet stays fast.
function prune() {
  var sh = sheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return;
  var cutoff = Date.now() - 120 * 864e5;
  var times = sh.getRange(2, 1, n, 1).getValues();
  var old = 0;
  while (old < times.length && times[old][0] instanceof Date && times[old][0].getTime() < cutoff) old++;
  if (old > 0) sh.deleteRows(2, old);
}
