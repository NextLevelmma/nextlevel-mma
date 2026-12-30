/**
 * Next Level MMA — registration, check-in, early check-in, trials, staff dashboard + website editor backend (Google Apps Script)  v28
 * Lives in: NLMMA Members sheet > Extensions > Apps Script > Code.gs   (source of truth: GitHub apps-script/Code.gs)
 * To update: paste this file, Save, then Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy
 *            (keeps the same /exec URL).
 *
 * v5 rules
 *   1. New people REGISTER first (register page). They are saved with status = Pending.
 *   2. The admin changes status to Approved (or Rejected) in the Members tab (dropdown in column J).
 *   3. Only Approved + active members can CHECK IN, and only with phone + 4-digit PIN.
 *   One PIN per phone number: a family that shares a phone shares the PIN.
 *   5 wrong PINs locks that phone for 15 minutes. 3 lockouts within 6 hours lock it for 6 hours (v22).
 *   Admin PIN reset: clear the pin_hash cells (column K) for that phone. The member creates a new PIN at the next check-in.
 *
 * Tabs (created / repaired automatically):
 *   Members    — phone | first_name | last_name | program | membership | parent_name | joined | active | notes |
 *                status | pin_hash | email | emergency_contact | waiver
 *   Attendance — timestamp | date | time | phone | name | class | method | new_member
 *
 * v6 adds EARLY CHECK-IN (same-day RSVP from home) + a COACH page:
 *   Schedule — day | start | end | class | coach | active      (admin edits; day can be "Mon, Wed")
 *   RSVPs    — timestamp | date | class_id | class | start | phone | name | status | arrived
 *   Settings — key | value   (coach_pin = the PIN for nextlevel-mma.com/coach)
 *   Members check in early on the day of class, until the class starts. They still check in at the door;
 *   that marks their RSVP "arrived" so the coach sees who showed up.
 *
 * v7 adds TRIALS: every "Book a trial class" form on the homepage is also saved here
 *   Trials   — timestamp | date | name | email | phone | program | experience | status | notes
 *   status dropdown: New → Contacted → Booked → Attended → Joined (or No-show / Not interested)
 *
 * v8 adds the STAFF dashboard (nextlevel-mma.com/staff):
 *   Settings: coach_pin (coaches) and admin_pin (admin, 6+ digits).
 *   Coach: today's roster, member list (no contact info), attendance history, trials (can update status/notes).
 *   Admin: everything, plus approve/reject/pause members, reset a PIN, switch classes on/off.
 *
 * v9: coaches can approve/reject new registrations; trial invites (text/WhatsApp/email/copy, all free)
 *   with a pre-filled register link; registering with a trial's phone/email marks that trial "Joined";
 *   admin edits website content (NLMMA Content sheet) from the dashboard.
 *   Settings: content_sheet_id (the NLMMA Content sheet), site_url.
 *
 * v10: the Website tab can ADD fields the site uses but the content sheet doesn't have yet (admin).
 *
 * v11: the site moved to GitHub Pages; trial bookings now email the admin from here (Netlify Forms is gone).
 *
 * v12: online LIABILITY WAIVER (nextlevel-mma.com/waiver). New members and trial bookings get the link as the next step
 *   (on screen + by email). Signatures go to the Waivers tab (driver's license columns are hidden and never shown on the
 *   website or in emails). Members' waiver column (N) becomes "Signed <date>". With Settings waiver_required = TRUE,
 *   door check-in and early check-in are blocked for anyone without a signed waiver.
 *   A paper waiver counts too: type "Signed (paper) <date>" in that member's waiver cell.
 *   The waiver text lives in WAIVER_SECTIONS below. If you change it, also change WAIVER_VERSION.
 * v28 (coach's plan schema). Run setup once after pasting. Replaces the v26 prices.
 *   Member types: Founding (current members; Founding Member $70 / Founding Junior $50), Standard (default; Standard Adult $129 /
 *   Standard Junior $149), Supporter (Supporter Adult / Supporter Junior, prices TBD: blank = not offered yet). All in Settings.
 *   Under youth_age (16) = Junior/Youth price, set from date of birth; moves to the adult price at 16. No family discount.
 *   Sign-up offers Standard, and Supporter once its prices are set; Founding is set by the admin (column tier). Column E = plan.
 *   Billing: every cycle_days (30) days per person from the day they are approved (column start_date); the current
 *   founding members start 2027-01-01. Bills are per person; the first contract_months (6) payments are the contract,
 *   then month to month. Paused/cancelled members are not billed. setup voids unpaid bills made with the old prices and
 *   removes the old settings (price_primary, family_discount_pct, due_day, billing_start, contract_discount_pct).
 *   Payment hold (per person): a member whose own bill is overdue (grace_days past due) can't check in until it's paid;
 *   the rest of the family still can (overdue_blocks_checkin, on by default). Paused = voluntary, not billed.
 *   Members pick which person's bill(s) they're paying on /profile.
 *   The old 6-months-up-front contract offer is switched off; contract signing comes back for the 6-month monthly contract.
 * v27: settings are stored as text, so Sheets can't turn billing_start (2027-01) into a date; dates already converted are read back correctly.
 * v26 (Phase 2: pricing and manual payments). Run setup once after pasting.
 *   Settings (editable in /staff -> Payments): price_primary, family_discount_pct, due_day, grace_days, overdue_blocks_checkin,
 *   zelle_to, zelle_name, contract_months, contract_discount_pct, contract_enabled, billing_start.
 *   - Payments tab: one bill per family per month (created at 6 AM on the 1st, or with /staff -> Payments -> Create bills).
 *     The primary member pays price_primary; everyone else on the phone gets family_discount_pct off. Paused, cancelled,
 *     pending and rejected members are not billed. A family with a contract gets no monthly bills for the months it covers.
 *   - Members see the amount due on /profile with the Zelle details and tap "I sent it" (status Reported); the admin confirms it
 *     in /staff -> Payments (Mark paid: Zelle, Cash, Card or Other), which emails a receipt. Waive and Reopen are there too.
 *   - Overdue = still Due grace_days after the due date: flagged on /profile and in /staff; blocks check-in only when
 *     overdue_blocks_checkin = TRUE.
 *   - Contract: contract_months paid up front at contract_discount_pct off, signed on /profile (typed signature, PDF in Drive
 *     folder "Contracts", Contracts tab). Hidden until contract_enabled = TRUE (the contract text is a draft for the coach).
 * v25: check-in and early check-in say which family members are paused (instead of just leaving them out).
 * v24: /staff → Tools has Back up now (admin) and a link to the NLMMA Backups folder.
 * v23 (Phase 1: members and memberships). Run setup once after pasting.
 *   Members get three new columns: dob | membership_status | primary.
 *   - membership (column E) is now filled automatically: Family when 2+ people share the phone (not cancelled/rejected),
 *     otherwise Standard. primary = the family's main adult (18+).
 *   - membership_status: Active / Paused / Cancelled (dropdown). Paused and Cancelled can't check in; the old active
 *     column (H) follows it. Admin changes it in /staff -> Members.
 *   - Sign-up asks for date of birth. Under 18 needs a parent/guardian name. Adding someone to an existing family needs an
 *     adult (18+) in that family. setup fills dob for existing members from their signed waivers.
 *   - When the primary member is cancelled, the next adult becomes primary. No adult left = the admin gets an email.
 *   - Members see their family's profile at nextlevel-mma.com/profile (phone + PIN): type, status, waiver, attendance
 *     count and recent classes, and can fix their email and emergency contact.
 *   - Change log tab: every staff change (approve, status, PIN reset, attendance, schedule, website, trials), member
 *     profile edits and automatic family changes, with who and when.
 *   - Nightly backup (2 AM): a copy of every tab in "NLMMA Backups" next to this sheet (30 kept) + a copy of each waiver PDF.
 *     Menu Next Level MMA > Back up now runs one right away.
 * v22: PIN lockout hardened. Wrong-PIN counting is done under a lock, so many requests sent at once can't slip past
 *   the 5-try limit. 3 lockouts within 6 hours = a 6-hour lock, and the admin gets an email. Staff (coach/admin) PINs
 *   still lock for 15 minutes, never longer, and the admin gets an email (at most one an hour). The Members sheet has a
 *   'Next Level MMA' menu: Unlock staff login, and Unlock a member's phone (keeps their PIN). Reset PIN also unlocks.
 * v21: MMA only for now (setup removes other programs' rows from the Schedule tab). Early check-in is for TOMORROW's
 *   classes only (the day before, so the coach can plan; not on class day) and the early page shows who else is coming.
 *   Coaches add attendance by hand in /staff (Attendance → Add attendance) for any recent class. The admin edits class
 *   times / days, adds and deletes classes in /staff → Schedule. Today's "arrived" counts every check-in (Attendance tab
 *   gets a class_start column). Waiver / register links no longer carry names, phones or emails: they carry a private
 *   key (k=...) and the page asks this script for the details. Faster dashboard (settings + schedule read once per call).
 *   Run setup once after pasting.
 * v20: staff can send a private 14-day "signed copy" link (WhatsApp / Text / Copy) from /staff; the person opens
 *   nextlevel-mma.com/my-waiver and downloads their signed PDF. Token + expiry kept in the Waivers tab (hidden).
 * v19: after signing, the waiver page offers "Download your signed copy (PDF)"; the signer's email is short with no personal
 *   details (new-domain Gmail filters), the admin copy keeps everything.
 * v18: the Waivers tab records whether each signed copy was emailed (emailed column: Sent / No email / Failed + reason),
 *   and staff can re-send a member's signed waiver (PDF) from /staff → Members → Email copy.
 * v17: door check-in only works while a scheduled class is open: from 30 minutes before it starts until it ends
 *   (Settings checkin_early_minutes; checkin_window = FALSE turns the rule off). Members pick from the classes open now.
 * v16: trial bookings pick a real class (next 14 days from the Schedule tab). Trials tab gets class_date / class columns,
 *   coaches can set or change it in /staff, Today shows "Trials coming today", and (Settings trial_reminders = TRUE)
 *   people get a reminder email at 8 AM on their class day. "Booked" status removed (the class column shows it).
 *   Run setup once (adds the columns + the daily reminder timer).
 * v15: emergency contact is two fields (name + phone) on registration, prefilled on the waiver; signing the waiver updates
 *   the member's emergency contact so both always match.
 * v14: registering the same person again on the same day (repeat tap / retry) shows success instead of "already registered".
 * v13: every signed waiver is also saved as a PDF in a "Waivers" folder next to this spreadsheet in Google Drive,
 *   linked in the Waivers tab (pdf column) and attached to the signed-copy emails. Run setup once (Drive permission).
 *
 * Rows from v4 (no status) count as Approved. Run setup() once after updating to fill them in and add the dropdown.
 */

var MEMBERS = 'Members';
var ATTENDANCE = 'Attendance';
var MEMBER_HEADERS = ['phone', 'first_name', 'last_name', 'program', 'membership', 'parent_name', 'joined', 'active', 'notes',
                      'status', 'pin_hash', 'email', 'emergency_contact', 'waiver', 'dob', 'membership_status', 'primary', 'tier', 'start_date'];
var COL = {}; MEMBER_HEADERS.forEach(function (h, i) { COL[h] = i + 1; }); // 1-based column numbers
var ATT_HEADERS = ['timestamp', 'date', 'time', 'phone', 'name', 'class', 'method', 'new_member', 'class_start'];
var ATT_ADD_DAYS = 14; // coaches can add attendance for classes up to this many days back
var PROGRAM = 'MMA';  // the only program for now
var STATUSES = ['Pending', 'Approved', 'Rejected'];
var MSTATUSES = ['Active', 'Paused', 'Cancelled'];           // v23 membership status
var CHANGELOG = 'Change log';
var CHANGELOG_HEADERS = ['timestamp', 'who', 'action', 'member', 'details'];
var BACKUP_FOLDER_NAME = 'NLMMA Backups';
var BACKUP_KEEP = 30;                                        // nightly copies kept
var MAX_LOOKUPS_PER_MINUTE = 40;  // slows down anyone trying to guess phone numbers
var MAX_REGISTERS_PER_HOUR = 30;  // slows down spam registrations
var MAX_BAD_PINS = 5;             // wrong PINs before the phone is locked
var LOCK_MINUTES = 15;
var LONG_LOCK_AFTER = 3;          // v22: this many lockouts within LONG_LOCK_MINUTES ...
var LONG_LOCK_MINUTES = 360;      // ... lock the phone for 6 hours (Google's cache keeps keys for 6 hours at most)
var DUPLICATE_WINDOW_MIN = 10;    // same person within 10 minutes = one check-in
var MAX_FAMILY = 10;
var SCHEDULE = 'Schedule';
var RSVPS = 'RSVPs';
var SETTINGS = 'Settings';
var SCHEDULE_HEADERS = ['day', 'start', 'end', 'class', 'coach', 'active'];
var RSVP_HEADERS = ['timestamp', 'date', 'class_id', 'class', 'start', 'phone', 'name', 'status', 'arrived'];
var SETTINGS_HEADERS = ['key', 'value', 'notes'];
var TRIALS = 'Trials';
var TRIAL_HEADERS = ['timestamp', 'date', 'name', 'email', 'phone', 'program', 'experience', 'status', 'notes', 'waiver',
                     'class_date', 'class', 'reminded'];
var TRIAL_STATUSES = ['New', 'Contacted', 'Attended', 'Joined', 'No-show', 'Not interested'];
var TRIAL_DAYS_AHEAD = 14; // how far ahead people can pick a trial class
var DEFAULT_CONTENT_SHEET_ID = '17odMCzccRPEmNmHqn9WY1KzuVoLY6pCy0NkltpGaBEM'; // NLMMA Content (admin@nextlevel-mma.com)
var DEFAULT_SITE_URL = 'https://nextlevel-mma.com';

/* ---------- waiver ---------- */
var WAIVERS = 'Waivers';
var WAIVER_HEADERS = ['timestamp', 'date', 'type', 'participant', 'date_of_birth', 'minor', 'participant_dl', 'phone', 'email',
                      'emergency_name', 'emergency_phone', 'guardian_name', 'guardian_dl', 'signature', 'waiver_version', 'device', 'pdf', 'emailed',
                      'share_token', 'share_expires'];
var W_PDF = 17, W_EMAILED = 18, W_TOKEN = 19, W_TOKEN_EXP = 20; // column numbers in the Waivers tab
var SHARE_DAYS = 14; // a "signed copy" link works for this many days
var WAIVER_FOLDER_NAME = 'Waivers';
var WAIVER_VERSION = '2026-12-v1';
var WAIVER_ORG = 'Next Level MMA and Americans Imams Academy (AIA)';
var WAIVER_TITLE = 'Mixed Martial Arts (MMA) Class Liability Waiver and Release Form';
var WAIVER_SECTIONS = [
  ['Waiver of Liability, Assumption of Risk, and Indemnity Agreement',
   'In consideration of being allowed to participate in any way in the training, instruction, competition, and related activities ("Activities") conducted at or by ' + WAIVER_ORG + ', I, the undersigned participant (or legal guardian if under 18), acknowledge, understand, and agree to the following:'],
  ['1. Acknowledgment of Risks',
   'I understand and acknowledge that participation in Mixed Martial Arts (MMA) and related training involves inherent physical risks, including but not limited to:\n\u2022 Serious bodily injury\n\u2022 Strains, sprains, broken bones, head injuries\n\u2022 Permanent disability or death\n\u2022 Exposure to communicable diseases (including COVID-19)\nThese risks may be caused by my own actions or inactions, those of others participating in the activity, the conditions in which the activity takes place, or the negligence of the "Releasees" named below.'],
  ['2. Release of Liability',
   'I hereby release, waive, discharge, and covenant not to sue:\n\u2022 The Organization/Facility: ' + WAIVER_ORG + '\n\u2022 The Owners, Directors, Managers, and Employees\n\u2022 Instructors, Coaches, Volunteers, and Trainers\n\u2022 Other Participants and Students\n(hereinafter collectively referred to as the "Releasees") from any and all liability, claims, demands, losses, or damages on my account caused or alleged to be caused in whole or in part by the negligence of the Releasees or otherwise.'],
  ['3. Assumption of Risk',
   'I fully understand the nature of MMA Activities and I voluntarily assume all the risks, known and unknown, even if arising from the negligence of the Releasees or others, and assume full responsibility for my participation.'],
  ['4. Indemnification',
   'I agree to indemnify and hold harmless the Releasees from any and all claims, actions, suits, costs, expenses, damages, and liabilities, including attorney\u2019s fees, brought as a result of my participation in the Activities or any related events.'],
  ['5. Medical Treatment',
   'I hereby consent to receive medical treatment deemed necessary if I am injured or require medical attention during my participation in the Activities. I agree to be financially responsible for any costs incurred as a result of such treatment.'],
  ['6. Photo/Video Release',
   'I grant ' + WAIVER_ORG + ' and its representatives the right to take photographs or videos of me during training and events, and to use them for promotional or educational purposes without compensation or approval.'],
  ['7. Severability',
   'If any part of this agreement is found to be invalid or unenforceable, the remaining provisions will remain in full force and effect.'],
  ['', 'I HAVE READ THIS WAIVER AND RELEASE OF LIABILITY, FULLY UNDERSTAND ITS TERMS, UNDERSTAND THAT I HAVE GIVEN UP SUBSTANTIAL RIGHTS BY SIGNING IT, AND SIGN IT FREELY AND VOLUNTARILY WITHOUT ANY INDUCEMENT.']
];
var ESIGN_CONSENT = 'I agree that typing my full name below is my electronic signature and has the same legal effect as a handwritten signature.';

function doPost(e) {
  _MEMO = {};
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.website) return json({ ok: false, error: 'bad_request' }); // honeypot
    if (req.action === 'lookup') return json(lookup(req));
    if (req.action === 'setpin') return json(setPin(req));
    if (req.action === 'checkin') return json(checkin(req));
    if (req.action === 'profile') return json(profile(req));
    if (req.action === 'profile_update') return json(profileUpdate(req));
    if (req.action === 'payment_report') return json(paymentReport(req));
    if (req.action === 'contract_text') return json(contractText());
    if (req.action === 'plans') return json(plansPublic());
    if (req.action === 'contract_sign') return json(contractSign(req));
    if (req.action === 'register') return json(register(req));
    if (req.action === 'rsvp') return json(rsvp(req));
    if (req.action === 'coach') return json(coach(req));
    if (req.action === 'trial') return json(trial(req));
    if (req.action === 'staff') return json(staff(req));
    if (req.action === 'staff_action') return json(staffAction(req));
    if (req.action === 'waiver_text') return json(waiverText());
    if (req.action === 'waiver') return json(signWaiver(req));
    if (req.action === 'waiver_pdf') return json(waiverPdfByToken(req));
    if (req.action === 'trial_classes') return json({ ok: true, classes: upcomingClasses() });
    if (req.action === 'link_details') return json(linkDetails(req));
    if (req.action === 'early_board') return json(earlyBoard());
    return json({ ok: false, error: 'unknown_action' });
  } catch (err) {
    return json({ ok: false, error: 'server_error' });
  } finally {
    _MEMO = null;
  }
}

/* Read-once cache for one request (settings, schedule, sheet handles). Off outside doPost, so the editor/timers
   always read fresh. Speeds up the dashboard a lot: it used to re-read the Settings tab for every member row. */
var _MEMO = null;
function memo(key, fn) {
  if (!_MEMO) return fn();
  if (!Object.prototype.hasOwnProperty.call(_MEMO, key)) _MEMO[key] = fn();
  return _MEMO[key];
}

function doGet() {
  return json({ ok: true, service: 'Next Level MMA check-in', version: 28 });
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
  // v28: payment hold per person; the rest of the family can still check in.
  var held = heldMap(phone);
  var onHold = approved.filter(function (m) { return held[nameKey(fullName(m))]; });
  approved = approved.filter(function (m) { return !held[nameKey(fullName(m))]; });
  if (!approved.length) return { ok: true, found: true, status: 'overdue', owed: familyBilling(phone).owed, names: onHold.map(function (m) { return shortOrFull(m, family); }) };
  var ready = approved.filter(waiverOk);
  var needs = approved.filter(function (m) { return !waiverOk(m); }).map(function (m) {
    return { key: memberKey(m.first_name, m.last_name), display: shortOrFull(m, approved), link: waiverLinkFor(m, 'm') };
  });
  if (!ready.length) return { ok: true, found: true, status: 'needs_waiver', needs_waiver: needs, pending: pending };
  var out = { ok: true, found: true, members: listView(ready), pending: pending, needs_waiver: needs,
              payment_hold: onHold.map(function (m) { return shortOrFull(m, family); }),
              paused: family.filter(function (m) { return statusOf(m) === 'approved' && mstatusOf(m) === 'Paused'; }).map(function (m) { return shortOrFull(m, family); }) };
  if (req.early || req.today) {
    // Early check-in page: tomorrow's classes (v21).
    var eb = earlyClasses();
    out.early_date = eb.date; out.early_day = eb.day; out.classes = eb.classes;
    out.rsvps = rsvpsFor(phone, false, eb.date); out.arrived = {};
  }
  else {
    // Door check-in: only while a scheduled class is open (30 min before start until it ends).
    var open = openForCheckin();
    if (!open.length && checkinWindowOn()) return { ok: true, found: true, status: 'no_class', next: nextClassText(), early: checkinEarlyMinutes() };
    out.checkin_classes = open.map(function (c) { return { cls: c.cls, start: c.start, end: c.end }; });
  }
  return out;
}

/* ---------- door check-in window (v17) ---------- */
function checkinWindowOn() { return String(settingValue('checkin_window')).trim().toUpperCase() !== 'FALSE'; }
function checkinEarlyMinutes() { var n = parseInt(settingValue('checkin_early_minutes'), 10); return n >= 0 && n <= 180 ? n : 30; }

