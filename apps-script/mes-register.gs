/**
 * MES Applications Register – web app for the GV1 Reporting Dashboard (Pasture & fertiliser › MES applications).
 * Replaces the Clappia "MES Paddock Selection App".
 *
 * Set-up (once):
 *  1. Open the "MES Applications Register" Google Sheet (Drive › MES Documents) › Extensions › Apps Script.
 *  2. Paste this whole file in place of Code.gs and save.
 *  3. Deploy › New deployment › Web app · Execute as: Me · Who has access: Anyone › Deploy, and approve the permissions.
 *  4. Copy the web-app URL (ends in /exec) into MES_URL near the top of the MES section in gv1.html.
 *  Who gets the booking and cancellation emails is on the "Email people" tab (changed from GV1 › MES applications › Settings).
 *  5. Run setupWeeklyTrigger once (Run menu) for the Monday 7 am "Weekly MES Report" email.
 *
 * Sheet tabs it uses: Selections (one row per paddock selection), Cancelled (made the first time a paddock is unbooked), Settings (emails and rules), Grazing (optional
 * last-grazed / next-planned dates per paddock – GV4 pilot from the grazing board), Paddock areas and Loads progress
 * (formulas – Selections columns L, M, N and P are ARRAYFORMULAs, so this script only writes A–K, O and Q), Tabula loads (one row per
 * Tabula job with the litres spread – the real loads. Filled by the separate "Tabula daily read" script; this one only reads it).
 *
 * Updating: paste the new version over the old one, then Deploy › Manage deployments › (pencil) › Version: New version
 * › Deploy. The web-app URL stays the same.
 */
const ES_SITES = 'https://envdata.es.govt.nz/services/sites.ashx?f=soil-moisture.xml', HB_SITE = 'Heddon Bush';   // consent soil moisture site (condition 7)
// The irrigation status Eise's office form asks for (No / Pulse / Low Rate / Safe), from the Soil moisture layer behind Environment Southland's SouthMaps
const ES_RATING = 'https://maps.es.govt.nz/server/rest/services/Public/RiversRainfall/MapServer/0/query?where=' + encodeURIComponent("CommonName='Heddon Bush'") + '&outFields=Rating,Value,Date&returnGeometry=false&f=json';
const HB_MAX = 69;   // no MES when water-filled pores are above 69% at Heddon Bush (above "safe / low-rate / pulse irrigation")
const DASH_FC = 'https://script.google.com/macros/s/AKfycbyjpYbL9yBzKs-4a-VxgNqF_mKoF3cAbBNNUdag0_WjvvtFYA6d5LVkIm2jP1CWGTYI/exec?series=forecast&days=2';   // GV1 dashboard backend: hourly Yr (met.no) forecast for the farm
const WU_HOURLY = 'https://www.wunderground.com/hourly/nz/winton/date/';   // the Winton site in Eise's guide: rain for each of the coming hours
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
// Email people: Name | Company | Email | Send as (To / Copy) | On (Yes / No: bookings and cancellations) | Form emails (Yes / No)
function people_() {
  const s = sh_('Email people'); if (!s) return null;
  return s.getDataRange().getValues().slice(1).filter(r => EMAIL_RE.test(String(r[2]).trim())).map(r => ({name: String(r[0] || '').trim(), company: String(r[1] || '').trim(), email: String(r[2]).trim(), to: /^to$/i.test(String(r[3]).trim()), on: r[4] === true || /^yes$/i.test(String(r[4]).trim()), forms: r[5] === true || /^yes$/i.test(String(r[5] == null ? '' : r[5]).trim())}));
}
const EMAIL_RE = /^[^\s@,;<>"']+@[^\s@,;<>"']+\.[^\s@,;<>"']{2,}$/;
function num_(v, d) { return v === '' || v == null || isNaN(+v) ? d : +v; }
function settings_() {
  const m = {};
  sh_('Settings').getDataRange().getValues().slice(1).forEach(r => { if (r[0]) m[String(r[0]).trim()] = r[1]; });
  const P = people_(), on = P && P.filter(p => p.on), tos = on && on.filter(p => p.to), toL = on && (tos.length ? tos : on.slice(0, 1)), ccL = on && on.filter(p => toL.indexOf(p) < 0);
  return {
    to: on ? toL.map(p => p.email).join(',') : String(m['Email to'] || ''), cc: on ? ccL.map(p => p.email).join(',') : String(m['Email cc'] || ''),
    sentTo: on ? on.map(p => p.name || p.company).join(', ') : 'the people on the Settings tab', contractor: String(m['Spreading contractor'] || '').trim() || 'WasteCo', weekly: String(m['Weekly report to'] || m['Email to'] || ''),
    max: +m['Max applications per paddock per season'] || 2, gap: +m['Minimum days between applications'] || 62, tol: num_(m['Extra days tolerance'], 5), soon: num_(m['Get ready: grazing planned within (days)'], 5),
    window: +m['Grazing window (days after grazing)'] || 5, depth: +m['Application depth (mm)'] || 3.5,
    loadL: +m['Load size (litres)'] || 23000, target: +m['Target loads this season'] || 600,
    appFrom: md_(m['Application window from (MM-DD)'], '10-01'), appTo: md_(m['Application window to (MM-DD)'], '03-31'),
    maxDepth: +m['Consent max depth per application (mm)'] || 5,
    dashboard: String(m['Dashboard'] || '')
  };
}

// Selections: Season | Date selected | Farm | Block | Paddock | Application no. | Submitted by | Comments | Source | Record ID | Entered at
//             | Hectares (formula) | Est. loads (formula) | Actual loads (WasteCo, typed in) | Pre-checks ticked | Loads counted (formula) | Date MES went on
const SPREAD_COL = 17;   // Q
function isYmd_(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }
function rows_() {
  return sh_('Selections').getDataRange().getValues().slice(1).filter(r => r[1] && r[3]).map(r => {
    const o = {id: String(r[9] || ''), date: ymd_(r[1]), block: BLOCK[r[3]] || String(r[3]), blockName: r[3], pad: +r[4], by: r[6], comment: r[7],
      season: String(r[0] || ''), ha: r[11] === '' ? null : +r[11], counted: r[15] === '' ? null : +r[15]};
    if (r[13] !== '' && r[13] != null) o.loads = +r[13];
    const on = ymd_(r[SPREAD_COL - 1]); if (isYmd_(on)) o.on = on;
    return o;
  });
}
// The first empty row under the bookings. getLastRow() is no use here: the column formulas run to the bottom of the sheet.
function nextRow_(S, need) {
  const b = S.getRange(1, 2, S.getMaxRows(), 1).getValues(); let n = b.length; while (n > 1 && b[n - 1][0] === '') n--;
  const over = n + (need || 1) - S.getMaxRows(); if (over > 0) S.insertRowsAfter(S.getMaxRows(), over + 50);
  return n + 1;
}
// Real loads: this season's litres by month from the Tabula loads tab (Tabula job | Date MES went on | Paddock | Litres | …)
function tabula_(season) {
  const s = sh_('Tabula loads'); if (!s) return null;
  const o = {jobs: 0, litres: 0, last: '', months: {}, unmatched: 0, est: 0, estJobs: 0}, seen = {};
  s.getDataRange().getValues().slice(1).forEach(r => { const id = String(r[0] || '').trim(), d = ymd_(r[1]), l = +r[3] || 0; if (!id || seen[id] || !isYmd_(d) || season_(d) !== season) return; seen[id] = 1;
    if (l > 0) o.jobs++; o.litres += l; o.months[d.slice(0, 7)] = (o.months[d.slice(0, 7)] || 0) + l; if (d > o.last) o.last = d; if (l > 0 && !r[5]) o.unmatched++;
    if (l > 0 && String(r[6]).trim() === 'Estimated') { o.est += l; o.estJobs++; } });   // jobs known only from Tabula's emails, counted at the guide
  sh_('Settings').getDataRange().getValues().forEach(r => { if (String(r[0]).trim() === 'Tabula emails last read') o.readAt = r[1] instanceof Date ? Utilities.formatDate(r[1], TZ, 'yyyy-MM-dd HH:mm') : String(r[1]); });
  return o;
}
// The clock runs from the day MES went on where that is recorded, otherwise from the booked date
function lastOn_(rs) { return rs.map(r => r.on || r.date).sort().pop(); }
function tooSoon_(pad, last, st) { const n = st.gap + st.tol; return 'Paddock ' + pad + ' last had MES on ' + last + ' – it needs ' + st.gap + ' days (+' + st.tol + ' days tolerance, ' + n + ' in total), so it is next ready on ' + Utilities.formatDate(new Date(new Date(last + 'T12:00:00').getTime() + n * 864e5), TZ, 'EEE d MMM yyyy'); }
function inWin_(d, st) { const md = d.slice(5); return st.appFrom <= st.appTo ? (md >= st.appFrom && md <= st.appTo) : (md >= st.appFrom || md <= st.appTo); }

// Grazing: Farm/Block | Paddock | Last grazed | Next planned | As at | Source
function grazing_(farm) {
  const s = sh_('Grazing'); if (!s) return null;
  const v = s.getDataRange().getValues().slice(1).filter(r => r[1] && (!farm || (FARM[r[0]] || String(r[0])) === farm)); if (!v.length) return null;
  const pads = {}; let asAt = '', src = '';
  v.forEach(r => { pads[+r[1]] = [ymd_(r[2]), ymd_(r[3])]; if (ymd_(r[4]) > asAt) asAt = ymd_(r[4]); src = r[5] || src; });
  return {asAt: asAt, src: src || 'Grazing tab', pads: pads};
}

