# Changes Log — Item Scanner Price Sync Bug

## Resolution Confirmed — Wrong Source Workbook for Item 13219

- The admin panel had a different Google Drive workbook selected. The app sync used the selected file ID, so it read the wrong catalog even though `itemmast_testing.xlsx` was present in Drive.
- The user selected `itemmast_testing` in the admin panel, pressed its Sync button, then pressed **SYNC DATABASE** in the app. The item price then worked.
- The workbook does not need to be renamed to `ITEMMAST.xlsx`; the selected Drive file is the source of truth.
- Root cause: incorrect Drive file selection in admin configuration. The Flutter change that surfaces failed refreshes was not the fix for this source-selection issue.
- The client later tested delete-and-reupload and saw very old prices remain. This was the last successful catalog retained by the backend and phone for atomicity/offline lookup after a sync failure; the phone did not necessarily download those rows from the current Drive contents. Before v7, the result card stayed green, so cached prices could be mistaken for refreshed prices.
- A second replacement issue was that auto-discovery searched the entire connected Drive, so unrelated workbooks could make it ambiguous. Replacement discovery now uses the selected workbook's parent folder and adopts a replacement only when exactly one active `.xlsx` file is present there.
- The app now marks a retained result **SAVED ITEM • SYNC FAILED** and shows that its price may be outdated. It keeps the last successful local catalog available for offline use; staff should not treat it as confirmed current pricing until a sync succeeds.
- Normal workflow: client uploads the new workbook to the same Drive folder and trashes the old upload, leaving one active `.xlsx`; staff press **SYNC DATABASE** in the app. They do not need to change the Admin selection or press the Admin sync button for each upload. Admin is needed for initial setup or to resolve a Drive/folder ambiguity.
- The client deployed the updated backend, installed v7, tested the flow, and confirmed it works.
- Validation: Stage 6 passed 32/32; Flutter cloud sync passed 26/26; `flutter analyze` and the Next.js production build passed. The broader `npm test` run previously had an unrelated credential-version test 4 failure (actual version `v3`, expected `v2`); it is not a sync test.

The earlier handoff below is historical and superseded by this confirmed resolution.

## Earlier Coding-Agent Handoff — Item 13219 (Superseded by Confirmed Resolution Above)

### Earlier mistaken comparison
- An early investigation compared the app result **3367.66** for item `13219`, category B, against a different workspace workbook that contained `RATE=5703`, `DISC_B=45`, and `TAX_PER=18` (which calculates to `3701.25`).
- That workbook was not the exact `itemmast_testing` file the user identified as the intended source. The comparison was therefore invalid and led to unnecessary suspicion of parsing and price calculation.
- The confirmed cause was that the Admin panel had another Drive file selected. After selecting `itemmast_testing` and syncing, the app showed **3367.66**, which the user confirmed was the correct result.
- Numeric item-code normalization and refreshing the visible row after successful sync are useful safeguards, but they were not the fix for this particular wrong-price report.

### Attempts made and what they were intended to fix
1. **Force Drive reparse:** Added `force_reparse=true` support in `backend/src/app/api/sync/trigger/route.ts`; the admin page and app manual sync send it. Intended to prevent the unchanged-MD5 optimization from reusing a stale server catalog.
2. **Normalize numeric item codes:** In `backend/src/lib/excel-parser.ts`, normalize numeric whole-number IDs such as `13219.0` to `13219`, preserving text IDs and leading zeros. Intended to make the workbook row match a search for `13219`.
3. **Refresh the visible item after sync:** In `lib/main.dart`, re-query the currently displayed item after successful catalog publication. Intended to avoid showing an in-memory pre-sync item.
4. **Build a new production APK:** Built with `--dart-define=BACKEND_BASE_URL=https://itemscanner.vercel.app` to include the app-side sync and refresh changes.

### Historical status at that time
- At the time this earlier handoff was written, the source-file selection had not yet been checked, so those attempts were not confirmed to fix the report.
- The confirmed resolution and later automated replacement workflow are documented at the top of this file; use that current resolution instead of this historical status.

### Earlier diagnostic checklist (superseded by the confirmed resolution above)
- Verify the exact deployed backend revision and APK installed on the phone.
- Capture item `13219`'s actual raw fields at each boundary: parsed Drive catalog/API response, phone SQLite row, and values passed into `calculatePriceAfterTax`: `I_CODE`, `RATE`, `DISC_B`, `TAX_PER`.
- Confirm the selected category is B and the app is looking up normalized `I_CODE="13219"`.
- Use those values to locate the fault: wrong API fields means backend/file parsing or wrong Drive file; correct API but wrong SQLite means mobile sync/storage; correct SQLite inputs but wrong display means app runtime/UI. Do not rely on a “sync successful” message alone.

### Validation recorded in that earlier handoff (historical)
- Backend production build, `flutter analyze`, the numeric-code parser test, the force-reparse integration check, and a focused Category B price test passed.
- The broader Stage 6 suite reported 3 failures (tests 2, 15, and 16); tests 12 and 19, covering numeric-code normalization and force reparse, passed.

The sections below record the earlier multi-category/schema-sync investigation and are historical context, not proof that item 13219 is fixed.

## Historical Problem Summary
Category B shows correct price only; all other categories show raw `RATE` (discount=0, tax=0). Root cause: `data_version` hash in backend `excel-parser.ts` omitted `DISC_A`–`DISC_N` and `TAX_PER`, so any change to those columns kept the hash identical, devices received `{ up_to_date: true }`, and never re-downloaded the new columns — they remained NULL in SQLite.