/** Today's classes you can check in to right now: from N minutes before start until the class ends (no end time = 2 hours). */
function openForCheckin() {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var nowMin = Number(Utilities.formatDate(now, tz, 'H')) * 60 + Number(Utilities.formatDate(now, tz, 'm'));
  var early = checkinEarlyMinutes();
  var list = classesOnDate(today, tz);
  if (!checkinWindowOn()) return list;
  return list.filter(function (c) {
    var endMin = c.endMin > c.startMin ? c.endMin : c.startMin + 120;
    return nowMin >= c.startMin - early && nowMin <= endMin;
  });
}

/** "Mon, Dec 14 · 6:30 PM · MMA" for the next class that hasn't started (or '' if none in 2 weeks). */
function nextClassText() {
  var u = upcomingClasses();
  return u.length ? u[0].label : '';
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
  var held = heldMap(phone), heldNames = [];

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tz = ss.getSpreadsheetTimeZone();
    var targets = [], unsigned = [];
    var openNow = checkinWindowOn() ? openForCheckin() : null;
    if (openNow && !openNow.length) return { ok: false, error: 'no_class', next: nextClassText() };
    var openNames = openNow ? openNow.map(function (c) { return c.cls; }) : null;
    var startOf = function (name, want) { // the open class with this name (the one the member picked if two are open)
      if (!openNow) return clean(want, 20);
      var hit = openNow.filter(function (c) { return c.cls === name && (!want || c.start === want); })[0] ||
                openNow.filter(function (c) { return c.cls === name; })[0];
      return hit ? hit.start : '';
    };
    (req.items || []).slice(0, MAX_FAMILY).forEach(function (it) {
      var k = String(it && it.key || '');
      var m = family.filter(function (x) {
        return isActive(x) && statusOf(x) === 'approved' && memberKey(x.first_name, x.last_name) === k;
      })[0];
      if (m && !waiverOk(m)) { unsigned.push(display(m)); return; }
      if (m && held[nameKey(fullName(m))]) { heldNames.push(display(m)); return; }
      if (m && !targets.some(function (t) { return t.m === m; })) {
        // The class must be one that's open now; otherwise use the open class that fits their program (or the first one).
        var want = clean(it.cls, 60), cls = !openNames ? (want || 'Unspecified') : openNames.indexOf(want) > -1 ? want : '';
        if (!cls) {
          var prog = String(m.program || '').toLowerCase();
          cls = openNames.filter(function (n) { return prog && (n.toLowerCase().indexOf(prog) > -1 || prog.indexOf(n.toLowerCase()) > -1); })[0] || openNames[0];
        }
        targets.push({ m: m, cls: cls, start: startOf(cls, clean(it.start, 20)) });
      }
    });
    if (!targets.length) return { ok: false, error: heldNames.length ? 'overdue' : unsigned.length ? 'needs_waiver' : 'not_approved', names: heldNames.length ? heldNames : unsigned };

    var recent = recentCheckins(phone);
    var now = new Date();
    var att = sheet(ATTENDANCE, ATT_HEADERS);
    var checked = targets.map(function (t) {
      var full = fullName(t.m);
      var dup = recent[full.toLowerCase()] === true;
      if (!dup) {
        att.appendRow([
          now, Utilities.formatDate(now, tz, 'yyyy-MM-dd'), Utilities.formatDate(now, tz, 'h:mm a'),
          "'" + phone, full, t.cls, method, 'no', t.start || ''
        ]);
        recent[full.toLowerCase()] = true;
      }
      return { key: memberKey(t.m.first_name, t.m.last_name), display: shortOrFull(t.m, family), cls: t.cls, duplicate: dup };
    });

    try { markArrived(phone, targets.map(function (t) { return fullName(t.m); })); } catch (e) {}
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
  // v15: emergency contact comes as two fields (same as the waiver). Stored as "Name, (555) 555-5555".
  if (req.em_name !== undefined || req.em_phone !== undefined) {
    var emN = clean(req.em_name, 80), emP = normPhone(req.em_phone);
    if (!emN || emP.length !== 10) return { ok: false, error: 'missing_emergency' };
    emergency = emN + ', ' + prettyPhone(emP);
  }
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  if (!/^\d{4}$/.test(pin)) return { ok: false, error: 'bad_pin_format' };
  if (!first || !last) return { ok: false, error: 'missing_name' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'bad_email' }; // email is optional (preferred)
  if (!emergency) return { ok: false, error: 'missing_emergency' };
  if (req.waiver !== true) return { ok: false, error: 'missing_waiver' };
  // v23: date of birth (pages from before v23 don't send one). Under 18 needs a parent/guardian name.
  var dob = '';
  if (req.dob !== undefined) {
    dob = dobText(req.dob);
    var age = dob ? ageOf(dob) : null;
    if (age === null || age < 2 || age > 110) return { ok: false, error: 'bad_dob' };
    if (age < 18 && !clean(req.parent, 60)) return { ok: false, error: 'missing_parent' };
  }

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
      var bad = checkPin(phone, pin, hash, true); // this function already holds the script lock
      if (bad) return bad;
    } else {
      hash = hashPin(phone, pin);
    }
    var key = memberKey(first, last);
    var same = family.filter(function (m) { return memberKey(m.first_name, m.last_name) === key; })[0];
    if (same) {
      // Same person, right PIN, still pending and registered today = a repeat tap or a retry after a slow reply.
      // Show the same success screen instead of an error (nothing new is written, no second admin email).
      var joined = same.joined instanceof Date ? Utilities.formatDate(same.joined, tz, 'yyyy-MM-dd') : String(same.joined || '');
      if (statusOf(same) === 'pending' && joined === Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd')) {
        var signedBefore = /^signed/i.test(String(same.waiver || ''));
        return { ok: true, status: 'pending', repeat: true, display: display(same),
                 waiver_signed: signedBefore, waiver_link: signedBefore ? '' : waiverLinkFor(same, 'm') };
      }
      return { ok: false, error: 'already_registered', status: statusOf(same) };
    }
    if (family.length >= MAX_FAMILY) return { ok: false, error: 'family_full' };
    // v23: only a family with an adult (18+) in it can add people (the guardian adds the children).
    if (family.length && !family.some(function (m) { return statusOf(m) !== 'rejected' && mstatusOf(m) !== 'Cancelled' && isAdult(m); })) {
      return { ok: false, error: 'needs_adult' };
    }

    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    newRow = [
      "'" + phone, first, last, clean(req.program, 60) || PROGRAM, '', clean(req.parent, 60), today, true, 'Registered online',
      'Pending', hash, email, emergency, 'Accepted ' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd h:mm a'),
      dob ? "'" + dob : '', 'Active', '', String(req.tier || '').toLowerCase() === 'supporter' ? 'Supporter' : 'Standard', ''
    ];
    var fromTrial = false;
    try { fromTrial = markTrialJoined(phone, email); } catch (e) {}
    if (fromTrial) newRow[8] = 'Registered online (from trial)';
    var signed = '';
    try { signed = waiverOnFile(phone, key, email); } catch (e) {}
    newRow[COL.waiver - 1] = signed || 'Not signed yet';
    sheet(MEMBERS, MEMBER_HEADERS).appendRow(newRow);
    syncFamily(phone, 'system'); // v23: Standard / Family + primary adult
  } finally {
    lock.releaseLock();
  }
  notifyAdmin(first + ' ' + last, phone, clean(req.program, 60), clean(req.parent, 60));
  var m = { phone: phone, first_name: first, last_name: last, email: email, parent_name: clean(req.parent, 60), program: clean(req.program, 60),
            emergency_contact: emergency };
  var wl = waiverLinkFor(m, 'm');
  var needWaiver = !/^signed/i.test(String(newRow[COL.waiver - 1]));
  if (needWaiver && email) sendWaiverLink(email, first, wl, true);
  return { ok: true, status: 'pending', display: display({ first_name: first, last_name: last }),
           waiver_signed: !needWaiver, waiver_link: needWaiver ? wl : '' };
}

/* ---------- trial bookings ---------- */

/** { name, email, phone, program, experience } from the homepage trial form. */
function trial(req) {
  if (!rateOk('tr', MAX_REGISTERS_PER_HOUR, 3600)) return { ok: false, error: 'busy' };
  var name = clean(req.name, 80), email = clean(req.email, 100);
  var phone = normPhone(req.phone);
  var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!emailOk) email = '';
  // Email is preferred, not required: we need a name and at least one way to reach them.
  if (!name || (!emailOk && phone.length !== 10)) return { ok: false, error: 'missing' };
  var key = emailOk ? email.toLowerCase() : phone;
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    var sh = sheet(TRIALS, TRIAL_HEADERS);
    // Same email in the last 10 minutes = a double tap, keep one row.
    var last = sh.getLastRow();
    if (last >= 2) {
      var n = Math.min(50, last - 1);
      var recent = sh.getRange(last - n + 1, 1, n, 5).getValues();
      var cutoff = Date.now() - 10 * 60000;
      for (var i = 0; i < recent.length; i++) {
        if (recent[i][0] instanceof Date && recent[i][0].getTime() >= cutoff &&
            (String(recent[i][3]).toLowerCase() === key || normPhone(recent[i][4]) === key)) {
          return { ok: true, duplicate: true, waiver_link: trialWaiverLink(name, email, phone, clean(req.program, 60)) };
        }
      }
    }
    var now = new Date();
    var shownPhone = phone.length === 10 ? prettyPhone(phone) : clean(req.phone, 30);
    var nk = nameKey(name);
    var signed = '';
    try { signed = waiverOnFile(phone, nk, email, true); } catch (e) {}
    var picked = pickClass(req.class_id);
    sh.appendRow([now, Utilities.formatDate(now, tz, 'yyyy-MM-dd'), name, email, shownPhone,
                  clean(req.program, 60) || PROGRAM, clean(req.experience, 60), 'New', '', signed || 'Not signed yet',
                  picked ? "'" + picked.date : '', picked ? picked.label : '', '']);
  } finally {
    lock.releaseLock();
  }
  var pc = pickClass(req.class_id);
  notifyTrial(name, email, shownPhone, clean(req.program, 60), clean(req.experience, 60) + (pc ? '\nTrial class: ' + pc.full : ''));
  var tl = trialWaiverLink(name, email, phone, clean(req.program, 60));
  if (email) sendTrialConfirm(email, name.split(/\s+/)[0], pc ? pc.full : '', signed ? '' : tl);
  return { ok: true, waiver_signed: !!signed, waiver_link: signed ? '' : tl, trial_class: pc ? pc.full : '' };
}

function notifyTrial(name, email, phone, program, experience) {
  try {
    var to = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL') || Session.getEffectiveUser().getEmail();
    if (!to) return;
    var opts = {
      to: to,
      subject: 'New trial class booking: ' + name,
      body: 'New trial class booking from nextlevel-mma.com\n\n' +
            'Name: ' + name + '\nPhone: ' + (phone || '-') + '\nEmail: ' + (email || '-') +
            '\nProgram: ' + (program || '-') + '\nExperience: ' + (experience || '-') +
            '\n\nFollow up and invite them to register: ' + siteUrl() + '/staff (Trials tab)'
    };
    if (email) opts.replyTo = email;
    MailApp.sendEmail(opts);
  } catch (e) { /* email is a convenience; never block the booking */ }
}

/* ---------- trial → member ---------- */

function siteUrl() { return String(settingValue('site_url') || DEFAULT_SITE_URL).replace(/\/+$/, ''); }

/** Personal register link for a trial person. v21: a private key instead of their name / email / phone in the address. */
function registerLink(name, email, phone, program) {
  return siteUrl() + '/register?k=' + trialToken(name, email, phone);
}

/* ---------- private link keys (v21) ----------
   Links we send (waiver, register) carry k=<24 hex> instead of personal details. The key is a keyed hash of who the
   link is for, so it can't be guessed; the page sends it back (link_details) and gets the details to prefill. */
function linkSecret() {
  return memo('link_secret', function () {
    var props = PropertiesService.getScriptProperties(), s = props.getProperty('LINK_SECRET');
    if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('LINK_SECRET', s); }
    return s;
  });
}
function linkHash(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, linkSecret() + '|' + text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { var h = (b & 0xff).toString(16); return h.length === 1 ? '0' + h : h; }).join('').substring(0, 24);
}
function memberToken(m) { return linkHash('m|' + normPhone(m.phone) + '|' + memberKey(m.first_name, m.last_name)); }
function trialToken(name, email, phone) { return linkHash('t|' + nameKey(name) + '|' + String(email || '').trim().toLowerCase() + '|' + normPhone(phone)); }

/** Public: { k } -> who a waiver/register link is for (to prefill the form). */
function linkDetails(req) {
  if (!rateOk('ld', 60, 60)) return { ok: false, error: 'busy' };
  var k = String(req.k || '').toLowerCase();
  if (!/^[a-f0-9]{24}$/.test(k)) return { ok: false, error: 'not_found' };
  var mrows = sheet(MEMBERS, MEMBER_HEADERS).getDataRange().getValues();
  for (var i = 1; i < mrows.length; i++) {
    var o = {}; MEMBER_HEADERS.forEach(function (h, j) { o[h] = mrows[i][j]; });
    if (!String(o.first_name || '').trim() || memberToken(o) !== k) continue;
    var ec = splitEmergency(o.emergency_contact);
    return { ok: true, kind: 'member', first: String(o.first_name).trim(), last: String(o.last_name || '').trim(),
             phone: normPhone(o.phone), email: String(o.email || ''), guardian: String(o.parent_name || ''),
             program: String(o.program || ''), em_name: ec.name, em_phone: ec.phone };
  }
  var trows = sheet(TRIALS, TRIAL_HEADERS).getDataRange().getValues();
  for (var t = trows.length - 1; t >= 1; t--) {
    var x = trows[t];
    if (!String(x[2] || '').trim() || trialToken(x[2], x[3], x[4]) !== k) continue;
    var parts = String(x[2]).trim().split(/\s+/);
    return { ok: true, kind: 'trial', first: parts.shift() || '', last: parts.join(' '), phone: normPhone(x[4]),
             email: String(x[3] || ''), program: String(x[5] || '') };
  }
  return { ok: false, error: 'not_found' };
}

/** A new registration whose phone or email matches a trial booking: mark the trial Joined. */
function markTrialJoined(phone, email) {
  var sh = sheet(TRIALS, TRIAL_HEADERS);
  var rows = sh.getDataRange().getValues();
  var found = false;
  email = String(email || '').toLowerCase();
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var match = (phone && normPhone(r[4]) === phone) || (email && String(r[3]).toLowerCase() === email);
    if (!match) continue;
    found = true;
    if (String(r[7]) !== 'Joined') sh.getRange(i + 1, 8).setValue('Joined');
  }
  return found;
}

/* ---------- liability waiver ---------- */

function waiverRequired() { return String(settingValue('waiver_required')).trim().toUpperCase() !== 'FALSE'; }

/** Signed waiver on this member row? ("Signed ..." in the waiver column). With the setting off, everyone passes. */
function waiverOk(m, ignoreSetting) {
  if (!ignoreSetting && !waiverRequired()) return true;
  return /^signed/i.test(String(m.waiver || '').trim());
}

function linkWith(path, pairs) {
  var q = pairs.filter(function (x) { return String(x[1] || '').trim(); })
    .map(function (x) { return x[0] + '=' + encodeURIComponent(String(x[1]).trim()); });
  return siteUrl() + path + (q.length ? '?' + q.join('&') : '');
}

/** Personal waiver link for a member row: participant name, phone, email, parent prefilled. */
function waiverLinkFor(m, t) {
  return siteUrl() + '/waiver?k=' + memberToken(m);
}