function doGet(e) {
  try {
    const st = settings_();
    if (e && e.parameter && e.parameter.action === 'status') return out_(status_(st));
    if (e && e.parameter && e.parameter.action === 'forms') return out_(forms_(st));
    if (e && e.parameter && e.parameter.action === 'env') return out_({ok: true, env: env_()});
    return out_(list_(st, false));   // open to anyone with this address: which paddocks and when, no names, comments or booking ids
  } catch (err) { return out_({ok: false, error: String(err)}); }
}
function list_(st, staff, farm) {
  return {ok: true, staff: staff, rows: rows_().filter(r => !farm || FARM[r.blockName] === farm).map(r => { const o = {date: r.date, block: r.block, pad: r.pad}; if (staff) { o.id = r.id; o.by = r.by; o.comment = r.comment; } if (r.loads != null) o.loads = r.loads; if (r.on) o.on = r.on; return o; }),
      grazing: grazing_(farm), tabula: farm ? null : tabula_(season_(Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'))),
      settings: {contractor: st.contractor, max: st.max, gap: st.gap, tol: st.tol, soon: st.soon, window: st.window, depth: st.depth, loadL: st.loadL, target: st.target, appFrom: st.appFrom, appTo: st.appTo, maxDepth: st.maxDepth}};
}
// Booking, unbooking, the date MES went on and the full list need a GV1 staff sign-in. The two forms don't: they are on a public page.
const STAFF_ONLY = ['add', 'addMany', 'cancel', 'spread', 'list'], SIGN_IN = {ok: false, signin: true, error: 'Refresh this page and sign in to the dashboard again, then try once more'};

// GV2, GV3 and GV4 have their own dashboards and sign-ins. A sign-in from one of them only sees and changes that farm's own paddocks; GV1's works as before.
const FARM_DASH = {GV2: 'https://script.google.com/macros/s/AKfycbwmZRIvb0Exk0LIHr0SzMayMvpLGSVht63G5sBzvSQea5xq2OVCWQgE1jVnXdRmN6YmzA/exec', GV3: 'https://script.google.com/macros/s/AKfycbyZH4Xx88GA3LD8kTsdu4F4zUBaW7ne28xiqld1pBoJOdvL9YFFZiUT7LZXIaBmspnZ/exec', GV4: 'https://script.google.com/macros/s/AKfycbz7Qt_bPKYFVVOKQiju2i3-A5W3QvX_QULnNfzT6BnlHqD4K3Ir9orRmVMHu1h8FQhnRg/exec'};
function farm_(b) { return b.farm == null || b.farm === 'GV1' ? '' : String(b.farm); }
function notMine_(b) {
  const f = farm_(b); if (!f) return '';
  if (b.action === 'addMany') return (b.items || []).some(it => FARM[String(it && it.blockName)] !== f) ? 'Only ' + f + ' paddocks can be booked from here' : '';
  if (b.action === 'add') return FARM[String(b.blockName)] !== f ? 'Only ' + f + ' paddocks can be booked from here' : '';
  const r = rows_().filter(x => x.id === String(b.id || ''))[0]; return r && FARM[r.blockName] !== f ? 'That booking belongs to another farm' : '';
}

function doPost(e) {
  let b; try { b = JSON.parse(e.postData.contents || '{}'); if (STAFF_ONLY.indexOf(b.action) >= 0 && !who_(b.tok, farm_(b))) return out_(SIGN_IN); if (b.action === 'list') return out_(list_(settings_(), true, farm_(b)));
    if (STAFF_ONLY.indexOf(b.action) >= 0) { const no = notMine_(b); if (no) return out_({ok: false, error: no}); } }
  catch (err) { return out_({ok: false, error: String(err)}); }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (b.action === 'addMany') return out_(booking_(b));
    if (b.action === 'cancel') return out_(cancel_(b));
    if (b.action === 'spread') return out_(spread_(b));
    if (b.action === 'officeForm') return out_(officeForm_(b));
    if (b.action === 'spreadCheck' || b.action === 'spreadDone') return out_(spreadForm_(b));
    if (b.action === 'setGet' || b.action === 'setSave') return out_(rules_(b));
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
    const last = lastOn_(same);
    if (last && days_(last, date) < st.gap + st.tol) return out_({ok: false, error: tooSoon_(pad, last, st)});
    const id = 'MES' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10);
    const no = same.length + 1;
    const S = sh_('Selections'), row = nextRow_(S);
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

// The same traffic lights as "Is it OK to apply MES today?" on the MES Application Info page
const HOL = ['2026-10-26','2026-12-25','2026-12-28','2027-01-01','2027-01-04','2027-02-08','2027-03-26','2027-03-29','2027-03-30','2027-10-25','2027-12-27','2027-12-28'];
function cond_(st, P) {
  const now = new Date(), t = Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), h = +Utilities.formatDate(now, TZ, 'H'), dow = +Utilities.formatDate(now, TZ, 'u') % 7, e = P.env || {}, L = [];
  const inW = inWin_(t, st);
  L.push([inW ? 'g' : 'r', 'Application season', inW ? 'Open (1 Oct – 31 Mar)' : 'Closed – MES only 1 Oct to 31 Mar']);
  const hol = HOL.indexOf(t) >= 0; L.push([dow === 0 || dow === 6 || hol ? 'r' : 'g', 'Working day', dow === 0 || dow === 6 ? 'Weekend – no MES' : hol ? 'Public holiday – no MES' : 'Weekday']);
  L.push([h >= 8 && h < 17 ? 'g' : 'a', 'Hours', h >= 8 && h < 17 ? 'Within 8 am – 5 pm' : 'Only between 8 am and 5 pm']);
  const r = e.rain24; L.push([r == null ? 'a' : r >= 20 ? 'r' : r >= 15 ? 'a' : 'g', 'Rain next 24 h', r == null ? 'No forecast' : r + ' mm' + (r >= 20 ? ' – no MES' : ' – under 20 mm')]);
  const hb = e.hb || {}, lim = e.hbMax || 69, m = hb.sm, so = hb.st;
  L.push([m == null ? 'a' : m > lim ? 'r' : m > lim - 3 ? 'a' : 'g', 'Soil moisture – Heddon Bush', m == null ? 'No reading' : m + '% water-filled pores' + (m > lim ? ' – above ' + lim + '%, too wet' : m > lim - 3 ? ' – close to the ' + lim + '% limit' : ' – under ' + lim + '%, OK')]);
  L.push([so == null ? 'a' : so <= 7 ? 'r' : 'g', 'Soil temperature – Heddon Bush', so == null ? 'No reading' : so + '°' + (so <= 7 ? ' – too cold' : ' – above 7°')]);
  const w = L.some(x => x[0] === 'r') ? 'r' : L.some(x => x[0] === 'a') ? 'a' : 'g';
  return {w: w, lights: L, asAt: Utilities.formatDate(now, TZ, 'EEE d MMM, h:mm a'), hbAt: hb.at || ''};
}

// Unbook one paddock: the row moves from Selections to the Cancelled tab (kept, with when, who and why).
// The people switched on for MES emails (the same as for a booking) are told it is cancelled, unless notify is false.
const CANCEL_HEAD = ['Season', 'Date selected', 'Farm', 'Block', 'Paddock', 'Application no. this season', 'Submitted by', 'Comments for Cleanways', 'Source', 'Record ID', 'Entered at', 'Pre-checks ticked', 'Cancelled at', 'Cancelled by', 'Reason'];
function cancel_(b) {
  const id = String(b.id || ''), by = String(b.by || '').trim().slice(0, 80), why = String(b.why || '').trim().slice(0, 500), S = sh_('Selections');
  if (!id || !by) return {ok: false, error: 'The booking and your name are needed'};
  const v = S.getDataRange().getValues(), k = v.findIndex((r, i) => i > 0 && String(r[9]) === id);
  if (k < 0) return {ok: false, error: 'That booking is no longer on the register – refresh the page'};
  const r = v[k], date = ymd_(r[1]), today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), season = season_(date);
  if (+r[4] !== parseInt(b.pad, 10) || date !== String(b.date || '').slice(0, 10)) return {ok: false, error: 'That booking has changed – refresh the page'};
  if (season !== season_(today)) return {ok: false, error: 'Only bookings from this season can be unbooked'};
  if (r[13] !== '' && r[13] != null) return {ok: false, error: 'Actual loads are recorded for this booking, so it has been spread'};
  if (isYmd_(ymd_(r[SPREAD_COL - 1]))) return {ok: false, error: 'MES is recorded as gone on for this booking – clear that date first if it is wrong'};
  const root = id.replace(/-\d+$/, ''), others = /-\d+$/.test(id) ? v.filter((x, i) => i > 0 && String(x[9]) !== id && String(x[9]).replace(/-\d+$/, '') === root).map(x => +x[4]) : [];
  let C = sh_('Cancelled');
  if (!C) { C = SpreadsheetApp.getActive().insertSheet('Cancelled', SpreadsheetApp.getActive().getNumSheets()); C.getRange(1, 1, 1, CANCEL_HEAD.length).setValues([CANCEL_HEAD]).setFontWeight('bold'); C.setFrozenRows(1); }
  const txt = x => typeof x === 'string' && /^[=+\-@]/.test(x) ? "'" + x : x;
  const at = S.getRange(k + 1, 11).getDisplayValue();   // as shown on the sheet (its own time zone isn't NZ)
  C.getRange(C.getLastRow() + 1, 1, 1, CANCEL_HEAD.length).setValues([[r[0], "'" + date, r[2], r[3], r[4], r[5], r[6], txt(r[7]), r[8], id, "'" + at, r[14], "'" + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), txt(by), txt(why)]]);
  SpreadsheetApp.flush();
  if (k === 1) { S.getRange(2, 1, 1, 11).clearContent(); S.getRange(2, 15).clearContent(); }   // row 2 holds the column formulas (L, M, N, P) – empty it instead of deleting it
  else S.deleteRow(k + 1);
  // renumber what is left on that paddock this season (1st, 2nd)
  S.getDataRange().getValues().map((x, i) => ({x: x, row: i + 1})).filter(o => o.row > 1 && o.x[1] && o.x[3] === r[3] && +o.x[4] === +r[4] && season_(ymd_(o.x[1])) === season)
    .sort((a, c) => ymd_(a.x[1]) < ymd_(c.x[1]) ? -1 : ymd_(a.x[1]) > ymd_(c.x[1]) ? 1 : a.row - c.row).forEach((o, i) => { if (+o.x[5] !== i + 1) S.getRange(o.row, 6).setValue(i + 1); });
  SpreadsheetApp.flush();
  const res = {ok: true, id: id, emailed: false};
  if (b.notify !== false) {   // the paddock is already unbooked by now, so an email problem is reported, not thrown
    try { const st = settings_(), E = cancelEmail_({contractor: st.contractor, pad: +r[4], block: String(r[3]), farm: String(r[2]), date: Utilities.formatDate(new Date(date + 'T12:00:00'), TZ, 'EEE d MMM yyyy'), by: by, why: why, others: others, at: at});
      if (st.to) { MailApp.sendEmail({to: st.to, cc: st.cc, subject: E.subject, htmlBody: E.html, name: 'Gladvale Farms'}); res.emailed = true; res.sentTo = st.sentTo; } else res.mailError = 'Nobody is switched on for MES emails'; }
    catch (err) { res.mailError = String(err).slice(0, 200); }
  }
  return res;
}

