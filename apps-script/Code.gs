/**
 * Next Level MMA — Member registration + check-in backend (Google Apps Script)  v5
 * Lives in: NLMMA Members sheet > Extensions > Apps Script > Code.gs   (source of truth: GitHub apps-script/Code.gs)
 * To update: paste this file, Save, then Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy
 *            (keeps the same /exec URL).
 *
 * v5 rules
 *   1. New people REGISTER first (register page). They are saved with status = Pending.
 *   2. The admin changes status to Approved (or Rejected) in the Members tab (dropdown in column J).
 *   3. Only Approved + active members can CHECK IN, and only with phone + 4-digit PIN.
 *   One PIN per phone number: a family that shares a phone shares the PIN.
 *   5 wrong PINs locks that phone for 15 minutes.
 *   Admin PIN reset: clear the pin_hash cells (column K) for that phone. The member creates a new PIN at the next check-in.
 *
 * Tabs (created / repaired automatically):
 *   Members    — phone | first_name | last_name | program | membership | parent_name | joined | active | notes |
 *                status | pin_hash | email | emergency_contact | waiver
 *   Attendance — timestamp | date | time | phone | name | class | method | new_member
 *
 * Rows from v4 (no status) count as Approved. Run setup() once after updating to fill them in and add the dropdown.
 */

var MEMBERS = 'Members';
var ATTENDANCE = 'Attendance';
var MEMBER_HEADERS = ['phone', 'first_name', 'last_name', 'program', 'membership', 'parent_name', 'joined', 'active', 'notes',
                      'status', 'pin_hash', 'email', 'emergency_contact', 'waiver'];
var COL = {}; MEMBER_HEADERS.forEach(function (h, i) { COL[h] = i + 1; }); // 1-based column numbers
var ATT_HEADERS = ['timestamp', 'date', 'time', 'phone', 'name', 'class', 'method', 'new_member'];
var STATUSES = ['Pending', 'Approved', 'Rejected'];
var MAX_LOOKUPS_PER_MINUTE = 40;  // slows down anyone trying to guess phone numbers
var MAX_REGISTERS_PER_HOUR = 30;  // slows down spam registrations
var MAX_BAD_PINS = 5;             // wrong PINs before the phone is locked
var LOCK_MINUTES = 15;
var DUPLICATE_WINDOW_MIN = 10;    // same person within 10 minutes = one check-in
var MAX_FAMILY = 10;

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.website) return json({ ok: false, error: 'bad_request' }); // honeypot
    if (req.action === 'lookup') return json(lookup(req));
    if (req.action === 'setpin') return json(setPin(req));
    if (req.action === 'checkin') return json(checkin(req));
    if (req.action === 'register') return json(register(req));
    return json({ ok: false, error: 'unknown_action' });
  } catch (err) {
    return json({ ok: false, error: 'server_error' });
  }
}

function doGet() {
  return json({ ok: true, service: 'Next Level MMA check-in', version: 5 });
}

/* ---------- actions ---------- */

/**
 * { phone, pin? }
 * Answers, in order: not registered -> inactive -> needs a PIN created -> PIN required -> wrong PIN -> pending -> member list.
 */
function lookup(req) {
  if (!rateOk('lk', MAX_LOOKUPS_PER_MINUTE, 60)) return { ok: false, error: 'busy' };
  var phone = normPhone(req.phone);
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  var family = findMembers(phone);
  if (!family.length) return { ok: true, found: false };

  var live = family.filter(function (m) { return isActive(m) && statusOf(m) !== 'rejected'; });
  if (!live.length) return { ok: true, found: true, status: 'inactive' };

  var approved = live.filter(function (m) { return statusOf(m) === 'approved'; });
  var hash = familyHash(family);
  if (!hash) {
    if (approved.length) return { ok: true, found: true, needs_pin: true };
    return { ok: true, found: true, status: 'pending', pending: live.map(display) };
  }
  if (!req.pin) return { ok: true, found: true, pin_required: true };
  var bad = checkPin(phone, req.pin, hash);
  if (bad) return bad;

  var pending = live.filter(function (m) { return statusOf(m) === 'pending'; }).map(display);
  if (!approved.length) return { ok: true, found: true, status: 'pending', pending: pending };
  return { ok: true, found: true, members: listView(approved), pending: pending };
}