/** "Jane Doe, (555) 555-5555" (or older free text) -> { name, phone }. */
function splitEmergency(s) {
  s = String(s || '').trim();
  var m = s.match(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/);
  var phone = m ? normPhone(m[0]) : '';
  var name = (m ? s.replace(m[0], ' ') : s).replace(/[,;:\-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^\d*$/.test(name)) name = '';
  return { name: name, phone: phone.length === 10 ? phone : '' };
}

function trialWaiverLink(name, email, phone, program) {
  return siteUrl() + '/waiver?k=' + trialToken(name, email, phone);
}

/** The waiver text the /waiver page shows (single source of truth, so the copy emailed matches what was signed). */
function waiverText() {
  return { ok: true, version: WAIVER_VERSION, title: WAIVER_TITLE, org: WAIVER_ORG,
           sections: WAIVER_SECTIONS.map(function (x) { return { heading: x[0], text: x[1] }; }), esign: ESIGN_CONSENT };
}

function waiverPlain() {
  return WAIVER_TITLE.toUpperCase() + '\n\n' + WAIVER_SECTIONS.map(function (x) {
    return (x[0] ? x[0] + '\n' : '') + x[1];
  }).join('\n\n');
}

function nameKey(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
function cleanDl(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 20); }
function maskDl(s) { s = String(s || ''); return s ? '****' + s.slice(-4) : '-'; }

/**
 * { kind: 'member'|'trial', first, last, dob: 'YYYY-MM-DD', dl, phone, email, em_name, em_phone,
 *   g_name, g_dl, signature, agree: true, esign: true, version, ua }
 * Under 18: the parent/guardian signs (their name + license); otherwise the participant signs.
 */
function signWaiver(req) {
  if (!rateOk('wv', MAX_REGISTERS_PER_HOUR, 3600)) return { ok: false, error: 'busy' };
  if (String(req.version || '') !== WAIVER_VERSION) return { ok: false, error: 'old_version' };
  var first = clean(req.first, 40), last = clean(req.last, 40);
  var phone = normPhone(req.phone), email = clean(req.email, 100);
  var emName = clean(req.em_name, 80), emPhone = normPhone(req.em_phone);
  if (!first || !last) return { ok: false, error: 'missing_name' };
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'bad_email' };
  if (!emName || emPhone.length !== 10) return { ok: false, error: 'missing_emergency' };
  if (req.agree !== true || req.esign !== true) return { ok: false, error: 'missing_agree' };

  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var dm = String(req.dob || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dm) return { ok: false, error: 'bad_dob' };
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd').split('-').map(Number);
  var y = Number(dm[1]), mo = Number(dm[2]), d = Number(dm[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return { ok: false, error: 'bad_dob' };
  var age = today[0] - y - ((today[1] < mo || (today[1] === mo && today[2] < d)) ? 1 : 0);
  if (age < 2 || age > 110) return { ok: false, error: 'bad_dob' };
  var minor = age < 18;

  var participant = first + ' ' + last;
  var dl = cleanDl(req.dl), gName = clean(req.g_name, 80), gDl = cleanDl(req.g_dl);
  var sig = clean(req.signature, 80);
  if (minor) {
    if (!gName) return { ok: false, error: 'missing_guardian' };
    if (gDl.length < 4) return { ok: false, error: 'missing_guardian_dl' };
    if (nameKey(sig) !== nameKey(gName)) return { ok: false, error: 'signature_mismatch' };
  } else {
    if (dl.length < 4) return { ok: false, error: 'missing_dl' };
    if (nameKey(sig) !== nameKey(participant)) return { ok: false, error: 'signature_mismatch' };
    gName = ''; gDl = '';
  }

  var now = new Date(), stamp = Utilities.formatDate(now, tz, 'yyyy-MM-dd h:mm a');
  var kind = req.kind === 'trial' ? 'trial' : 'member';
  var matched = false, wrow = 0, pdfErr = '';
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    sheet(WAIVERS, WAIVER_HEADERS).appendRow([
      now, Utilities.formatDate(now, tz, 'yyyy-MM-dd'), kind, participant, dm[0], minor ? 'yes' : 'no', dl ? "'" + dl : '',
      "'" + phone, email, emName, prettyPhone(emPhone), gName, gDl ? "'" + gDl : '', sig, WAIVER_VERSION, clean(req.ua, 200), ''
    ]);
    wrow = sheet(WAIVERS, WAIVER_HEADERS).getLastRow();
    matched = markWaiverSigned(phone, nameKey(participant), email, 'Signed ' + stamp, emName + ', ' + prettyPhone(emPhone));
  } finally {
    lock.releaseLock();
  }

  // Signed copies: to the signer (if they gave an email) and to the admin. License numbers are masked.
  var body = 'Signed online at ' + siteUrl() + '/waiver on ' + stamp + ' (waiver version ' + WAIVER_VERSION + ').\n\n' +
             'Participant: ' + participant + '\nDate of birth: ' + dm[0] + (minor ? ' (under 18)' : '') +
             (minor ? '' : '\nDriver license: ' + maskDl(dl)) +
             '\nPhone: ' + prettyPhone(phone) + '\nEmail: ' + (email || '-') +
             '\nEmergency contact: ' + emName + ', ' + prettyPhone(emPhone) +
             (minor ? '\nParent/guardian: ' + gName + '\nParent/guardian driver license: ' + maskDl(gDl) : '') +
             '\nElectronic signature: ' + sig + '\n' + ESIGN_CONSENT + '\n\n----------------------------------------\n\n' + waiverPlain();
  // PDF copy in Drive (Waivers folder). Never blocks the signature if Drive has a hiccup.
  var pdf = null;
  try {
    pdf = saveWaiverPdf({ when: now, stamp: stamp, participant: participant, dob: dm[0], minor: minor, dl: dl, phone: phone, email: email,
                          emName: emName, emPhone: emPhone, gName: gName, gDl: gDl, sig: sig, kind: kind });
    if (pdf && wrow) sheet(WAIVERS, WAIVER_HEADERS).getRange(wrow, W_PDF).setValue(pdf.url);
  } catch (e) { pdfErr = String(e && e.message || e); }
  var att = pdf ? [pdf.blob] : [];
  if (pdf) body = 'Signed copy (PDF) attached.\n\n' + body;
  // The signer's email is kept short and free of personal details (Gmail filters reject those from new domains);
  // the full details stay in the admin copy and in the PDF. Every send is recorded in the Waivers tab (emailed column).
  var signerBody = 'Hi,\n\nThank you for signing the Next Level MMA liability waiver for ' + participant + ' on ' + stamp + '.' +
                   (pdf ? ' Your signed copy is attached as a PDF.' : '') + '\n\nSee you on the mats,\nNext Level MMA\n' + siteUrl();
  var sent = sendSignedCopy(email, signerBody, att);
  if (wrow) { try { sheet(WAIVERS, WAIVER_HEADERS).getRange(wrow, W_EMAILED).setValue(sent.note + (pdfErr ? ' | PDF failed: ' + pdfErr.substring(0, 120) : '')); } catch (e) {} }
  try {
    var to = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL') || Session.getEffectiveUser().getEmail();
    var adminOpts = { to: to, subject: 'Waiver signed: ' + participant + (minor ? ' (minor, signed by ' + gName + ')' : ''),
                      body: body + (pdf ? '\n\nDrive copy: ' + pdf.url : '') + '\n\nCopy to signer: ' + sent.note, name: 'Next Level MMA', attachments: att };
    if (email) adminOpts.replyTo = email;
    if (to) MailApp.sendEmail(adminOpts);
  } catch (e) {}
  // The signed PDF also goes straight back to the page, so the signer can download it even if email is filtered.
  var pdfB64 = '', pdfName = '';
  try { if (pdf) { pdfB64 = Utilities.base64Encode(pdf.blob.getBytes()); pdfName = pdf.blob.getName(); } } catch (e) {}
  return { ok: true, participant: participant, minor: minor, matched_member: matched, emailed: sent.ok, email_error: sent.ok || !email ? '' : sent.note,
           pdf_b64: pdfB64, pdf_name: pdfName };
}

/** Send the signed copy; returns { ok, note } with the exact outcome for the emailed column. */
function sendSignedCopy(email, body, att) {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  if (!email) return { ok: false, note: 'No email on the waiver' };
  try {
    MailApp.sendEmail({ to: email, subject: 'Your signed waiver: Next Level MMA', body: body, name: 'Next Level MMA', attachments: att || [] });
    return { ok: true, note: 'Sent to ' + email + ' ' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd h:mm a') };
  } catch (e) {
    var q = ''; try { q = ' (emails left today: ' + MailApp.getRemainingDailyQuota() + ')'; } catch (x) {}
    return { ok: false, note: 'Failed: ' + String(e && e.message || e).substring(0, 160) + q };
  }
}

/** Staff "Email copy": re-send a member's latest signed waiver (PDF from Drive, or rebuilt) to their email. */
function resendWaiver(m) {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var phone = normPhone(m.phone), key = memberKey(m.first_name, m.last_name);
  var sh = sheet(WAIVERS, WAIVER_HEADERS), last = sh.getLastRow();
  if (last < 2) return { ok: false, error: 'no_waiver' };
  var rows = sh.getRange(2, 1, last - 1, WAIVER_HEADERS.length).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    if (normPhone(r[7]) !== phone || nameKey(r[3]) !== key) continue;
    var to = String(m.email || '').trim() || String(r[8] || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: 'no_email' };
    var when = r[0] instanceof Date ? r[0] : new Date();
    var blob = null;
    var url = String(r[W_PDF - 1] || ''), idm = url.match(/\/d\/([^\/]+)/);
    try { if (idm) blob = DriveApp.getFileById(idm[1]).getBlob(); } catch (e) {}
    if (!blob) {
      try {
        blob = saveWaiverPdf({ when: when, stamp: Utilities.formatDate(when, tz, 'yyyy-MM-dd h:mm a'), participant: String(r[3]),
          dob: r[4] instanceof Date ? Utilities.formatDate(r[4], tz, 'yyyy-MM-dd') : String(r[4]), minor: String(r[5]) === 'yes',
          dl: String(r[6]), phone: phone, email: to, emName: String(r[9]), emPhone: normPhone(r[10]),
          gName: String(r[11] || ''), gDl: String(r[12] || ''), sig: String(r[13]), kind: String(r[2]) }).blob;
      } catch (e) {}
    }
    var body = 'Hi,\n\nAttached is the signed Next Level MMA liability waiver for ' + String(r[3]) + ', signed on ' +
               Utilities.formatDate(when, tz, 'yyyy-MM-dd h:mm a') + '.\n\nNext Level MMA';
    var sent = sendSignedCopy(to, body, blob ? [blob] : []);
    try { sh.getRange(i + 2, W_EMAILED).setValue(sent.note + ' (resent by staff)'); } catch (e) {}
    return sent.ok ? { ok: true, to: to } : { ok: false, error: 'send_failed', detail: sent.note };
  }
  return { ok: false, error: 'no_waiver' };
}

/** Public: { token } from a staff-shared link -> the signed PDF (base64) while the link is valid. */
function waiverPdfByToken(req) {
  if (!rateOk('wp', 60, 3600)) return { ok: false, error: 'busy' };
  var token = String(req.token || '');
  if (!/^[a-f0-9]{48,80}$/i.test(token)) return { ok: false, error: 'invalid' };
  var sh = sheet(WAIVERS, WAIVER_HEADERS), last = sh.getLastRow();
  if (last < 2) return { ok: false, error: 'invalid' };
  var rows = sh.getRange(2, 1, last - 1, WAIVER_HEADERS.length).getValues();
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[W_TOKEN - 1]) !== token) continue;
    var exp = r[W_TOKEN_EXP - 1];
    if (!(exp instanceof Date) || exp.getTime() < Date.now()) return { ok: false, error: 'expired' };
    var when = r[0] instanceof Date ? r[0] : new Date();
    var blob = null, url = String(r[W_PDF - 1] || ''), idm = url.match(/\/d\/([^\/]+)/);
    try { if (idm) blob = DriveApp.getFileById(idm[1]).getBlob(); } catch (e) {}
    if (!blob) {
      blob = saveWaiverPdf({ when: when, stamp: Utilities.formatDate(when, tz, 'yyyy-MM-dd h:mm a'), participant: String(r[3]),
        dob: r[4] instanceof Date ? Utilities.formatDate(r[4], tz, 'yyyy-MM-dd') : String(r[4]), minor: String(r[5]) === 'yes',
        dl: String(r[6]), phone: normPhone(r[7]), email: String(r[8] || ''), emName: String(r[9]), emPhone: normPhone(r[10]),
        gName: String(r[11] || ''), gDl: String(r[12] || ''), sig: String(r[13]), kind: String(r[2]) }).blob;
    }
    return { ok: true, participant: String(r[3]), signed: Utilities.formatDate(when, tz, 'MMM d, yyyy h:mm a'),
             pdf_b64: Utilities.base64Encode(blob.getBytes()),
             pdf_name: Utilities.formatDate(when, tz, 'yyyy-MM-dd') + ' Waiver - ' + String(r[3]).replace(/[\\\/:*?"<>|]/g, '') + '.pdf',
             expires: Utilities.formatDate(exp, tz, 'MMM d, yyyy') };
  }
  return { ok: false, error: 'invalid' }; // no such link (mistyped, or replaced by a newer one)
}

/** The "Waivers" folder next to the Members spreadsheet (created once; id remembered). */
function waiverFolder() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('WAIVER_FOLDER_ID');
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  var ssFile = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId());
  var parents = ssFile.getParents(), parent = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  var found = parent.getFoldersByName(WAIVER_FOLDER_NAME);
  var folder = found.hasNext() ? found.next() : parent.createFolder(WAIVER_FOLDER_NAME);
  props.setProperty('WAIVER_FOLDER_ID', folder.getId());
  return folder;
}

function htmlEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/** Build the signed waiver as a PDF and save it to Drive/Waivers. Returns { url, blob }. License numbers: last 4 only. */
function saveWaiverPdf(w) {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var rows = [['Participant', w.participant], ['Date of birth', w.dob + (w.minor ? ' (under 18)' : '')]];
  if (!w.minor) rows.push(['Driver license', maskDl(w.dl)]);
  rows.push(['Phone', prettyPhone(w.phone)], ['Email', w.email || '-'], ['Emergency contact', w.emName + ', ' + prettyPhone(w.emPhone)]);
  if (w.minor) rows.push(['Parent / guardian', w.gName], ['Parent / guardian driver license', maskDl(w.gDl)]);
  rows.push(['Signed by', w.minor ? w.gName + ' (parent/guardian)' : w.participant], ['Signed on', w.stamp + ' (' + tz + ')'],
            ['Waiver version', WAIVER_VERSION], ['Signed via', siteUrl() + '/waiver (' + (w.kind === 'trial' ? 'trial booking' : 'member') + ')']);
  var html = '<html><head><meta charset="utf-8"><style>' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;color:#111;line-height:1.45;margin:28px 36px}' +
    '.brand{font-weight:bold;letter-spacing:2px;color:#FF5A1F;font-size:10pt}' +
    'h1{font-size:14pt;text-align:center;margin:6px 0 14px;text-transform:uppercase}' +
    'h2{font-size:11pt;margin:12px 0 3px}p{margin:0;white-space:pre-line}' +
    '.final{margin-top:12px;font-weight:bold}' +
    'table{border-collapse:collapse;width:100%;margin-top:6px}td{border:1px solid #bbb;padding:5px 8px;vertical-align:top}' +
    'td.k{width:34%;background:#f3f3f3;font-weight:bold}' +
    '.sig{font-family:"Brush Script MT","Segoe Script",cursive;font-style:italic;font-size:20pt;border-bottom:1px solid #111;padding:4px 2px;margin-top:6px}' +
    '.small{font-size:8.5pt;color:#555;margin-top:6px}</style></head><body>' +
    '<div class="brand">NEXT LEVEL MMA</div><h1>' + htmlEsc(WAIVER_TITLE) + '</h1>';
  WAIVER_SECTIONS.forEach(function (x, i) {
    if (x[0]) html += '<h2>' + htmlEsc(x[0]) + '</h2>';
    html += '<p' + (!x[0] && i === WAIVER_SECTIONS.length - 1 ? ' class="final"' : '') + '>' + htmlEsc(x[1]) + '</p>';
  });
  html += '<h2 style="margin-top:18px">Signature</h2><table>' +
    rows.map(function (r) { return '<tr><td class="k">' + htmlEsc(r[0]) + '</td><td>' + htmlEsc(r[1]) + '</td></tr>'; }).join('') + '</table>' +
    '<div class="sig">' + htmlEsc(w.sig) + '</div>' +
    '<p class="small">' + htmlEsc(ESIGN_CONSENT) + ' Typed electronic signature, agreed to on ' + htmlEsc(w.stamp) + '.</p></body></html>';
  var name = Utilities.formatDate(w.when, tz, 'yyyy-MM-dd') + ' Waiver - ' + w.participant.replace(/[\\\/:*?"<>|]/g, '') + '.pdf';
  var blob = Utilities.newBlob(html, 'text/html', 'waiver.html').getAs('application/pdf').setName(name);
  var file = waiverFolder().createFile(blob);
  return { url: file.getUrl(), blob: blob };
}

/** Admin tool (Run it from the editor): makes PDFs for any Waivers rows that don't have one yet. */
function makeMissingWaiverPdfs() {
  var sh = sheet(WAIVERS, WAIVER_HEADERS), last = sh.getLastRow(), made = 0;
  if (last < 2) return 0;
  var rows = sh.getRange(2, 1, last - 1, WAIVER_HEADERS.length).getValues();
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  for (var i = 0; i < rows.length && made < 40; i++) {
    var r = rows[i];
    if (String(r[W_PDF - 1] || '').trim() || !String(r[3] || '').trim()) continue;
    var when = r[0] instanceof Date ? r[0] : new Date();
    var pdf = saveWaiverPdf({ when: when, stamp: Utilities.formatDate(when, tz, 'yyyy-MM-dd h:mm a'), participant: String(r[3]),
      dob: r[4] instanceof Date ? Utilities.formatDate(r[4], tz, 'yyyy-MM-dd') : String(r[4]), minor: String(r[5]) === 'yes',
      dl: String(r[6]), phone: normPhone(r[7]), email: String(r[8] || ''), emName: String(r[9]), emPhone: normPhone(r[10]),
      gName: String(r[11] || ''), gDl: String(r[12] || ''), sig: String(r[13]), kind: String(r[2]) });
    sh.getRange(i + 2, W_PDF).setValue(pdf.url); made++;
  }
  return made;
}

/** Mark Members rows (same phone + same name) and Trials rows (same phone or email) as signed. */
function markWaiverSigned(phone, key, email, value, emergency) {
  var matched = false;
  var msh = sheet(MEMBERS, MEMBER_HEADERS), mrows = msh.getDataRange().getValues();
  for (var i = 1; i < mrows.length; i++) {
    if (normPhone(mrows[i][0]) === phone && memberKey(mrows[i][1], mrows[i][2]) === key) {
      msh.getRange(i + 1, COL.waiver).setValue(value); matched = true;
      // The emergency contact on the signed waiver is the one we keep for the member.
      if (emergency && String(mrows[i][COL.emergency_contact - 1] || '').trim() !== emergency) {
        msh.getRange(i + 1, COL.emergency_contact).setValue(emergency);
      }
    }
  }
  var tsh = sheet(TRIALS, TRIAL_HEADERS), trows = tsh.getDataRange().getValues();
  email = String(email || '').toLowerCase();
  for (var j = 1; j < trows.length; j++) {
    if ((phone && normPhone(trows[j][4]) === phone) || (email && String(trows[j][3]).toLowerCase() === email)) {
      tsh.getRange(j + 1, 10).setValue(value);
    }
  }
  return matched;
}

/**
 * Already signed before registering / booking? Returns "Signed <date>" or ''.
 * Exact name + phone match; for a trial (loose) any waiver from the same phone or email counts.
 */
function waiverOnFile(phone, key, email, loose) {
  var sh = sheet(WAIVERS, WAIVER_HEADERS), last = sh.getLastRow();
  if (last < 2) return '';
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var rows = sh.getRange(2, 1, last - 1, 9).getValues();
  email = String(email || '').toLowerCase();
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    var samePhone = phone && normPhone(r[7]) === phone;
    var hit = loose ? (samePhone || (email && String(r[8]).toLowerCase() === email)) : (samePhone && nameKey(r[3]) === key);
    if (hit) return 'Signed ' + (r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd h:mm a') : String(r[1]));
  }
  return '';
}

/** Trials with a class on this date (not closed), for the Today tab. */
function trialsOn(ds) {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var sh = sheet(TRIALS, TRIAL_HEADERS), last = sh.getLastRow(), out = [];
  if (last < 2) return out;
  var rows = sh.getRange(2, 1, last - 1, TRIAL_HEADERS.length).getValues();
  rows.forEach(function (r) {
    if (dateKey(r[10], tz) !== ds || !String(r[2]).trim()) return;
    if (['Joined', 'No-show', 'Not interested'].indexOf(String(r[7])) > -1) return;
    out.push({ name: String(r[2]), cls: String(r[11] || ''), program: String(r[5] || ''), status: String(r[7] || 'New'),
               waiver: /^signed/i.test(String(r[9] || '')) ? 'signed' : '' });
  });
  out.sort(function (a, b) { return toMinutes(a.cls.split(' · ')[0]) - toMinutes(b.cls.split(' · ')[0]); });
  return out;
}

/** Booking confirmation to the trial person: their class (if picked) + waiver link (if not signed). */
function sendTrialConfirm(to, first, classText, waiverLink) {
  try {
    MailApp.sendEmail({
      to: to,
      subject: classText ? 'Your trial class at Next Level MMA: ' + classText : 'Thanks for booking a trial at Next Level MMA',
      body: 'Hi ' + (first || 'there') + ',\n\nThanks for booking a free trial class at Next Level MMA!\n\n' +
            (classText ? 'Your class: ' + classText + '\nWhere: 5206 Ben Davis Rd, Sachse, TX 75048\n\n'
                       : 'A coach will contact you to pick a class time.\n\n') +
            (waiverLink ? 'Before your first class, please sign the liability waiver online (about 2 minutes). A parent or guardian signs for anyone under 18:\n\n' + waiverLink + '\n\n' : '') +
            'Wear comfortable workout clothes and bring water. Please arrive 10 minutes early.\n\nSee you on the mats,\nNext Level MMA',
      name: 'Next Level MMA'
    });
  } catch (e) { /* never block a booking on email */ }
}

function trialRemindersOn() { return String(settingValue('trial_reminders')).trim().toUpperCase() !== 'FALSE'; }

/** Runs every morning (timer made by setup): reminds today's trial people who gave an email. */
function sendTrialReminders() {
  if (!trialRemindersOn()) return 0;
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var sh = sheet(TRIALS, TRIAL_HEADERS), last = sh.getLastRow(), sent = 0;
  if (last < 2) return 0;
  var rows = sh.getRange(2, 1, last - 1, TRIAL_HEADERS.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i], to = String(r[3] || '').trim();
    if (dateKey(r[10], tz) !== today || String(r[12] || '').trim()) continue;
    if (['Joined', 'No-show', 'Not interested'].indexOf(String(r[7])) > -1) continue;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) continue;
    var signed = /^signed/i.test(String(r[9] || ''));
    var wl = signed ? '' : trialWaiverLink(String(r[2]), to, normPhone(r[4]), String(r[5] || ''));
    try {
      MailApp.sendEmail({
        to: to,
        subject: 'See you today: ' + String(r[11]) + ' at Next Level MMA',
        body: 'Hi ' + String(r[2]).trim().split(/\s+/)[0] + ',\n\nJust a reminder: your free trial class is today.\n\n' +
              'Class: ' + trialClassText(r[10], r[11], tz) + '\nWhere: 5206 Ben Davis Rd, Sachse, TX 75048\n\n' +
              (wl ? 'Please sign the waiver before you come (about 2 minutes):\n' + wl + '\n\n' : '') +
              'Wear comfortable workout clothes, bring water, and arrive 10 minutes early.\n\nSee you on the mats,\nNext Level MMA',
        name: 'Next Level MMA'
      });
      sh.getRange(i + 2, 13).setValue('Sent ' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd h:mm a'));
      sent++;
    } catch (e) {}
  }
  return sent;
}

function sendWaiverLink(to, first, link, member) {
  try {
    MailApp.sendEmail({
      to: to,
      subject: 'Next step: sign your Next Level MMA waiver',
      body: 'Hi ' + (first || 'there') + ',\n\n' +
            (member ? 'Thanks for registering with Next Level MMA! ' : 'Thanks for booking a trial class at Next Level MMA! ') +
            'Before your first class, please sign the liability waiver online (about 2 minutes):\n\n' + link + '\n\n' +
            'A parent or guardian signs for anyone under 18. ' +
            (member ? 'You can check in once a coach approves you and your waiver is signed.' : 'Please sign it before you come in.') +
            '\n\nSee you on the mats,\nNext Level MMA',
      name: 'Next Level MMA'
    });
  } catch (e) { /* never block sign-up on email */ }
}

/* ---------- website content (NLMMA Content sheet) ---------- */

function contentSheet() {
  var id = String(settingValue('content_sheet_id') || DEFAULT_CONTENT_SHEET_ID).trim();
  return SpreadsheetApp.openById(id).getSheets()[0];
}

/** Rows of the content sheet: { row, key, value, notes, section }. SECTION rows become headings. */
function readContent() {
  var rows = contentSheet().getDataRange().getValues();
  var out = [], section = '';
  for (var i = 1; i < rows.length; i++) {
    var key = String(rows[i][0] || '').trim();
    if (!key) continue;
    if (key === 'SECTION') { section = String(rows[i][1] || '').replace(/^[\s—-]+|[\s—-]+$/g, ''); continue; }
    out.push({ row: i + 1, key: key, value: String(rows[i][1] === undefined ? '' : rows[i][1]), notes: String(rows[i][2] || ''), section: section });
  }
  return out;
}

/* ---------- early check-in (RSVP) ---------- */

/**
 * { phone, pin, class_id, items: [key], cancel: bool }
 * v21: only for tomorrow's classes (the day before class). Approved + active members with a signed waiver.
 */
function rsvp(req) {
  var phone = normPhone(req.phone);
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  var family = findMembers(phone);
  var hash = familyHash(family);
  if (!hash) return { ok: false, error: 'no_pin' };
  var bad = checkPin(phone, req.pin, hash);
  if (bad) return bad;

  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var board = earlyClasses();
  var id = String(req.class_id || '');
  var cls = board.classes.filter(function (c) { return c.id === id; })[0];
  if (!cls) {
    // A class today (or an old page from yesterday): early check-in for it has closed.
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var idDate = id.split('|')[0];
    return { ok: false, error: idDate <= today ? 'same_day' : 'no_class', classes: board.classes };
  }

  var people = [], rheld = heldMap(phone);
  (req.items || []).slice(0, MAX_FAMILY).forEach(function (k) {
    var m = family.filter(function (x) {
      return isActive(x) && statusOf(x) === 'approved' && memberKey(x.first_name, x.last_name) === String(k);
    })[0];
    if (m && waiverOk(m) && !rheld[nameKey(fullName(m))] && people.indexOf(m) < 0) people.push(m);
  });
  if (!people.length) return { ok: false, error: Object.keys(rheld).length ? 'overdue' : 'not_approved' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = sheet(RSVPS, RSVP_HEADERS);
    var rows = sh.getDataRange().getValues();
    people.forEach(function (m) {
      var name = fullName(m), row = -1;
      for (var i = 1; i < rows.length; i++) {
        if (dateKey(rows[i][1], tz) === board.date && String(rows[i][2]) === cls.id &&
            normPhone(rows[i][5]) === phone && String(rows[i][6]).toLowerCase() === name.toLowerCase()) { row = i + 1; break; }
      }
      if (req.cancel) { if (row > 0) sh.getRange(row, 8).setValue('cancelled'); }
      else if (row > 0) sh.getRange(row, 8).setValue('going');
      else sh.appendRow([new Date(), "'" + board.date, cls.id, cls.cls, cls.start, "'" + phone, name, 'going', '']);
    });
  } finally {
    lock.releaseLock();
  }
  var after = earlyClasses();
  return { ok: true, classes: after.classes, rsvps: rsvpsFor(phone, false, after.date), arrived: {}, locked: [] };
}

/** { pin } — today's classes with who is coming and who has arrived (coach or admin PIN). */
function coach(req) {
  var role = staffRole(req.pin);
  if (role.error) return role.error;
  return todayRoster();
}

function todayRoster() {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var classes = todayClasses().map(function (c) { c.going = []; return c; });
  // Early check-ins (RSVPs made yesterday for today). Older rows may use "tue|6:30 PM|MMA" ids: match on start + class.
  var rows = sheet(RSVPS, RSVP_HEADERS).getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (dateKey(r[1], tz) !== today || String(r[7]) !== 'going') continue;
    var rid = String(r[2]);
    var c = classes.filter(function (x) { return rid === x.id || rid.slice(-(x.start.length + x.cls.length + 2)) === '|' + x.start + '|' + x.cls; })[0];
    if (c && !c.going.some(function (g) { return g.name.toLowerCase() === String(r[6]).toLowerCase(); })) {
      c.going.push({ name: String(r[6]), arrived: String(r[8]) === 'yes', rsvp: true });
    }
  }
  // Who actually checked in today (door, or added by a coach) counts as arrived, early check-in or not.
  var early = checkinEarlyMinutes();
  todayAttendance(today, tz).forEach(function (a) {
    var c = classForAttendance(classes, a, early);
    if (!c) return;
    var g = c.going.filter(function (x) { return x.name.toLowerCase() === a.name.toLowerCase(); })[0];
    if (g) g.arrived = true;
    else c.going.push({ name: a.name, arrived: true, rsvp: false });
  });
  classes.forEach(function (c) {
    c.going.sort(function (a, b) { return a.name.localeCompare(b.name); });
    c.count = c.going.filter(function (g) { return g.rsvp; }).length;
    c.arrived = c.going.filter(function (g) { return g.arrived; }).length;
  });
  return { ok: true, date: Utilities.formatDate(new Date(), tz, 'EEEE, MMM d'), classes: classes };
}