## What Was Done So Far

### 1. Parser hash fix (`backend/src/lib/excel-parser.ts:282-297`)
- Extended `data_version` MD5 hash to include all 15 discount/tax columns:
  `i_code | rate | quantity | disc_per | disc_a | disc_b | ... | disc_n | tax_per`
- This ensures any change to discount/tax fields produces a new version, forcing re-download on all devices.

### 2. Documentation updates (`APP_DOCUMENTATION.md`)
- Added versioning invariants table clarifying which fields go into `data_version` vs `google_drive_md5`.
- Added §B5 documenting the "only category B priced correctly" root cause.
- Updated section 7 with impact table.

### 3. Drive re-upload (quick fix attempt)
- User re-uploaded `ITEMMAST.xlsx` to Google Drive to change the file's MD5.
- **Result:** Still same incorrect prices after sync.

### 4. Fresh install + rebuild
- User uninstalled app, rebuilt APK, fresh install, pressed SYNC DATABASE.
- **Result:** Still same incorrect prices.

## Why The Fixes Didn't Resolve It

### Why Drive re-upload failed
The sync trigger `POST /api/sync/trigger` checks the stored `google_drive_md5` against the remote file's MD5. If they match, it returns `{ up_to_date: true, items: [] }` **without re-parsing**. The old catalog already sitting in Vercel Blob was therefore reused — it only contains the original 7 columns (`i_code`, `rate`, `quantity`, `disc_per`, `disc_b` plus a few others) and **lacks** `disc_a`–`disc_n` and `tax_per`.

The API response from `GET /api/sync/data?version=0` confirms this:
```json
{
  "items": [
    {
      "i_code": "00048",
      "rate": "3786.0",
      "disc_per": "0.0",
      "disc_b": "19.0"
      // <-- missing: disc_a, disc_c, disc_d, ..., tax_per
    }
  ]
}
```

### Why fresh install + rebuild failed
Even with a fresh database (all 21 columns created by `onCreate`), the sync downloaded the **same old catalog** from Blob (because Drive MD5 hadn't actually changed, or the trigger's short-circuit skipped re-parse). The items table therefore has:
- `DISC_B` = populated (from old columns)
- `DISC_A`, `DISC_C`–`DISC_N` = NULL
- `TAX_PER` = NULL

This exactly produces the observed symptoms:
- Category B: discounted rate WITHOUT tax = `2810 × (100−56)/100 = 1236.40`
- Other categories: raw RATE = `2810` (discount=0, tax=0)

## Historical Status (After Earlier Schema Fixes)
- **Parser hash fix:** Applied ✅
- **`CatalogItem` type fix:** Applied ✅ (was missing 14 columns)
- **`/api/sync/data` response fix:** Applied ✅ (was only sending 7 fields)
- **Schema-aware sync trigger:** Applied ✅ (bypasses MD5 short-circuit on schema upgrade)
- **`PARSER_SCHEMA_VERSION`:** Added, set to `2` ✅
- **Vercel deployment:** Needs re-deploy ❌
- **Phone databases:** Will auto-fix after deploy + sync ❌

## Root Cause Analysis: Why Fixes #1–4 Didn't Resolve (3 Additional Bugs Found)

### Bug #1: `CatalogItem` type missing new columns (`types.ts`)
The `CatalogItem` TypeScript interface only defined 7 fields. When `publishCompanyItems()`
serialized items to Vercel Blob, the new columns (`disc_a`–`disc_n`, `tax_per`) were silently
dropped because they weren't in the interface.

**Fix:** Extended `CatalogItem` to include all 21 fields.

### Bug #2: `/api/sync/data` response mapper only sent 7 fields
The `GET /api/sync/data` endpoint had a hardcoded `items.map()` that only included 7 properties.
Even if the Blob catalog had all 21 columns, the API response stripped the new ones.

**Fix:** Extended the response mapper to include all 21 fields.

### Bug #3: Drive MD5 short-circuit had no schema-awareness
The sync trigger compared Drive MD5 → if unchanged, returned `{ unchanged: true }` without
re-parsing. After a parser schema change, the Drive file MD5 is the same but the old Blob
catalog is stale.

**Fix:** Added `PARSER_SCHEMA_VERSION` constant mixed into the `data_version` hash. The trigger
detects schema upgrades by checking if stored catalog items have `disc_a`. If missing, it
bypasses the MD5 short-circuit and forces re-parse.

## What Was Done (New Session — Fixes #5–8)

### 5. Extended `CatalogItem` type (`backend/src/lib/types.ts`)
### 6. Extended `/api/sync/data` response (`backend/src/app/api/sync/data/route.ts`)
### 7. Added `PARSER_SCHEMA_VERSION = 2` (`backend/src/lib/excel-parser.ts`)
### 8. Schema-aware sync trigger (`backend/src/app/api/sync/trigger/route.ts`)

## Historical Follow-Up (Earlier Schema Fixes; Superseded by Current Handoff)

### 1. Deploy to Vercel
```bash
cd backend && vercel --prod
```

### 2. Trigger Sync from Device
Press **SYNC DATABASE** → trigger detects schema upgrade → forces re-parse → publishes
fresh 21-column catalog → device downloads it.

### 3. Verify
Item `15951` → `1458.95` for category B, `1499.74` for category D.

**No Drive file rename/replace needed.** The `PARSER_SCHEMA_VERSION` mechanism handles it automatically.
