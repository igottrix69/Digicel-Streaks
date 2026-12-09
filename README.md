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
  parsed in a **Web Worker** (keeps the UI responsive on large files), de-duplicated against the master
  set, appended, and kept **sorted chronologically**. Re-uploading the same file never double-counts.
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
| Parsing | **SheetJS (xlsx)** for `.xls/.xlsx`, **PapaParse** for `.csv/.txt`, in a **Web Worker** |
| Storage | **IndexedDB** via `idb` (persistent, client-side) |
| State | **Zustand** |
| Tests | **Vitest** (pure analytics unit tests) |
| Hosting | **Vercel** · source on **GitHub** |

## The data & business rules

Raw files carry a header row and either **21 columns** (no `Day`/`Count`) or **23 columns**. Fields are
**derived on ingest** (never trusted to exist):

- **Date / Day** — from `eventDatetime` (e.g. `2026-11-20T23:50:18+1000`), bucketed in **Port Moresby
  time (UTC+10)** and shown as `D Mmm` (e.g. `20 Nov`).
- **Campaign** — `featureName` contains *"Variant 4"* → **K3**, *"Variant 2"* → **K5**, else **Other**.
- **Status** — only `deliveryStatus = Delivered` → **SUCCESS**; everything else → **FAILED**.
- **Streak Day** — parsed from `origin` (`Day N`), else *Unknown*.
- **Bonus Type** — `deliverableName`. **Error Type** — `returnCodeDescription`.

Business rules baked into `src/lib/analytics` (fixed and non-negotiable):

- The qualifying trigger is a **Data Plan or 1TOK Combo Plan purchase**, not an airtime top-up.
- **Only SUCCESS records count as a purchase.** FAILED records appear **only** in Errors & Failures.
- **Eligible base = 1,820,000** — the denominator for engagement / reach.
- **Campaign Day-1 anchors:** K5 (Variant 2) = **18 Nov**, K3 (Variant 4) = **20 Nov**.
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
    parse/                  # Web-Worker file parsing (xlsx / papaparse) + fallback
    db/                     # IndexedDB (idb) persistence
    store/                  # Zustand stores (data + UI)
    merge.ts  export.ts  security.ts  sections.ts
```

## A note on dependencies

The npm `xlsx` package (SheetJS) is a frozen distribution and `npm audit` flags advisories against it.
Parsing happens **client-side on trusted internal exports**, so the practical risk is low; upgrading to
SheetJS's own CDN build would remove the advisories if required by policy.

---

<div align="center"><sub>Internal tool for Digicel PNG Mass Market / CVM. Not for external distribution.</sub></div>