// Email text for an unbooked paddock (kept free of Google services so it can be previewed anywhere)
function cancelEmail_(o) {
  const esc = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;'), td = 'style="padding:6px 10px;border-bottom:1px solid #e5e7eb"';
  const row = (a, b) => '<tr><td ' + td + '><b>' + a + '</b></td><td ' + td + '>' + b + '</td></tr>';
  return {subject: 'CANCELLED: MES paddock ' + o.pad + ' – ' + o.block + ' (was booked from ' + o.date + ')',
    html: '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2328;max-width:720px"><p>Hi ' + esc(o.contractor) + ' team,</p>' +
      '<p>Please <b>do not apply MES to paddock ' + o.pad + '</b> (' + esc(o.block) + '). This booking is cancelled, so please take it off your list.</p>' +
      '<table style="border-collapse:collapse">' + row('Paddock', '<b style="font-size:16px">' + o.pad + '</b>') + row('Farm / block', esc(o.block) + (o.farm !== o.block ? ' (' + esc(o.farm) + ')' : '')) + row('Was booked from', esc(o.date)) + (o.why ? row('Reason', esc(o.why)) : '') + row('Cancelled by', esc(o.by)) + '</table>' +
      (o.others.length ? '<p>The rest of that booking still goes ahead: paddock' + (o.others.length > 1 ? 's ' : ' ') + o.others.join(', ') + '.</p>' : '') +
      '<p>If any MES has already gone on this paddock for this booking, please reply and tell us the date and loads.</p><p>Regards,<br>Gladvale Farms Limited</p></div>'};
}

// GV1 › MES applications › Settings: who gets the emails, and the rules. Needs a GV1 staff sign-in; only the manager sign-in or Dave can change them.
const RULES = {contractor: ['Spreading contractor'], gap: ['Minimum days between applications', 28, 200, 1], tol: ['Extra days tolerance', 0, 60, 1], max: ['Max applications per paddock per season', 1, 4, 1], window: ['Grazing window (days after grazing)', 1, 60, 1],
  soon: ['Get ready: grazing planned within (days)', 1, 60, 1], depth: ['Application depth (mm)', 0.5, 5, 0], loadL: ['Load size (litres)', 5000, 60000, 1], target: ['Target loads this season', 1, 5000, 1]};
function who_(tok, farm) {
  if (!/^[A-Za-z0-9-]{30,80}$/.test(String(tok || '')) || (farm && !Object.prototype.hasOwnProperty.call(FARM_DASH, farm))) return null;
  const r = JSON.parse(UrlFetchApp.fetch(farm ? FARM_DASH[farm] : DASH_FC.split('?')[0], {method: 'post', contentType: 'text/plain;charset=utf-8', payload: JSON.stringify({action: 'whoami', tok: tok}), muteHttpExceptions: true}).getContentText());
  return r && r.ok ? {name: String(r.name || ''), edit: r.role === 'manager' || /^(dave|david) lindsay$/i.test(String(r.name || '').trim())} : null;
}
function rules_(b) {
  const me = who_(b.tok); if (!me) return {ok: false, signin: true, error: 'Sign in to GV1 to see the MES settings'};
  const show = () => { const st = settings_(), o = {}; Object.keys(RULES).forEach(k => { o[k] = st[k]; }); return {ok: true, edit: me.edit, formsTest: FORMS_TEST, people: people_() || [], rules: o, fixed: {appFrom: st.appFrom, appTo: st.appTo, maxDepth: st.maxDepth}}; };
  if (b.action === 'setGet') return show();
  if (!me.edit) return {ok: false, error: 'Only Dave or the manager sign-in can change the MES settings'};
  const old = show(), text = x => { const t = String(x == null ? '' : x).trim().slice(0, 80); return /^[=+\-@]/.test(t) ? t.slice(1) : t; }, log = [], seen = {}, ppl = [];
  for (const p of (Array.isArray(b.people) ? b.people : []).slice(0, 20)) {
    const e = String(p.email || '').trim(); if (!EMAIL_RE.test(e) || e.length > 120 || /^[=+\-]/.test(e)) return {ok: false, error: '"' + e.slice(0, 60) + '" is not an email address'};
    if (seen[e.toLowerCase()]) return {ok: false, error: e + ' is on the list twice'}; seen[e.toLowerCase()] = 1;
    const was = old.people.filter(x => x.email.toLowerCase() === e.toLowerCase())[0];
    ppl.push({name: text(p.name), company: text(p.company), email: e, to: !!p.to, on: !!p.on, forms: p.forms === undefined ? !!(was && was.forms) : !!p.forms});
  }
  const val = {}, q = b.rules || {};
  for (const k of Object.keys(RULES)) { const d = RULES[k];
    if (k === 'contractor') { val[k] = text(q[k]); if (!val[k]) return {ok: false, error: 'Enter the contractor\'s name'}; continue; }
    const n = Number(q[k]); if (q[k] === '' || q[k] == null || isNaN(n) || n < d[1] || n > d[2] || (d[3] && n !== Math.round(n))) return {ok: false, error: d[0] + ' has to be ' + d[1] + ' to ' + d[2]}; val[k] = n; }
  if (val.depth > old.fixed.maxDepth) return {ok: false, error: 'The consent limit is ' + old.fixed.maxDepth + ' mm per application'};
  const line = p => (p.name || '–') + ' (' + p.email + ', ' + (p.to ? 'To' : 'Copy') + ', ' + (p.on ? 'on' : 'off') + ', forms ' + (p.forms ? 'on' : 'off') + ')', A = old.people.map(line).join('; '), Z = ppl.map(line).join('; ');
  if (A !== Z || JSON.stringify(old.people) !== JSON.stringify(ppl)) {
    let E = sh_('Email people'); if (!E) { E = SpreadsheetApp.getActive().insertSheet('Email people', SpreadsheetApp.getActive().getNumSheets()); E.setFrozenRows(1); }
    E.getRange(1, 1, Math.max(E.getLastRow(), 1), 6).clearContent();
    E.getRange(1, 1, ppl.length + 1, 6).setValues([['Name', 'Company', 'Email', 'Send as', 'On', 'Form emails']].concat(ppl.map(p => [p.name, p.company, p.email, p.to ? 'To' : 'Copy', p.on ? 'Yes' : 'No', p.forms ? 'Yes' : 'No'])));
    log.push(['Email people', A, Z]);
  }
  const S = sh_('Settings'), v = S.getDataRange().getValues();
  Object.keys(RULES).forEach(k => { if (val[k] === old.rules[k]) return; let i = v.findIndex(r => String(r[0]).trim() === RULES[k][0]); if (i < 0) { i = S.getLastRow(); S.getRange(i + 1, 1).setValue(RULES[k][0]); }
    S.getRange(i + 1, 2).setValue(val[k]); log.push([RULES[k][0], old.rules[k], val[k]]); });
  if (log.length) { let C = sh_('Settings changes'); if (!C) { C = SpreadsheetApp.getActive().insertSheet('Settings changes', SpreadsheetApp.getActive().getNumSheets()); C.getRange(1, 1, 1, 5).setValues([['When', 'Who', 'Setting', 'Was', 'Now']]).setFontWeight('bold'); C.setFrozenRows(1); }
    const at = "'" + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); C.getRange(C.getLastRow() + 1, 1, log.length, 5).setValues(log.map(x => [at, text(me.name), x[0], x[1], x[2]])); }
  SpreadsheetApp.flush();
  const now = show(); now.saved = log.length; return now;
}

// The day MES actually went on (from WasteCo's Tabula record): column Q, or empty to clear it
function spread_(b) {
  const id = String(b.id || ''), by = String(b.by || '').trim().slice(0, 80), on = String(b.on || '').slice(0, 10), S = sh_('Selections');
  if (!id || !by) return {ok: false, error: 'The booking and your name are needed'};
  const v = S.getDataRange().getValues(), k = v.findIndex((r, i) => i > 0 && String(r[9]) === id);
  if (k < 0) return {ok: false, error: 'That booking is no longer on the register – refresh the page'};
  const r = v[k], date = ymd_(r[1]), today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  if (+r[4] !== parseInt(b.pad, 10) || date !== String(b.date || '').slice(0, 10)) return {ok: false, error: 'That booking has changed – refresh the page'};
  if (on) {
    if (!isYmd_(on) || on > today) return {ok: false, error: 'The date MES went on can\'t be in the future'};
    if (on < date) return {ok: false, error: 'That is before the paddock was booked (' + date + ')'};
    if (season_(on) !== season_(date)) return {ok: false, error: 'That date is in a different season from the booking'};
  }
  if (S.getMaxColumns() < SPREAD_COL) S.insertColumnsAfter(S.getMaxColumns(), SPREAD_COL - S.getMaxColumns());
  if (!S.getRange(1, SPREAD_COL).getValue()) S.getRange(1, SPREAD_COL).setValue('Date MES went on').setFontWeight('bold');
  S.getRange(k + 1, SPREAD_COL).setValue(on ? "'" + on : '').setNote(on ? 'Entered by ' + by + ', ' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm') : '');
  SpreadsheetApp.flush();
  return {ok: true, id: id, on: on};
}

// One booking = several paddocks in the order WasteCo should do them; one email with a map and the season's loads
function booking_(b) {
  const items = (b.items || []).slice(0, 30), date = String(b.date || '').slice(0, 10), by = String(b.by || '').trim().slice(0, 80);
  const comment = String(b.comment || '').trim().slice(0, 1000), checks = String(b.checks || '').slice(0, 500);
  if (!items.length || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !by) return {ok: false, error: 'Paddocks, date and name are needed'};
  const st = settings_(), season = season_(date), all = rows_();
  if (!inWin_(date, st)) return {ok: false, error: 'MES can only be applied ' + st.appFrom + ' to ' + st.appTo + ' (consent condition 12)'};
  const seen = {}, rows = [];
  for (const it of items) {
    const bn = String(it.blockName || ''), pad = parseInt(it.pad, 10);
    if (!BLOCK[bn] || !pad) return {ok: false, error: 'Unknown paddock ' + it.pad};
    const key = bn + '|' + pad; if (seen[key]) return {ok: false, error: 'Paddock ' + pad + ' is in the booking twice'}; seen[key] = 1;
    const same = all.filter(r => r.blockName === bn && r.pad === pad && season_(r.date) === season);
    if (same.length >= st.max) return {ok: false, error: 'Paddock ' + pad + ' already has ' + st.max + ' MES applications this season'};
    const last = lastOn_(same);
    if (last && days_(last, date) < st.gap + st.tol) return {ok: false, error: tooSoon_(pad, last, st)};
    rows.push({bn: bn, pad: pad, no: same.length + 1, ha: +it.ha || 0});
  }
  const S = sh_('Selections'), stamp = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), bid = 'MES' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss');
  let row = nextRow_(S, rows.length);
  rows.forEach((r, i) => {
    const com = (rows.length > 1 ? '#' + (i + 1) + ' of ' + rows.length + ' in booking ' + bid + '. ' : '') + comment;
    S.getRange(row, 1, 1, 11).setValues([[season, "'" + date, FARM[r.bn], r.bn, r.pad, r.no, by, com, String(b.source || 'Dashboard'), bid + '-' + (i + 1), "'" + stamp]]);
    if (checks) S.getRange(row, 15).setValue(checks);
    row++;
  });
  SpreadsheetApp.flush();
  const prog = status_(st), lm3 = st.loadL / 1000;
  const list = rows.map((r, i) => ({i: i + 1, block: r.bn, farm: FARM[r.bn], pad: r.pad, ha: r.ha, m3: Math.round(r.ha * st.depth * 10), loads: Math.round(r.ha * st.depth * 10 / lm3 * 10) / 10, no: r.no}));
  const maps = (b.maps || []).filter(m => m && m.png).slice(0, 4), inline = {}, attach = [];
  maps.forEach((m, k) => { const blob = Utilities.newBlob(Utilities.base64Decode(m.png), 'image/png', 'MES map ' + (m.name || k + 1) + '.png'); inline['map' + k] = blob; attach.push(blob); });
  const E = bookingEmail_({list: list, date: Utilities.formatDate(new Date(date + 'T12:00:00'), TZ, 'EEE d MMM yyyy'), by: by, comment: comment, checks: checks, st: st, prog: prog,
    maps: maps.map((m, k) => ({cid: 'map' + k, name: m.name})), cond: cond_(st, prog), links: {register: SpreadsheetApp.getActive().getUrl(), info: 'https://www.gladvalefarms.co.nz/mes-application-info.html'}});
  if (st.to) MailApp.sendEmail({to: st.to, cc: st.cc, subject: E.subject, htmlBody: E.html, inlineImages: inline, attachments: attach, name: 'Gladvale Farms'});
  return {ok: true, id: bid, count: rows.length, emailed: !!st.to, sentTo: st.to ? st.sentTo : ''};
}

