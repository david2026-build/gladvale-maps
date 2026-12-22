/**
 * Tabula daily read – counts the real MES loads.
 * Once a day (September to March, and into April for late reports) it finds new "Tabula Online Order #… Report" emails in Dave's Gmail,
 * opens each job sheet, and puts the job number, date, paddock and litres on the "Tabula loads" tab of the MES Applications Register.
 * GV1, the MES Application Info page and the booking emails all count loads from that tab.
 *
 * It is a script of its own, apart from the register's web app, so the public web app has no way into the mailbox.
 * It only reads mail (it can't send, change or delete any), and only opens the job sheet link in emails from Tabula.
 * Loads the spreader driver has already entered on the MES forms are on the same tab (source "Spreader form"), so a Tabula job for the same
 * paddock is left out: see onForm_. The write step must check it before it adds or updates any row.
 * Set-up: run setupDaily once. checkLinks() reads the reports whose links still work and only logs what it finds.
 */
const TZ = 'Pacific/Auckland', REG = '1RqFuT2F35bX-xoLO7a4Y7yjazazrQsV9Ljr4tZA-uT8';
const FROM = 'donotreply@tabula-online.com', LINK = /^https:\/\/([a-z0-9-]+\.)*tabula-online\.com\//i;   // report links stop working after 31 days
const START = new Date('2026-12-22T18:00:00+13:00').getTime();   // jobs emailed before this were loaded from Tabula's own job list

function ymd_(d) { return d instanceof Date ? Utilities.formatDate(d, TZ, 'yyyy-MM-dd') : String(d || '').slice(0, 10); }
function season_(d) { const y = +d.slice(0, 4), m = +d.slice(5, 7); return m >= 7 ? y + '-' + String(y + 1).slice(2) : (y - 1) + '-' + String(y).slice(2); }
function days_(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5); }

// Report emails: newest first, one per job
function mails_() {
  const out = []; let page;
  do {
    const r = Gmail.Users.Messages.list('me', {q: 'from:' + FROM + ' subject:(Tabula Online Order Report) newer_than:32d', maxResults: 100, pageToken: page});
    (r.messages || []).forEach(m => out.push(m.id)); page = r.nextPageToken;
  } while (page);
  const seen = {};
  return out.map(id => {
    const m = Gmail.Users.Messages.get('me', id, {format: 'full'}), h = n => ((m.payload.headers || []).filter(x => x.name.toLowerCase() === n)[0] || {}).value || '';
    const from = (h('from').match(/<([^>]+)>/) || [0, h('from')])[1].trim().toLowerCase(), job = (h('subject').match(/Order #(\d{5,9}) Report/) || [])[1];
    return {id: id, at: +m.internalDate, from: from, job: job, html: html_(m.payload)};
  }).filter(m => m.job && m.from === FROM).sort((a, b) => b.at - a.at).filter(m => !seen[m.job] && (seen[m.job] = 1));
}
function html_(p) {
  if (p.mimeType === 'text/html' && p.body && p.body.data) return typeof p.body.data === 'string' ? Utilities.newBlob(Utilities.base64DecodeWebSafe(p.body.data)).getDataAsString() : Utilities.newBlob(p.body.data).getDataAsString();
  return (p.parts || []).map(html_).join('');
}

// The job sheet as plain text (the PDF goes through a temporary Google Doc, which is removed again)
function sheetText_(m) {
  const a = [...m.html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].filter(x => x[2].indexOf(m.job) >= 0)[0];
  const url = a && a[1].replace(/&amp;/g, '&'); if (!url || !LINK.test(url)) throw new Error('no report link in the email');
  const r = UrlFetchApp.fetch(url, {muteHttpExceptions: true}), b = r.getBlob(), head = b.getBytes().slice(0, 4).map(x => String.fromCharCode(x)).join('');
  if (r.getResponseCode() !== 200 || head !== '%PDF') throw new Error('the report link did not open (' + r.getResponseCode() + ')');
  const f = Drive.Files.create({name: 'Tabula ' + m.job + ' (temporary)', mimeType: 'application/vnd.google-apps.document'}, b.setContentType('application/pdf'), {fields: 'id'});
  try {
    return UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + f.id + '/export?mimeType=text/plain', {headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}}).getContentText();
  } finally { Drive.Files.remove(f.id); }
}

// True when the spreader form already covers this Tabula job: same paddock, spread within a week either side (reports can carry a later date).
// rows = the Tabula loads tab without its heading: job, date, paddock, litres, loads, booking id, state, source. Applications on one paddock are two months apart.
function onForm_(rows, pad, date) {
  return rows.some(r => String(r[7]).trim() === 'Spreader form' && String(r[2]).trim() === String(pad).trim() && Math.abs(days_(ymd_(r[1]), date)) <= 7);
}

// Test: read the reports whose links still work and log them. Writes nothing.
function checkLinks() {
  mails_().slice(0, 2).forEach(m => { try { Logger.log(m.job + '\n' + sheetText_(m)); } catch (e) { Logger.log(m.job + ' ' + e); } });
}
