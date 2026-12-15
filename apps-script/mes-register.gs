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
 * last-grazed / next-planned dates per paddock – GV4 pilot from the grazing board).
 */
const TZ = 'Pacific/Auckland';
const BLOCK = {'GV1': 'gv1', 'GV2': 'gv2', 'GV3': 'gv3', 'Hamilton Block': 'ham', 'Preston Block': 'pre', 'GV4': 'gv4'};
const LABEL = {'GV1': 'GV1', 'GV2': 'GV2', 'GV3': 'GV3', 'Hamilton Block': 'Hamiltons', 'Preston Block': 'Prestons', 'GV4': 'GV4'};
const FARM = {'GV1': 'GV1', 'GV2': 'GV2', 'GV3': 'GV3', 'Hamilton Block': 'GV3', 'Preston Block': 'GV3', 'GV4': 'GV4'};

function sh_(name) { return SpreadsheetApp.getActive().getSheetByName(name); }
function ymd_(d) { return d instanceof Date ? Utilities.formatDate(d, TZ, 'yyyy-MM-dd') : String(d || '').slice(0, 10); }
function season_(d) { const y = +d.slice(0, 4), m = +d.slice(5, 7); return m >= 7 ? y + '-' + String(y + 1).slice(2) : (y - 1) + '-' + String(y).slice(2); }
function days_(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function settings_() {
  const m = {};
  sh_('Settings').getDataRange().getValues().slice(1).forEach(r => { if (r[0]) m[String(r[0]).trim()] = r[1]; });
  return {
    to: String(m['Email to'] || ''), cc: String(m['Email cc'] || ''), weekly: String(m['Weekly report to'] || m['Email to'] || ''),
    max: +m['Max applications per paddock per season'] || 2, gap: +m['Minimum days between applications'] || 28,
    window: +m['Grazing window (days after grazing)'] || 5, depth: +m['Application depth (mm)'] || 3.5,
    dashboard: String(m['Dashboard'] || '')
  };
}

// Selections: Season | Date selected | Farm | Block | Paddock | Application no. | Submitted by | Comments | Source | Record ID | Entered at
function rows_() {
  return sh_('Selections').getDataRange().getValues().slice(1).filter(r => r[1] && r[3]).map(r => ({
    date: ymd_(r[1]), block: BLOCK[r[3]] || String(r[3]), blockName: r[3], pad: +r[4], by: r[6], comment: r[7]
  }));
}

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
    return out_({ok: true, rows: rows_(), grazing: grazing_(),
      settings: {max: st.max, gap: st.gap, window: st.window, depth: st.depth}});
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
    const same = rows_().filter(r => r.blockName === blockName && r.pad === pad && season_(r.date) === season);
    if (same.length >= st.max) return out_({ok: false, error: 'Paddock ' + pad + ' already has ' + st.max + ' MES applications this season'});
    const last = same.map(r => r.date).sort().pop();
    if (last && days_(last, date) < st.gap) return out_({ok: false, error: 'Paddock ' + pad + ' had MES on ' + last + ' – under ' + st.gap + ' days ago'});
    const id = 'MES' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10);
    const no = same.length + 1;
    sh_('Selections').appendRow([season, date, FARM[blockName], blockName, pad, no, by, comment, String(b.source || 'Dashboard'), id,
      Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm')]);
    sendSelection_(st, blockName, pad, date, by, comment, no, +b.ha || 0);
    return out_({ok: true, id: id, no: no});
  } catch (err) {
    return out_({ok: false, error: String(err)});
  } finally { lock.releaseLock(); }
}

function sendSelection_(st, blockName, pad, date, by, comment, no, ha) {
  if (!st.to) return;
  const m3 = ha ? Math.round(ha * st.depth * 10) : 0;
  const nice = Utilities.formatDate(new Date(date + 'T12:00:00'), TZ, 'EEE d MMM yyyy');
  const html = '<p>Hi,</p><p>You have a new MES paddock selection.</p>' +
    '<table cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">' +
    '<tr><td><b>Farm / block</b></td><td>' + blockName + (FARM[blockName] !== blockName ? ' (' + FARM[blockName] + ')' : '') + '</td></tr>' +
    '<tr><td><b>Paddock</b></td><td>' + pad + (ha ? ' · ' + ha + ' ha' : '') + '</td></tr>' +
    '<tr><td><b>Date</b></td><td>' + nice + '</td></tr>' +
    '<tr><td><b>Application this season</b></td><td>' + no + ' of ' + st.max + '</td></tr>' +
    (m3 ? '<tr><td><b>At ' + st.depth + ' mm</b></td><td>about ' + m3 + ' m³ (' + Math.round(m3 / 23) + ' × 23 m³ loads)</td></tr>' : '') +
    '<tr><td><b>Comments</b></td><td>' + (comment ? comment.replace(/</g, '&lt;') : '–') + '</td></tr>' +
    '<tr><td><b>Selected by</b></td><td>' + by.replace(/</g, '&lt;') + '</td></tr></table>' +
    '<p>Regards,<br>Gladvale Farms Limited</p>';
  MailApp.sendEmail({to: st.to, cc: st.cc, subject: 'MES Paddock Number - (' + LABEL[blockName] + ') - ' + pad, htmlBody: html, name: 'Gladvale Farms'});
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