// Email text for a booking (kept free of Google services so it can be previewed anywhere)
function bookingEmail_(o) {
  const st = o.st, P = o.prog, T = o.list.reduce((a, r) => ({ha: a.ha + r.ha, m3: a.m3 + r.m3, loads: a.loads + r.loads}), {ha: 0, m3: 0, loads: 0});
  const esc = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;'), r1 = v => Math.round(v * 10) / 10, ML = l => (Math.round(l * st.loadL / 1e4) / 100).toFixed(2);
  const td = 'style="padding:6px 10px;border-bottom:1px solid #e5e7eb"', th = 'style="padding:6px 10px;text-align:left;background:#f3f4f6;font-size:12px;color:#4b5563"';
  const blocks = [...new Set(o.list.map(r => r.block))];
  const C = o.cond, COL = {g: '#43a047', a: '#f9a825', r: '#e53935'}, BG = {g: '#e8f5e9', a: '#fff8e1', r: '#ffebee'};
  const h2 = t => '<h3 style="margin:22px 0 8px;font-size:17px;color:#1f2328">' + t + '</h3>';
  const condH = !C ? '' : h2('Is it OK to apply MES today?') +
    '<div style="padding:10px 14px;border-radius:8px;background:' + BG[C.w] + ';border-left:6px solid ' + COL[C.w] + '"><b style="font-size:16px">' + ({g: 'Good to go today', a: 'Check before booking', r: 'Not today'})[C.w] + '</b><br><span style="font-size:12px;color:#6b7280">As at ' + esc(C.asAt) + (C.hbAt ? ' · Heddon Bush reading ' + esc(C.hbAt) : '') + '</span></div>' +
    '<table style="border-collapse:collapse;width:100%;margin-top:6px">' + C.lights.map(x => '<tr><td style="padding:6px 8px;width:18px;border-bottom:1px solid #f0f0f0"><span style="display:inline-block;width:14px;height:14px;border-radius:7px;background:' + COL[x[0]] + '"></span></td><td style="padding:6px 8px;border-bottom:1px solid #f0f0f0"><b>' + esc(x[1]) + '</b></td><td style="padding:6px 8px;border-bottom:1px solid #f0f0f0;color:#374151">' + esc(x[2]) + '</td></tr>').join('') + '</table>' +
    '<p style="font-size:12px;color:#6b7280">Soil moisture and temperature are live from Environment Southland\'s Heddon Bush site (consent condition 7: no MES above 69% water-filled pores). Rain is the next 24 hours at Winton, from Weather Underground.</p>';
  const mon = k => ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4), PT = P.total, pct = Math.min(100, PT.loads / st.target * 100);
  const kpi = (l, v, sub) => '<td style="padding:8px 10px;background:#fff;border-radius:6px;width:50%;vertical-align:top"><div style="font-size:12px;color:#6b7280">' + l + '</div><div style="font-size:20px;font-weight:700">' + v + '</div><div style="font-size:12px;color:#6b7280">' + sub + '</div></td>';
  const sd = new Date(P.season.slice(0, 4) + '-' + (st.appFrom || '10-01') + 'T12:00:00'), wk = Math.max(0, (Date.now() - sd) / 6048e5), avg = wk >= 1 ? PT.loads / wk : null;
  const progH = h2('Loads carted this season') +
    '<p style="font-size:13px;color:#4b5563;margin:0 0 8px">' + esc(P.season) + ' season · target ' + st.target + ' loads (' + ML(st.target) + ' million litres) by ' + esc(P.endNice || P.end) + ' · ' + st.loadL.toLocaleString('en-NZ') + ' L per load. Counted from the litres on the Tabula job records' + (P.tabula && P.tabula.last ? ', up to ' + P.tabula.last.split('-').reverse().join('/') : '') + (P.tabula && P.tabula.estJobs ? '. About ' + Math.round(P.tabula.estLoads) + ' of these loads are estimates, from ' + P.tabula.estJobs + ' job' + (P.tabula.estJobs > 1 ? 's' : '') + ' waiting for the real litres' : '') + '. This booking is added once it is spread.</p>' +
    '<div style="height:12px;background:#e5e7eb;border-radius:6px;overflow:hidden"><div style="height:12px;width:' + pct.toFixed(1) + '%;background:#2e7d32"></div></div>' +
    '<table style="width:100%;border-collapse:separate;border-spacing:8px 0;margin:10px -8px 0"><tr>' +
    '<td style="width:50%;vertical-align:top;background:#f6f4f1;border-radius:8px;padding:8px"><div style="font-size:11px;font-weight:700;color:#9E0F2A;text-transform:uppercase;margin:0 0 6px">So far this season</div><table style="width:100%;border-collapse:separate;border-spacing:4px"><tr>' + kpi('Carted so far', Math.round(PT.loads) + ' loads', ML(PT.loads) + ' million litres · ' + PT.pads + ' paddocks · ' + PT.ha + ' ha') + kpi('Averaged so far', avg != null ? Math.round(avg) + ' loads' : '–', avg != null ? 'a week since 1 Oct (' + r1(wk) + ' wks)' : 'Season not started') + '</tr></table></td>' +
    '<td style="width:50%;vertical-align:top;background:#f6f4f1;border-radius:8px;padding:8px"><div style="font-size:11px;font-weight:700;color:#9E0F2A;text-transform:uppercase;margin:0 0 6px">To reach ' + st.target + ' loads by ' + esc(P.endNice || P.end) + '</div><table style="width:100%;border-collapse:separate;border-spacing:4px"><tr>' + kpi('Still to go', Math.round(P.left) + ' loads', ML(P.left) + ' million litres') + kpi('Needed per week', P.perWeek != null ? Math.ceil(P.perWeek) + ' loads' : '–', 'a week · ' + (P.weeksLeft != null ? P.weeksLeft + ' weeks left' : '')) + '</tr></table></td>' +
    '</tr></table>' +
    '<table style="border-collapse:collapse;width:100%;margin-top:8px"><tr><th ' + th + '>Month</th><th ' + th + '>Paddocks</th><th ' + th + '>Hectares</th><th ' + th + '>Loads</th><th ' + th + '>Litres</th></tr>' +
    (P.months || []).map(x => '<tr><td ' + td + '>' + mon(x.month) + '</td><td ' + td + '>' + x.pads + '</td><td ' + td + '>' + x.ha + '</td><td ' + td + '><b>' + Math.round(x.loads) + '</b></td><td ' + td + '>' + ML(x.loads) + ' million litres</td></tr>').join('') +
    '<tr><td ' + td + '><b>Season to date</b></td><td ' + td + '><b>' + PT.pads + '</b></td><td ' + td + '><b>' + PT.ha + '</b></td><td ' + td + '><b>' + Math.round(PT.loads) + '</b></td><td ' + td + '><b>' + ML(PT.loads) + ' million litres</b></td></tr></table>';
  const subject = 'MES paddocks – ' + blocks.join(' & ') + ' – ' + o.list.map(r => r.pad).join(', ') + ' (from ' + o.date + ')';
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2328;max-width:720px">' +
    '<p>Hi ' + esc(st.contractor) + ' team,</p><p>Please apply MES to the following paddock' + (o.list.length > 1 ? 's, in this order' : '') + ', starting <b>' + esc(o.date) + '</b>:</p>' +
    '<table style="border-collapse:collapse;width:100%"><tr><th ' + th + '>Order</th><th ' + th + '>Farm / block</th><th ' + th + '>Paddock</th><th ' + th + '>Area</th><th ' + th + '>≈ m³ at ' + st.depth + ' mm</th><th ' + th + '>≈ loads</th><th ' + th + '>Application</th></tr>' +
    o.list.map(r => '<tr><td ' + td + '><b>' + r.i + '</b></td><td ' + td + '>' + esc(r.block) + (r.farm !== r.block ? ' <span style="color:#6b7280">(' + r.farm + ')</span>' : '') + '</td><td ' + td + '><b style="font-size:16px">' + r.pad + '</b></td><td ' + td + '>' + r.ha.toFixed(2) + ' ha</td><td ' + td + '>' + r.m3 + '</td><td ' + td + '>' + r.loads + '</td><td ' + td + '>' + (r.no === 1 ? '1st' : '2nd') + ' of ' + st.max + ' this season</td></tr>').join('') +
    '<tr><td ' + td + '></td><td ' + td + '><b>Total</b></td><td ' + td + '><b>' + o.list.length + ' paddock' + (o.list.length > 1 ? 's' : '') + '</b></td><td ' + td + '><b>' + r1(T.ha) + ' ha</b></td><td ' + td + '><b>' + Math.round(T.m3) + '</b></td><td ' + td + '><b>' + Math.round(T.loads) + '</b></td><td ' + td + '></td></tr></table>' +
    '<p style="font-size:12px;color:#6b7280">Loads at ' + st.depth + ' mm (' + st.depth * 10 + ' m³/ha) and ' + (st.loadL / 1000) + ' m³ (' + st.loadL.toLocaleString('en-NZ') + ' L) per load.</p>' +
    o.maps.map(m => '<p style="margin:14px 0 4px"><b>Map – ' + esc(m.name) + '</b> (booked paddocks in blue, numbered in order)</p><img src="cid:' + m.cid + '" alt="MES map ' + esc(m.name) + '" style="width:100%;max-width:720px;border:1px solid #e5e7eb;border-radius:6px">').join('') +
    (o.comment ? '<p style="margin-top:14px"><b>Comments:</b> ' + esc(o.comment) + '</p>' : '') +
    (o.checks ? '<p><b>Checked by the farm before booking:</b><br>' + o.checks.split('; ').map(c => '✔ ' + esc(c)).join('<br>') + '</p>' : '') +
    condH + progH +
    '<p>Selected by ' + esc(o.by) + '.</p><p>Regards,<br>Gladvale Farms Limited</p>' +
    '<p style="font-size:12px;color:#6b7280"><a href="' + o.links.info + '">MES Application Info</a> · <a href="' + o.links.register + '">MES register</a></p></div>';
  return {subject: subject, html: html};
}

