# ItemScanner migration and rollout

**Implementation status:** The migration code is prepared locally and the Next.js production build passes. Flutter analysis did not return output in this workspace, so the mobile edits still need that check. Nothing has been deployed. Vercel still serves the current production build until the updates are deployed.

## Target setup

```text
Admin laptop ── itemscanner.vercel.app ── /api proxy ── Render backend
                                                     │
Phone app ─────────────── Render API ────────────────┤
                                                     ▼
                                               MongoDB Atlas
```

- Vercel continues to serve the admin website.
- Render runs the Next.js app and its API routes. Vercel forwards `/api/*` to Render, keeping website login cookies on the Vercel domain.
- MongoDB Atlas stores users, company settings, staged uploads, and the published catalog. MongoDB credentials stay on Render.
- Client uploads an `.xlsx` file in the portal, reviews its parsed sample, and presses Publish. Phones read one shared online catalog. Google Drive and phone-side SQLite lookups are removed from the new flow.
- Render Free may sleep while idle. The first request can take about a minute to wake. The app shows a real connecting state and can retry; it does not pretend that a fixed timer measures progress.

## Checkpoints

### Checkpoint 1 — Code ready locally

- [x] Add MongoDB-backed catalog and user service.
- [x] Add workbook preview, validation, and separate publish APIs. New rows are staged first; the active catalog changes only after the stage is complete.
- [x] Add a portal workbook upload and preview page.
- [x] Add role-aware owner and client upload permissions, and owner-only account creation/reset.
- [x] Route portal API requests through the Render URL when `RENDER_API_URL` is set.
- [x] Change phone lookups to fetch a single item from the online shared catalog.
- [x] Complete the Next.js production build check and resolve findings.
- [ ] Complete Flutter analysis; the Dart command is not returning output in the current workspace.

### Checkpoint 2 — Your accounts and secrets

You do these steps in your own accounts. Do not paste credentials into chat or commit them to the repository.

1. Create an Atlas Free cluster in a region close to the Render service. Create a database user limited to the `itemscanner` database.
2. Create a Render Web Service from this repository. Set **Root Directory** to `backend`, **Build Command** to `npm ci && npm run build`, and **Start Command** to `npm start`. Select Free and a region near Atlas.
3. In a private terminal inside the `backend` folder, run `node scripts/hash-admin-password.mjs`. Type your chosen password; the tool hides the keystrokes and prints only the bcrypt hash. Put that hash in Render. Then add these Render environment variables:

   | Variable | What to enter |
   | --- | --- |
   | `MONGODB_URI` | Atlas connection string, with the database user and password inserted |
   | `MONGODB_DB_NAME` | `itemscanner` |
   | `JWT_SECRET` | A random private value at least 32 characters long |
   | `PLATFORM_ADMIN_USERNAME` | Your private owner login name |
   | `PLATFORM_ADMIN_PASSWORD_HASH` | bcrypt hash of your owner password (cost 12) |
   | `COMPANY_NAME` | Optional client/company label |
| `MAX_UPLOAD_BYTES` | Optional; default is 4,194,304 bytes (4 MB), to keep portal proxy uploads within common hosting request limits |

   The owner account is created automatically on first API use. It is not safe to set the hash to a plain password. Generate a bcrypt hash privately; do not put your plain password in source control.
4. Deploy once and confirm Render reports the service as live. Copy the Render URL (for example, `https://your-service.onrender.com`).
5. In Atlas Network Access, allow Render’s outbound IP ranges for the service’s region. Render shows these in the service’s **Connect → Outbound** section. Avoid `0.0.0.0/0` for normal use.
6. In Vercel project settings, add `RENDER_API_URL` with the Render URL (no trailing slash) and redeploy the frontend.
7. Build/install the Flutter app with `BACKEND_BASE_URL` set to the Render URL. Current installed app builds still point to the old URL until replaced.

### Checkpoint 3 — First safe data publish

1. Sign in to the portal using the owner account.
2. Open **Upload workbook**, select the latest `.xlsx`, and review the sample and row count.
3. Publish only after the preview looks right. A duplicate `I_CODE`, invalid workbook, or failed database write leaves the currently published version active.
4. Create the client uploader and employee accounts from **Accounts**. Keep those passwords private and share them directly with the intended people.
5. Sign in as the client to confirm workbook upload/publish works and owner account controls are unavailable.
6. Sign in on two phones and check that both read the same item after a publication. Turn off one phone’s internet and confirm it reports that connection is required.

### Checkpoint 4 — Retire old storage

After the new flow has passed the manual checks, remove old Blob and Google Drive settings and stop using the old app build. Keep a copy of the latest Excel workbook and a private MongoDB export before major catalog changes.

## What I am doing in the repository

- Replacing Blob-based catalog persistence with MongoDB collections and a shared active catalog version.
- Adding version staging with a 24-hour preview expiry and deleting incomplete staged rows on upload failure.
- Keeping MongoDB credentials on the server. The phone gets only an authenticated item response.
- Enforcing roles in the API: `OWNER` manages accounts; `CLIENT` can preview and publish the workbook; `EMPLOYEE` can read item data from the phone app.
- Keeping the portal API calls same-origin through a Vercel rewrite so its HTTP-only session cookie works across hosting services.
- Removing the old local catalog lookup and Drive sync from the phone’s active flow.

## Notes and limits

- MongoDB Atlas Free has a 512 MB storage cap. You expect small workbooks; still check Atlas storage after the first import.
- Render Free’s sleep and temporary filesystem are why workbook bytes are parsed in memory and rows are staged in MongoDB, not written to local disk.
- Atlas and Render free-tier behavior/limits can change. Check their current account pages before launch.
- There is no automatic transfer of the old Blob data. Upload a current workbook copy to seed the new catalog.
- The repository can be prepared here, but only you can create the provider services, enter secrets, set the Vercel variable, and deploy.
