# Next Level MMA — nextlevel-mma.com

Static site. Every push to `main` deploys automatically (Netlify project `nextlevel-mma`, team NextLevelmma, owned by admin@nextlevel-mma.com).

| File | Purpose |
|---|---|
| `index.html` | Landing page |
| `register.html` | Member registration (saved as **Pending** until the admin approves) |
| `checkin.html` | Check-in with phone + 4-digit PIN (approved members only) |
| `admin.html` | Admin links + how to approve members |
| `checkin-poster.html`, `checkin-qr.svg` | Printable QR sign for the front door |
| `cms.js`, `cms-config.js` | Mini-CMS: page text comes from the published **NLMMA Content** sheet; also holds the check-in script URL |
| `apps-script/Code.gs` | Backend (Google Apps Script v5) bound to the **NLMMA Members** sheet. Not served on the site. |
| `netlify.toml` | Netlify settings (no build, publish repo root, hide repo-only files) |

## Updating the backend
1. Edit `apps-script/Code.gs` here, then paste it into NLMMA Members → Extensions → Apps Script → Code.gs.
2. Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy. The `/exec` URL stays the same.

## Approving members
Members tab, column J `status`: Pending → Approved / Rejected. Forgot PIN: clear that phone's `pin_hash` (column K, hidden).