/** { phone, pin } — first-time PIN for approved members who have none yet (v4 members, or after an admin reset). */
function setPin(req) {
  if (!rateOk('lk', MAX_LOOKUPS_PER_MINUTE, 60)) return { ok: false, error: 'busy' };
  var phone = normPhone(req.phone);
  var pin = String(req.pin || '');
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  if (!/^\d{4}$/.test(pin)) return { ok: false, error: 'bad_pin_format' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var family = findMembers(phone);
    if (familyHash(family)) return { ok: false, error: 'pin_exists' };
    var approved = family.filter(function (m) { return isActive(m) && statusOf(m) === 'approved'; });
    if (!approved.length) return { ok: false, error: 'not_approved' };
    writeHash(family, hashPin(phone, pin));
  } finally {
    lock.releaseLock();
  }
  return lookup({ phone: phone, pin: pin });
}

/** { phone, pin, items: [{ key, cls }], method, rid } — approved members only. */
function checkin(req) {
  var phone = normPhone(req.phone);
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  var method = clean(req.method, 30) || 'phone';

  var cache = CacheService.getScriptCache();
  var rid = clean(req.rid, 64);
  if (rid) { var seen = cache.get('rid_' + rid); if (seen) return JSON.parse(seen); }

  var family = findMembers(phone);
  var hash = familyHash(family);
  if (!hash) return { ok: false, error: 'no_pin' };
  var bad = checkPin(phone, req.pin, hash);
  if (bad) return bad;

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tz = ss.getSpreadsheetTimeZone();
    var targets = [];
    (req.items || []).slice(0, MAX_FAMILY).forEach(function (it) {
      var k = String(it && it.key || '');
      var m = family.filter(function (x) {
        return isActive(x) && statusOf(x) === 'approved' && memberKey(x.first_name, x.last_name) === k;
      })[0];
      if (m && !targets.some(function (t) { return t.m === m; })) targets.push({ m: m, cls: clean(it.cls, 60) || 'Unspecified' });
    });
    if (!targets.length) return { ok: false, error: 'not_approved' };

    var recent = recentCheckins(phone);
    var now = new Date();
    var att = sheet(ATTENDANCE, ATT_HEADERS);
    var checked = targets.map(function (t) {
      var full = fullName(t.m);
      var dup = recent[full.toLowerCase()] === true;
      if (!dup) {
        att.appendRow([
          now, Utilities.formatDate(now, tz, 'yyyy-MM-dd'), Utilities.formatDate(now, tz, 'h:mm a'),
          "'" + phone, full, t.cls, method, 'no'
        ]);
        recent[full.toLowerCase()] = true;
      }
      return { key: memberKey(t.m.first_name, t.m.last_name), display: shortOrFull(t.m, family), cls: t.cls, duplicate: dup };
    });

    var res = { ok: true, found: true, checked: checked };
    if (rid) cache.put('rid_' + rid, JSON.stringify(res), 600);
    return res;
  } finally {
    lock.releaseLock();
  }
}

/**
 * { phone, pin, first, last, parent, email, emergency, program, waiver: true }
 * New phone: the PIN becomes the family PIN. Existing phone: the PIN must match (adds a family member).
 */
function register(req) {
  if (!rateOk('rg', MAX_REGISTERS_PER_HOUR, 3600)) return { ok: false, error: 'busy' };
  var phone = normPhone(req.phone);
  var pin = String(req.pin || '');
  var first = clean(req.first, 40), last = clean(req.last, 40);
  var email = clean(req.email, 100), emergency = clean(req.emergency, 100);
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  if (!/^\d{4}$/.test(pin)) return { ok: false, error: 'bad_pin_format' };
  if (!first || !last) return { ok: false, error: 'missing_name' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'bad_email' };
  if (!emergency) return { ok: false, error: 'missing_emergency' };
  if (req.waiver !== true) return { ok: false, error: 'missing_waiver' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  var newRow;
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tz = ss.getSpreadsheetTimeZone();
    var family = findMembers(phone);
    var hash = familyHash(family);
    if (family.length && !hash) {
      // v4 family without a PIN: they must create it at check-in first, so a stranger can't claim the number.
      return { ok: false, error: 'set_pin_first' };
    }
    if (hash) {
      var bad = checkPin(phone, pin, hash);
      if (bad) return bad;
    } else {
      hash = hashPin(phone, pin);
    }
    var key = memberKey(first, last);
    var same = family.filter(function (m) { return memberKey(m.first_name, m.last_name) === key; })[0];
    if (same) return { ok: false, error: 'already_registered', status: statusOf(same) };
    if (family.length >= MAX_FAMILY) return { ok: false, error: 'family_full' };

    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    newRow = [
      "'" + phone, first, last, clean(req.program, 60), '', clean(req.parent, 60), today, true, 'Registered online',
      'Pending', hash, email, emergency, 'Accepted ' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd h:mm a')
    ];
    sheet(MEMBERS, MEMBER_HEADERS).appendRow(newRow);
  } finally {
    lock.releaseLock();
  }
  notifyAdmin(first + ' ' + last, phone, clean(req.program, 60), clean(req.parent, 60));
  return { ok: true, status: 'pending', display: display({ first_name: first, last_name: last }) };
}