// ?action=status – for the MES Application Info web page: today's conditions and the season's loads progress (no names or comments)
function status_(st) {
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), S = season_(today);
  const rows = rows_().filter(r => season_(r.date) === S), M = {}, T = tabula_(S), mk = k => M[k] = M[k] || {pads: 0, ha: 0, loads: 0};
  let pads = 0, ha = 0, loads = 0;   // real loads: only paddocks Tabula shows MES on, in the month it went on
  rows.filter(r => r.loads > 0).forEach(r => { const m = mk((r.on || r.date).slice(0, 7)), h = r.ha || 0; m.pads++; m.ha += h; pads++; ha += h; if (!T) { m.loads += r.loads; loads += r.loads; } });
  if (T) Object.keys(T.months).forEach(k => { const l = T.months[k] / st.loadL; mk(k).loads += l; loads += l; });
  const y0 = +S.slice(0, 4), end = (st.appTo < st.appFrom ? y0 + 1 : y0) + '-' + st.appTo, start = y0 + '-' + st.appFrom;
  const from = today < start ? start : today, daysLeft = Math.max(0, days_(from, end) + 1), weeks = daysLeft / 7, left = Math.max(0, st.target - loads);
  const env = env_();
  return {ok: true, asAt: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), season: S, end: end, actual: true, tabula: T && {jobs: T.jobs, last: T.last, readAt: T.readAt || '', estJobs: T.estJobs, estLoads: Math.round(T.est / st.loadL * 10) / 10},
    settings: {depth: st.depth, loadL: st.loadL, target: st.target, appFrom: st.appFrom, appTo: st.appTo, max: st.max, gap: st.gap, tol: st.tol, window: st.window},
    months: Object.keys(M).sort().map(k => ({month: k, pads: M[k].pads, ha: Math.round(M[k].ha * 10) / 10, loads: Math.round(M[k].loads * 10) / 10})),
    total: {pads: pads, ha: Math.round(ha * 10) / 10, loads: Math.round(loads * 10) / 10}, left: Math.round(left * 10) / 10,
    weeksLeft: Math.round(weeks * 10) / 10, perWeek: weeks > 0 ? Math.round(left / weeks * 10) / 10 : null, env: env,
    endNice: Utilities.formatDate(new Date(end + 'T12:00:00'), TZ, 'EEE d MMM')};
}

// Heddon Bush soil moisture + soil temperature (Environment Southland, live) and the 24 h rain forecast (from the GV1 dashboard backend)
function env_() {
  const c = CacheService.getScriptCache(), hit = c.get('env4');
  if (hit) return JSON.parse(hit);
  const env = {hb: null, rain24: null, hbMax: HB_MAX, err: []}; let rating = null;
  try { const f = JSON.parse(UrlFetchApp.fetch(ES_RATING, {muteHttpExceptions: true}).getContentText()).features || [], a = f.length ? f[0].attributes : null; rating = a && a.Rating ? String(a.Rating).slice(0, 40) : null; if (!rating) env.err.push('No SouthMaps status'); } catch (err) { env.err.push('SouthMaps: ' + String(err).slice(0, 200)); }
  try {
    const r = UrlFetchApp.fetch(ES_SITES, {muteHttpExceptions: true, headers: {'User-Agent': 'Mozilla/5.0 (GladvaleFarms MES)', 'Accept': 'application/json,*/*'}});
    if (r.getResponseCode() !== 200) env.err.push('ES HTTP ' + r.getResponseCode());
    const j = JSON.parse(r.getContentText());
    const s = (j.sites || []).filter(x => String(x.name).indexOf(HB_SITE) >= 0)[0];
    if (s) { const f = n => { const x = (s.fields || []).filter(y => y.text === n)[0]; const v = x ? Number(x.value) : NaN; return isNaN(v) ? null : v; };
      env.hb = {name: s.name, sm: f('Soil Moisture'), st: f('Soil Temperature'), at: s.dataTo, rating: rating}; }
    else env.err.push('Heddon Bush not in ES list');
  } catch (err) { env.err.push('ES: ' + String(err).slice(0, 200)); }
  try { const d = JSON.parse(UrlFetchApp.fetch(DASH_FC, {muteHttpExceptions: true}).getContentText()), now = Date.now();
    if (d && d.pts) env.rain24 = Math.round(d.pts.filter(p => p[0] >= now && p[0] < now + 864e5).reduce((a, p) => a + (+p[2] || 0), 0) * 10) / 10;
    else env.err.push('Rain: no forecast'); } catch (err) { env.err.push('Rain: ' + String(err).slice(0, 200)); }
  env.winton = winton_(env); if (env.winton != null) env.rain24 = env.winton;   // Winton first (David, 22 Dec 2026); the farm forecast only fills in for the lights if that site can't be read
  if (env.hb || env.rain24 != null) c.put('env4', JSON.stringify(env), 900);
  return env;
}

// Rain at Winton for the next 24 hours, in mm: the hourly amounts on Weather Underground's Winton pages for today and tomorrow, added up
function winton_(env) {
  try {
    const day = n => Utilities.formatDate(new Date(Date.now() + n * 864e5), TZ, 'yyyy-MM-dd'), H = +Utilities.formatDate(new Date(), TZ, 'H'), mm = [];
    UrlFetchApp.fetchAll([0, 1].map(n => ({url: WU_HOURLY + day(n), muteHttpExceptions: true}))).forEach((r, n) => {
      if (r.getResponseCode() !== 200) throw new Error('HTTP ' + r.getResponseCode());
      const h = r.getContentText(), b = h.slice(h.indexOf('<tbody'), h.indexOf('</tbody'));
      b.split('</tr>').forEach(t => { const c = (t.match(/<td[\s\S]*?<\/td>/g) || []).map(x => x.replace(/<[^>]*>/g, '').trim()), t0 = (c[0] || '').match(/^(\d+):\d+ (am|pm)/i), hr = t0 ? +t0[1] % 12 + (/pm/i.test(t0[2]) ? 12 : 0) : 0, m = c.length > 5 && c[5].match(/^([\d.]+)\s*(mm|cm|in)/); if (m && (n || hr >= H)) mm.push(+m[1] * (m[2] === 'in' ? 25.4 : m[2] === 'cm' ? 10 : 1)); });
    });
    if (mm.length < 20) throw new Error('only ' + mm.length + ' hours');
    return Math.round(mm.slice(0, 24).reduce((a, x) => a + x, 0) * 10) / 10;
  } catch (err) { env.err.push('Winton: ' + String(err).slice(0, 200)); return null; }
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
function checkHeddonBush() { CacheService.getScriptCache().remove("env4"); Logger.log(JSON.stringify(env_())); }

// ---- The two MES forms on the MES Application Info page (Eise Venter, LEI, 22 Dec 2026: Rule 38 permitted activity)
// Dispatcher form: once a day before any MES. Spreader form: before each application, then the litres when finished.
// officeAsk_ and spreadAsk_ hold every question, in Eise's order. The page and the emails both show these same lists, so they always match.
// auto: true = filled in by a live reading or the register, shown with where it came from, and nobody can change it. Every other answer starts at Yes. Any No means stop.
// Live since 22 December 2026 (Dave). Set FORMS_TEST back to true to try something: entries are then marked Test, nothing is counted or marked as spread,
// and the emails only go to Dave. Rows marked Test are left out of everything while it is false.
const FORMS_TEST = false;
const OFFICE_HEAD = ['Entered at', 'Date', 'Soil moisture (% water-filled pores, Heddon Bush)', 'Soil temperature (°C, Heddon Bush)', 'Rain forecast next 24 h (mm, Winton)', 'Heddon Bush reading at', 'Readings', 'No hazardous substance or waste', 'No human effluent treatment waste', 'MES allowed', 'Why not', 'Dispatcher', 'Test', 'Soil moisture status (SouthMaps)', 'Project', 'Customer', 'Emailed to', 'No MES from 5 pm to 8 am (consented only)', 'In season, not a weekend or public holiday (consented only)'];
// Two types of spreading. The dispatcher picks one for the day and the driver's questions, litres and paddock list follow it (Dave, 23 Dec 2026).
// Permitted = Rule 38 of the regional plan. Consented = discharge permit 20181437-01-V1, the conditions are in the comments below. It is kept in the Project column.
const TYPES = {permitted: {name: 'Permitted activity', short: 'permitted', project: 'SPM - MES Spreading as Permitted Activity', limit: 10}, consented: {name: 'Consented activity', short: 'consented', project: 'SPM - MES Spreading as Consented Activity', limit: 5}};
const type_ = x => /consented/i.test(String(x || '')) ? 'consented' : 'permitted';
const YEAR_MM = 10, YEAR_N = 150, N_M3 = 1.155;   // condition 4: 10 mm a year; condition 5 and Rule 38: 150 kg N/ha from 1 July to 30 June; kg of nitrogen in a m3 of MES, the usual test as on GV1
// Condition 1: only the MES Application Area on the plan in the MES Operational Management Plan (GV2 and GV3, outside the high nitrate area buffer). Hamilton and Preston are not on it.
const onConsent_ = (blockName, pad) => /^GV[23]$/.test(blockName) && !(pad <= 19 || (pad >= 34 && pad <= 48) || (pad >= 200 && pad <= 213));
const CUSTOMER = 'Gladvale Farms', O_MAIL = 16;
const CODE = {'Hamilton Block': 'HB', 'Kincaid Block': 'KB', 'Preston Block': 'PB', 'Ritchies Block': 'RB'};
const RATE_MAX = 5;   // mm in one application: the most we want (Dave, 23 Dec 2026: 3.5 is the average, under 5 leaves room for a second pass). It is also the most the consent allows
const SPREAD_Q = ['No visible remains: solid animal waste or vegetative material containing animal excrement', 'No visible remains: vegetative material', '200 m from dwellings and places of assembly', '100 m from bores and water abstraction points', '20 m from the property boundary', '20 m from natural surface water courses', '20 m from artificial water courses', '20 m from wetlands', 'Application rate 5 mm or less', 'No uncontrolled spills'];
const SPREAD_HEAD = ['Form', 'Entered at', 'Date', 'Farm / block', 'Paddock', 'Booking (Record ID)', 'Application no.', 'Last MES on this paddock'].concat(SPREAD_Q, ['No more than 2 this season (checked)', 'Two months since the last (checked)', 'OK to spread', 'Why not', 'Driver', 'Litres spread', 'Paddock finished', 'Anything to report', 'Finished at', 'Test', 'Farm code', 'Hectares', 'Rate worked out (mm)', 'Project', 'Customer', 'Emailed to', 'Dispatcher form allows MES (checked)', 'Average depth 10 mm or less (Rule 38)', 'No animals in the paddock (consented only)', 'No soil cracks over 10 mm (consented only)', 'Between 8 am and 5 pm (consented only)', 'On the consented land (consented only)', 'Room left this year: nitrogen, and depth if consented (checked)']);
const S_OK = 20, S_LIT = 23, S_RATE = 30, S_PROJ = 31, S_MAIL = 33;   // columns (from 0) of "OK to spread" and "Litres spread"
function now_(f) { return Utilities.formatDate(new Date(), TZ, f || 'yyyy-MM-dd HH:mm'); }
function formSheet_(name, head) {
  let s = sh_(name);
  if (s) { if (s.getLastColumn() < head.length) { if (s.getMaxColumns() < head.length) s.insertColumnsAfter(s.getMaxColumns(), head.length - s.getMaxColumns()); s.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setWrap(true); } return s; }
  s = SpreadsheetApp.getActive().insertSheet(name, SpreadsheetApp.getActive().getNumSheets());
  s.getRange(1, 1, s.getMaxRows(), Math.min(head.length, s.getMaxColumns())).setNumberFormat('@');
  if (s.getMaxColumns() < head.length) s.insertColumnsAfter(s.getMaxColumns(), head.length - s.getMaxColumns());
  s.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setWrap(true); s.setFrozenRows(1); return s;
}
function formRows_(name) { const s = sh_(name); return s ? s.getDataRange().getDisplayValues().slice(1).filter(r => r[0]) : []; }
function clean_(x, n) { const t = String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n || 80); return /^[=+\-@]/.test(t) ? t.slice(1) : t; }
function officeToday_() { const t = now_('yyyy-MM-dd'), r = formRows_('Dispatcher forms').filter(x => x[1] === t && (FORMS_TEST || x[12] !== 'Test')).pop(); return r ? {allowed: r[9] === 'Yes', at: r[0].slice(11), why: r[10], type: type_(r[14])} : null; }

