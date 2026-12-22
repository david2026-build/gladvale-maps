/**
 * Tabula daily read – keeps a running guide of the MES loads between Tabula's own job lists.
 * Each morning, September to April (April for late reports), it looks through Dave's Tabula emails ("Tabula Online Order #… Report") and
 * puts each job it hasn't seen on the "Tabula loads" tab of the MES Applications Register. The emails give a job number and no litres, so each new
 * job is counted at the guide on the Settings tab, "Tabula job guide (litres)" (23,500, Dave 22 Dec 2026), and marked Estimated.
 * GV1, the MES Application Info page and the booking emails count loads from that tab.
 *
 * To put real litres on a job: type them over the guide and change Estimated to Complete. This script then leaves the row alone.
 * It is a script of its own, apart from the register's web app, so the public web app has no way into the mailbox.
 * It only reads mail (it can't send, change or delete any) and it doesn't open the links in the emails.
 * Set-up: run dryRun (logs only), then dailyRead, then setupDaily once.
 */
const TZ = 'Pacific/Auckland', REG = '1RqFuT2F35bX-xoLO7a4Y7yjazazrQsV9Ljr4tZA-uT8';
const FROM = 'donotreply@tabula-online.com', CARRIER = /South Pacific Meat/i, EST = 'Estimated', SRC = 'Tabula email', FORM = 'Spreader form';
const JOBS_A_DAY = 2500, LATE = 16, NEAR = 10;   // Tabula's job numbers go up about 2,500 a day; reports have come up to 16 days after the job

