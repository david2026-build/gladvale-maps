/**
 * MES Applications Register – web app for the GV1 Reporting Dashboard (Pasture & fertiliser › MES applications).
 * Replaces the Clappia "MES Paddock Selection App".
 *
 * Set-up (once):
 *  1. Open the "MES Applications Register" Google Sheet (Drive › MES Documents) › Extensions › Apps Script.
 *  2. Paste this whole file in place of Code.gs and save.
 *  3. Deploy › New deployment › Web app · Execute as: Me · Who has access: Anyone › Deploy, and approve the permissions.
 *  4. Copy the web-app URL (ends in /exec) into MES_URL near the top of the MES section in gv1.html.
 *  5. Run setupWeeklyTrigger once (Run menu) for the Monday 7 am "Weekly MES Report" email.
 *
 * Sheet tabs it uses: Selections (one row per paddock selection), Settings (emails and rules), Grazing (optional
 * last-grazed / next-planned dates per paddock – GV4 pilot from the grazing board), Paddock areas and Loads progress
 * (formulas – Selections columns L, M and P are ARRAYFORMULAs, so this script only writes A–K and O).
 *
 * Updating: paste the new version over the old one, then Deploy › Manage deployments › (pencil) › Version: New version
 * › Deploy. The web-app URL stays the same.
 */
const ES_SITES = 'https://envdata.es.govt.nz/services/sites.ashx?f=soil-moisture.xml', HB_SITE = 'Heddon Bush';   // consent soil moisture site (condition 7)
const HB_MAX = 69;   // no MES when water-filled pores are above 69% at Heddon Bush (above "safe / low-rate / pulse irrigation")
const DASH_FC = 'https://script.google.com/macros/s/AKfycbyjpYbL9yBzKs-4a-VxgNqF_mKoF3cAbBNNUdag0_WjvvtFYA6d5LVkIm2jP1CWGTYI/exec?series=forecast&days=2';   // GV1 dashboard backend: hourly Yr (met.no) forecast for the farm
const TZ = 'Pacific/Auckland';
const BLOCK = {'GV1': 'gv1', 'GV2': 'gv2', 'GV3': 'gv3', 'Hamilton Block': 'ham', 'Preston Block': 'pre', 'GV4': 'gv4'};
const LABEL = {'GV1': 'GV1', 'GV2': 'GV2', 'GV3': 'GV3', 'Hamilton Block': 'Hamiltons', 'Preston Block': 'Prestons', 'GV4': 'GV4'};
const FARM = {'GV1': 'GV1', 'GV2': 'GV2', 'GV3': 'GV3', 'Hamilton Block': 'GV3', 'Preston Block': 'GV3', 'GV4': 'GV4'};

