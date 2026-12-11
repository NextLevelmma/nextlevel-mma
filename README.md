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