/** Today's Attendance rows: [{ name, cls, start, min }] (start = class_start column, min = check-in time in minutes). */
function todayAttendance(today, tz) {
  var sh = sheet(ATTENDANCE, ATT_HEADERS), last = sh.getLastRow(), out = [];
  if (last < 2) return out;
  var n = Math.min(500, last - 1);
  var rows = sh.getRange(last - n + 1, 1, n, ATT_HEADERS.length).getValues();
  rows.forEach(function (a) {
    if ((dateKey(a[1], tz) || (a[0] instanceof Date ? Utilities.formatDate(a[0], tz, 'yyyy-MM-dd') : '')) !== today) return;
    var t = a[2] instanceof Date ? Utilities.formatDate(a[2], tz, 'h:mm a') : String(a[2] || '');
    out.push({ name: String(a[4] || '').trim(), cls: String(a[5] || '').trim(), start: timeText(a[8], tz), min: toMinutes(t) });
  });
  return out;
}

/** Which of today's classes an Attendance row belongs to: its class_start if saved, else the class open at that time. */
function classForAttendance(classes, a, early) {
  if (!a.name) return null;
  var same = classes.filter(function (c) { return c.cls.toLowerCase() === a.cls.toLowerCase(); });
  if (a.start) { var exact = same.filter(function (c) { return c.start === a.start; })[0]; if (exact) return exact; }
  var inWin = same.filter(function (c) {
    var end = c.endMin > c.startMin ? c.endMin : c.startMin + 120;
    return a.min >= c.startMin - early && a.min <= end;
  })[0];
  return inWin || same[0] || null;
}

/* ---------- staff dashboard ---------- */

/** Which role a PIN unlocks: { role: 'admin' | 'coach' } or { error: {...} }. Shared lockout for staff PINs. */
function staffRole(pin) {
  var coachPin = String(settingValue('coach_pin') || '').trim();
  var adminPin = String(settingValue('admin_pin') || '').trim();
  if (adminPin && adminPin.length < 6) adminPin = ''; // too short to be safe: admin login stays off
  if (!coachPin && !adminPin) return { error: { ok: false, error: 'coach_pin_not_set' } };
  pin = String(pin || '');
  // v22: count under a lock so many requests at once can't each get a free guess. No 6-hour lock for staff:
  // a stranger could otherwise keep the coach and admin out of /staff. The admin gets an email instead.
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return { error: { ok: false, error: 'busy' } };
  var result, justLocked = false;
  try {
    var cache = CacheService.getScriptCache();
    var fails = Number(cache.get('bad_coach') || 0);
    if (fails >= MAX_BAD_PINS) {
      result = { error: { ok: false, error: 'locked', minutes: LOCK_MINUTES } };
    } else {
      var role = adminPin && pin === adminPin ? 'admin' : (coachPin && pin === coachPin ? 'coach' : '');
      if (!role) {
        fails++; cache.put('bad_coach', String(fails), LOCK_MINUTES * 60);
        justLocked = fails >= MAX_BAD_PINS;
        result = { error: justLocked ? { ok: false, error: 'locked', minutes: LOCK_MINUTES } : { ok: false, error: 'bad_pin', left: MAX_BAD_PINS - fails } };
      } else {
        if (fails) cache.remove('bad_coach');
        result = { role: role };
      }
    }
  } finally {
    lock.releaseLock();
  }
  if (justLocked) notifyLockout('staff', '');
  return result;
}