function sh_(name) { return SpreadsheetApp.getActive().getSheetByName(name); }
function ymd_(d) { return d instanceof Date ? Utilities.formatDate(d, TZ, 'yyyy-MM-dd') : String(d || '').slice(0, 10); }
function season_(d) { const y = +d.slice(0, 4), m = +d.slice(5, 7); return m >= 7 ? y + '-' + String(y + 1).slice(2) : (y - 1) + '-' + String(y).slice(2); }
function days_(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function md_(v, d) { if (v instanceof Date) return Utilities.formatDate(v, TZ, 'MM-dd'); const s = String(v || '').replace(/^'/, '').trim(); return /^\d{2}-\d{2}$/.test(s) ? s : d; }
function settings_() {
  const m = {};
  sh_('Settings').getDataRange().getValues().slice(1).forEach(r => { if (r[0]) m[String(r[0]).trim()] = r[1]; });
  return {
    to: String(m['Email to'] || ''), cc: String(m['Email cc'] || ''), weekly: String(m['Weekly report to'] || m['Email to'] || ''),
    max: +m['Max applications per paddock per season'] || 2, gap: +m['Minimum days between applications'] || 28,
    window: +m['Grazing window (days after grazing)'] || 5, depth: +m['Application depth (mm)'] || 3.5,
    loadL: +m['Load size (litres)'] || 30000, target: +m['Target loads this season'] || 600,
    appFrom: md_(m['Application window from (MM-DD)'], '10-01'), appTo: md_(m['Application window to (MM-DD)'], '03-31'),
    maxDepth: +m['Consent max depth per application (mm)'] || 5,
    dashboard: String(m['Dashboard'] || '')
  };
}

// Selections: Season | Date selected | Farm | Block | Paddock | Application no. | Submitted by | Comments | Source | Record ID | Entered at
//             | Hectares (formula) | Est. loads (formula) | Actual loads (WasteCo, typed in) | Pre-checks ticked | Loads counted (formula)
function rows_() {
  return sh_('Selections').getDataRange().getValues().slice(1).filter(r => r[1] && r[3]).map(r => {
    const o = {date: ymd_(r[1]), block: BLOCK[r[3]] || String(r[3]), blockName: r[3], pad: +r[4], by: r[6], comment: r[7],
      season: String(r[0] || ''), ha: r[11] === '' ? null : +r[11], counted: r[15] === '' ? null : +r[15]};
    if (r[13] !== '' && r[13] != null) o.loads = +r[13];
    return o;
  });
}
function inWin_(d, st) { const md = d.slice(5); return st.appFrom <= st.appTo ? (md >= st.appFrom && md <= st.appTo) : (md >= st.appFrom || md <= st.appTo); }

// Grazing: Farm/Block | Paddock | Last grazed | Next planned | As at | Source
function grazing_() {
  const s = sh_('Grazing'); if (!s) return null;
  const v = s.getDataRange().getValues().slice(1).filter(r => r[1]); if (!v.length) return null;
  const pads = {}; let asAt = '', src = '';
  v.forEach(r => { pads[+r[1]] = [ymd_(r[2]), ymd_(r[3])]; if (ymd_(r[4]) > asAt) asAt = ymd_(r[4]); src = r[5] || src; });
  return {asAt: asAt, src: src || 'Grazing tab', pads: pads};
}

function doGet(e) {
  try {
    const st = settings_();
    if (e && e.parameter && e.parameter.action === 'status') return out_(status_(st));
    if (e && e.parameter && e.parameter.action === 'env') return out_({ok: true, env: env_()});
    return out_({ok: true, rows: rows_().map(r => { const o = {date: r.date, block: r.block, pad: r.pad, by: r.by, comment: r.comment}; if (r.loads != null) o.loads = r.loads; return o; }),
      grazing: grazing_(),
      settings: {max: st.max, gap: st.gap, window: st.window, depth: st.depth, loadL: st.loadL, target: st.target, appFrom: st.appFrom, appTo: st.appTo, maxDepth: st.maxDepth}});
  } catch (err) { return out_({ok: false, error: String(err)}); }
}

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents || '{}');
    if (b.action !== 'add') return out_({ok: false, error: 'Unknown action'});
    const blockName = String(b.blockName || ''), pad = parseInt(b.pad, 10), date = String(b.date || '').slice(0, 10);
    const by = String(b.by || '').trim().slice(0, 80), comment = String(b.comment || '').trim().slice(0, 1000);
    if (!BLOCK[blockName]) return out_({ok: false, error: 'Unknown farm/block'});
    if (!pad || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !by) return out_({ok: false, error: 'Paddock, date and name are needed'});
    const st = settings_(), season = season_(date);
    if (!inWin_(date, st)) return out_({ok: false, error: 'MES can only be applied ' + st.appFrom + ' to ' + st.appTo + ' (consent condition 12)'});
    const checks = String(b.checks || '').slice(0, 500);
    const same = rows_().filter(r => r.blockName === blockName && r.pad === pad && season_(r.date) === season);
    if (same.length >= st.max) return out_({ok: false, error: 'Paddock ' + pad + ' already has ' + st.max + ' MES applications this season'});
    const last = same.map(r => r.date).sort().pop();
    if (last && days_(last, date) < st.gap) return out_({ok: false, error: 'Paddock ' + pad + ' had MES on ' + last + ' – under ' + st.gap + ' days ago'});
    const id = 'MES' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10);
    const no = same.length + 1;
    const S = sh_('Selections'), row = S.getLastRow() + 1;
    S.getRange(row, 1, 1, 11).setValues([[season, "'" + date, FARM[blockName], blockName, pad, no, by, comment, String(b.source || 'Dashboard'), id,
      "'" + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm')]]);
    if (checks) S.getRange(row, 15).setValue(checks);
    sendSelection_(st, blockName, pad, date, by, comment, no, +b.ha || 0, checks);
    return out_({ok: true, id: id, no: no});
  } catch (err) {
    return out_({ok: false, error: String(err)});
  } finally { lock.releaseLock(); }
}

function sendSelection_(st, blockName, pad, date, by, comment, no, ha, checks) {
  if (!st.to) return;
  const m3 = ha ? Math.round(ha * st.depth * 10) : 0, lm3 = st.loadL / 1000;
  const nice = Utilities.formatDate(new Date(date + 'T12:00:00'), TZ, 'EEE d MMM yyyy');
  const html = '<p>Hi,</p><p>You have a new MES paddock selection.</p>' +
    '<table cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">' +
    '<tr><td><b>Farm / block</b></td><td>' + blockName + (FARM[blockName] !== blockName ? ' (' + FARM[blockName] + ')' : '') + '</td></tr>' +
    '<tr><td><b>Paddock</b></td><td>' + pad + (ha ? ' · ' + ha + ' ha' : '') + '</td></tr>' +
    '<tr><td><b>Date</b></td><td>' + nice + '</td></tr>' +
    '<tr><td><b>Application this season</b></td><td>' + no + ' of ' + st.max + '</td></tr>' +
    (m3 ? '<tr><td><b>At ' + st.depth + ' mm</b></td><td>about ' + m3 + ' m³ (' + Math.round(m3 / lm3 * 10) / 10 + ' loads of ' + lm3 + ' m³)</td></tr>' : '') +
    (checks ? '<tr><td><b>Checked by the farm</b></td><td>' + checks.replace(/</g, '&lt;').split('; ').join('<br>') + '</td></tr>' : '') +
    '<tr><td><b>Comments</b></td><td>' + (comment ? comment.replace(/</g, '&lt;') : '–') + '</td></tr>' +
    '<tr><td><b>Selected by</b></td><td>' + by.replace(/</g, '&lt;') + '</td></tr></table>' +
    '<p>Regards,<br>Gladvale Farms Limited</p>';
  MailApp.sendEmail({to: st.to, cc: st.cc, subject: 'MES Paddock Number - (' + LABEL[blockName] + ') - ' + pad, htmlBody: html, name: 'Gladvale Farms'});
}

// ?action=status – for the MES Application Info web page: today's conditions and the season's loads progress (no names or comments)
function status_(st) {
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), S = season_(today), lm3 = st.loadL / 1000;
  const rows = rows_().filter(r => season_(r.date) === S), M = {};
  let pads = 0, ha = 0, loads = 0;
  rows.forEach(r => { const k = r.date.slice(0, 7), h = r.ha || 0, l = r.counted != null ? r.counted : h * st.depth * 10 / lm3;
    M[k] = M[k] || {pads: 0, ha: 0, loads: 0}; M[k].pads++; M[k].ha += h; M[k].loads += l; pads++; ha += h; loads += l; });
  const y0 = +S.slice(0, 4), end = (st.appTo < st.appFrom ? y0 + 1 : y0) + '-' + st.appTo, start = y0 + '-' + st.appFrom;
  const from = today < start ? start : today, daysLeft = Math.max(0, days_(from, end) + 1), weeks = daysLeft / 7, left = Math.max(0, st.target - loads);
  const env = env_();
  return {ok: true, asAt: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), season: S, end: end,
    settings: {depth: st.depth, loadL: st.loadL, target: st.target, appFrom: st.appFrom, appTo: st.appTo, max: st.max, gap: st.gap, window: st.window},
    months: Object.keys(M).sort().map(k => ({month: k, pads: M[k].pads, ha: Math.round(M[k].ha * 10) / 10, loads: Math.round(M[k].loads * 10) / 10})),
    total: {pads: pads, ha: Math.round(ha * 10) / 10, loads: Math.round(loads * 10) / 10}, left: Math.round(left * 10) / 10,
    weeksLeft: Math.round(weeks * 10) / 10, perWeek: weeks > 0 ? Math.round(left / weeks * 10) / 10 : null, env: env};
}