// Booked paddocks still to do: no loads in Tabula yet, or a Tabula job still in progress
function todo_(st) {
  const S = season_(now_('yyyy-MM-dd')), all = rows_().filter(r => season_(r.date) === S), prog = {}, open = {}, done = {};
  formRowsTab_().forEach(r => { if (/progress/i.test(r[6])) prog[r[5]] = 1; });
  formRows_('Spreader forms').forEach(r => { if (r[S_OK] !== 'Yes' || (!FORMS_TEST && r[27] === 'Test')) return; if (r[S_LIT + 1] === 'Yes') { delete open[r[5]]; done[r[5]] = 1; } else open[r[5]] = {form: r[0], at: r[1], spread: r[S_LIT], type: type_(r[S_PROJ])}; });
  const out = all.filter(r => prog[r.id] || open[r.id] || !(r.loads > 0 || done[r.id])).map(r => {
    const same = all.filter(x => x.block === r.block && x.pad === r.pad), no = same.slice().sort((a, b) => a.date < b.date ? -1 : 1).indexOf(r) + 1;
    const last = same.filter(x => x !== r).map(x => x.on || (x.loads > 0 ? x.date : '')).filter(Boolean).sort().pop() || '';
    // what this paddock has had this year from its other bookings, in mm
    const mm = r.ha ? Math.round(same.filter(x => x !== r).reduce((a, x) => a + (x.loads > 0 ? x.loads : x.on ? x.counted || 0 : 0), 0) * st.loadL / r.ha / 1e3) / 10 : null;
    return {id: r.id, mm: mm, block: r.block, blockName: r.blockName, pad: r.pad, date: r.date, no: no, ha: r.ha, last: last, state: prog[r.id] ? 'progress' : 'booked', open: open[r.id] || null};
  });
  if (FORMS_TEST) out.push({id: 'TEST', block: 'ham', blockName: 'Hamilton Block', pad: 999, date: now_('yyyy-MM-dd'), no: 1, ha: 3.9, mm: 0, last: '', state: 'test', open: open.TEST || null});
  return out;
}
function formRowsTab_() { const s = sh_('Tabula loads'); return s ? s.getDataRange().getDisplayValues().slice(1).filter(r => r[0]) : []; }
const nLeft_ = t => Math.floor((YEAR_N / N_M3 / 10 - (t.mm || 0)) * 10) / 10;   // mm that still fit under the nitrogen limit
function room_mm_(t, type) { return Math.max(0, type === 'consented' ? Math.min(Math.round((YEAR_MM - (t.mm || 0)) * 10) / 10, nLeft_(t)) : nLeft_(t)); }
function blocked_(t, st, type) {   // what the register can check by itself
  const w = [], today = now_('yyyy-MM-dd');
  if (t.no > st.max) w.push('This would be application ' + t.no + ' this season, the most is ' + st.max);
  if (type === 'consented' && !onConsent_(t.blockName, +t.pad)) w.push('Paddock ' + t.pad + ' is not on the consented land');
  if (room_mm_(t, type) <= 0) w.push('Paddock ' + t.pad + ' has had all the MES it can have this year');
  if (type !== 'consented' && t.last && days_(t.last, today) < st.gap) w.push('Paddock ' + t.pad + ' last had MES on ' + nice_(t.last) + '. It can\'t have more until ' + nice_(Utilities.formatDate(new Date(new Date(t.last + 'T12:00:00').getTime() + st.gap * 864e5), TZ, 'yyyy-MM-dd')));
  return w;
}
function nice_(d) { return Utilities.formatDate(new Date(d + 'T12:00:00'), TZ, 'EEE d MMM'); }

const STATUS = ['No Irrigation', 'Pulse', 'Low Rate', 'Safe for Irrigation'];   // the four answers on Eise's form
function status4_(r) { const t = String(r || ''); return /^no\b/i.test(t) ? STATUS[0] : /pulse/i.test(t) ? STATUS[1] : /low/i.test(t) ? STATUS[2] : /safe/i.test(t) ? STATUS[3] : null; }
function officeAsk_(st, env, typed, n, type) {
  const hb = env.hb || {}, lim = env.hbMax || 69, T = typed || {}, N = n || {}, L = cond_(st, {env: env}).lights.filter(x => x[0] === 'r' && /^(Application season|Working day)$/.test(x[1])).map(x => x[2]);
  const num = (live, k, lo, hi) => { if (live != null) return live; const v = T[k] === '' || T[k] == null ? NaN : Number(T[k]); return v >= lo && v <= hi ? v : null; };
  const sm = status4_(hb.rating) || (STATUS.indexOf(T.sm) >= 0 ? T.sm : null), tc = num(hb.st, 'tc', -10, 40), rn = num(env.winton, 'rain', 0, 300), wet = hb.sm != null && hb.sm > lim, at = hb.at ? ', read ' + hb.at : '';
  return [
    {k: 'sm', t: 'Soil moisture level (Heddon Bush)', auto: true, live: !!status4_(hb.rating), pick: STATUS, v: sm, show: sm, src: 'Environment Southland' + at + (hb.sm != null ? ', ' + hb.sm + '% water-filled pores' : ''), rule: wet ? 'Above ' + lim + '% water-filled pores is too wet.' : 'No Irrigation means MES is not allowed.', ok: sm == null ? null : sm !== STATUS[0] && !wet},
    {k: 'tc', t: 'Soil temperature (Heddon Bush)', auto: true, live: hb.st != null, unit: '\u00b0C', v: tc, show: tc == null ? null : tc + '\u00b0C', src: 'Environment Southland' + at, rule: 'Below 7\u00b0C means MES is not allowed.', ok: tc == null ? null : tc > 7},
    {k: 'rain', t: 'Forecast 24-hour rainfall (Winton)', auto: true, live: env.winton != null, unit: 'mm', v: rn, show: rn == null ? null : rn + ' mm', src: 'Weather Underground, Winton', rule: 'More than 20 mm means MES is not allowed.', ok: rn == null ? null : rn < 20},
    {k: 'haz', t: 'MES does not contain any hazardous substance or hazardous waste'},
    {k: 'human', t: 'MES does not include any waste from a human effluent treatment process'},
  ].concat(type !== 'consented' ? [] : [   // condition 12. Rule 38 has no hours, days or season
    {k: 'hrs', t: 'No MES will be spread between 5 pm and 8 am', add: true},
    {k: 'day', t: 'In the MES season (1 October to 31 March), and not a weekend or public holiday', auto: true, add: true, src: L.join(', ') || nice_(now_('yyyy-MM-dd')), ok: !L.length}
  ]).map(q => ans_(q, N[q.k]));
}
function ans_(q, a) { q.a = q.auto ? (q.ok === false ? 'No' : 'Yes') : a === 'No' ? 'No' : 'Yes'; return q; }
function whyNo_(Q) { return Q.filter(q => q.a === 'No').map(q => q.auto ? q.t + ': ' + (q.show || q.src) : 'Not confirmed: ' + q.t); }
const REM = 'No visible remains in the paddock from previous applications of ';
const P_ = 'permitted', C_ = 'consented';
const SPREAD_ASK = [   // key, question, 1 = under "Also checked", and the type it belongs to when it is only for one
  ['q0', REM + 'solid animal waste or vegetative material containing animal excrement', 0, P_], ['q1', REM + 'vegetative material', 0, P_], ['stock', 'No animals in the paddock', 0, C_], ['cracks', 'No soil cracks more than 10 mm wide in the paddock', 0, C_], ['q2', 'No MES applied within 200 m of any dwelling or place of assembly'], ['q3', 'No MES applied within 100 m of any bore or water abstraction point'],
  ['q4', 'No MES applied within 20 m of the property boundary'], ['q5', 'No MES applied within 20 m of any natural surface water course'], ['q6', 'No MES applied within 20 m of any artificial water course'], ['q7', 'No MES applied within 20 m of any wetland'],
  ['max', 'No more than 2 applications on this paddock this season'], ['q8', 'Application rate is 5 mm or less'], ['q9', 'No uncontrolled spills'], ['gap', 'At least two months since the last MES on this paddock', 1, P_], ['office', 'The dispatcher\'s form is done today and says MES is allowed', 1], ['depth', 'Average depth of the material on the land surface is 10 mm or less', 1, P_],
  ['hours', 'It is between 8 am and 5 pm', 1, C_], ['land', 'The paddock is on the consented land', 1, C_], ['year', '', 1]];