/** { pin } — everything the dashboard shows, trimmed to the role. */
function staff(req) {
  var auth = staffRole(req.pin);
  if (auth.error) return auth.error;
  var admin = auth.role === 'admin';
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var fmt = function (v, p) { return v instanceof Date ? Utilities.formatDate(v, tz, p) : String(v || ''); };

  var members = [], overAll = overdueAll();
  var mrows = sheet(MEMBERS, MEMBER_HEADERS).getDataRange().getValues();
  for (var i = 1; i < mrows.length; i++) {
    var r = mrows[i], o = {};
    MEMBER_HEADERS.forEach(function (h, j) { o[h] = r[j]; });
    if (!String(o.first_name || '').trim()) continue;
    var m = { row: i + 1, name: fullName(o), program: String(o.program || ''), parent: String(o.parent_name || ''),
              status: statusOf(o), active: isActive(o), joined: fmt(o.joined, 'yyyy-MM-dd'),
              from_trial: String(o.notes || '').indexOf('from trial') > -1,
              waiver: waiverOk(o, true) ? 'signed' : '', waiver_note: /^signed/i.test(String(o.waiver || '')) ? String(o.waiver) : '',
              minor: !!String(o.parent_name || '').trim(),
              mstatus: mstatusOf(o), type: planOf(o).name, price: planOf(o).price, price_tbd: planOf(o).price_tbd, tier: tierOf(o), primary: isTrue(o.primary),
              start: startOf(o), next_due: billable(o) ? nextDueFor(startOf(o), todayStr()) : '',
              payment_due: !!overAll[normPhone(o.phone) + '|' + nameKey(fullName(o))] };
    var oAge = ageOf(o.dob);
    if (oAge !== null) m.minor = oAge < 18;
    if (admin) {
      m.dob = dobText(o.dob); m.age = oAge;
      m.phone = prettyPhone(normPhone(o.phone)); m.key = normPhone(o.phone);
      m.email = String(o.email || ''); m.emergency = String(o.emergency_contact || '');
      m.has_pin = !!String(o.pin_hash || '').trim(); m.notes = String(o.notes || '');
      m.waiver_link = waiverLinkFor(o, 'm');
    }
    members.push(m);
  }

  var attendance = [];
  var ash = sheet(ATTENDANCE, ATT_HEADERS), alast = ash.getLastRow();
  if (alast >= 2) {
    var an = Math.min(1000, alast - 1);
    var arows = ash.getRange(alast - an + 1, 1, an, ATT_HEADERS.length).getValues();
    for (var k = arows.length - 1; k >= 0; k--) {
      var a = arows[k];
      var item = { row: alast - an + 1 + k, date: dateKey(a[1], tz) || fmt(a[0], 'yyyy-MM-dd'), time: fmt(a[2], 'h:mm a') || fmt(a[0], 'h:mm a'),
                   name: String(a[4] || ''), cls: String(a[5] || ''), method: String(a[6] || ''), start: timeText(a[8], tz) };
      item.added = /^added by/i.test(item.method);
      if (admin) item.phone = prettyPhone(normPhone(a[3]));
      attendance.push(item);
    }
  }

  var trials = [];
  var trows = sheet(TRIALS, TRIAL_HEADERS).getDataRange().getValues();
  for (var t = trows.length - 1; t >= 1; t--) {
    var x = trows[t];
    if (!String(x[2] || '').trim()) continue;
    trials.push({ row: t + 1, date: dateKey(x[1], tz) || fmt(x[0], 'yyyy-MM-dd'), name: String(x[2]), email: String(x[3] || ''),
                  phone: String(x[4] || ''), program: String(x[5] || ''), experience: String(x[6] || ''),
                  status: String(x[7] || 'New'), notes: String(x[8] || ''),
                  waiver: /^signed/i.test(String(x[9] || '')) ? 'signed' : '',
                  class_date: dateKey(x[10], tz), class_label: trialClassText(x[10], x[11], tz),
                  waiver_link: trialWaiverLink(String(x[2]), String(x[3] || ''), normPhone(x[4]), String(x[5] || '')),
                  register_link: registerLink(String(x[2]), String(x[3] || ''), String(x[4] || ''), String(x[5] || '')) });
  }

  var out = { ok: true, role: auth.role, roster: todayRoster(), members: members, attendance: attendance,
              trials: trials, trial_statuses: TRIAL_STATUSES, site_url: siteUrl(), waiver_required: waiverRequired(),
              trial_classes: upcomingClasses(), trials_today: trialsOn(Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd')),
              attendance_classes: attendanceClasses(), att_add_days: ATT_ADD_DAYS, mstatuses: MSTATUSES };
  if (auth.role === 'admin') {
    var wfid = PropertiesService.getScriptProperties().getProperty('WAIVER_FOLDER_ID');
    out.waiver_folder_url = wfid ? 'https://drive.google.com/drive/folders/' + wfid : '';
    var bfid = PropertiesService.getScriptProperties().getProperty('BACKUP_FOLDER_ID');
    out.backup_folder_url = bfid ? 'https://drive.google.com/drive/folders/' + bfid : '';
    out.payments = paymentsForStaff(); out.pay_settings = paySettingsView(); out.pay_methods = PAY_METHODS;
    out.today = todayStr();
    var cfid = PropertiesService.getScriptProperties().getProperty('CONTRACT_FOLDER_ID');
    out.contract_folder_url = cfid ? 'https://drive.google.com/drive/folders/' + cfid : '';
  }
  if (admin) {
    var schedule = [];
    var srows = sheet(SCHEDULE, SCHEDULE_HEADERS).getDataRange().getValues();
    for (var q = 1; q < srows.length; q++) {
      var c = srows[q];
      if (!String(c[3] || '').trim()) continue;
      schedule.push({ row: q + 1, day: String(c[0] || ''), start: timeText(c[1], tz), end: timeText(c[2], tz),
                      cls: String(c[3]), coach: String(c[4] || ''), active: String(c[5]).toUpperCase() === 'TRUE' || c[5] === true });
    }
    out.schedule = schedule;
    try { out.content = readContent(); } catch (e) { out.content_error = 'Could not open the NLMMA Content sheet. Check content_sheet_id in Settings.'; }
  }
  return out;
}

/**
 * { pin, op, ... } — dashboard changes. Every row change re-checks the row still holds the same person/class,
 * so an edit made in the Sheet meanwhile can't send the change to the wrong row.
 *   coach + admin: trial { row, name, status, notes }, invite_email { row, name },
 *                  member_status { row, name, status } (coach: only a Pending member, to Approved/Rejected)
 *   admin only:    member_active { row, key, active }, reset_pin { key }, schedule_active { row, cls, active },
 *                  content { changes: [{ row, key, value }] }, content_add { fields: [{ key, value, notes, section }] }
 */
function staffAction(req) {
  var auth = staffRole(req.pin);
  if (auth.error) return auth.error;
  var admin = auth.role === 'admin';
  var op = String(req.op || '');
  if (op === 'billing_run') {
    if (!admin) return { ok: false, error: 'admin_only' };
    var br = runBilling();
    if (br.created) logChange(auth.role, 'billing_run', '', periodLabel(br.period) + ': ' + br.created + ' bills');
    return br;
  }
  if (op === 'backup_now') {
    // Outside the script lock: a backup takes several seconds and check-ins must not wait for it.
    if (!admin) return { ok: false, error: 'admin_only' };
    var bk = nightlyBackup();
    logChange(auth.role, 'backup_now', '', bk.name + (bk.pdfs ? ' (+' + bk.pdfs + ' waiver PDFs)' : ''));
    var bf = PropertiesService.getScriptProperties().getProperty('BACKUP_FOLDER_ID');
    return { ok: true, name: bk.name, pdfs: bk.pdfs, folder_url: bf ? 'https://drive.google.com/drive/folders/' + bf : '' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (op === 'trial') {
      var tsh = sheet(TRIALS, TRIAL_HEADERS);
      var row = Number(req.row);
      if (!(row >= 2 && row <= tsh.getLastRow())) return { ok: false, error: 'changed' };
      var cur = tsh.getRange(row, 1, 1, TRIAL_HEADERS.length).getValues()[0];
      if (String(cur[2]) !== String(req.name || '')) return { ok: false, error: 'changed' };
      if (req.status !== undefined) {
        if (TRIAL_STATUSES.indexOf(String(req.status)) < 0) return { ok: false, error: 'bad_value' };
        tsh.getRange(row, 8).setValue(String(req.status));
        if (String(cur[7]) !== String(req.status)) logChange(auth.role, 'trial_status', String(cur[2]), String(cur[7] || 'New') + ' -> ' + req.status);
      }
      if (req.notes !== undefined) tsh.getRange(row, 9).setValue(clean(req.notes, 500));
      if (req.class_id !== undefined) {
        if (!req.class_id) { tsh.getRange(row, 11, 1, 3).setValues([['', '', '']]); }
        else {
          var pk = pickClass(req.class_id);
          if (!pk) return { ok: false, error: 'bad_value' };
          tsh.getRange(row, 11, 1, 3).setValues([["'" + pk.date, pk.label, '']]);
          if (String(cur[7]) === 'New') tsh.getRange(row, 8).setValue('Contacted');
        }
      }
      return { ok: true };
    }
    if (op === 'invite_email') {
      var ish = sheet(TRIALS, TRIAL_HEADERS);
      var irow = Number(req.row);
      if (!(irow >= 2 && irow <= ish.getLastRow())) return { ok: false, error: 'changed' };
      var t = ish.getRange(irow, 1, 1, TRIAL_HEADERS.length).getValues()[0];
      if (String(t[2]) !== String(req.name || '')) return { ok: false, error: 'changed' };
      var to = String(t[3] || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: 'no_email' };
      var first = String(t[2]).trim().split(/\s+/)[0];
      var link = registerLink(String(t[2]), to, String(t[4] || ''), String(t[5] || ''));
      MailApp.sendEmail({
        to: to,
        subject: 'Join Next Level MMA',
        body: 'Hi ' + first + ',\n\nThanks for trying a class at Next Level MMA! To become a member, finish your sign-up here (it takes about a minute):\n\n' +
              link + '\n\nA coach approves new members, then you check in at the door with your phone number and PIN.\n\nSee you on the mats,\nNext Level MMA',
        name: 'Next Level MMA'
      });
      if (String(t[7] || 'New') === 'New') ish.getRange(irow, 8).setValue('Contacted');
      return { ok: true };
    }
    if (op === 'waiver_share') {
      // Make a private 14-day link to the person's latest signed waiver (members: same phone + name; trials: same phone or email).
      var isT = req.kind === 'trial';
      var ssh = isT ? sheet(TRIALS, TRIAL_HEADERS) : sheet(MEMBERS, MEMBER_HEADERS), srow = Number(req.row);
      if (!(srow >= 2 && srow <= ssh.getLastRow())) return { ok: false, error: 'changed' };
      var sv = ssh.getRange(srow, 1, 1, isT ? TRIAL_HEADERS.length : MEMBER_HEADERS.length).getValues()[0];
      var sPhone, sKey, sEmail;
      if (isT) {
        if (String(sv[2]) !== String(req.name || '')) return { ok: false, error: 'changed' };
        sPhone = normPhone(sv[4]); sKey = ''; sEmail = String(sv[3] || '').toLowerCase();
      } else {
        var so = {}; MEMBER_HEADERS.forEach(function (h, j) { so[h] = sv[j]; });
        if (fullName(so) !== String(req.name || '')) return { ok: false, error: 'changed' };
        sPhone = normPhone(so.phone); sKey = memberKey(so.first_name, so.last_name); sEmail = '';
      }
      var wsh2 = sheet(WAIVERS, WAIVER_HEADERS), wl2 = wsh2.getLastRow();
      if (wl2 < 2) return { ok: false, error: 'no_waiver' };
      var wr2 = wsh2.getRange(2, 1, wl2 - 1, WAIVER_HEADERS.length).getValues(), hit = -1;
      for (var q = wr2.length - 1; q >= 0; q--) {
        var samePh = sPhone && normPhone(wr2[q][7]) === sPhone;
        if (isT ? (samePh || (sEmail && String(wr2[q][8]).toLowerCase() === sEmail)) : (samePh && nameKey(wr2[q][3]) === sKey)) { hit = q; break; }
      }
      if (hit < 0) return { ok: false, error: 'no_waiver' };
      var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
      var exp = new Date(Date.now() + SHARE_DAYS * 86400000);
      wsh2.getRange(hit + 2, W_TOKEN, 1, 2).setValues([[token, exp]]);
      var tzs = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
      return { ok: true, link: siteUrl() + '/my-waiver?t=' + token, participant: String(wr2[hit][3]),
               expires: Utilities.formatDate(exp, tzs, 'MMM d, yyyy') };
    }
    if (op === 'waiver_resend') {
      var rsh = sheet(MEMBERS, MEMBER_HEADERS), rrow = Number(req.row);
      if (!(rrow >= 2 && rrow <= rsh.getLastRow())) return { ok: false, error: 'changed' };
      var rv = rsh.getRange(rrow, 1, 1, MEMBER_HEADERS.length).getValues()[0], ro = {};
      MEMBER_HEADERS.forEach(function (h, j) { ro[h] = rv[j]; });
      if (fullName(ro) !== String(req.name || '')) return { ok: false, error: 'changed' };
      return resendWaiver(ro);
    }
    if (op === 'waiver_email') {
      var isTrial = req.kind === 'trial';
      var wsh = isTrial ? sheet(TRIALS, TRIAL_HEADERS) : sheet(MEMBERS, MEMBER_HEADERS);
      var wrow = Number(req.row);
      if (!(wrow >= 2 && wrow <= wsh.getLastRow())) return { ok: false, error: 'changed' };
      var wv = wsh.getRange(wrow, 1, 1, isTrial ? TRIAL_HEADERS.length : MEMBER_HEADERS.length).getValues()[0];
      var wto, wfirst, wlink;
      if (isTrial) {
        if (String(wv[2]) !== String(req.name || '')) return { ok: false, error: 'changed' };
        wto = String(wv[3] || '').trim(); wfirst = String(wv[2]).trim().split(/\s+/)[0];
        wlink = trialWaiverLink(String(wv[2]), wto, normPhone(wv[4]), String(wv[5] || ''));
      } else {
        var wo = {}; MEMBER_HEADERS.forEach(function (h, j) { wo[h] = wv[j]; });
        if (fullName(wo) !== String(req.name || '')) return { ok: false, error: 'changed' };
        wto = String(wo.email || '').trim(); wfirst = String(wo.parent_name || '').trim().split(/\s+/)[0] || String(wo.first_name).trim();
        wlink = waiverLinkFor(wo, 'm');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wto)) return { ok: false, error: 'no_email' };
      sendWaiverLink(wto, wfirst, wlink, !isTrial);
      return { ok: true };
    }
    if (op === 'member_status') {
      var msh = sheet(MEMBERS, MEMBER_HEADERS);
      var mrow = Number(req.row);
      if (!(mrow >= 2 && mrow <= msh.getLastRow())) return { ok: false, error: 'changed' };
      var mvals = msh.getRange(mrow, 1, 1, MEMBER_HEADERS.length).getValues()[0];
      var mo = {}; MEMBER_HEADERS.forEach(function (h, j) { mo[h] = mvals[j]; });
      if (fullName(mo) !== String(req.name || '')) return { ok: false, error: 'changed' };
      if (req.key !== undefined && normPhone(mo.phone) !== String(req.key)) return { ok: false, error: 'changed' };
      if (STATUSES.indexOf(String(req.status)) < 0) return { ok: false, error: 'bad_value' };
      if (!admin && (statusOf(mo) !== 'pending' || req.status === 'Pending')) return { ok: false, error: 'admin_only' };
      msh.getRange(mrow, COL.status).setValue(String(req.status));
      // v28: the 30-day cycle starts the day a member is approved
      if (String(req.status) === 'Approved' && !startOf(mo)) msh.getRange(mrow, COL.start_date).setValue("'" + todayStr());
      if (statusOf(mo) !== String(req.status).toLowerCase()) logChange(auth.role, 'approval', fullName(mo), (String(mo.status || '') || 'Approved') + ' -> ' + req.status);
      mo._row = mrow;
      syncFamily(normPhone(mo.phone), auth.role); // a rejected person leaves the family count
      return { ok: true };
    }
    if (op === 'attendance_add') {
      var ares = addAttendance(req, auth.role);
      if (ares.ok && ares.added.length) logChange(auth.role, 'attendance_add', ares.added.join(', '), ares.label || '');
      return ares;
    }
    if (op === 'attendance_remove') {
      var xsh = sheet(ATTENDANCE, ATT_HEADERS), xrow = Number(req.row);
      if (!(xrow >= 2 && xrow <= xsh.getLastRow())) return { ok: false, error: 'changed' };
      var xv = xsh.getRange(xrow, 1, 1, ATT_HEADERS.length).getValues()[0];
      var xtz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
      if (String(xv[4]).trim() !== String(req.name || '').trim() || dateKey(xv[1], xtz) !== String(req.date || '')) return { ok: false, error: 'changed' };
      // Coaches can undo only what was added by hand; the admin can remove any check-in.
      if (!admin && !/^added by/i.test(String(xv[6]))) return { ok: false, error: 'admin_only' };
      xsh.deleteRow(xrow);
      logChange(auth.role, 'attendance_remove', String(xv[4]), String(req.date || '') + ' ' + String(xv[5] || ''));
      return { ok: true };
    }
    if (!admin) return { ok: false, error: 'admin_only' };

    if (op === 'pay_mark' || op === 'pay_waive' || op === 'pay_reopen') {
      var pb = findBill(req.id);
      if (!pb) return { ok: false, error: 'changed' };
      var psh = sheet(PAYMENTS, PAY_HEADERS), lbl = billView(pb, todayStr()).label;
      if (op === 'pay_mark') {
        if (pb.status === 'Paid') return { ok: false, error: 'changed' };
        var meth = PAY_METHODS.indexOf(String(req.method)) > -1 ? String(req.method) : 'Other';
        psh.getRange(pb._row, PC.status).setValue('Paid');
        psh.getRange(pb._row, PC.method).setValue(meth);
        if (req.reference !== undefined && clean(req.reference, 80)) psh.getRange(pb._row, PC.reference).setValue(clean(req.reference, 80));
        psh.getRange(pb._row, PC.paid_at).setValue("'" + todayStr());
        psh.getRange(pb._row, PC.paid_by).setValue(auth.role);
        pb.status = 'Paid'; pb.method = meth; pb.paid_at = todayStr();
        var rc = sendReceipt(pb);
        psh.getRange(pb._row, PC.receipt).setValue(rc);
        logChange(auth.role, 'payment_paid', pb.family, lbl + ' ' + money(pb.amount) + ' ' + meth + ' (receipt: ' + rc + ')');
        return { ok: true, receipt: rc };
      }
      if (op === 'pay_waive') {
        if (pb.status === 'Paid') return { ok: false, error: 'changed' };
        psh.getRange(pb._row, PC.status).setValue('Waived');
        logChange(auth.role, 'payment_waived', pb.family, lbl + ' ' + money(pb.amount) + (clean(req.reference, 80) ? ': ' + clean(req.reference, 80) : ''));
        return { ok: true };
      }
      psh.getRange(pb._row, PC.status).setValue('Due');
      psh.getRange(pb._row, PC.paid_at).setValue('');
      psh.getRange(pb._row, PC.paid_by).setValue('');
      logChange(auth.role, 'payment_reopened', pb.family, lbl + ' ' + money(pb.amount) + ' (was ' + pb.status + ')');
      return { ok: true };
    }
    if (op === 'settings_save') {
      var vals = req.values || {}, saved = [], badKeys = [];
      PAY_SETTINGS.forEach(function (st) {
        if (vals[st[0]] === undefined) return;
        var cv = cleanPaySetting(st[0], vals[st[0]]);
        if (cv === null) { badKeys.push(st[0]); return; }
        if (String(paySetting(st[0])) !== String(cv)) { setSettingValue(st[0], cv); saved.push(st[0] + ' = ' + cv); }
      });
      if (badKeys.length) return { ok: false, error: 'bad_value', keys: badKeys };
      if (_MEMO) delete _MEMO.settings;
      if (saved.length) logChange(auth.role, 'settings', '', saved.join(', '));
      return { ok: true, saved: saved.length, pay_settings: paySettingsView() };
    }
    if (op === 'schedule_save' || op === 'schedule_add') {
      var esh = sheet(SCHEDULE, SCHEDULE_HEADERS), erow = 0;
      if (op === 'schedule_save') {
        erow = Number(req.row);
        if (!(erow >= 2 && erow <= esh.getLastRow())) return { ok: false, error: 'changed' };
        if (String(esh.getRange(erow, 4).getValue()) !== String(req.cls || '')) return { ok: false, error: 'changed' };
      }
      var e = scheduleEntry(req);
      if (e.error) return { ok: false, error: e.error };
      if (op === 'schedule_add') { erow = esh.getLastRow() + 1; }
      esh.getRange(erow, 1, 1, 5).setNumberFormat('@');
      esh.getRange(erow, 1, 1, 5).setValues([[e.day, e.start, e.end, e.cls, e.coach]]);
      if (op === 'schedule_add') esh.getRange(erow, 6).setValue(req.active === false ? 'FALSE' : 'TRUE');
      logChange(auth.role, op, '', e.day + ' ' + e.start + (e.end ? '-' + e.end : '') + ' ' + e.cls + (e.coach ? ' (' + e.coach + ')' : ''));
      return { ok: true, row: erow, day: e.day, start: e.start, end: e.end, cls: e.cls, coach: e.coach };
    }
    if (op === 'schedule_delete') {
      var dsh = sheet(SCHEDULE, SCHEDULE_HEADERS), drow = Number(req.row);
      if (!(drow >= 2 && drow <= dsh.getLastRow())) return { ok: false, error: 'changed' };
      var dv = dsh.getRange(drow, 1, 1, 4).getValues()[0];
      var dtz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
      if (String(dv[3]) !== String(req.cls || '') || timeText(dv[1], dtz) !== String(req.start || '')) return { ok: false, error: 'changed' };
      dsh.deleteRow(drow);
      logChange(auth.role, 'schedule_delete', '', String(dv[0]) + ' ' + String(req.start || '') + ' ' + String(dv[3]));
      return { ok: true };
    }

    if (op === 'member_active') {
      var ash = sheet(MEMBERS, MEMBER_HEADERS);
      var arow = Number(req.row);
      if (!(arow >= 2 && arow <= ash.getLastRow())) return { ok: false, error: 'changed' };
      if (normPhone(ash.getRange(arow, COL.phone).getValue()) !== String(req.key || '')) return { ok: false, error: 'changed' };
      var av = ash.getRange(arow, 1, 1, MEMBER_HEADERS.length).getValues()[0], ao = { _row: arow };
      MEMBER_HEADERS.forEach(function (h, j) { ao[h] = av[j]; });
      setMembershipStatus(ao, req.active ? 'Active' : 'Paused', auth.role);
      return { ok: true };
    }
    if (op === 'member_tier') {
      var tsh2 = sheet(MEMBERS, MEMBER_HEADERS), trow2 = Number(req.row);
      if (!(trow2 >= 2 && trow2 <= tsh2.getLastRow())) return { ok: false, error: 'changed' };
      var tv2 = tsh2.getRange(trow2, 1, 1, MEMBER_HEADERS.length).getValues()[0], to2 = { _row: trow2 };
      MEMBER_HEADERS.forEach(function (h, j) { to2[h] = tv2[j]; });
      if (fullName(to2) !== String(req.name || '') || normPhone(to2.phone) !== String(req.key || '')) return { ok: false, error: 'changed' };
      if (TIERS.indexOf(String(req.value)) < 0) return { ok: false, error: 'bad_value' };
      if (tierOf(to2) !== String(req.value)) {
        tsh2.getRange(trow2, COL.tier).setValue(String(req.value));
        logChange(auth.role, 'plan', fullName(to2), tierOf(to2) + ' -> ' + req.value + ' (from the next bill)');
        syncFamily(normPhone(to2.phone), auth.role);
      }
      return { ok: true };
    }
    if (op === 'member_mstatus') {
      // v23: Active / Paused / Cancelled. Cancelling the primary member hands the family to the next adult.
      var gsh = sheet(MEMBERS, MEMBER_HEADERS), grow = Number(req.row);
      if (!(grow >= 2 && grow <= gsh.getLastRow())) return { ok: false, error: 'changed' };
      var gv = gsh.getRange(grow, 1, 1, MEMBER_HEADERS.length).getValues()[0], go = { _row: grow };
      MEMBER_HEADERS.forEach(function (h, j) { go[h] = gv[j]; });
      if (fullName(go) !== String(req.name || '') || normPhone(go.phone) !== String(req.key || '')) return { ok: false, error: 'changed' };
      if (MSTATUSES.indexOf(String(req.value)) < 0) return { ok: false, error: 'bad_value' };
      var fam2 = setMembershipStatus(go, String(req.value), auth.role) || {};
      return { ok: true, type: fam2.type || '', primary: fam2.primary || '' };
    }
    if (op === 'content_add') {
      var ash2 = contentSheet();
      var have = {};
      ash2.getDataRange().getValues().forEach(function (r) { have[String(r[0] || '').trim()] = true; });
      var fields = (req.fields || []).slice(0, 50).filter(function (f) {
        return /^[a-z][a-z0-9_]{1,40}$/.test(String(f.key || '')) && !have[f.key];
      });
      if (!fields.length) return { ok: true, added: 0 };
      var rows = [], lastSec = null;
      fields.forEach(function (f) {
        var sec = clean(f.section, 60);
        if (sec && sec !== lastSec) { rows.push(['SECTION', '\u2014 ' + sec + ' \u2014', '']); lastSec = sec; }
        var v = String(f.value === undefined ? '' : f.value).replace(/\r\n/g, '\n').substring(0, 2000);
        if (/^[=+\-@]/.test(v)) v = "'" + v;
        rows.push([f.key, v, clean(f.notes, 300)]);
      });
      ash2.getRange(ash2.getLastRow() + 1, 1, rows.length, 3).setValues(rows);
      logChange(auth.role, 'website_add', '', fields.map(function (f) { return f.key; }).join(', '));
      return { ok: true, added: fields.length, content: readContent() };
    }
    if (op === 'content') {
      var csh = contentSheet();
      var last = csh.getLastRow();
      var changes = (req.changes || []).slice(0, 200);
      for (var c = 0; c < changes.length; c++) {
        var ch = changes[c], crow = Number(ch.row);
        if (!(crow >= 2 && crow <= last) || String(csh.getRange(crow, 1).getValue()).trim() !== String(ch.key || '')) {
          return { ok: false, error: 'changed' };
        }
      }
      changes.forEach(function (ch) {
        var v = String(ch.value === undefined ? '' : ch.value).replace(/\r\n/g, '\n').substring(0, 2000);
        if (/^[=+\-@]/.test(v)) v = "'" + v; // stored as text, never as a formula
        csh.getRange(Number(ch.row), 2).setValue(v);
      });
      if (changes.length) logChange(auth.role, 'website_edit', '', changes.map(function (ch) { return ch.key; }).join(', '));
      return { ok: true, saved: changes.length };
    }
    if (op === 'reset_pin') {
      var key = normPhone(req.key);
      var fam = findMembers(key);
      if (key.length !== 10 || !fam.length) return { ok: false, error: 'changed' };
      writeHash(fam, '');
      clearPinLock(key);
      logChange(auth.role, 'reset_pin', fam.map(fullName).join(', '), prettyPhone(key));
      return { ok: true, count: fam.length };
    }
    if (op === 'schedule_active') {
      var ssh = sheet(SCHEDULE, SCHEDULE_HEADERS);
      var srow = Number(req.row);
      if (!(srow >= 2 && srow <= ssh.getLastRow())) return { ok: false, error: 'changed' };
      if (String(ssh.getRange(srow, 4).getValue()) !== String(req.cls || '')) return { ok: false, error: 'changed' };
      ssh.getRange(srow, 6).setValue(req.active ? 'TRUE' : 'FALSE');
      logChange(auth.role, 'schedule_active', '', String(req.cls || '') + (req.active ? ' on' : ' off'));
      return { ok: true };
    }
    return { ok: false, error: 'unknown_action' };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- coach attendance (v21) ---------- */

/** Classes a coach can add attendance for: today's (once started, or within the door window) and the last ATT_ADD_DAYS days. */
function attendanceClasses() {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var nowMin = Number(Utilities.formatDate(now, tz, 'H')) * 60 + Number(Utilities.formatDate(now, tz, 'm'));
  var early = checkinEarlyMinutes(), out = [];
  for (var k = 0; k <= ATT_ADD_DAYS; k++) {
    var ds = addDays(today, -k, tz);
    var day = Utilities.formatDate(new Date(ds + 'T12:00:00'), tz, 'EEE, MMM d');
    classesOnDate(ds, tz).slice().reverse().forEach(function (c) {
      if (k === 0 && nowMin < c.startMin - early) return; // hasn't started yet
      out.push({ id: ds + '|' + c.start + '|' + c.cls, date: ds, start: c.start, cls: c.cls,
                 label: (k === 0 ? 'Today' : k === 1 ? 'Yesterday' : day) + ' \u00b7 ' + c.start + ' \u00b7 ' + c.cls });
    });
  }
  return out;
}

/** { class_id, members: [{ row, name }] } — coach/admin marks members as attended for a recent class. */
function addAttendance(req, role) {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var id = String(req.class_id || '');
  var cl = attendanceClasses().filter(function (c) { return c.id === id; })[0];
  if (!cl) return { ok: false, error: 'bad_class' };
  var list = (req.members || []).slice(0, 60);
  if (!list.length) return { ok: false, error: 'bad_value' };
  var msh = sheet(MEMBERS, MEMBER_HEADERS), mlast = msh.getLastRow();
  var ash = sheet(ATTENDANCE, ATT_HEADERS), alast = ash.getLastRow();
  // Already recorded for this class (same date + class + start, or an older row with no start)?
  var have = {};
  if (alast >= 2) {
    var n = Math.min(3000, alast - 1);
    ash.getRange(alast - n + 1, 1, n, ATT_HEADERS.length).getValues().forEach(function (a) {
      if (dateKey(a[1], tz) !== cl.date || String(a[5]).trim().toLowerCase() !== cl.cls.toLowerCase()) return;
      var st = timeText(a[8], tz);
      if (!st || st === cl.start) have[String(a[4]).trim().toLowerCase()] = true;
    });
  }
  var now = new Date(), added = [], already = [], refused = [], noWaiver = [], rowsOut = [];
  list.forEach(function (x) {
    var row = Number(x && x.row);
    if (!(row >= 2 && row <= mlast)) { refused.push(String(x && x.name || '')); return; }
    var v = msh.getRange(row, 1, 1, MEMBER_HEADERS.length).getValues()[0], o = {};
    MEMBER_HEADERS.forEach(function (h, j) { o[h] = v[j]; });
    var full = fullName(o);
    if (full !== String(x.name || '') || statusOf(o) !== 'approved' || !isActive(o)) { refused.push(String(x.name || '')); return; }
    if (have[full.toLowerCase()]) { already.push(full); return; }
    have[full.toLowerCase()] = true;
    if (!waiverOk(o, true)) noWaiver.push(full);
    rowsOut.push([now, "'" + cl.date, cl.start, "'" + normPhone(o.phone), full, cl.cls, 'added by ' + role, 'no', cl.start]);
    added.push(full);
    if (cl.date === Utilities.formatDate(now, tz, 'yyyy-MM-dd')) { try { markArrived(normPhone(o.phone), [full]); } catch (e) {} }
  });
  if (rowsOut.length) ash.getRange(ash.getLastRow() + 1, 1, rowsOut.length, ATT_HEADERS.length).setValues(rowsOut);
  return { ok: true, added: added, already: already, refused: refused, no_waiver: noWaiver, label: cl.label };
}

/** Validates a Schedule row from the dashboard. Times come as "18:30" or "6:30 PM"; days as "Tue" or "Mon, Wed". */
function scheduleEntry(req) {
  var DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var raw = String(req.day || '').toLowerCase();
  var days = [];
  if (/daily|every/.test(raw)) days = NAMES.slice();
  else raw.split(/[^a-z]+/).forEach(function (d) { var i = DAYS.indexOf(d.substring(0, 3)); if (i > -1 && days.indexOf(NAMES[i]) < 0) days.push(NAMES[i]); });
  days.sort(function (a, b) { return NAMES.indexOf(a) - NAMES.indexOf(b); });
  if (!days.length) return { error: 'bad_day' };
  var sm = toMinutes(req.start), em = String(req.end || '').trim() ? toMinutes(req.end) : -1;
  if (sm < 0) return { error: 'bad_time' };
  if (String(req.end || '').trim() && (em < 0 || em <= sm)) return { error: 'bad_end' };
  var cls = clean(req.cls_new !== undefined ? req.cls_new : req.cls, 60) || PROGRAM;
  return { day: days.join(', '), start: timeText(String(req.start), ''), end: em >= 0 ? timeText(String(req.end), '') : '',
           cls: cls, coach: clean(req.coach, 60) };
}

/** Today's classes from the Schedule tab, in start-time order. open = class has not started yet. */
/** Classes on one calendar day (yyyy-MM-dd) from the Schedule tab, sorted by start time. */
function scheduleRows() { return memo('schedule', function () { return sheet(SCHEDULE, SCHEDULE_HEADERS).getDataRange().getValues(); }); }

function classesOnDate(dateStr, tz) {
  var d = new Date(dateStr + 'T12:00:00');
  var dow = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getDay()];
  var rows = scheduleRows();
  var out = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var cls = clean(r[3], 60);
    if (!cls || String(r[5]).toUpperCase() === 'FALSE') continue;
    var days = String(r[0] || '').toLowerCase().split(/[^a-z]+/).filter(String).map(function (x) { return x.substring(0, 3); });
    if (days.indexOf(dow) < 0 && days.indexOf('dai') < 0 && days.indexOf('eve') < 0) continue;
    var start = timeText(r[1], tz), startMin = toMinutes(start);
    if (startMin < 0) continue;
    var end = timeText(r[2], tz), endMin = toMinutes(end);
    out.push({ cls: cls, start: start, startMin: startMin, end: endMin >= 0 ? end : '', endMin: endMin, coach: clean(r[4], 60) });
  }
  out.sort(function (a, b) { return a.startMin - b.startMin; });
  return out;
}

/** Trial-class choices: every class in the next TRIAL_DAYS_AHEAD days that hasn't started yet. */
function upcomingClasses() {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var nowMin = Number(Utilities.formatDate(now, tz, 'H')) * 60 + Number(Utilities.formatDate(now, tz, 'm'));
  var out = [];
  for (var k = 0; k < TRIAL_DAYS_AHEAD; k++) {
    var ds = Utilities.formatDate(new Date(now.getTime() + k * 86400000), tz, 'yyyy-MM-dd');
    var dObj = new Date(ds + 'T12:00:00');
    var dayLabel = Utilities.formatDate(dObj, tz, 'EEE, MMM d');
    classesOnDate(ds, tz).forEach(function (c) {
      if (ds === today && c.startMin <= nowMin) return;
      out.push({ id: ds + '|' + c.start + '|' + c.cls, date: ds, day: dayLabel, start: c.start, cls: c.cls,
                 label: dayLabel + ' \u00b7 ' + c.start + ' \u00b7 ' + c.cls });
    });
  }
  return out;
}

/** "2026-12-14|6:30 PM|MMA" -> { date, label } if it's a real upcoming class; null otherwise. */
function pickClass(id) {
  id = String(id || '');
  if (!id) return null;
  var list = upcomingClasses();
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return { date: list[i].date, label: list[i].start + ' \u00b7 ' + list[i].cls, full: list[i].label };
  return null;
}

function trialClassText(dateVal, cls, tz) {
  var ds = dateKey(dateVal, tz);
  if (!ds || !String(cls || '').trim()) return '';
  return Utilities.formatDate(new Date(ds + 'T12:00:00'), tz, 'EEE, MMM d') + ' \u00b7 ' + String(cls);
}

function todayClasses() {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var now = new Date();
  var today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var nowMin = Number(Utilities.formatDate(now, tz, 'H')) * 60 + Number(Utilities.formatDate(now, tz, 'm'));
  return classesOnDate(today, tz).map(function (c) {
    return { id: today + '|' + c.start + '|' + c.cls, cls: c.cls, start: c.start, end: c.end, coach: c.coach,
             open: nowMin < c.startMin, startMin: c.startMin, endMin: c.endMin };
  });
}

/** yyyy-MM-dd plus n days (calendar days, safe across daylight-saving changes). */
function addDays(ds, n, tz) {
  var d = new Date(ds + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
}

/** "Ahmad Khatem" -> "Ahmad K." (what other members see on the early check-in page). */
function shortName(full) {
  var p = String(full || '').trim().split(/\s+/);
  return p.length > 1 ? p[0] + ' ' + p[p.length - 1].charAt(0).toUpperCase() + '.' : (p[0] || '');
}

/**
 * v21 early check-in: only for TOMORROW's classes (the day before class), so the coach can plan the next day.
 * Returns { date, day, classes: [{ id, cls, start, end, coach, count, names: ['Ahmad K.', ...] }] }.
 */
function earlyClasses() {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var ds = addDays(Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), 1, tz);
  var list = classesOnDate(ds, tz).map(function (c) {
    return { id: ds + '|' + c.start + '|' + c.cls, cls: c.cls, start: c.start, end: c.end, coach: c.coach, count: 0, names: [] };
  });
  var byId = {}; list.forEach(function (c) { byId[c.id] = c; });
  var rows = sheet(RSVPS, RSVP_HEADERS).getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (dateKey(r[1], tz) !== ds || String(r[7]) !== 'going') continue;
    var c = byId[String(r[2])];
    if (!c) continue;
    var sn = shortName(r[6]);
    c.count++;
    if (sn && c.names.indexOf(sn) < 0) c.names.push(sn);
  }
  list.forEach(function (c) { c.names.sort(); });
  return { date: ds, day: Utilities.formatDate(new Date(ds + 'T12:00:00'), tz, 'EEEE, MMM d'), classes: list };
}