function ymd_(d) { return d instanceof Date ? Utilities.formatDate(d, TZ, 'yyyy-MM-dd') : String(d || '').slice(0, 10); }
function days_(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5); }
function add_(d, n) { return new Date(new Date(d + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10); }
function num_(l) { return String(Math.round(l)).replace(/\B(?=(\d{3})+$)/g, ','); }

// Report emails of the last 32 days, one per job (the first one sent), oldest job first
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
    const text = (String(m.snippet || '') + ' ' + html_(m.payload)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    return {at: ymd_(new Date(+m.internalDate)), from: from, job: job, ours: CARRIER.test(text), pad: ((text.match(/job order #\d+ ([A-Za-z0-9 ]{2,40}?) The resulting report/) || [])[1] || '').trim()};
  }).filter(m => m.job && m.from === FROM && m.ours).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : a.job - b.job).filter(m => !seen[m.job] && (seen[m.job] = 1)).sort((a, b) => a.job - b.job);
}
function html_(p) {
  if (p.mimeType === 'text/html' && p.body && p.body.data) return Utilities.newBlob(typeof p.body.data === 'string' ? Utilities.base64DecodeWebSafe(p.body.data) : p.body.data).getDataAsString();
  return (p.parts || []).map(html_).join('');
}

// Roughly when the job was done: from its number, set against the nearest earlier job whose date is known, and never after the email or more than LATE days before it
function when_(job, at, rows) {
  const k = rows.filter(r => /^\d{5,9}$/.test(r[0]) && r[6] !== EST && +r[0] <= +job).sort((a, b) => b[0] - a[0])[0];
  const d = k ? add_(k[1], Math.round((job - k[0]) / JOBS_A_DAY)) : at, lo = add_(at, -LATE);
  return d > at ? at : d < lo ? lo : d;
}
// Loads the driver has put on the forms are on the same tab. Any within NEAR days (and on the same paddock, where the job has one) cover the Tabula job.
function onForm_(rows, pad, date, after) { return rows.some(r => { const n = days_(date, r[1]); return r[7] === FORM && +r[3] > 0 && (!pad || r[2] === pad) && n >= -NEAR && n <= (after || NEAR); }); }

// What has to change on the tab. rows = Tabula loads without its heading: job, date, paddock, litres, loads, booking, state, source, note
function plan_(rows, mails, guide) {
  rows = rows.map(r => r.map((v, i) => i === 1 ? ymd_(v) : i === 3 ? +v || 0 : String(v == null ? '' : v).trim()));
  const at = {}, add = [], set = []; rows.forEach((r, i) => { if (r[0]) at[r[0]] = i; });
  // guides the driver's form has covered since: count the form's litres only
  rows.forEach((r, i) => { if (r[0] && r[6] === EST && r[7] === SRC && r[3] > 0 && onForm_(rows, r[2], r[1])) set.push({row: i + 2, job: r[0], litres: 0, state: EST, note: "Counted from the driver's form, so no litres here."}); });
  mails.forEach(m => {
    if (m.job in at) {
      const i = at[m.job], r = rows[i]; if (r[6] !== 'In progress') return;   // still being spread when it was read: the report means it is finished
      if (onForm_(rows, r[2], r[1], 21)) set.push({row: i + 2, job: m.job, litres: r[3], state: 'Complete', note: "Finished. The rest is counted from the driver's form."});
      else if (r[3] >= guide) set.push({row: i + 2, job: m.job, litres: r[3], state: 'Complete', note: 'Finished. Litres as last read in Tabula.'});
      else set.push({row: i + 2, job: m.job, litres: guide, state: EST, note: 'Finished. Counted at the guide of ' + num_(guide) + ' litres; ' + num_(r[3]) + ' were on Tabula part way through.'});
      return;
    }
    const d = when_(m.job, m.at, rows), form = onForm_(rows, '', d), says = m.pad ? ' The email says "' + m.pad + '" (not checked).' : '';
    add.push({job: m.job, date: d, litres: form ? 0 : guide, state: EST, note: (form ? "Counted from the driver's form, so no litres here." : 'Guide of ' + num_(guide) + ' litres; the email gives no litres.') + ' Date worked out from the job number.' + says});
  });
  return {add: add, set: set};
}

function run_(write) {
  const m = +Utilities.formatDate(new Date(), TZ, 'M'); if (write && m > 4 && m < 9) return;
  const B = SpreadsheetApp.openById(REG), T = B.getSheetByName('Tabula loads'), S = B.getSheetByName('Settings'), sv = S.getDataRange().getValues(), row = k => sv.findIndex(r => String(r[0]).trim() === k);
  const g = row('Tabula job guide (litres)'), guide = g >= 0 && +sv[g][1] > 0 ? +sv[g][1] : 23500;
  const v = T.getRange(2, 1, T.getMaxRows() - 1, 9).getValues(); let n = v.length; while (n && String(v[n - 1][0]) === '') n--;
  const mails = mails_(), P = plan_(v.slice(0, n), mails, guide);
  Logger.log((write ? 'RUN' : 'DRY RUN, nothing written') + ': ' + mails.length + ' report emails, ' + n + ' jobs on the tab, guide ' + guide + '. New: ' + P.add.length + ', updated: ' + P.set.length);
  P.add.concat(P.set).forEach(x => Logger.log(JSON.stringify(x)));
  if (!write) return;
  P.set.forEach(x => { T.getRange(x.row, 4).setValue(x.litres); T.getRange(x.row, 7).setValue(x.state); T.getRange(x.row, 9).setValue(x.note); });
  if (P.add.length) {
    if (n + 1 + P.add.length > T.getMaxRows()) T.insertRowsAfter(T.getMaxRows(), P.add.length + 50);
    T.getRange(n + 2, 1, P.add.length, 4).setValues(P.add.map(x => ["'" + x.job, "'" + x.date, '', x.litres]));   // column E is a formula
    T.getRange(n + 2, 6, P.add.length, 4).setValues(P.add.map(x => ['', x.state, SRC, x.note]));
  }
  const l = row('Tabula emails last read'); if (l >= 0) S.getRange(l + 1, 2).setValue("'" + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'));
}
function dryRun() { run_(false); }
function dailyRead() { run_(true); }
function setupDaily() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'dailyRead').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('dailyRead').timeBased().everyDays(1).atHour(5).inTimezone(TZ).create();
  Logger.log(ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction() + ' ' + t.getEventType()).join(', '));
}
