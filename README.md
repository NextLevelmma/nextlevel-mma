# Next Level MMA — nextlevel-mma.com

Static site on **GitHub Pages** (custom domain in `CNAME`). Every push to `main` publishes in about a minute. All private data lives in Google Sheets owned by admin@nextlevel-mma.com; nothing secret is in this repo.

| File | Purpose |
|---|---|
| `index.html` | Landing page |
| `register.html` | Member registration (saved as **Pending** until the admin approves) |
| `checkin.html` | Check-in with phone + 4-digit PIN (approved members only) |
| `checkin-poster.html`, `checkin-qr.svg` | Printable QR sign for the front door |
| `cms.js`, `cms-config.js` | Mini-CMS: page text comes from the published **NLMMA Content** sheet; also holds the check-in script URL |
| `apps-script/Code.gs` | Backend (Google Apps Script v5) bound to the **NLMMA Members** sheet. Not served on the site. |
| `CNAME`, `.nojekyll`, `404.html` | GitHub Pages: custom domain, serve files as-is, not-found page |
| `admin.html`, `coach.html` | Old links, forward to `/staff` |

## Updating the backend
1. Edit `apps-script/Code.gs` here, then paste it into NLMMA Members → Extensions → Apps Script → Code.gs.
2. Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy. The `/exec` URL stays the same.

## Approving members
Members tab, column J `status`: Pending → Approved / Rejected. Forgot PIN: clear that phone's `pin_hash` (column K, hidden).

## Liability waiver (v12)
- `/waiver` shows the coach's waiver (text lives in `apps-script/Code.gs` → `WAIVER_SECTIONS`; change `WAIVER_VERSION` when the text changes).
- New members and trial bookings get the waiver link on screen and by email. Under 18: a parent/guardian signs.
- Signatures go to the **Waivers** tab (license columns hidden; never shown on the site or in emails), and a PDF copy is saved in the Drive folder **Waivers** next to the Members sheet (v13). Signer + admin get an emailed copy with the PDF attached.
- With Settings `waiver_required` = TRUE, door and early check-in need a signed waiver. Paper waiver: type `Signed (paper) <date>` in the member's waiver column.

## Trial classes (v16)
- The trial form lists the next 14 days of classes from the **Schedule** tab (filtered by program). The choice is saved in Trials → `class_date` / `class`.
- /staff → Trials has a **Trial class** dropdown (setting one moves New → Contacted) and an **Upcoming class** filter. Today shows **Trials coming today**.
- Daily 8 AM reminder email to that day's trial people (Settings `trial_reminders`; timer created by `setup`). "Booked" status removed.

## Door check-in window (v17)
- /checkin works only from `checkin_early_minutes` (default 30) before a scheduled class until it ends (no end time = 2 hours). Outside that: "No class right now" + the next class.
- Members pick from the classes open now. Settings `checkin_window` = FALSE allows check-in any time.

## Signed copy links (v20)
- /staff → Members/Trials → Signed ✓ → **Share copy link** makes a private link (valid 14 days) and offers WhatsApp / Text / Copy.
- The person opens nextlevel-mma.com/my-waiver and downloads their signed PDF. A new link replaces the old one.