// Heddon Bush soil moisture + soil temperature (Environment Southland, live) and the 24 h rain forecast (from the GV1 dashboard backend)
function env_() {
  const c = CacheService.getScriptCache(), hit = c.get('env2');
  if (hit) return JSON.parse(hit);
  const env = {hb: null, rain24: null, hbMax: HB_MAX, err: []};
  try {
    const r = UrlFetchApp.fetch(ES_SITES, {muteHttpExceptions: true, headers: {'User-Agent': 'Mozilla/5.0 (GladvaleFarms MES)', 'Accept': 'application/json,*/*'}});
    if (r.getResponseCode() !== 200) env.err.push('ES HTTP ' + r.getResponseCode());
    const j = JSON.parse(r.getContentText());
    const s = (j.sites || []).filter(x => String(x.name).indexOf(HB_SITE) >= 0)[0];
    if (s) { const f = n => { const x = (s.fields || []).filter(y => y.text === n)[0]; const v = x ? Number(x.value) : NaN; return isNaN(v) ? null : v; };
      env.hb = {name: s.name, sm: f('Soil Moisture'), st: f('Soil Temperature'), at: s.dataTo}; }
    else env.err.push('Heddon Bush not in ES list');
  } catch (err) { env.err.push('ES: ' + String(err).slice(0, 200)); }
  try { const d = JSON.parse(UrlFetchApp.fetch(DASH_FC, {muteHttpExceptions: true}).getContentText()), now = Date.now();
    if (d && d.pts) env.rain24 = Math.round(d.pts.filter(p => p[0] >= now && p[0] < now + 864e5).reduce((a, p) => a + (+p[2] || 0), 0) * 10) / 10;
    else env.err.push('Rain: no forecast'); } catch (err) { env.err.push('Rain: ' + String(err).slice(0, 200)); }
  if (env.hb || env.rain24 != null) c.put('env2', JSON.stringify(env), 900);
  return env;
}