/** Public (no PIN): tomorrow's classes with who's coming, so the early page can motivate people before they log in. */
function earlyBoard() {
  if (!rateOk('eb', 120, 60)) return { ok: false, error: 'busy' };
  var b = earlyClasses();
  var out = { ok: true, date: b.date, day: b.day, classes: b.classes };
  if (!b.classes.length) {
    var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    var nx = upcomingClasses().filter(function (c) { return c.date > b.date; })[0];
    if (nx) { out.next = nx.label; out.opens = Utilities.formatDate(new Date(addDays(nx.date, -1, tz) + 'T12:00:00'), tz, 'EEEE, MMM d'); }
  }
  return out;
}

/** { class_id: [memberKey, ...] } of today's "going" RSVPs for this phone (onlyArrived: those already checked in at the door). */
function rsvpsFor(phone, onlyArrived, ds) {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var today = ds || Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var rows = sheet(RSVPS, RSVP_HEADERS).getDataRange().getValues();
  var out = {};
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (dateKey(r[1], tz) !== today || normPhone(r[5]) !== phone || String(r[7]) !== 'going') continue;
    if (onlyArrived && String(r[8]) !== 'yes') continue;
    var id = String(r[2]);
    (out[id] = out[id] || []).push(String(r[6]).trim().toLowerCase().replace(/\s+/g, ' '));
  }
  return out;
}

/** Door check-in: mark today's RSVPs for these people as arrived. */
function markArrived(phone, names) {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var sh = sheet(RSVPS, RSVP_HEADERS);
  var rows = sh.getDataRange().getValues();
  var want = names.map(function (n) { return n.toLowerCase(); });
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (dateKey(r[1], tz) === today && normPhone(r[5]) === phone && String(r[7]) === 'going' &&
        want.indexOf(String(r[6]).toLowerCase()) > -1 && String(r[8]) !== 'yes') {
      sh.getRange(i + 1, 9).setValue('yes');
    }
  }
}

function settingRows() { return memo('settings', function () { return sheet(SETTINGS, SETTINGS_HEADERS).getDataRange().getValues(); }); }

function hasSetting(key) {
  var rows = settingRows();
  for (var i = 1; i < rows.length; i++) if (String(rows[i][0]).trim() === key) return true;
  return false;
}

function settingValue(key) {
  var rows = settingRows();
  for (var i = 1; i < rows.length; i++) if (String(rows[i][0]).trim() === key) return rows[i][1];
  return '';
}

// A cell may hold a date or the text "2026-12-10"; return yyyy-MM-dd either way.
function dateKey(v, tz) {
  return v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v || '').trim();
}

// A Schedule time cell may be a real time (Date) or text like "6:00 PM" / "18:00"; return "6:00 PM".
function timeText(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'h:mm a');
  var m = toMinutes(String(v || ''));
  if (m < 0) return String(v || '').trim();
  var h = Math.floor(m / 60), mi = m % 60;
  return ((h % 12) || 12) + ':' + (mi < 10 ? '0' : '') + mi + ' ' + (h < 12 ? 'AM' : 'PM');
}

function toMinutes(t) {
  var m = String(t || '').trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/);
  if (!m) return -1;
  var h = Number(m[1]), mi = Number(m[2] || 0);
  if (m[3]) { if (h === 12) h = 0; if (m[3].charAt(0) === 'p') h += 12; }
  return h > 23 || mi > 59 ? -1 : h * 60 + mi;
}

/* ---------- PIN ---------- */

function hashPin(phone, pin) {
  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('PIN_SALT');
  if (!salt) { salt = Utilities.getUuid(); props.setProperty('PIN_SALT', salt); }
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + phone + ':' + pin, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { var h = (b & 0xff).toString(16); return h.length === 1 ? '0' + h : h; }).join('');
}

/**
 * Returns null when the PIN is right, or an error object (bad_pin with tries left, locked, or busy).
 * v22: the count is read and written under the script lock, so a burst of requests sent at once gets no extra tries.
 * `held` = the caller already holds the script lock (register). 3 lockouts within 6 hours lock the phone for 6 hours.
 */
function checkPin(phone, pin, hash, held) {
  var lock = null;
  if (!held) {
    lock = LockService.getScriptLock();
    if (!lock.tryLock(8000)) return { ok: false, error: 'busy' };
  }
  var result = null, longLock = false;
  try {
    var cache = CacheService.getScriptCache();
    var k = 'bad_' + phone;
    var until = Number(cache.get('long_' + phone) || 0);
    var fails = Number(cache.get(k) || 0);
    if (until > Date.now()) {
      result = { ok: false, error: 'locked', minutes: Math.max(1, Math.ceil((until - Date.now()) / 60000)) };
    } else if (fails >= MAX_BAD_PINS) {
      result = { ok: false, error: 'locked', minutes: LOCK_MINUTES };
    } else if (/^\d{4}$/.test(String(pin || '')) && hashPin(phone, String(pin)) === hash) {
      if (fails) cache.remove(k);
      result = null;
    } else {
      fails++;
      cache.put(k, String(fails), LOCK_MINUTES * 60);
      if (fails < MAX_BAD_PINS) {
        result = { ok: false, error: 'bad_pin', left: MAX_BAD_PINS - fails };
      } else {
        var times = Number(cache.get('lks_' + phone) || 0) + 1;
        cache.put('lks_' + phone, String(times), LONG_LOCK_MINUTES * 60);
        if (times >= LONG_LOCK_AFTER) {
          cache.put('long_' + phone, String(Date.now() + LONG_LOCK_MINUTES * 60000), LONG_LOCK_MINUTES * 60);
          cache.remove('lks_' + phone);
          longLock = true;
          result = { ok: false, error: 'locked', minutes: LONG_LOCK_MINUTES };
        } else {
          result = { ok: false, error: 'locked', minutes: LOCK_MINUTES };
        }
      }
    }
  } finally {
    if (lock) lock.releaseLock();
  }
  if (longLock) notifyLockout('member', phone);
  return result;
}

/** Removes every lock on a phone (short lock, lockout count, 6-hour lock). The PIN itself is kept. */
function clearPinLock(phone) {
  CacheService.getScriptCache().removeAll(['bad_' + phone, 'lks_' + phone, 'long_' + phone]);
}

/** Emails the admin about a lockout. Staff: at most one email an hour. Never blocks a check-in. */
function notifyLockout(kind, phone) {
  try {
    var cache = CacheService.getScriptCache();
    if (kind === 'staff') {
      if (cache.get('mail_staff_lock')) return;
      cache.put('mail_staff_lock', '1', 3600);
    }
    var to = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL') || Session.getEffectiveUser().getEmail();
    if (!to) return;
    var url = SpreadsheetApp.getActiveSpreadsheet().getUrl();
    var subject, body;
    if (kind === 'staff') {
      subject = 'Staff login locked: too many wrong PINs';
      body = 'Someone typed ' + MAX_BAD_PINS + ' wrong staff PINs at ' + siteUrl() + '/staff, so staff login is locked for ' +
             LOCK_MINUTES + ' minutes.\n\nIf that was not you or a coach, consider changing coach_pin / admin_pin in the Settings tab.\n' +
             'To unlock now: open the Members sheet, menu Next Level MMA > Unlock staff login.\n' + url;
    } else {
      subject = 'Member phone locked for ' + (LONG_LOCK_MINUTES / 60) + ' hours: ' + prettyPhone(phone);
      body = 'The phone number ' + prettyPhone(phone) + ' had ' + LONG_LOCK_AFTER + ' lockouts for wrong PINs in a short time, ' +
             'so it is locked for ' + (LONG_LOCK_MINUTES / 60) + ' hours.\n\nIf the member just forgot the PIN: /staff > Members > Reset PIN ' +
             '(they create a new one at the next check-in), or menu Next Level MMA > Unlock a member\'s phone in the Members sheet ' +
             '(keeps their PIN).\nIf the member did not do this, someone may be guessing their PIN.\n' + url;
    }
    MailApp.sendEmail({ to: to, subject: subject, body: body, name: 'Next Level MMA' });
  } catch (e) { /* email is a convenience; never block a check-in */ }
}

/* ---------- Members sheet menu (v22) ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Next Level MMA')
    .addItem('Unlock staff login', 'menuUnlockStaff')
    .addItem('Unlock a member\'s phone', 'menuUnlockPhone')
    .addSeparator()
    .addItem('Back up now', 'menuBackupNow')
    .addToUi();
}

function menuBackupNow() {
  var r = nightlyBackup();
  SpreadsheetApp.getUi().alert('Backup saved: ' + r.name + (r.pdfs ? ' (+' + r.pdfs + ' waiver PDFs)' : '') + '\nFolder: ' + r.folder);
}

/* ---------- v23: backups ---------- */

function backupFolder() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('BACKUP_FOLDER_ID');
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  var ssFile = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId());
  var parents = ssFile.getParents(), parent = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  var found = parent.getFoldersByName(BACKUP_FOLDER_NAME);
  var folder = found.hasNext() ? found.next() : parent.createFolder(BACKUP_FOLDER_NAME);
  props.setProperty('BACKUP_FOLDER_ID', folder.getId());
  return folder;
}

/**
 * Copies every tab into a new spreadsheet "NLMMA Members backup yyyy-MM-dd HHmm" in NLMMA Backups (no script copied),
 * keeps the newest BACKUP_KEEP, and copies any waiver PDF not backed up yet into NLMMA Backups/Waivers.
 */
function nightlyBackup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), tz = ss.getSpreadsheetTimeZone();
  var folder = backupFolder();
  var name = 'NLMMA Members backup ' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HHmm');
  var bk = SpreadsheetApp.create(name);
  var first = bk.getSheets()[0];
  ss.getSheets().forEach(function (s) { s.copyTo(bk).setName(s.getName()); });
  bk.deleteSheet(first);
  DriveApp.getFileById(bk.getId()).moveTo(folder);

  var copies = [], it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); if (f.getName().indexOf('NLMMA Members backup ') === 0 && !f.isTrashed()) copies.push(f); }
  copies.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  copies.slice(BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });

  var pdfs = 0;
  try {
    var sub = folder.getFoldersByName('Waivers'), wb = sub.hasNext() ? sub.next() : folder.createFolder('Waivers');
    var have = {}, bi = wb.getFiles();
    while (bi.hasNext()) have[bi.next().getName()] = true;
    var wi = waiverFolder().getFiles();
    while (wi.hasNext()) { var w = wi.next(); if (!have[w.getName()]) { w.makeCopy(w.getName(), wb); pdfs++; } }
  } catch (e) { /* the sheet copy matters most */ }
  return { name: name, pdfs: pdfs, folder: folder.getName() };
}

function menuUnlockStaff() {
  CacheService.getScriptCache().removeAll(['bad_coach', 'mail_staff_lock']);
  SpreadsheetApp.getUi().alert('Staff login is unlocked.');
}

function menuUnlockPhone() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Unlock a member\'s phone', 'Phone number (10 digits). Their PIN stays the same.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var phone = normPhone(r.getResponseText());
  if (phone.length !== 10) { ui.alert('That is not a 10-digit phone number.'); return; }
  clearPinLock(phone);
  ui.alert(prettyPhone(phone) + ' is unlocked. The member can check in with their PIN now.');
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

/** v23: Active / Paused / Cancelled. Cancelled in column P wins; Paused in P or active (H) = FALSE means Paused. */
function mstatusOf(m) {
  var s = String(m.membership_status || '').trim().toLowerCase();
  if (s.indexOf('cancel') === 0) return 'Cancelled';
  if (s.indexOf('pause') === 0 || String(m.active).toUpperCase() === 'FALSE') return 'Paused';
  return 'Active';
}

function isActive(m) { return mstatusOf(m) === 'Active'; }

function isTrue(v) { return v === true || String(v).trim().toUpperCase() === 'TRUE'; }

