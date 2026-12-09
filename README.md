<div align="center">
  <img src="public/Digicel_PNG_Red_Logo.png" alt="Digicel PNG" height="44" />
  <h1>Digicel Streaks</h1>
  <p><strong>Internal analytics dashboard for Digicel PNG's CVM Loyalty Streak Campaign.</strong></p>
</div>

---

Digicel Streaks ingests raw streak-campaign export files, **merges each new upload into a growing
master dataset**, and presents the analysis across themed, interactive sections. It is built for the
Mass Market / CVM team and is designed to look and feel like a polished production tool.

> **Privacy first — all processing is client-side.** Raw telco data is sensitive, so **nothing is ever
> uploaded to a server.** Files are parsed, derived, merged, analysed and stored **entirely in your
> browser** (IndexedDB). There is no backend and no database. Clearing your browser storage removes the
> data permanently.

## What it does

- **Upload & merge** — drop `.xls / .xlsx / .csv / .txt` files (21- or 23-column exports). Each upload is
  parsed in a **Web Worker** (keeps the UI responsive), de-duplicated against the master set, appended,
  and kept **sorted chronologically**. Re-uploading the same file never double-counts. **Very large
  `.xlsx` files stream** — rows are decompressed and processed a chunk at a time, so a multi-hundred-MB
  export with ~750k rows ingests without the browser running out of memory (see
  [Handling very large files](#handling-very-large-files)).
- **12 sections** — Overview, Daily Progression, Max Consecutive Streak Distribution, Campaign
  Breakdown (K3 vs K5), Engagement & Reach, Streak Behaviour, Day-1 Cohort Funnel, Bonus / Reward
  Delivery, Errors & Failures, Raw Data, and a Security Log.
- **Interactive** — hover tooltips, campaign/scope toggles, and clickable day drill-downs throughout.
- **Export / clear** — export the merged dataset to CSV or XLSX, or clear all stored data.
- **Dark / light mode** — both themes are fully designed (not inverted) and the choice is persisted.
- **Soft PIN gate** — a lock screen in front of the dashboard (see the security caveat below).

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | **Next.js 14 (App Router)** + React 18 + TypeScript |
| Styling | **Tailwind CSS** with CSS-variable design tokens (light/dark) |
| Charts | **Recharts** |
| Parsing | **Streaming XLSX reader** (`fflate`) for `.xlsx`, **SheetJS** for legacy `.xls`, **PapaParse** for `.csv/.txt` — all in a **Web Worker** |
| Storage | **IndexedDB** via `idb` — full records live on disk; only the computed analytics + the current Raw Data page are held in memory |
| State | **Zustand** |
| Tests | **Vitest** (pure analytics unit tests) |
| Hosting | **Vercel** · source on **GitHub** |

## The data & business rules

Raw files carry a header row and either **21 columns** (no `Day`/`Count`) or **23 columns**. Fields are
**derived on ingest** (never trusted to exist):

- **Date / Day** — from `eventDatetime` (e.g. `2026-11-20T23:50:18+1000`), bucketed in **Port Moresby
  time (UTC+10)** and shown as `D Mmm` (e.g. `20 Nov`).
- **Campaign** — `featureName` equal to **`K3`** or **`K5`** maps to that campaign. This is the expected
  value: **rename the raw variant labels to `K3` / `K5` before uploading** (see
  [Preparing your raw data file](#preparing-your-raw-data-file)). The legacy spellings *"Variant 4"* → K3
  and *"Variant 2"* → K5 are still accepted as a fallback. Anything else → **Other**.
- **Status** — only `deliveryStatus = Delivered` → **SUCCESS**; everything else → **FAILED**.
- **Streak Day** — parsed from `origin` (`Day N`), else *Unknown*.
- **Bonus Type** — `deliverableName`. **Error Type** — `returnCodeDescription`.

Business rules baked into `src/lib/analytics` (fixed and non-negotiable):

- The qualifying trigger is a **Data Plan or 1TOK Combo Plan purchase**, not an airtime top-up.
- **Only SUCCESS records count as a purchase.** FAILED records appear **only** in Errors & Failures.
- **Eligible base = 1,820,000** — the denominator for engagement / reach.
- **Campaign Day-1 anchors:** K5 = **18 Nov**, K3 = **20 Nov**.
- A customer is only ever in one campaign (K3 **or** K5).
- **Unique purchasers** = distinct MSISDNs with ≥1 SUCCESS — computed as a **true distinct count, never
  the sum of daily uniques**.
- **Single-day-only** = exactly one purchase day (≠ "max streak = 1").
- **No-gap** = no skipped day between first and last purchase (includes single-day buyers; the
  multi-day-only figure is shown separately). **Gap** = ≥1 skipped day.
- **Daily engagement %** = daily unique purchasers ÷ base. **Total reach %** = total distinct MSISDNs ÷
  base. These are labelled **differently everywhere**. Target daily engagement band: **7–10%**.
- **Combined K3+K5 reach** is **deduped by MSISDN**; the overlap count is always stated.

All of the above lives in small, pure, unit-tested functions so the numbers are provable and consistent
across every section.

## Preparing your raw data file

The dashboard reads the standard streak-campaign delivery export. A little prep makes every upload land
cleanly.

**1. Keep the export's columns and header row.**
Leave the first row as the column headers and keep the original column names. The full 23-column export
is (21-column files simply omit the last two, `Day` and `Count`):

```
moduleID, featureID, deliverableID, deliverableQty, moduleName, featureName,
deliverableName, customerID, msisdn, deliverableExpirationDate, eventDatetime,
operation, origin, providerName, returnCode, returnCodeDescription,
returnCodeDetails, deliveryRequestID, originatingDeliveryRequestID, eventID,
deliveryStatus, Day, Count
```

Only **four** of these are strictly required — the file is rejected if any is missing:
**`featureName`**, **`msisdn`**, **`eventDatetime`**, **`deliveryStatus`**. The rest add detail to the
sections (bonus type, streak day, error reasons, de-duplication) but are optional. Extra columns, a
different column order, and minor header differences in spacing or capitalisation are all tolerated.

**2. Set `featureName` to `K3` or `K5`.** ⭐ *(important)*
The campaign each row belongs to is read from **`featureName`**. Before uploading, change that column's
values so they read exactly **`K3`** or **`K5`** — a find-and-replace on that one column is enough.
Rows whose `featureName` is neither are grouped under **Other** and fall outside the K3/K5 analysis.
(If you upload an older file that still says *"Variant 4"* / *"Variant 2"*, it is still mapped to K3 / K5
automatically — but `K3` / `K5` is the expected, canonical value going forward.)

**3. Don't pre-filter or pre-aggregate.**
Upload the **row-level** export as-is. The dashboard does all the counting itself — including the true
distinct **unique-purchasers** figure — so a file that is already summarised by day will produce wrong
totals. Keep `msisdn` as the plain number (don't reformat it to scientific notation in Excel).

**4. Save as `.xlsx` (or `.csv`).**
`.xlsx`, `.xls`, `.csv` and `.txt` are all accepted. `.xlsx` and `.csv` are preferred. Large files are
fine — see [below](#handling-very-large-files).

### How to upload

1. Open the dashboard and unlock it with the PIN.
2. Go to the **Upload** section (first item in the sidebar).
3. **Drag the file onto the drop zone**, or click it to browse and pick the file.
4. Watch the progress — it moves through *Loading existing data → Parsing & merging rows → Saving to
   local database*. A large file can take a minute or so; leave the tab open.
5. When it finishes you'll see a summary: **rows parsed, new rows added, duplicates skipped**, and the
   new master total. Every other section updates immediately.

**Merging & re-uploads.** Each upload is **merged into** the existing master dataset, not a replacement.
Uploading the same file again is safe — duplicate rows are detected and skipped, so totals never
double-count. To start over, use **Export / clear** to clear all stored data first.

**Where the data lives.** Everything stays in **your browser** (IndexedDB) — it is never sent anywhere.
Clearing your browser storage (or using **Export / clear**) removes it permanently, so export a CSV/XLSX
backup first if you need one.

## Handling very large files

Full campaign exports can be **hundreds of MB** with **three-quarters of a million rows**. A file that
big can't be loaded into memory in one piece (an uncompressed `.xlsx` sheet easily exceeds the browser's
maximum string size), so Digicel Streaks processes `.xlsx` uploads as a **stream**:

- The workbook's ZIP container is read with **`fflate`** and the worksheet is **decompressed a chunk at
  a time** (`src/lib/parse/zip.ts`), never fully materialised.
- Each row is parsed, derived and de-duplicated on the fly (`src/lib/parse/xlsx-stream.ts`), then written
  to **IndexedDB in batches**. A streaming accumulator keeps a running tally, so memory use scales with
  the number of *distinct purchasers*, not the number of rows.
- The **Raw Data** table reads straight from IndexedDB a page at a time (an indexed, chronological
  cursor), so even a 750k-row dataset opens instantly and scrolls smoothly.

The net effect: the whole dataset lives **on disk** in the browser; only the small computed analytics
object and the single Raw Data page you're looking at are ever held in memory.

## Running locally

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

```bash
npm run build      # production build
npm start          # serve the production build
npm test           # run the analytics unit tests (Vitest)
npm run lint       # lint
npm run typecheck  # tsc --noEmit
```

**Access PIN:** `5563` (see caveat below).

The Digicel PNG logo lives at `public/Digicel_PNG_Red_Logo.png`. Replace it to rebrand — a placeholder
is referenced so the build never breaks if it is missing.

## Deploying to Vercel

This is a standard Next.js app — no server env vars are required (everything is client-side).

**Option A — GitHub → Vercel (recommended):**
1. Push this repo to GitHub (already done: `igottrix69/Digicel-Streaks`).
2. In Vercel, **Add New… → Project → Import** the `Digicel-Streaks` repo.
3. Framework preset auto-detects **Next.js**. Leave the defaults and **Deploy**.

**Option B — Vercel CLI:**
```bash
npm i -g vercel
vercel        # link the project
vercel --prod # production deploy
```

## Security — the PIN caveat (please read)

The dashboard is gated by a **4-digit PIN (`5563`)** entered on a lock screen. **This is a *soft gate*
only.**

> ⚠️ **A PIN hard-coded in client-side code is NOT real security.** Anyone can read it in the JavaScript
> bundle or via browser dev tools. It exists to stop casual / over-the-shoulder access to an internal
> tool — nothing more. **Do not treat it as protecting sensitive data.**

For genuine protection, move the check server-side. The PIN check is intentionally isolated in
`src/components/PinWall.tsx` (`verifyPin`) so the swap is a one-line change, e.g.:

- a Next.js **route handler** comparing against `process.env.DASHBOARD_PIN`, or
- **Vercel password protection** / SSO in front of the whole deployment.

Failed PIN attempts are timestamped (UTC+10) and recorded in the **Security Log**; after 5 consecutive
failures a short cooldown applies.

## Project structure

```
src/
  app/                      # Next.js App Router (layout, page, globals.css)
  components/
    layout/                 # Sidebar, TopBar, AppShell
    sections/               # the 12 dashboard sections
    charts/                 # shared Recharts kit (theme-aware colors, tooltip)
    ui/                     # shadcn-style primitives (Button, Card, Table, …)
    PinWall.tsx             # soft PIN gate  ·  ThemeProvider.tsx / ThemeToggle.tsx
  lib/
    analytics/              # pure, tested engine: constants, derive, metrics, format
    parse/                  # Web-Worker file parsing: streaming xlsx (zip.ts + xlsx-stream.ts),
                            #   legacy xls (SheetJS), csv/txt (papaparse) + main-thread fallback
    db/                     # IndexedDB (idb) persistence
    store/                  # Zustand stores (data + UI)
    merge.ts  export.ts  security.ts  sections.ts
```

## A note on dependencies

The npm `xlsx` package (SheetJS) is a frozen distribution and `npm audit` flags advisories against it.
It is now only used to read legacy **`.xls`** files — modern `.xlsx` uploads go through the in-house
streaming reader (`fflate`) instead. Parsing happens **client-side on trusted internal exports**, so the
practical risk is low; upgrading to SheetJS's own CDN build would remove the advisories if required by
policy.

---

<div align="center"><sub>Internal tool for Digicel PNG Mass Market / CVM. Not for external distribution.</sub></div>