## MMA only, early check-in, coach attendance, schedule editing (v21)
- **MMA only for now.** The homepage shows one program; register and trial forms no longer ask for a program (saved as MMA). Running `setup` once deletes the other programs' classes (BJJ, Muay Thai, Wrestling, Kids & Teens, Open Mat) from the Schedule tab. Members and trials keep their old program value.
- **Early check-in is the day before.** /early lists **tomorrow's** classes only, open until midnight, so the coach knows who's coming. On class day members just check in at the door. The page shows everyone who's coming (first name + last initial) before they log in.
- **Add attendance (coach + admin).** /staff → Attendance → **Add attendance**: pick a class (today once it's open, or up to 14 days back), tick members, **Mark attended**. Rows say `added by coach` / `added by admin`. Coaches can remove only hand-added rows (✕); the admin can remove any.
- **Schedule editing (admin).** /staff → Schedule: change day, start, end, class name and coach (then **Save**), switch on/off, **Delete**, or **Add a class**.
- **Today's count** now includes everyone who checked in (walk-ins too), not just early check-ins. The Attendance tab has a new `class_start` column.
- **Private links.** Waiver and register links now look like `/waiver?k=…` and `/register?k=…`. No names, phones or emails are in the address; the page asks the backend who the link is for. Links sent before v21 still work.
- Faster dashboard: Settings and Schedule are read once per request.

## PIN lockout (v22)
- **Members:** 5 wrong PINs lock that phone for 15 minutes. 3 lockouts within 6 hours lock it for **6 hours**, and the admin gets an email.
- **Staff (/staff):** 5 wrong coach/admin PINs lock staff login for 15 minutes, never longer (so a stranger can't keep you out). The admin gets an email, at most one an hour.
- Wrong PINs are counted under a lock, so sending many requests at once gives no extra tries.
- **Unlock:** in the Members sheet, menu **Next Level MMA → Unlock staff login** or **Unlock a member's phone** (keeps their PIN). /staff → Reset PIN also unlocks (the member makes a new PIN).

## Members and memberships (v23, Phase 1)
- **Run `setup` once after pasting v23.** It adds three Members columns (`dob`, `membership_status`, `primary`), fills date of birth from signed waivers, sets everyone's status and family type, creates the **Change log** tab and the nightly backup timer.
- **Membership type** (column E) is automatic: **Family** when 2+ people share a phone (not cancelled/rejected), otherwise **Standard**. **primary** = the family's main adult.
- **Membership status**: Active / Paused / Cancelled (column P, dropdown; /staff → Members for the admin). Paused and Cancelled can't check in.
- **Family rule**: cancel the primary member and the next adult (18+) becomes primary; with no adult left, the admin gets an email.
- **Sign-up** asks for date of birth. Under 18 needs a parent/guardian name; adding someone to an existing family needs an adult on that phone.
- **/profile** (linked from the homepage Members bar, menu and footer, v25): members log in with phone + PIN and see type, status, waiver, classes attended (with recent classes), and can fix their email and emergency contact.
- **Change log** tab: who changed what and when (staff, members, automatic family changes).
- **Backups**: every night at 2 AM, a copy of all tabs goes to **NLMMA Backups** next to the Members sheet (30 kept) plus copies of new waiver PDFs. Run one any time from /staff → Tools → **Back up now** (admin, v24) or the sheet menu **Next Level MMA → Back up now**.
- **Paused members at check-in (v25):** /checkin and /early show "Name: membership paused, can't check in. See a coach to resume." instead of leaving the person out.

## Pricing and payments (v26, Phase 2)
- **Run `setup` once after pasting v26.** It adds the payment settings to the Settings tab, the **Payments** and **Contracts** tabs, a **Contracts** Drive folder, and a daily 6 AM billing timer.
- **Settings** (change any time in /staff → Payments → Prices and settings; new bills use the new values): price $70 for the primary member, 20% off each other family member, due on the 1st, 3 grace days, overdue only flagged (not blocking check-in), Zelle to admin@nextlevel-mma.com (Next Level MMA LLC), 6-month contract at 10% off, billing starts Jan 2027.
- **Bills**: one per family per month, made on the 1st (or press **Create this month's bills**). Paused, cancelled, pending and rejected members aren't billed; months covered by a contract aren't billed monthly.
- **Members** see the amount, Zelle details and a memo on /profile, and tap **I sent it with Zelle** (status *Reported*). The admin gets an email, checks Zelle, and taps **Mark paid** in /staff → Payments (Zelle, Cash, Card or Other) → a receipt is emailed. **Waive** and **Reopen** are there too.
- **Overdue** = still unpaid 3 days after the due date: red on /profile and in /staff (Overdue filter, sorted by days late). Set *Overdue blocks check-in* to Yes to stop check-in until paid.
- **6-month contract**: members sign on /profile (typed signature, PDF in Drive → Contracts, row in the Contracts tab) and pay it like a bill. **Off until the coach approves the text** (Members can sign the contract = Yes). The text is `CONTRACT_SECTIONS` in Code.gs; change `CONTRACT_VERSION` when it changes.

## Plans and 30-day billing (v28, replaces the v26 prices)
- **Run `setup` once after pasting v28.** Current members become **Founding** members with billing from **2027-01-01**; old settings (price_primary, family_discount_pct, due_day, billing_start, contract_discount_pct) are removed; unpaid bills made with the old prices are voided.
- **Member types** (prices in Settings, editable in /staff → Payments): **Founding** for the founding members (Founding Member $70, Founding Junior $50; set by the admin), **Standard** the default at sign-up (Standard Adult $129, Standard Junior $149), **Supporter** (Supporter Adult / Supporter Junior, prices TBD: leave empty and it isn't offered; once both prices are set it appears at sign-up). Under **16** (youth_age) pays the Junior price, from date of birth; at 16 the adult price applies from the next bill. No family discount.
- The admin can change a member's type in /staff → Members (applies from the next bill). Column E shows the plan.
- **Billing**: every **30 days** (cycle_days) per person from the day they're **approved** (column `start_date`); one bill per person per cycle, created at 6 AM. Payments 1-6 are the **6-month contract**, then **month to month**. Paused/cancelled members aren't billed.
- The register page loads the four prices from Settings (action `plans`), so changes in /staff show up at sign-up right away.
- The old "6 months up front at 10% off" contract is switched off; online signing of the 6-month monthly contract comes next.
- **Separate payments + payment hold (v28)**: every person has their own bill. On /profile members tick which person's bill(s) they're paying (the Zelle amount and memo follow). A member whose own bill is overdue (3 grace days) **can't check in until it's paid**; the rest of the family still can, and check-in shows "Name: payment overdue". `overdue_blocks_checkin` (on by default) turns the hold off. **Paused** is separate: a voluntary pause, not billed.
- **Zelle account (v28)**: Settings `zelle_to` / `zelle_name` (default a.alfayadh@alfaxms.com / ALFA XMS LLC) are editable in /staff → Payments → Prices and settings. With `zelle_qr` = `auto` the QR code is drawn on the page from those two values (same format as a bank app's Zelle QR; `js/zelle-qr.js`, MIT qrcode-generator), so it changes when they change. /staff shows a live preview to scan before saving. Empty = no QR; an image link still works.
