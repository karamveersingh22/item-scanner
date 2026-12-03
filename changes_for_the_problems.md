# Changes Log — Item Scanner Price Sync Bug

## Resolution Confirmed — Item 13219

- The admin panel had a different Google Drive workbook selected. The app sync uses the file selected in the admin panel, so it was downloading the wrong catalog even though `itemmast_testing.xlsx` was present in Drive.
- The user selected `itemmast_testing` in the admin panel, pressed its Sync button, then pressed **SYNC DATABASE** in the app. The item price then worked.
- The workbook does not need to be renamed to `ITEMMAST.xlsx`; the selected Drive file is the source of truth.
- Root cause: incorrect Drive file selection in admin configuration. The Flutter change that surfaces failed refreshes was not the fix for this source-selection issue.
- Follow-up replacement workflow was deployed by the user. Investigation of the reported stale result found that failed syncs intentionally retain the last successful local catalog for offline use, while the result card stayed green and could look like a fresh price. The original replacement lookup also searched the whole connected Drive instead of the selected workbook folder.
- Local follow-up changes now scope replacement discovery to the selected workbook's Drive folder when available and prominently label cached prices after a failed sync. The folder-scoping change needs backend deployment; the mobile warning is in `build/app/outputs/flutter-apk/item_scanner_v7.apk`.
- Validation: Stage 6 passed 32/32; Flutter cloud sync passed 26/26; `flutter analyze` and the Next.js production build passed. The full backend chain previously reached an unrelated failure in `test-credential-version.ts` test 4.
- The previously implemented replacement workflow is deployed. Follow-up folder-scoping is local and needs backend deployment; install v7 to see the stale-price warning after a failed sync.

The earlier handoff below is historical and superseded by this confirmed resolution.

## Earlier Coding-Agent Handoff — Item 13219 (Superseded)

### Problem and confirmed workbook data
- Client reports the app shows **3367.66** for item `13219`, category B.
- The supplied workbook row has `RATE=5703`, `DISC_B=45`, and `TAX_PER=18`. The app formula should calculate `5703 × 0.55 × 1.18 = 3701.25`.
- Parsing the workspace copy with the backend parser originally produced `I_CODE="13219.0"` because the Excel cell is numeric. It produced `RATE="5703.0"`, `DISC_B="45.0"`, and `TAX_PER="18.0"`. After the local parser change, it produces `I_CODE="13219"` and the same pricing fields.
- The calculation implementation and Category B mapping were reviewed; neither explains `3367.66` when given those three pricing inputs.

### Attempts made and what they were intended to fix
1. **Force Drive reparse:** Added `force_reparse=true` support in `backend/src/app/api/sync/trigger/route.ts`; the admin page and app manual sync send it. Intended to prevent the unchanged-MD5 optimization from reusing a stale server catalog.
2. **Normalize numeric item codes:** In `backend/src/lib/excel-parser.ts`, normalize numeric whole-number IDs such as `13219.0` to `13219`, preserving text IDs and leading zeros. Intended to make the workbook row match a search for `13219`.
3. **Refresh the visible item after sync:** In `lib/main.dart`, re-query the currently displayed item after successful catalog publication. Intended to avoid showing an in-memory pre-sync item.
4. **Build a new production APK:** Built with `--dart-define=BACKEND_BASE_URL=https://itemscanner.vercel.app` to include the app-side sync and refresh changes.

### Result and status
- The user reports that the problem is still not working after deployment/sync attempts. **Do not treat the above changes as a confirmed fix.**
- It is unconfirmed whether the latest backend parser normalization was deployed after it was added, and whether the newly built APK was installed. Earlier, the user confirmed deployment of the force-reparse changes and synced from both the admin portal and app, but still saw `3367.66`.
- The latest APK was generated at `build/app/outputs/flutter-apk/app-release.apk`.

### Next agent: diagnose before changing the formula
- Verify the exact deployed backend revision and APK installed on the phone.
- Capture item `13219`'s actual raw fields at each boundary: parsed Drive catalog/API response, phone SQLite row, and values passed into `calculatePriceAfterTax`: `I_CODE`, `RATE`, `DISC_B`, `TAX_PER`.
- Confirm the selected category is B and the app is looking up normalized `I_CODE="13219"`.
- Use those values to locate the fault: wrong API fields means backend/file parsing or wrong Drive file; correct API but wrong SQLite means mobile sync/storage; correct SQLite inputs but wrong display means app runtime/UI. Do not rely on a “sync successful” message alone.

### Validation already run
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