/** 'yyyy-MM-dd' from a date cell or text, or '' if there isn't a valid one. */
function dobText(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  var m = String(v || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '';
  var mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return m[1] + '-' + (mo < 10 ? '0' : '') + mo + '-' + (d < 10 ? '0' : '') + d;
}

/** Age in whole years today, or null when the date of birth is unknown. */
function ageOf(v) {
  var t = dobText(v);
  if (!t) return null;
  var p = t.split('-').map(Number);
  var now = Utilities.formatDate(new Date(), SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd').split('-').map(Number);
  return now[0] - p[0] - ((now[1] < p[1] || (now[1] === p[1] && now[2] < p[2])) ? 1 : 0);
}

/** 18+ by date of birth; with no date of birth, someone registered without a parent/guardian counts as an adult. */
function isAdult(m) {
  var a = ageOf(m.dob);
  return a === null ? !String(m.parent_name || '').trim() : a >= 18;
}

/* ---------- v23: families, membership status, change log ---------- */

/**
 * Sets membership type (Standard / Family) and the primary adult for everyone on this phone.
 * Family = 2+ people who are not cancelled or rejected. The primary stays the same while they are in; when they leave,
 * the next adult (by sign-up order) takes over. No adult left = the admin gets an email to decide.
 * Call with the script lock held.
 */
function syncFamily(phone, who) {
  var fam = findMembers(phone);
  if (!fam.length) return null;
  var sh = sheet(MEMBERS, MEMBER_HEADERS);
  var live = fam.filter(function (m) { return statusOf(m) !== 'rejected' && mstatusOf(m) !== 'Cancelled'; });
  var type = live.length >= 2 ? 'Family' : 'Individual';
  var prev = fam.filter(function (m) { return isTrue(m.primary); })[0] || null;
  var next = (prev && live.indexOf(prev) > -1 && isAdult(prev)) ? prev : (live.filter(isAdult)[0] || null);
  fam.forEach(function (m) {
    var wantType = planOf(m).name; // v28: column E shows the member's plan
    if (String(m.membership || '') !== wantType) sh.getRange(m._row, COL.membership).setValue(wantType);
    var wantP = m === next;
    if (isTrue(m.primary) !== wantP) sh.getRange(m._row, COL.primary).setValue(wantP ? 'TRUE' : '');
  });
  if (prev && next !== prev) {
    logChange(who || 'system', next ? 'primary_changed' : 'no_adult_left', next ? fullName(next) : fullName(prev),
              next ? 'Primary member was ' + fullName(prev) : 'Primary member ' + fullName(prev) + ' left and no adult is left on ' + prettyPhone(phone));
    notifyFamilyChange(phone, prev, next, live);
  }
  return { type: type, primary: next ? fullName(next) : '' };
}

function notifyFamilyChange(phone, prev, next, live) {
  try {
    var to = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL') || Session.getEffectiveUser().getEmail();
    if (!to) return;
    var names = live.map(fullName).join(', ') || 'nobody';
    MailApp.sendEmail({
      to: to, name: 'Next Level MMA',
      subject: next ? 'Family primary changed: ' + fullName(next) : 'Family needs an adult: ' + prettyPhone(phone),
      body: (next
        ? fullName(prev) + ' is no longer the primary member on ' + prettyPhone(phone) + '. ' + fullName(next) + ' is now the primary member.'
        : fullName(prev) + ' was the primary member on ' + prettyPhone(phone) + ' and no adult (18+) is left on this number. Please decide what happens to this family.') +
        '\n\nStill on this number: ' + names + '\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl()
    });
  } catch (e) { /* never block a change on email */ }
}

/** Sets Active / Paused / Cancelled (and the old active column) for one member row, then updates the family. */
function setMembershipStatus(m, value, who) {
  var sh = sheet(MEMBERS, MEMBER_HEADERS);
  var before = mstatusOf(m);
  sh.getRange(m._row, COL.membership_status).setValue(value);
  sh.getRange(m._row, COL.active).setValue(value === 'Active');
  if (before !== value) logChange(who, 'membership_status', fullName(m), before + ' -> ' + value);
  return syncFamily(normPhone(m.phone), who);
}

/** One row in the Change log tab. Never blocks the change itself. */
function logChange(who, action, member, details) {
  try {
    sheet(CHANGELOG, CHANGELOG_HEADERS).appendRow([new Date(), String(who || ''), String(action || ''), String(member || ''), String(details || '').substring(0, 500)]);
  } catch (e) {}
}

/* ---------- v23: member profile (nextlevel-mma.com/profile) ---------- */

/** Attendance per member name on this phone: { 'first last': { count, recent: [{ date, cls }] } } (newest first). */
function attendanceFor(phone) {
  var out = {}, sh = sheet(ATTENDANCE, ATT_HEADERS), last = sh.getLastRow();
  if (last < 2) return out;
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var rows = sh.getRange(2, 1, last - 1, 6).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i];
    if (normPhone(r[3]) !== phone) continue;
    var k = nameKey(r[4]);
    if (!out[k]) out[k] = { count: 0, recent: [] };
    out[k].count++;
    if (out[k].recent.length < 10) out[k].recent.push({ date: dateKey(r[1], tz) || (r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') : ''), cls: String(r[5] || '') });
  }
  return out;
}

/** { phone, pin } — the family's profile. */
function profile(req) {
  if (!rateOk('lk', MAX_LOOKUPS_PER_MINUTE, 60)) return { ok: false, error: 'busy' };
  var phone = normPhone(req.phone);
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  var family = findMembers(phone);
  if (!family.length) return { ok: true, found: false };
  var hash = familyHash(family);
  if (!hash) return { ok: false, error: 'no_pin' };
  var bad = checkPin(phone, req.pin, hash);
  if (bad) return bad;
  var att = attendanceFor(phone);
  var people = family.filter(function (m) { return statusOf(m) !== 'rejected'; });
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  var bill = familyBilling(phone), charges = familyCharges(phone), overMine = overdueMap(phone);
  var billing = { owed: bill.owed, overdue: bill.overdue, open: bill.open, history: bill.history, contract: bill.contract,
                  monthly: charges.total, lines: charges.lines, zelle_to: paySetting('zelle_to'), zelle_name: paySetting('zelle_name'),
                  grace_days: payNum('grace_days', 0, 60),
                  offer: null, memo: 'NLMMA ' + phone.slice(-4), cycle_days: cycleDays(), zelle_qr: paySetting('zelle_qr') };
  return { ok: true, found: true, phone: prettyPhone(phone), billing: billing, members: people.map(function (m) {
    var em = splitEmergency(m.emergency_contact), a = att[nameKey(fullName(m))] || { count: 0, recent: [] }, age = ageOf(m.dob);
    var signed = waiverOk(m, true);
    return {
      key: memberKey(m.first_name, m.last_name), name: fullName(m), first: String(m.first_name || ''), last: String(m.last_name || ''),
      type: planOf(m).name, price: planOf(m).price, price_tbd: planOf(m).price_tbd, start: startOf(m), next_due: billable(m) ? nextDueFor(startOf(m), todayStr()) : '',
      contract: contractInfo(startOf(m), todayStr()), payment_due: !!overMine[nameKey(fullName(m))],
      payment_hold: payOn('overdue_blocks_checkin') && !!overMine[nameKey(fullName(m))],
      status: mstatusOf(m), approval: statusOf(m), primary: isTrue(m.primary),
      joined: m.joined instanceof Date ? Utilities.formatDate(m.joined, tz, 'yyyy-MM-dd') : String(m.joined || ''),
      dob: dobText(m.dob), minor: age === null ? !!String(m.parent_name || '').trim() : age < 18, parent: String(m.parent_name || ''),
      waiver: signed ? 'signed' : '', waiver_note: signed ? String(m.waiver) : '', waiver_link: signed ? '' : waiverLinkFor(m, 'm'),
      email: String(m.email || ''), em_name: em.name, em_phone: em.phone ? prettyPhone(em.phone) : '',
      attended: a.count, recent: a.recent
    };
  }) };
}

/** { phone, pin, key, email, em_name, em_phone } — a member fixes their own email and emergency contact. */
function profileUpdate(req) {
  if (!rateOk('pu', 60, 60)) return { ok: false, error: 'busy' };
  var phone = normPhone(req.phone);
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  var email = clean(req.email, 100), emName = clean(req.em_name, 80), emPhone = normPhone(req.em_phone);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'bad_email' };
  if (!emName || emPhone.length !== 10) return { ok: false, error: 'missing_emergency' };
  var family = findMembers(phone), hash = familyHash(family);
  if (!hash) return { ok: false, error: 'no_pin' };
  var bad = checkPin(phone, req.pin, hash);
  if (bad) return bad;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return { ok: false, error: 'busy' };
  try {
    var m = findMembers(phone).filter(function (x) { return statusOf(x) !== 'rejected' && memberKey(x.first_name, x.last_name) === String(req.key || ''); })[0];
    if (!m) return { ok: false, error: 'changed' };
    var sh = sheet(MEMBERS, MEMBER_HEADERS), emergency = emName + ', ' + prettyPhone(emPhone);
    var changed = [];
    if (String(m.email || '') !== email) changed.push('email');
    if (String(m.emergency_contact || '') !== emergency) changed.push('emergency contact');
    sh.getRange(m._row, COL.email).setValue(email);
    sh.getRange(m._row, COL.emergency_contact).setValue(emergency);
    if (changed.length) logChange('member', 'profile_update', fullName(m), 'Changed ' + changed.join(' and '));
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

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
  if (_MEMO && _MEMO['sh_' + name]) return _MEMO['sh_' + name];
  var sh = sheetRaw(name, headers);
  if (_MEMO) _MEMO['sh_' + name] = sh;
  return sh;
}

function sheetRaw(name, headers) {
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

  // v6: schedule, RSVPs, settings
  var sc = sheet(SCHEDULE, SCHEDULE_HEADERS);
  sc.getRange('B:C').setNumberFormat('@'); // keep times as typed text, e.g. 6:00 PM (real time cells format oddly)
  if (sc.getLastRow() < 2) {
    sc.getRange(2, 1, 2, 6).setValues([
      ['Mon, Wed', '6:00 PM', '7:00 PM', 'MMA', '', 'FALSE'],
      ['Sat', '10:00 AM', '11:00 AM', 'MMA', '', 'FALSE']
    ]);
    sc.getRange('G1').setValue('EXAMPLE rows (active = FALSE). Replace with the real schedule and set active to TRUE. Day can be "Mon, Wed, Fri".');
  }
  sheet(RSVPS, RSVP_HEADERS);
  var st = sheet(SETTINGS, SETTINGS_HEADERS);
  st.getRange('B:B').setNumberFormat('@'); // keep a PIN like 0123 as typed
  if (!hasSetting('coach_pin')) st.appendRow(['coach_pin', '', 'Coach PIN for nextlevel-mma.com/staff (digits only). Share only with coaches.']);
  if (!hasSetting('admin_pin')) st.appendRow(['admin_pin', '', 'Admin PIN for nextlevel-mma.com/staff: 6+ digits, different from the coach PIN. Keep private.']);
  if (!hasSetting('content_sheet_id')) st.appendRow(['content_sheet_id', DEFAULT_CONTENT_SHEET_ID, 'ID of the NLMMA Content sheet (the long code in its link). The dashboard edits website text there.']);
  if (!hasSetting('site_url')) st.appendRow(['site_url', DEFAULT_SITE_URL, 'Website address used in register links.']);
  try { contentSheet().getName(); } catch (e) {} // asks for access to the content sheet now
  // v7: trial bookings
  var tr = sheet(TRIALS, TRIAL_HEADERS);
  var trMax = tr.getMaxRows();
  tr.getRange(2, 8, trMax - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(TRIAL_STATUSES, true).setAllowInvalid(true).build());
  tr.setFrozenRows(1);

  // v16: no more "Booked" status (the class column shows it) + daily trial reminder timer
  var trv = tr.getDataRange().getValues();
  for (var b = 1; b < trv.length; b++) if (String(trv[b][7]) === 'Booked') tr.getRange(b + 1, 8).setValue('Contacted');
  tr.getRange('K:K').setNumberFormat('@');
  if (!hasSetting('checkin_window')) st.appendRow(['checkin_window', 'TRUE', 'TRUE = door check-in only from checkin_early_minutes before a scheduled class until it ends. FALSE = any time.']);
  if (!hasSetting('checkin_early_minutes')) st.appendRow(['checkin_early_minutes', '30', 'How many minutes before a class starts members can check in at the door.']);
  if (!hasSetting('trial_reminders')) st.appendRow(['trial_reminders', 'TRUE', 'TRUE = trial people get a reminder email at 8 AM on their class day. FALSE = off.']);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sendTrialReminders') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sendTrialReminders').timeBased().everyDays(1).atHour(8).create();

  // v12: waivers
  var wv = sheet(WAIVERS, WAIVER_HEADERS);
  wv.setFrozenRows(1);
  wv.getRange('H:H').setNumberFormat('@');
  wv.hideColumns(7);  // participant_dl
  wv.hideColumns(13); // guardian_dl
  wv.hideColumns(W_TOKEN, 2); // share link token + expiry
  if (!hasSetting('waiver_required')) st.appendRow(['waiver_required', 'TRUE', 'TRUE = members must sign the online waiver before they can check in. FALSE = waiver is optional.']);
  sheet(TRIALS, TRIAL_HEADERS);
  // v13: Drive folder for PDF copies (asks for Drive permission the first time) + PDFs for anything signed before v13
  waiverFolder();
  makeMissingWaiverPdfs();

  // v21: MMA only for now: remove other programs' classes (BJJ, Muay Thai, Wrestling, Kids & Teens, Open Mat) from the
  // Schedule tab. Members and trials keep whatever they signed up with.
  removeOtherPrograms();
  sc.getRange('A:E').setNumberFormat('@');
  linkSecret();

  // v23: date of birth from signed waivers, membership status, Standard / Family + primary, change log, nightly backups
  setupMembersV23();
  sheet(CHANGELOG, CHANGELOG_HEADERS).setFrozenRows(1);
  backupFolder();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nightlyBackup') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('nightlyBackup').timeBased().everyDays(1).atHour(2).create();
  // v26: payment settings, Payments + Contracts tabs, Contracts folder, daily billing at 6 AM
  setupPaymentsV26();
  // v28: coach's plan schema
  setupPlansV28();

  MailApp.getRemainingDailyQuota(); // triggers the email permission prompt now
}

function setupMembersV23() {
  var sh = sheet(MEMBERS, MEMBER_HEADERS);
  sh.getRange(1, COL.dob, sh.getMaxRows(), 1).setNumberFormat('@');
  sh.getRange(2, COL.membership_status, sh.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(MSTATUSES, true).setAllowInvalid(false).build());
  var last = sh.getLastRow();
  if (last < 2) return;
  // Waivers: phone|name -> date of birth (newest signature wins)
  var dobs = {}, wv = sheet(WAIVERS, WAIVER_HEADERS), wl = wv.getLastRow();
  if (wl >= 2) wv.getRange(2, 1, wl - 1, 8).getValues().forEach(function (r) {
    var t = dobText(r[4]);
    if (t) dobs[normPhone(r[7]) + '|' + nameKey(r[3])] = t;
  });
  var rows = sh.getRange(2, 1, last - 1, MEMBER_HEADERS.length).getValues(), phones = {};
  rows.forEach(function (r, i) {
    if (!String(r[1] || '').trim()) return;
    var o = {}; MEMBER_HEADERS.forEach(function (h, j) { o[h] = r[j]; });
    var row = i + 2, phone = normPhone(o.phone);
    if (!dobText(o.dob)) { var d = dobs[phone + '|' + nameKey(fullName(o))]; if (d) sh.getRange(row, COL.dob).setValue(d); }
    if (!String(o.membership_status || '').trim()) sh.getRange(row, COL.membership_status).setValue(mstatusOf(o));
    phones[phone] = true;
  });
  Object.keys(phones).forEach(function (p) { if (p.length === 10) syncFamily(p, 'setup'); });
}

/** Deletes Schedule rows for any class that isn't MMA. Returns how many were removed. */
function removeOtherPrograms() {
  var sh = sheet(SCHEDULE, SCHEDULE_HEADERS), rows = sh.getDataRange().getValues(), n = 0;
  for (var i = rows.length - 1; i >= 1; i--) {
    var cls = String(rows[i][3] || '').trim();
    if (cls && cls.toLowerCase() !== PROGRAM.toLowerCase()) { sh.deleteRow(i + 1); n++; }
  }
  return n;
}

/* ======================================================================
 * v26 (Phase 2): pricing, monthly bills, Zelle, payments, contracts
 * ====================================================================== */
var PAYMENTS = 'Payments';
var PAY_HEADERS = ['id', 'created', 'phone', 'family', 'period', 'kind', 'description', 'amount', 'due_date', 'status',
                   'method', 'reference', 'reported_at', 'paid_at', 'paid_by', 'receipt', 'covers_from', 'covers_to'];
var PC = {}; PAY_HEADERS.forEach(function (h, i) { PC[h] = i + 1; });
var PAY_STATUSES = ['Due', 'Reported', 'Paid', 'Waived', 'Void'];
var PAY_METHODS = ['Zelle', 'Cash', 'Card', 'Other'];
var CONTRACTS = 'Contracts';
var CONTRACT_HEADERS = ['timestamp', 'phone', 'family', 'signer', 'months', 'covers_from', 'covers_to', 'amount', 'payment_id',
                        'contract_version', 'signature', 'device', 'pdf'];
var CONTRACT_FOLDER_NAME = 'Contracts';
var CONTRACT_VERSION = '2026-12-draft1';
// key, default, note. All editable in /staff -> Payments -> Settings (admin) or the Settings tab.
var PAY_SETTINGS = [
  ['price_founding_member', '70', 'Founding Member (adult), per payment (USD). Founding is for the founding members; set by the admin.'],
  ['price_founding_junior', '50', 'Founding Junior (under youth_age), per payment (USD).'],
  ['price_standard_adult', '129', 'Standard Adult, per payment (USD). The default at sign-up.'],
  ['price_standard_junior', '149', 'Standard Junior (under youth_age), per payment (USD).'],
  ['price_supporter_adult', '', 'Supporter Adult, per payment (USD). Empty = not decided yet: Supporter members pay the Standard Adult price until it is set.'],
  ['price_supporter_junior', '', 'Supporter Junior (under youth_age), per payment (USD). Empty = Supporter Juniors pay the Standard Junior price until it is set.'],
  ['youth_age', '16', 'Members younger than this pay the Junior price.'],
  ['cycle_days', '30', 'Days between payments. Each member pays on their own date, starting the day they are approved.'],
  ['grace_days', '3', 'Days after the due date before an unpaid bill counts as overdue.'],
  ['overdue_blocks_checkin', 'TRUE', 'TRUE = a member whose own bill is overdue cannot check in until it is paid (the rest of the family still can). FALSE = only flagged.'],
  ['zelle_to', 'a.alfayadh@alfaxms.com', 'Zelle email or phone members send payments to.'],
  ['zelle_name', 'ALFA XMS LLC', 'Name on the Zelle account, exactly as Zelle shows it.'],
  ['zelle_qr', 'auto', 'QR code on the profile. auto = made from the Zelle email/phone and name above (changes when they change). Empty = no QR code. Or a link to an image.'],
  ['contract_months', '6', 'Contract length in payments; after that the membership is month to month.'],
  ['contract_enabled', 'FALSE', 'Online contract signing (being updated for the 6-month monthly contract; keep FALSE for now).']
];

function paySetting(key) {
  var raw = settingValue(key);
  if (raw instanceof Date) {
    // Sheets turns date-like text into a date; read it back as text.
    raw = Utilities.formatDate(raw, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  }
  var v = String(raw === undefined || raw === null ? '' : raw).trim();
  if (v !== '') return v;
  for (var i = 0; i < PAY_SETTINGS.length; i++) if (PAY_SETTINGS[i][0] === key) return PAY_SETTINGS[i][1];
  return '';
}
function payNum(key, lo, hi) {
  var n = Number(paySetting(key));
  if (isNaN(n)) n = Number(PAY_SETTINGS.filter(function (s) { return s[0] === key; })[0][1]);
  return Math.min(hi, Math.max(lo, n));
}
function payOn(key) { return paySetting(key).toUpperCase() === 'TRUE'; }
function money(n) { return '$' + (Math.round(Number(n || 0) * 100) / 100).toFixed(2); }
function round2(n) { return Math.round(Number(n || 0) * 100) / 100; }
function todayStr() { return Utilities.formatDate(new Date(), SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd'); }
function periodOf(ds) { return String(ds).substring(0, 7); }
function addMonths(period, n) {
  var y = Number(period.substring(0, 4)), m = Number(period.substring(5, 7)) - 1 + n;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return y + '-' + (m < 9 ? '0' : '') + (m + 1);
}
function periodLabel(p) {
  var m = Number(String(p).substring(5, 7));
  return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] + ' ' + String(p).substring(0, 4);
}
function dueDateFor(period) { var d = payNum('due_day', 1, 28); return period + '-' + (d < 10 ? '0' : '') + d; }
function daysBetween(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }
function cellText(v) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  return String(v === null || v === undefined ? '' : v);
}

/* ---------- v28: plans and 30-day cycles ---------- */
var OLD_PAY_SETTINGS = ['price_primary', 'family_discount_pct', 'due_day', 'billing_start', 'contract_discount_pct'];
var FOUNDERS_START = '2027-01-01';

function addDays(ds, n) { return new Date(Date.parse(ds + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
function shortDate(ds) {
  var m = String(ds || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1] + ' ' + Number(m[3]) + ', ' + m[1] : String(ds || '');
}
/** Age in whole years on a given day (yyyy-MM-dd), or null without a date of birth. */
function ageAt(dob, on) {
  var t = dobText(dob);
  if (!t) return null;
  var p = t.split('-').map(Number), d = String(on).split('-').map(Number);
  return d[0] - p[0] - ((d[1] < p[1] || (d[1] === p[1] && d[2] < p[2])) ? 1 : 0);
}
var TIERS = ['Founding', 'Standard', 'Supporter'];
function tierOf(m) {
  var t = String(m.tier || '').trim().toLowerCase();
  if (t === 'founding' || t === 'founder') return 'Founding';
  if (t === 'supporter') return 'Supporter';
  return 'Standard';
}
/** Supporter is offered only when both Supporter prices are set (pricing still TBD). */
function supporterOn() { return paySetting('price_supporter_adult') !== '' && paySetting('price_supporter_junior') !== ''; }
/** The member's plan and price on a given day: tier + Adult/Member or Junior (under youth_age). price null = not set yet. */
function planOf(m, on) {
  var a = ageAt(m.dob, on || todayStr()), lim = payNum('youth_age', 1, 30);
  var young = a === null ? !!String(m.parent_name || '').trim() : a < lim;
  var tier = tierOf(m);
  var name = tier === 'Founding' ? (young ? 'Founding Junior' : 'Founding Member')
           : tier === 'Supporter' ? (young ? 'Supporter Junior' : 'Supporter Adult')
           : (young ? 'Standard Junior' : 'Standard Adult');
  var key = { 'Founding Member': 'price_founding_member', 'Founding Junior': 'price_founding_junior', 'Standard Adult': 'price_standard_adult',
              'Standard Junior': 'price_standard_junior', 'Supporter Adult': 'price_supporter_adult', 'Supporter Junior': 'price_supporter_junior' }[name];
  var raw = paySetting(key), tbd = false;
  // v28: Supporter is offered before its price is decided; until then it bills at the Standard price.
  if (tier === 'Supporter' && raw === '') { raw = paySetting(young ? 'price_standard_junior' : 'price_standard_adult'); tbd = true; }
  return { tier: tier, name: name, price: raw === '' || isNaN(Number(raw)) ? null : round2(Number(raw)), young: young, price_tbd: tbd };
}
/** Run from the editor after an update: refreshes the explanation next to each payment setting (values untouched). */
function updateSettingNotes() {
  var st = sheet(SETTINGS, SETTINGS_HEADERS), rows = st.getDataRange().getValues(), n = 0;
  PAY_SETTINGS.forEach(function (x) {
    for (var r = 1; r < rows.length; r++) if (String(rows[r][0]).trim() === x[0] && rows[r][2] !== x[2]) { st.getRange(r + 1, 3).setValue(x[2]); n++; }
  });
  return n + ' notes updated';
}
function cycleDays() { return payNum('cycle_days', 7, 62); }
function startOf(m) { var t = dobText(m.start_date); return t || ''; }
/** Start of the cycle that contains `today`, or '' when billing hasn't started for this member. */
function cycleStartFor(start, today) {
  if (!start || today < start) return '';
  var cd = cycleDays();
  return addDays(start, Math.floor(daysBetween(start, today) / cd) * cd);
}
function nextDueFor(start, today) {
  if (!start) return '';
  if (today < start) return start;
  return addDays(cycleStartFor(start, today), cycleDays());
}
/** Contract info for a member: payment number of the current cycle, contract end, month to month after. */
function contractInfo(start, on) {
  if (!start) return null;
  var cd = cycleDays(), months = payNum('contract_months', 0, 24);
  var n = on < start ? 0 : Math.floor(daysBetween(start, on) / cd) + 1;
  var end = addDays(start, cd * months - 1);
  return { payment: n, months: months, ends: end, monthToMonth: months === 0 || n > months };
}
function billable(m) { return statusOf(m) === 'approved' && mstatusOf(m) === 'Active'; }

/** v28: members (by name key) on this phone with an overdue bill of their own. Family bills from before v28 count for everyone. */
function overdueMap(phone) {
  var out = {}, today = todayStr(), fam = null;
  payRows().forEach(function (b) {
    if (b.phone !== phone || !billView(b, today).overdue) return;
    if (b.kind === 'cycle') out[nameKey(b.family)] = true;
    else { fam = fam || findMembers(phone); fam.forEach(function (m) { out[nameKey(fullName(m))] = true; }); }
  });
  return out;
}
/** Members held from check-in for an unpaid bill (only when overdue_blocks_checkin = TRUE). */
function heldMap(phone) { return payOn('overdue_blocks_checkin') ? overdueMap(phone) : {}; }
/** 'phone|name key' -> true for every member with an overdue bill of their own (for /staff). */
function overdueAll() {
  var out = {}, today = todayStr();
  payRows().forEach(function (b) { if (b.kind === 'cycle' && billView(b, today).overdue) out[b.phone + '|' + nameKey(b.family)] = true; });
  return out;
}

/** Public plan prices for the sign-up page (from Settings, so /staff changes show up right away). */
function plansPublic() {
  return { ok: true, youth_age: payNum('youth_age', 1, 30), cycle_days: cycleDays(), contract_months: payNum('contract_months', 0, 24),
           supporter: true, supporter_priced: supporterOn(),
           prices: { standard_adult: payNum('price_standard_adult', 0, 100000), standard_junior: payNum('price_standard_junior', 0, 100000),
                     supporter_adult: supporterOn() ? payNum('price_supporter_adult', 0, 100000) : null,
                     supporter_junior: supporterOn() ? payNum('price_supporter_junior', 0, 100000) : null } };
}

/** Per-person charges on this phone: plan, price, next payment date. */
function familyCharges(phone) {
  var today = todayStr();
  var lines = findMembers(phone).filter(billable).map(function (m) {
    var pl = planOf(m, today), st = startOf(m), ci = contractInfo(st, today);
    return { name: fullName(m), plan: pl.name, amount: pl.price === null ? 0 : pl.price, start: st, next_due: nextDueFor(st, today), contract: ci, primary: isTrue(m.primary) };
  });
  lines.sort(function (a, b) { return (b.primary ? 1 : 0) - (a.primary ? 1 : 0); });
  var total = round2(lines.reduce(function (s, l) { return s + l.amount; }, 0));
  return { lines: lines, total: total, names: lines.map(function (l) { return l.name; }).join(', ') };
}

function payRows() {
  var sh = sheet(PAYMENTS, PAY_HEADERS), last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, PAY_HEADERS.length).getValues().map(function (r, i) {
    var o = { _row: i + 2 }; PAY_HEADERS.forEach(function (h, j) { o[h] = cellText(r[j]); });
    o.phone = normPhone(o.phone); o.amount = Number(o.amount || 0);
    return o;
  }).filter(function (o) { return o.id; });
}

/** Adds overdue info to a bill: overdue = Due and past the due date + grace days. */
function billView(b, today) {
  var grace = payNum('grace_days', 0, 60);
  var late = b.status === 'Due' && b.due_date ? daysBetween(b.due_date, today) : 0;
  return {
    id: b.id, period: b.period, label: b.kind === 'cycle' ? shortDate(b.covers_from).replace(/, \d{4}$/, '') + ' to ' + shortDate(b.covers_to) : (b.kind === 'contract' && b.covers_from ? 'Contract ' + periodLabel(b.covers_from) + ' to ' + periodLabel(b.covers_to) : periodLabel(b.period)),
    kind: b.kind, description: b.description, amount: b.amount, due_date: b.due_date, status: b.status, method: b.method,
    reference: b.reference, reported_at: b.reported_at, paid_at: b.paid_at, paid_by: b.paid_by, receipt: b.receipt,
    covers_from: b.covers_from, covers_to: b.covers_to, family: b.family, phone: b.phone,
    days_late: late > 0 ? late : 0, overdue: b.status === 'Due' && late > grace
  };
}

function contractCovers(bills, phone, period) {
  return bills.some(function (b) {
    return b.phone === phone && b.kind === 'contract' && b.status !== 'Void' && b.status !== 'Waived' &&
           b.covers_from && b.covers_to && b.covers_from <= period && period <= b.covers_to;
  });
}

/** Billing state for one family: what is open, what is overdue, recent history, active contract. */
function familyBilling(phone) {
  var today = todayStr(), mine = payRows().filter(function (b) { return b.phone === phone; });
  var views = mine.map(function (b) { return billView(b, today); });
  views.sort(function (a, b) { return (b.period + b.id) < (a.period + a.id) ? -1 : 1; });
  var open = views.filter(function (b) { return b.status === 'Due' || b.status === 'Reported'; });
  var cur = periodOf(today);
  var contract = views.filter(function (b) { return b.kind === 'contract' && b.status !== 'Void' && b.status !== 'Waived' && b.covers_to >= cur; })[0] || null;
  return {
    owed: round2(open.reduce(function (s, b) { return s + b.amount; }, 0)),
    overdue: open.some(function (b) { return b.overdue; }),
    open: open, history: views.slice(0, 24), contract: contract
  };
}

/**
 * v28: creates the bill for every member whose 30-day cycle has started and isn't billed yet.
 * One bill per person per cycle, priced by their plan on the cycle's first day. Paused, cancelled, pending and
 * rejected members are not billed. Runs every morning at 6 AM (and from /staff -> Payments -> Create due bills now).
 */
function runBilling() {
  var today = todayStr();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var bills = payRows(), sh = sheet(PAYMENTS, PAY_HEADERS), cd = cycleDays();
    var mrows = sheet(MEMBERS, MEMBER_HEADERS).getDataRange().getValues();
    var rows = [], made = [], waiting = 0, unpriced = [];
    for (var i = 1; i < mrows.length; i++) {
      var m = {}; MEMBER_HEADERS.forEach(function (h, k) { m[h] = mrows[i][k]; });
      var phone = normPhone(m.phone);
      if (phone.length !== 10 || !String(m.first_name || '').trim() || !billable(m)) continue;
      var st = startOf(m), cs = cycleStartFor(st, today);
      if (!cs) { if (st) waiting++; continue; }
      var name = fullName(m);
      if (bills.some(function (b) { return b.phone === phone && b.kind === 'cycle' && b.family === name && b.period === cs && b.status !== 'Void'; })) continue;
      var pl = planOf(m, cs), ci = contractInfo(st, cs);
      if (pl.price === null) { unpriced.push(name + ' (' + pl.name + ')'); continue; }
      var what = pl.name + (ci && !ci.monthToMonth ? ' \u00b7 contract payment ' + ci.payment + ' of ' + ci.months : ' \u00b7 month to month');
      var id = 'B' + cs.replace(/-/g, '') + '-' + phone.slice(-4) + '-' + (i + 1) + '-' + Utilities.getUuid().slice(0, 4); // member row keeps ids unique
      rows.push([id, new Date(), "'" + phone, name, "'" + cs, 'cycle', what, pl.price, "'" + cs, 'Due', '', '', '', '', '', '', "'" + cs, "'" + addDays(cs, cd - 1)]);
      made.push(name + ' ' + money(pl.price));
    }
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, PAY_HEADERS.length).setValues(rows);
    if (rows.length) logChange('system', 'bills_created', '', rows.length + ' bills: ' + made.join(', '));
    if (unpriced.length) logChange('system', 'bills_skipped', '', 'No price set yet for: ' + unpriced.join(', '));
    return { ok: true, created: rows.length, bills: made, note: rows.length ? '' : (waiting ? 'No bills due yet. Founding members start ' + shortDate(FOUNDERS_START) + '.' : 'No bills due today.') };
  } finally {
    lock.releaseLock();
  }
}

function findBill(id) { return payRows().filter(function (b) { return b.id === String(id || ''); })[0] || null; }

function familyEmail(phone) {
  var fam = findMembers(phone);
  var withMail = fam.filter(function (m) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(m.email || '').trim()); });
  var p = withMail.filter(function (m) { return isTrue(m.primary); })[0] || withMail[0];
  return p ? String(p.email).trim() : '';
}

function sendReceipt(b) {
  var to = familyEmail(b.phone);
  if (!to) return 'No email';
  try {
    MailApp.sendEmail({
      to: to, name: 'Next Level MMA', subject: 'Payment received: ' + money(b.amount) + ' (' + billView(b, todayStr()).label + ')',
      body: 'Hi,\n\nThank you! We received your payment.\n\n' +
            'For: ' + billView(b, todayStr()).label + '\nAmount: ' + money(b.amount) + '\nPaid with: ' + (b.method || '-') +
            '\nDate: ' + (b.paid_at || todayStr()) + '\nMembers: ' + (b.family || '-') + (b.description ? '\nDetails: ' + b.description : '') +
            '\nReceipt no.: ' + b.id + '\n\nYou can see all your payments at ' + siteUrl() + '/profile\n\nSee you on the mats,\nNext Level MMA'
    });
    return 'Sent ' + todayStr();
  } catch (e) { return 'Failed: ' + String(e && e.message || e).substring(0, 80); }
}

/** { phone, pin, id, reference } — member says they sent this bill with Zelle. */
function paymentReport(req) {
  if (!rateOk('pr', 60, 60)) return { ok: false, error: 'busy' };
  var phone = normPhone(req.phone);
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  var family = findMembers(phone), hash = familyHash(family);
  if (!hash) return { ok: false, error: 'no_pin' };
  var bad = checkPin(phone, req.pin, hash);
  if (bad) return bad;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return { ok: false, error: 'busy' };
  var b;
  try {
    b = findBill(req.id);
    if (!b || b.phone !== phone) return { ok: false, error: 'changed' };
    if (b.status !== 'Due') return { ok: false, error: 'not_due', status: b.status };
    var sh = sheet(PAYMENTS, PAY_HEADERS), ref = clean(req.reference, 80);
    if (ref.replace(/\s/g, '').length < 4) return { ok: false, error: 'missing_reference' }; // v28: Zelle confirmation number required
    sh.getRange(b._row, PC.status).setValue('Reported');
    sh.getRange(b._row, PC.method).setValue('Zelle');
    sh.getRange(b._row, PC.reference).setValue(ref);
    sh.getRange(b._row, PC.reported_at).setValue("'" + todayStr());
    logChange('member', 'payment_reported', b.family, billView(b, todayStr()).label + ' ' + money(b.amount) + ' Zelle' + (ref ? ' ref ' + ref : ''));
  } finally {
    lock.releaseLock();
  }
  try {
    var to = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL') || Session.getEffectiveUser().getEmail();
    if (to) MailApp.sendEmail({ to: to, name: 'Next Level MMA', subject: 'Zelle payment to confirm: ' + money(b.amount) + ' from ' + b.family,
      body: b.family + ' (' + prettyPhone(phone) + ') says they sent ' + money(b.amount) + ' with Zelle for ' + billView(b, todayStr()).label + '.' +
            (clean(req.reference, 80) ? '\nReference: ' + clean(req.reference, 80) : '') +
            '\n\nCheck your Zelle account, then confirm it in ' + siteUrl() + '/staff -> Payments.' });
  } catch (e) {}
  return { ok: true };
}

/* ---------- contract (6 months up front) ---------- */

var CONTRACT_SECTIONS = [
  ['1. Parties', 'This agreement is between Next Level MMA ("the Club") and the member or parent/guardian who signs below ("the Member"), for the family members listed in the signature section.'],
  ['2. Term', 'The contract runs for the number of months shown below, starting on the first day of the first month listed and ending on the last day of the last month listed.'],
  ['3. Payment', 'The Member pays the full contract amount shown below up front, by Zelle or another method the Club accepts. The amount includes the up-front discount shown. No monthly bills are sent for the months the contract covers.'],
  ['4. What is included', 'Participation in the Club\u2019s regular classes for the listed family members, following the published schedule. The schedule, coaches and class times may change during the term.'],
  ['5. Pauses', 'Contract months continue to run if the Member pauses or misses classes, unless the Club agrees in writing to extend the end date (for example for a documented injury).'],
  ['6. Cancellation and refunds', 'The contract is paid up front for the full term. Refunds for unused months are at the Club\u2019s discretion. If the Club stops offering classes, it refunds the unused months.'],
  ['7. Rules and waiver', 'The Member agrees to follow the Club rules and the coaches\u2019 instructions. The signed liability waiver remains in effect and is not replaced by this contract.'],
  ['8. Electronic signature', 'Typing your full name below is your electronic signature and has the same effect as a handwritten signature.']
];

function contractFolder() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('CONTRACT_FOLDER_ID');
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  var ssFile = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId());
  var parents = ssFile.getParents(), parent = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  var found = parent.getFoldersByName(CONTRACT_FOLDER_NAME);
  var folder = found.hasNext() ? found.next() : parent.createFolder(CONTRACT_FOLDER_NAME);
  props.setProperty('CONTRACT_FOLDER_ID', folder.getId());
  return folder;
}