const YEAR_ASK = {permitted: 'No more than 150 kg of nitrogen a hectare on this paddock this year', consented: 'No more than 10 mm of MES or 150 kg of nitrogen a hectare on this paddock this year'};
const askFor_ = type => SPREAD_ASK.filter(x => !x[3] || x[3] === type);
function spreadAsk_(st, t, off, n, type) {   // t = the paddock, or null before one is picked
  const N = n || {}, b = t && t.last && days_(t.last, now_('yyyy-MM-dd')) < st.gap ? nice_(Utilities.formatDate(new Date(new Date(t.last + 'T12:00:00').getTime() + st.gap * 864e5), TZ, 'yyyy-MM-dd')) : '';
  const auto = {max: {src: t ? 'Application ' + t.no + ' of ' + st.max : 'Shows once you pick the paddock', ok: t ? t.no <= st.max : null}, gap: {src: !t ? 'Shows once you pick the paddock' : t.last ? 'Last MES ' + nice_(t.last) + (b ? ', not until ' + b : '') : 'None this season', ok: t ? !b : null}, office: {src: !off ? 'Not done yet today' : 'Submitted at ' + off.at + (off.allowed ? ', MES allowed' : ', no MES today'), ok: !!off && off.allowed},
    hours: {src: 'It is ' + now_('h:mm a').toLowerCase() + ' now. No MES from 5 pm to 8 am', ok: +now_('H') >= 8 && +now_('H') < 17}, land: {src: !t ? 'Shows once you pick the paddock' : t.blockName + (onConsent_(t.blockName, +t.pad) ? ', on the consent map' : ', not on the consent map'), ok: t ? onConsent_(t.blockName, +t.pad) : null},
    year: {src: !t ? 'Shows once you pick the paddock' : t.mm == null ? 'No hectares for this paddock, so it can\'t be worked out' : (t.mm ? t.mm + ' mm so far, about ' + Math.round(t.mm * 10 * N_M3) + ' kg of nitrogen' : 'None so far this year') + ', from MES only', ok: t ? room_mm_(t, type) > 0 : null}};
  return askFor_(type).map(x => { const q = {k: x[0], t: x[1] || YEAR_ASK[type]}, u = auto[x[0]]; if (x[2]) q.add = true; if (u) { q.auto = true; q.src = u.src; q.ok = u.ok; } return ans_(q, N[x[0]]); });
}
const okAns_ = (n, keys) => n && typeof n === 'object' && keys.every(k => /^(Yes|No)$/.test(n[k]));

function forms_(st) {
  const env = env_(), off = officeToday_(), day = off ? off.type : 'permitted', T = {}; let left = 0;
  Object.keys(TYPES).forEach(k => { T[k] = {name: TYPES[k].name, project: TYPES[k].project, limit: TYPES[k].limit, officeAsk: officeAsk_(st, env, null, null, k)}; });
  // in the order they were booked on GV1, which is the order to spread them. Paddocks that aren't ready are left out (Dave and Eise, 23 Dec 2026)
  const todo = todo_(st).filter(t => { t.type = t.open ? t.open.type : day; t.blocked = blocked_(t, st, t.type); if (t.open || !t.blocked.length) return true; if (day === 'consented' && !blocked_(t, st, 'permitted').length) left++; return false; }).map(t => {
    const room = room_mm_(t, t.type); t.aim = Math.min(RATE_MAX, room); t.limit = Math.min(TYPES[t.type].limit, room);
    t.code = CODE[t.blockName] || t.blockName; t.ask = spreadAsk_(st, t, off, null, t.type); t.id = pub_(t.id); return t;
  });
  // This answer is open to anyone with the public forms page: no names, emails, comments or booking ids in it
  return {ok: true, test: FORMS_TEST, env: {hb: env.hb, winton: env.winton}, office: off && {allowed: off.allowed, at: off.at, type: off.type}, types: T, type: day, officeAsk: T[day].officeAsk, spreadAsk: spreadAsk_(st, null, off, null, day), loadL: st.loadL, depth: st.depth, rateMax: RATE_MAX, limit: TYPES[day].limit, project: TYPES[day].project, customer: CUSTOMER,
    todo: todo, left: left};   // left = ready paddocks that can only be spread as permitted
}

// The forms page gets a scrambled id for each booking, so it can't be used to unbook or change one
function pub_(id) {
  if (id === 'TEST') return id;
  const P = PropertiesService.getScriptProperties(); let k = P.getProperty('formsKey'); if (!k) { k = Utilities.getUuid(); P.setProperty('formsKey', k); }
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, k + '|' + id).slice(0, 9).map(x => ((x + 256) % 256).toString(16).padStart(2, '0')).join('');
}
// The forms page is public, so count what comes in: most forms in ten minutes, in a day, and emails in a day
const LIMIT = {ten: 20, day: 120, mail: 60};
function room_() {
  const P = PropertiesService.getScriptProperties(), day = now_('yyyy-MM-dd'), ten = Math.floor(Date.now() / 6e5); let c = {}; try { c = JSON.parse(P.getProperty('formsCount') || '{}'); } catch (err) {}
  if (c.day !== day) c = {day: day, n: 0, mail: 0}; if (c.ten !== ten) { c.ten = ten; c.t = 0; }
  if (c.n >= LIMIT.day || c.t >= LIMIT.ten) return false;
  c.n++; c.t++; P.setProperty('formsCount', JSON.stringify(c)); return true;
}
function mailRoom_() {
  const P = PropertiesService.getScriptProperties(); let c = {}; try { c = JSON.parse(P.getProperty('formsCount') || '{}'); } catch (err) {}
  if ((c.mail || 0) >= LIMIT.mail) return false; c.mail = (c.mail || 0) + 1; P.setProperty('formsCount', JSON.stringify(c)); return true;
}
const FULL = {ok: false, error: 'Too many forms have come in just now. Wait ten minutes and try again, or call the farmer.'};

function officeForm_(b) {
  const st = settings_(), by = clean_(b.by), env = env_(), hb = env.hb || {}, type = type_(b.type);
  if (!okAns_(b.n, ['haz', 'human'].concat(type === 'consented' ? 'hrs' : []))) return {ok: false, error: 'The form has changed, so refresh the page and submit it again'};
  if (!by) return {ok: false, error: 'Enter your name'};
  const Q = officeAsk_(st, env, b.typed, b.n, type), A = {}, miss = Q.filter(q => q.auto && q.ok === null); Q.forEach(q => { A[q.k] = q; });
  if (miss.length) return {ok: false, error: 'There is no live reading for this one, so fill it in: ' + miss[0].t};
  if (!room_()) return FULL;
  const why = whyNo_(Q), man = Q.filter(q => q.live === false).map(q => q.t);
  const S = formSheet_('Dispatcher forms', OFFICE_HEAD), row = [now_(), now_('yyyy-MM-dd'), hb.sm == null ? '' : hb.sm, A.tc.v, A.rain.v, hb.at || '', man.length ? 'Typed in: ' + man.join(', ') : 'Live', A.haz.a, A.human.a, why.length ? 'No' : 'Yes', why.join('; '), by, FORMS_TEST ? 'Test' : '', A.sm.v, TYPES[type].project, CUSTOMER, '', A.hrs ? A.hrs.a : 'Not asked', A.day ? A.day.a : 'Not asked'], at = S.getLastRow() + 1;
  S.getRange(at, 1, 1, row.length).setNumberFormat('@').setValues([row.map(String)]);
  const mail = formMail_(st, officeEmail_(Q, {date: nice_(row[1]), at: row[0].slice(11), by: by, allowed: !why.length, typed: man.length, type: type}));
  if (mail.sentTo) S.getRange(at, O_MAIL + 1).setValue(mail.sentTo);
  return {ok: true, type: type, allowed: !why.length, why: why, at: row[0], mailed: !!mail.sentTo, mailError: mail.error ? 'Email not sent' : ''};
}