// Monday 7 am: last week's selected paddocks (same idea as Clappia's "Weekly MES Report")
function weeklyReport() {
  const st = settings_(); if (!st.weekly) return;
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const wk = rows_().filter(r => days_(r.date, today) >= 1 && days_(r.date, today) <= 7);
  const html = '<p>Please see last week\'s selected paddocks for MES.</p>' + (wk.length
    ? '<table cellpadding="5" border="1" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px"><tr><th>Date</th><th>Block</th><th>Paddock</th><th>By</th><th>Comments</th></tr>' +
      wk.map(r => '<tr><td>' + r.date + '</td><td>' + r.blockName + '</td><td>' + r.pad + '</td><td>' + (r.by || '') + '</td><td>' + (r.comment || '') + '</td></tr>').join('') + '</table>'
    : '<p>No paddocks were selected last week.</p>') +
    '<p><a href="' + SpreadsheetApp.getActive().getUrl() + '">Full MES register</a>' + (st.dashboard ? ' · <a href="' + st.dashboard + '">Dashboard</a>' : '') + '</p>';
  MailApp.sendEmail({to: st.weekly, subject: 'Weekly MES Report', htmlBody: html, name: 'Gladvale Farms'});
}

function setupWeeklyTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'weeklyReport').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('weeklyReport').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).inTimezone(TZ).create();
}

// Run this once from the editor (Run menu) to grant the "connect to an external service" permission for the Heddon Bush readings.
function checkHeddonBush() { CacheService.getScriptCache().remove("env2"); Logger.log(JSON.stringify(env_())); }