/* ---------- PIN ---------- */

function hashPin(phone, pin) {
  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('PIN_SALT');
  if (!salt) { salt = Utilities.getUuid(); props.setProperty('PIN_SALT', salt); }
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + phone + ':' + pin, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { var h = (b & 0xff).toString(16); return h.length === 1 ? '0' + h : h; }).join('');
}

/** Returns null when the PIN is right, or an error object (bad_pin with tries left, or locked). */
function checkPin(phone, pin, hash) {
  var cache = CacheService.getScriptCache();
  var k = 'bad_' + phone;
  var fails = Number(cache.get(k) || 0);
  if (fails >= MAX_BAD_PINS) return { ok: false, error: 'locked', minutes: LOCK_MINUTES };
  if (/^\d{4}$/.test(String(pin || '')) && hashPin(phone, String(pin)) === hash) {
    if (fails) cache.remove(k);
    return null;
  }
  fails++;
  cache.put(k, String(fails), LOCK_MINUTES * 60);
  if (fails >= MAX_BAD_PINS) return { ok: false, error: 'locked', minutes: LOCK_MINUTES };
  return { ok: false, error: 'bad_pin', left: MAX_BAD_PINS - fails };
}

function familyHash(family) {
  for (var i = 0; i < family.length; i++) {
    var h = String(family[i].pin_hash || '').trim();
    if (h) return h;
  }
  return '';
}

function writeHash(family, hash) {
  var sh = sheet(MEMBERS, MEMBER_HEADERS);
  family.forEach(function (m) { sh.getRange(m._row, COL.pin_hash).setValue(hash); });
}

/* ---------- admin email ---------- */

function notifyAdmin(name, phone, program, parent) {
  try {
    var to = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL') || Session.getEffectiveUser().getEmail();
    if (!to) return;
    var url = SpreadsheetApp.getActiveSpreadsheet().getUrl();
    MailApp.sendEmail({
      to: to,
      subject: 'New member registration: ' + name,
      body: 'New registration waiting for approval.\n\n' +
            'Name: ' + name + '\nPhone: ' + prettyPhone(phone) + '\nProgram: ' + (program || '-') +
            (parent ? '\nParent/guardian: ' + parent : '') +
            '\n\nApprove: open the Members tab, find the row, set status (column J) to Approved.\n' + url
    });
  } catch (e) { /* email is a convenience; never block the registration */ }
}

/* ---------- helpers ---------- */

function findMembers(phone) {
  // Columns are read by POSITION (A=phone, B=first_name, ...), the same order the script writes them.
  var sh = sheet(MEMBERS, MEMBER_HEADERS);
  var rows = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < rows.length; i++) {
    if (normPhone(rows[i][0]) === phone) {
      var o = { _row: i + 1 };
      MEMBER_HEADERS.forEach(function (h, j) { o[h] = rows[i][j]; });
      if (String(o.first_name || '').trim()) out.push(o);
    }
  }
  return out;
}

// Blank status = Approved (members added by hand or before v5).
function statusOf(m) {
  var s = String(m.status || '').trim().toLowerCase();
  if (!s) return 'approved';
  if (s.indexOf('approv') === 0) return 'approved';
  if (s.indexOf('reject') === 0) return 'rejected';
  return 'pending';
}

function recentCheckins(phone) {
  var out = {};
  var sh = sheet(ATTENDANCE, ATT_HEADERS);
  var last = sh.getLastRow();
  if (last < 2) return out;
  var n = Math.min(200, last - 1);
  var rows = sh.getRange(last - n + 1, 1, n, 5).getValues(); // timestamp, date, time, phone, name
  var cutoff = Date.now() - DUPLICATE_WINDOW_MIN * 60000;
  rows.forEach(function (r) {
    if (r[0] instanceof Date && r[0].getTime() >= cutoff && normPhone(r[3]) === phone) {
      out[String(r[4] || '').trim().toLowerCase().replace(/\s+/g, ' ')] = true;
    }
  });
  return out;
}