/** What a contract would cost and cover for this family right now. */
function contractOffer(phone, bills) {
  var months = payNum('contract_months', 1, 24), disc = payNum('contract_discount_pct', 0, 100);
  var ch = familyCharges(phone), cur = periodOf(todayStr()), start = paySetting('billing_start');
  var from = cur;
  if (/^\d{4}-\d{2}$/.test(start) && from < start) from = start;
  if ((bills || payRows()).some(function (b) { return b.phone === phone && b.kind === 'monthly' && b.period === from && b.status !== 'Void'; })) from = addMonths(from, 1);
  var to = addMonths(from, months - 1);
  return { months: months, discount_pct: disc, monthly: ch.total, lines: ch.lines,
           full: round2(ch.total * months), price: round2(ch.total * months * (1 - disc / 100)),
           from: from, to: to, from_label: periodLabel(from), to_label: periodLabel(to) };
}

function contractText() {
  return { ok: true, version: CONTRACT_VERSION, title: 'Next Level MMA Membership Contract', sections: CONTRACT_SECTIONS, consent: ESIGN_CONSENT };
}

/** { phone, pin, signer, agree: true, esign: true, version, ua } — sign the up-front contract; creates its bill. */
function contractSign(req) {
  // v28: the up-front contract is cancelled; the 6-month monthly contract signing comes in the next update.
  return { ok: false, error: 'contract_off' };
  if (!rateOk('cs', 30, 3600)) return { ok: false, error: 'busy' };
  if (!payOn('contract_enabled')) return { ok: false, error: 'contract_off' };
  if (String(req.version || '') !== CONTRACT_VERSION) return { ok: false, error: 'old_version' };
  if (req.agree !== true || req.esign !== true) return { ok: false, error: 'missing_agree' };
  var phone = normPhone(req.phone);
  if (phone.length !== 10) return { ok: false, error: 'bad_phone' };
  var family = findMembers(phone), hash = familyHash(family);
  if (!hash) return { ok: false, error: 'no_pin' };
  var bad = checkPin(phone, req.pin, hash);
  if (bad) return bad;
  var signer = clean(req.signer, 80);
  var adult = family.filter(function (m) { return statusOf(m) === 'approved' && mstatusOf(m) !== 'Cancelled' && isAdult(m) && nameKey(fullName(m)) === nameKey(signer); })[0];
  if (!adult) return { ok: false, error: 'signer_not_adult' };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, error: 'busy' };
  var offer, id, now = new Date(), tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), crow;
  try {
    var bills = payRows();
    offer = contractOffer(phone, bills);
    if (!offer.lines.length) return { ok: false, error: 'nothing_to_bill' };
    for (var p = offer.from; p <= offer.to; p = addMonths(p, 1)) if (contractCovers(bills, phone, p)) return { ok: false, error: 'contract_exists' };
    id = 'C' + offer.from.replace('-', '') + '-' + phone.slice(-4) + '-' + Utilities.getUuid().slice(0, 4);
    var names = offer.lines.map(function (l) { return l.name; }).join(', ');
    var sh = sheet(PAYMENTS, PAY_HEADERS);
    sh.appendRow([id, now, "'" + phone, names, "'" + offer.from, 'contract',
                  offer.months + ' months, ' + offer.discount_pct + '% off (' + money(offer.monthly) + '/month)', offer.price,
                  "'" + todayStr(), 'Due', '', '', '', '', '', '', "'" + offer.from, "'" + offer.to]);
    var cs = sheet(CONTRACTS, CONTRACT_HEADERS);
    cs.appendRow([now, "'" + phone, names, fullName(adult), offer.months, "'" + offer.from, "'" + offer.to, offer.price, id,
                  CONTRACT_VERSION, signer, clean(req.ua, 200), '']);
    crow = cs.getLastRow();
    logChange('member', 'contract_signed', names, offer.months + ' months ' + offer.from_label + ' to ' + offer.to_label + ' ' + money(offer.price) + ', signed by ' + fullName(adult));
  } finally {
    lock.releaseLock();
  }
  var stamp = Utilities.formatDate(now, tz, 'yyyy-MM-dd h:mm a');
  var pdf = null;
  try {
    var rows = [['Members covered', offer.lines.map(function (l) { return l.name + ' (' + money(l.amount) + '/month)'; }).join(', ')],
                ['Phone', prettyPhone(phone)], ['Term', offer.months + ' months: ' + offer.from_label + ' to ' + offer.to_label],
                ['Regular price', money(offer.full)], ['Up-front discount', offer.discount_pct + '%'], ['Amount due', money(offer.price)],
                ['Signed by', fullName(adult)], ['Signed on', stamp + ' (' + tz + ')'], ['Contract version', CONTRACT_VERSION], ['Payment no.', id]];
    var html = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;color:#111;line-height:1.45;margin:28px 36px}' +
      '.brand{font-weight:bold;letter-spacing:2px;color:#FF5A1F;font-size:10pt}h1{font-size:14pt;text-align:center;margin:6px 0 14px;text-transform:uppercase}' +
      'h2{font-size:11pt;margin:12px 0 3px}p{margin:0}table{border-collapse:collapse;width:100%;margin-top:6px}td{border:1px solid #bbb;padding:5px 8px;vertical-align:top}' +
      'td.k{width:34%;background:#f3f3f3;font-weight:bold}.sig{font-family:"Brush Script MT","Segoe Script",cursive;font-style:italic;font-size:20pt;border-bottom:1px solid #111;padding:4px 2px;margin-top:6px}' +
      '.small{font-size:8.5pt;color:#555;margin-top:6px}</style></head><body><div class="brand">NEXT LEVEL MMA</div><h1>Membership Contract</h1>';
    CONTRACT_SECTIONS.forEach(function (x) { html += '<h2>' + htmlEsc(x[0]) + '</h2><p>' + htmlEsc(x[1]) + '</p>'; });
    html += '<h2 style="margin-top:18px">Contract details and signature</h2><table>' +
      rows.map(function (r) { return '<tr><td class="k">' + htmlEsc(r[0]) + '</td><td>' + htmlEsc(r[1]) + '</td></tr>'; }).join('') + '</table>' +
      '<div class="sig">' + htmlEsc(signer) + '</div><p class="small">' + htmlEsc(ESIGN_CONSENT) + '</p></body></html>';
    var name = Utilities.formatDate(now, tz, 'yyyy-MM-dd') + ' Contract - ' + fullName(adult).replace(/[\\\/:*?"<>|]/g, '') + '.pdf';
    var blob = Utilities.newBlob(html, 'text/html', 'contract.html').getAs('application/pdf').setName(name);
    var file = contractFolder().createFile(blob);
    pdf = { url: file.getUrl(), blob: blob };
    if (crow) sheet(CONTRACTS, CONTRACT_HEADERS).getRange(crow, 13).setValue(pdf.url);
  } catch (e) {}
  var body = 'Thank you for signing the Next Level MMA membership contract.\n\nTerm: ' + offer.months + ' months, ' + offer.from_label + ' to ' + offer.to_label +
             '\nAmount due: ' + money(offer.price) + ' (' + offer.discount_pct + '% off ' + money(offer.full) + ')' +
             '\nPay with Zelle to ' + paySetting('zelle_to') + ' (' + paySetting('zelle_name') + ').' +
             '\n\nYour profile shows the amount and lets you tell us once you have sent it: ' + siteUrl() + '/profile' +
             (pdf ? '\n\nYour signed contract is attached.' : '') + '\n\nNext Level MMA';
  try { var em = familyEmail(phone); if (em) MailApp.sendEmail({ to: em, name: 'Next Level MMA', subject: 'Your Next Level MMA contract', body: body, attachments: pdf ? [pdf.blob] : [] }); } catch (e) {}
  try {
    var to = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL') || Session.getEffectiveUser().getEmail();
    if (to) MailApp.sendEmail({ to: to, name: 'Next Level MMA', subject: 'Contract signed: ' + fullName(adult) + ' ' + money(offer.price),
      body: 'Signed by ' + fullName(adult) + ' (' + prettyPhone(phone) + ').\n\n' + body + (pdf ? '\n\nDrive copy: ' + pdf.url : ''), attachments: pdf ? [pdf.blob] : [] });
  } catch (e) {}
  return { ok: true, id: id, price: offer.price, from_label: offer.from_label, to_label: offer.to_label };
}

/* ---------- staff: payments ---------- */

function paymentsForStaff() {
  var today = todayStr();
  return payRows().map(function (b) { return billView(b, today); }).sort(function (a, b) { return (b.period + b.id) < (a.period + a.id) ? -1 : 1; }).slice(0, 800);
}

function paySettingsView() {
  return PAY_SETTINGS.map(function (s) { return { key: s[0], value: paySetting(s[0]), note: s[2] }; });
}

/** Validates one payment setting from /staff. Returns the cleaned value or null. */
function cleanPaySetting(key, v) {
  v = String(v === undefined || v === null ? '' : v).trim();
  if (/^price_supporter_/.test(key) && v === '') return '';
  if (/^price_/.test(key)) return /^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= 100000 ? v : null;
  if (key === 'youth_age') return /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 30 ? v : null;
  if (key === 'cycle_days') return /^\d+$/.test(v) && Number(v) >= 7 && Number(v) <= 62 ? v : null;
  if (key === 'grace_days') return /^\d+$/.test(v) && Number(v) <= 60 ? v : null;
  if (key === 'contract_months') return /^\d+$/.test(v) && Number(v) <= 24 ? v : null;
  if (key === 'overdue_blocks_checkin' || key === 'contract_enabled') return /^(true|false)$/i.test(v) ? v.toUpperCase() : null;
  if (key === 'zelle_to' || key === 'zelle_name') return v && v.length <= 100 ? clean(v, 100) : null;
  if (key === 'zelle_qr') return v === '' || v.toLowerCase() === 'auto' ? v.toLowerCase() : /^\/[\w\-\/.]+\.(png|jpe?g|svg|webp)$/i.test(v) || /^https:\/\/[^\s"'<>]+$/i.test(v) ? v : null;
  return null;
}

function setSettingValue(key, value) {
  var st = sheet(SETTINGS, SETTINGS_HEADERS), rows = st.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) if (String(rows[i][0]).trim() === key) { st.getRange(i + 1, 2).setNumberFormat('@').setValue("'" + value); return; }
  var note = (PAY_SETTINGS.filter(function (s) { return s[0] === key; })[0] || ['', '', ''])[2];
  st.appendRow([key, "'" + value, note]);
}

function setupPaymentsV26() {
  var st = sheet(SETTINGS, SETTINGS_HEADERS);
  PAY_SETTINGS.forEach(function (s) { if (!hasSetting(s[0])) st.appendRow([s[0], "'" + s[1], s[2]]); });
  // v27: a billing_start that Sheets turned into a date goes back to text
  var bs = settingValue('billing_start');
  if (bs instanceof Date) setSettingValue('billing_start', paySetting('billing_start'));
  var ps = sheet(PAYMENTS, PAY_HEADERS);
  ps.setFrozenRows(1);
  ps.getRange('C:C').setNumberFormat('@'); ps.getRange('E:E').setNumberFormat('@'); ps.getRange('I:I').setNumberFormat('@');
  ps.getRange('M:N').setNumberFormat('@'); ps.getRange('Q:R').setNumberFormat('@'); ps.getRange('H:H').setNumberFormat('$#,##0.00');
  ps.getRange(2, PC.status, ps.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(PAY_STATUSES, true).setAllowInvalid(false).build());
  var cs = sheet(CONTRACTS, CONTRACT_HEADERS);
  cs.setFrozenRows(1); cs.getRange('B:B').setNumberFormat('@');
  contractFolder();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'runBilling') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('runBilling').timeBased().everyDays(1).atHour(6).create();
}


/** v28: founders, start dates, plan names, old settings and old-price bills. Safe to run again. */
function setupPlansV28() {
  var st = sheet(SETTINGS, SETTINGS_HEADERS), rows = st.getDataRange().getValues();
  for (var r = rows.length - 1; r >= 1; r--) if (OLD_PAY_SETTINGS.indexOf(String(rows[r][0]).trim()) > -1) st.deleteRow(r + 1);
  if (_MEMO) delete _MEMO.settings;
  PAY_SETTINGS.forEach(function (x) { if (!hasSetting(x[0])) st.appendRow([x[0], "'" + x[1], x[2]]); });
  setSettingValue('contract_enabled', 'FALSE');
  setSettingValue('overdue_blocks_checkin', 'TRUE'); // v28: unpaid members are held until they pay (per person)
  // v28: club's Zelle account (coach confirmed). Only replaces the old placeholder values, never a value staff changed.
  if (paySetting('zelle_to') === 'admin@nextlevel-mma.com') setSettingValue('zelle_to', 'a.alfayadh@alfaxms.com');
  if (paySetting('zelle_name') === 'Next Level MMA LLC') setSettingValue('zelle_name', 'ALFA XMS LLC');
  if (paySetting('zelle_qr') === '/zelle-qr.png') setSettingValue('zelle_qr', 'auto');
  if (_MEMO) delete _MEMO.settings;

  var sh = sheet(MEMBERS, MEMBER_HEADERS), last = sh.getLastRow(), phones = {};
  sh.getRange(1, COL.start_date, sh.getMaxRows(), 1).setNumberFormat('@');
  sh.getRange(2, COL.tier, sh.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(TIERS, true).setAllowInvalid(false).build());
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, MEMBER_HEADERS.length).getValues();
    vals.forEach(function (v, i) {
      if (!String(v[1] || '').trim()) return;
      var m = {}; MEMBER_HEADERS.forEach(function (h, k) { m[h] = v[k]; });
      if (!String(m.tier || '').trim() || String(m.tier).trim() === 'Founder') sh.getRange(i + 2, COL.tier).setValue('Founding'); // current members = founding
      if (statusOf(m) === 'approved' && !startOf(m)) sh.getRange(i + 2, COL.start_date).setValue("'" + FOUNDERS_START);
      phones[normPhone(m.phone)] = true;
    });
  }
  Object.keys(phones).forEach(function (p) { if (p.length === 10) syncFamily(p, 'setup'); });

  // Unpaid bills made with the old prices are voided.
  var ps = sheet(PAYMENTS, PAY_HEADERS), voided = 0;
  payRows().forEach(function (b) {
    if (b.kind !== 'cycle' && (b.status === 'Due' || b.status === 'Reported')) { ps.getRange(b._row, PC.status).setValue('Void'); voided++; }
  });
  if (voided) logChange('setup', 'bills_voided', '', voided + ' unpaid bills with the old prices voided');
}