function spreadForm_(b) {
  const st = settings_(), S = formSheet_('Spreader forms', SPREAD_HEAD), today = now_('yyyy-MM-dd');
  if (b.action === 'spreadCheck') {
    const by = clean_(b.by), t = todo_(st).filter(x => pub_(x.id) === String(b.id || ''))[0], off = officeToday_(), type = off ? off.type : 'permitted';
    if (b.type && type_(b.type) !== type) return {ok: false, error: 'The dispatcher has changed the type of spreading for today, so refresh the page and check the questions again'};
    if (!okAns_(b.n, askFor_(type).map(x => x[0]))) return {ok: false, error: 'The form has changed, so refresh the page and submit it again'};
    if (!t) return {ok: false, error: 'That paddock is no longer on the to-do list, so refresh the page'};
    if (!by) return {ok: false, error: 'Enter your name'};
    if (t.open) return {ok: false, error: 'The form for this paddock is already done. Enter the litres instead'};
    if (!room_()) return FULL;
    const Q = spreadAsk_(st, t, off, b.n, type), A = {}, why = whyNo_(Q); SPREAD_ASK.forEach(x => { A[x[0]] = 'Not asked'; }); Q.forEach(q => { A[q.k] = q.a; });
    const id = 'F' + now_('yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10), code = CODE[t.blockName] || t.blockName;
    const row = [id, now_(), today, t.blockName, t.pad, t.id, t.no, t.last].concat(SPREAD_Q.map((q, i) => A['q' + i]), [A.max, A.gap, why.length ? 'No' : 'Yes', why.join('; '), by, '', '', '', '', FORMS_TEST ? 'Test' : '', code, t.ha || '', '', TYPES[type].project, CUSTOMER, '', A.office, A.depth, A.stock, A.cracks, A.hours, A.land, A.year]), at = S.getLastRow() + 1;
    S.getRange(at, 1, 1, row.length).setNumberFormat('@').setValues([row.map(String)]);
    const mail = formMail_(st, spreadEmail_(Q, {date: nice_(today), at: now_('HH:mm'), farm: t.blockName + ' (' + code + ')', block: t.blockName, pad: t.id === 'TEST' ? 'Practice paddock' : t.pad, by: by, ok: !why.length, type: type}));
    if (mail.sentTo) S.getRange(at, S_MAIL + 1).setValue(mail.sentTo);
    return {ok: true, clear: !why.length, why: why, form: id, mailed: !!mail.sentTo, mailError: mail.error ? 'Email not sent' : ''};
  }
  const v = S.getDataRange().getDisplayValues(), k = v.findIndex((r, i) => i > 0 && r[0] === String(b.form || '')), lit = Math.round(Number(b.litres));
  if (k < 0 || v[k][S_OK] !== 'Yes') return {ok: false, error: 'Do the checks for this paddock first'};
  if (v[k][S_LIT + 1] === 'Yes') return {ok: false, error: 'This paddock is already finished'};
  if (!(lit > 0 && lit <= 400000)) return {ok: false, error: 'Enter the litres spread'};
  if (!room_()) return FULL;
  const sum = (+v[k][S_LIT] || 0) + lit, fin = b.finished === true;
  S.getRange(k + 1, S_LIT + 1, 1, 4).setNumberFormat('@').setValues([[String(sum), fin ? 'Yes' : 'No', [v[k][S_LIT + 2], clean_(b.report, 500)].filter(Boolean).join('; '), now_()]]);
  const ha = +v[k][S_RATE - 1] || 0, rate = ha ? Math.round(sum / ha / 1000) / 10 : null; if (rate != null) S.getRange(k + 1, S_RATE + 1).setNumberFormat('@').setValue(String(rate));
  let mail = {}; if (fin) { mail = formMail_(st, litresEmail_(S.getRange(k + 1, 1, 1, SPREAD_HEAD.length).getDisplayValues()[0], st)); if (mail.sentTo) S.getRange(k + 1, S_MAIL + 1).setValue(mail.sentTo); }
  if (!FORMS_TEST) {   // live: the litres count as real loads, and the booking gets the date MES went on
    const T = sh_('Tabula loads'), ids = T.getRange(1, 1, T.getMaxRows(), 1).getDisplayValues(); let n = ids.length; while (n > 1 && ids[n - 1][0] === '') n--;
    const jobs = v[k][0] + '-' + now_('HHmmss');
    if (n + 1 > T.getMaxRows()) T.insertRowsAfter(T.getMaxRows(), 50);
    T.getRange(n + 1, 1, 1, 4).setValues([["'" + jobs, "'" + today, "'" + v[k][4], lit]]); T.getRange(n + 1, 6, 1, 3).setValues([[v[k][5], fin ? 'Complete' : 'Part done', 'Spreader form']]);
    const X = sh_('Selections'), sv = X.getDataRange().getValues(), i = sv.findIndex((r, q) => q > 0 && String(r[9]) === v[k][5]);
    if (i > 0) X.getRange(i + 1, SPREAD_COL).setValue("'" + today).setNote('From the spreader form, ' + now_());
  }
  return {ok: true, litres: sum, loads: Math.round(sum / st.loadL * 10) / 10, finished: fin, rate: rate, over: rate != null && rate > RATE_MAX, overText: overText_(rate, type_(v[k][S_PROJ])), mailed: !!mail.sentTo, mailError: mail.error ? 'Email not sent' : ''};
}

// Confirmation emails for the two forms. Who gets them: the "Form emails" switch on the Email people tab (GV1 > MES applications > Settings).
// While FORMS_TEST is true they only go to Dave (the "Weekly report to" address), whoever else is switched on.
function formMail_(st, E) {
  try {
    let P = (people_() || []).filter(p => p.forms); if (FORMS_TEST) P = P.filter(p => p.email.toLowerCase() === String(st.weekly).trim().toLowerCase());
    if (!P.length || !mailRoom_()) return {sentTo: ''};
    const to = P.filter(p => p.to), T = to.length ? to : P.slice(0, 1), C = P.filter(p => T.indexOf(p) < 0);
    MailApp.sendEmail({to: T.map(p => p.email).join(','), cc: C.map(p => p.email).join(','), subject: (FORMS_TEST ? 'TEST: ' : '') + E.subject, htmlBody: E.html, name: 'Gladvale Farms'});
    return {sentTo: P.map(p => p.name || p.company).join(', ')};
  } catch (err) { return {sentTo: '', error: String(err).slice(0, 200)}; }
}
function overText_(rate, type) { const lim = TYPES[type].limit; return rate == null || rate <= RATE_MAX ? '' : rate > lim ? 'over ' + lim + ' mm, the most ' + (type === 'consented' ? 'the consent allows' : 'Rule 38 allows') : 'over ' + RATE_MAX + ' mm'; }
const COPY = {office: ['MES Office Form', '1uDHP6T-2RATTWLUsCvrVyJFuLasa1J8mimgwCv3frPA'], spread: ['MES Spreader Form', '1wyji5GBlHaNNcHqU28fRV-6-1QnpFvYa2MkiwJw6JwM']};   // the sheets everyone on the emails can open (the register itself is for the farm only)
function mailBox_(type, head, ok, title, info, Q, foot) {   // info = the lines above the questions, Q = the questions as on the page
  const X_ = /office/.test(head) ? COPY.office : COPY.spread, esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;'), td = 'padding:8px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top', L = q => q.filter(x => !x.add), X = q => q.filter(x => x.add);
  const line = (q, i) => '<tr><td style="' + td + ';width:24px;color:#6b7280">' + (i + 1) + '</td><td style="' + td + '">' + esc(q.t) + (q.src ? '<br><span style="color:#6b7280">Automatic: ' + esc(q.live === false ? 'no live reading, filled in by the dispatcher' : q.src) + '</span>' : '') + '</td><td style="' + td + ';width:80px;text-align:right;font-weight:bold;color:' + (q.a === 'No' ? '#c62828' : '#2e7d32') + '">' + esc(q.show || q.a) + '</td></tr>';
  return '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2328;max-width:680px">' + (FORMS_TEST ? '<p style="background:#fff8e1;padding:8px 12px;border-radius:6px">This is a test. No MES has been applied.</p>' : '') +
    '<h2 style="font-size:19px;margin:0 0 10px">' + esc(head) + '</h2><div style="padding:12px 16px;border-radius:8px;color:#fff;background:' + (ok ? '#2e7d32' : '#c62828') + '"><b style="font-size:17px">' + esc(title) + '</b></div>' +
    '<table style="border-collapse:collapse;width:100%;margin-top:10px">' + [['Project', TYPES[type].project], ['Customer', CUSTOMER]].concat(info).map(r => '<tr><td style="' + td + ';width:170px">' + esc(r[0]) + '</td><td style="' + td + '"><b>' + esc(r[1]) + '</b></td></tr>').join('') + '</table>' +
    (Q ? '<table style="border-collapse:collapse;width:100%;margin-top:16px">' + L(Q).map(line).join('') + (X(Q).length ? '<tr><td colspan="3" style="padding:16px 10px 4px;font-weight:bold">Also checked</td></tr>' : '') + X(Q).map((q, i) => line(q, L(Q).length + i)).join('') + '</table>' : '') +
    (foot ? '<p>' + esc(foot) + '</p>' : '') + '<p style="font-size:12px;color:#6b7280">Kept on the <a href="https://docs.google.com/spreadsheets/d/' + X_[1] + '/edit">' + X_[0] + '</a> sheet.</p></div>';
}
function officeEmail_(Q, o) {
  return {subject: 'MES office form, ' + o.date + ': ' + (o.allowed ? 'MES allowed' : 'no MES today') + ' (' + TYPES[o.type].short + ')',
    html: mailBox_(o.type, 'MES applications: office form', o.allowed, 'MES applications allowed today: ' + (o.allowed ? 'Yes' : 'No'), [['Date', o.date + ', ' + o.at], ['Dispatcher', o.by]], Q, o.typed ? 'There was no live reading for ' + o.typed + ' of these, so the dispatcher filled it in.' : '')};
}
function spreadEmail_(Q, o) {
  return {subject: 'MES spreader form, ' + (/^\d/.test(o.pad) ? 'paddock ' + o.pad : 'practice paddock') + ', ' + o.block + ': ' + (o.ok ? 'OK to apply' : 'do not apply MES') + ' (' + TYPES[o.type].short + ')',
    html: mailBox_(o.type, 'MES applications: spreader form', o.ok, o.ok ? 'All answers are Yes: MES can be applied' : 'Stopped: MES must not be applied', [['Date', o.date + ', ' + o.at], ['Farm name', o.farm], ['Paddock', o.pad], ['Driver', o.by]], Q)};
}
function litresEmail_(r, st) {
  const L = +r[S_LIT] || 0, rate = r[S_RATE] === '' ? null : +r[S_RATE], type = type_(r[S_PROJ]), over = overText_(rate, type), test = r[5] === 'TEST';
  return {subject: 'MES finished, ' + (test ? 'practice paddock' : 'paddock ' + r[4]) + ', ' + r[3] + ': ' + L.toLocaleString('en-NZ') + ' litres',
    html: mailBox_(type, 'MES applications: paddock finished', !over, over ? 'Finished, but ' + over : 'Paddock finished', [['Date', nice_(r[2])], ['Farm name', r[3] + ' (' + r[28] + ')'], ['Paddock', test ? 'Practice paddock' : r[4]], ['Driver', r[22]], ['Litres spread', L.toLocaleString('en-NZ') + ' L, about ' + Math.round(L / st.loadL * 10) / 10 + ' loads'],
      ['Rate worked out', rate == null ? 'Not known, no hectares for this paddock' : rate + ' mm over ' + r[29] + ' ha'], ['Anything to report', r[25] || 'Nothing']])};
}