function listView(list) {
  return list.slice(0, MAX_FAMILY).map(function (m) {
    return { key: memberKey(m.first_name, m.last_name), display: shortOrFull(m, list), program: String(m.program || '') };
  });
}

// "Sam K." unless two people in the family would look the same, then the full name.
function shortOrFull(m, family) {
  var s = display(m);
  return family.some(function (x) { return x !== m && display(x) === s; }) ? fullName(m) : s;
}

function isActive(m) { return String(m.active).toUpperCase() !== 'FALSE'; }

function memberKey(first, last) {
  return (String(first || '') + ' ' + String(last || '')).trim().toLowerCase().replace(/\s+/g, ' ');
}

function fullName(m) {
  return (String(m.first_name || '').trim() + ' ' + String(m.last_name || '').trim()).trim().replace(/\s+/g, ' ');
}

function display(m) {
  var f = String(m.first_name || '').trim();
  var l = String(m.last_name || '').trim();
  return (f + (l ? ' ' + l.charAt(0).toUpperCase() + '.' : '')).trim() || 'Member';
}

function sheet(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sh.getRange('A:A').setNumberFormat('@'); // keep phones as text
    return sh;
  }
  // Self-repair: if the header row was edited, shifted or is from an older version, put the correct headings back.
  var head = sh.getRange(1, 1, 1, headers.length).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
  if (head.join('|') !== headers.join('|')) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  }
  return sh;
}

function normPhone(p) {
  var d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d.charAt(0) === '1') d = d.substring(1);
  return d;
}

function prettyPhone(d) {
  return d.length === 10 ? '(' + d.substr(0, 3) + ') ' + d.substr(3, 3) + '-' + d.substr(6) : d;
}

function clean(s, max) {
  return String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/^[=+\-@]+/, '').trim().substring(0, max);
}

function rateOk(prefix, max, windowSec) {
  var c = CacheService.getScriptCache();
  var key = prefix + '_' + Math.floor(Date.now() / (windowSec * 1000));
  var n = Number(c.get(key) || 0) + 1;
  c.put(key, String(n), windowSec * 2);
  return n <= max;
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Run once from the editor (select "setup" > Run) after pasting v5:
 * creates/repairs the tabs, marks existing members Approved, adds the status dropdown and colors,
 * hides the pin_hash column, and asks for permissions (Sheets + send email).
 */
function setup() {
  var sh = sheet(MEMBERS, MEMBER_HEADERS);
  sheet(ATTENDANCE, ATT_HEADERS);
  hashPin('0000000000', '0000'); // creates the PIN salt

  var last = sh.getLastRow();
  if (last >= 2) {
    var rng = sh.getRange(2, 1, last - 1, MEMBER_HEADERS.length);
    var rows = rng.getValues();
    var statusCol = rows.map(function (r) {
      var s = String(r[COL.status - 1] || '').trim();
      return [String(r[1] || '').trim() && !s ? 'Approved' : s];
    });
    sh.getRange(2, COL.status, statusCol.length, 1).setValues(statusCol);
  }

  var maxRows = sh.getMaxRows();
  var statusRange = sh.getRange(2, COL.status, maxRows - 1, 1);
  statusRange.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build());

  var letter = String.fromCharCode(64 + COL.status); // J
  var whole = sh.getRange(2, 1, maxRows - 1, MEMBER_HEADERS.length);
  var colors = { Pending: '#FFF2CC', Approved: '#D9EAD3', Rejected: '#F4CCCC' };
  var rules = sh.getConditionalFormatRules().filter(function (r) {
    return !(r.getBooleanCondition() && String(r.getBooleanCondition().getCriteriaValues()[0] || '').indexOf('$' + letter + '2') > -1);
  });
  STATUSES.forEach(function (s) {
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$' + letter + '2="' + s + '"').setBackground(colors[s]).setRanges([whole]).build());
  });
  sh.setConditionalFormatRules(rules);

  sh.hideColumns(COL.pin_hash);
  MailApp.getRemainingDailyQuota(); // triggers the email permission prompt now
}
