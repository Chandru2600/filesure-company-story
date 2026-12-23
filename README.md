# FileSure — A Company’s Story

**Live demo:** https://filesure-company-story-azure.vercel.app

An editorial, single-page web application that turns raw corporate filing JSON into a clear, verifiable company story for **chartered accountants, lawyers, and business owners**.

> **Fictional dataset disclaimer:** The bundled `filings.json` sample contains fictional data for **Tarangini Packaging Private Limited**. Its source note states verbatim: *“This company and every figure are made up.”*

---

## Purpose

Corporate filing exports mix units, date formats, revisions, duplicate entries, and out-of-order records. This project reads the untouched `filings.json` file directly, normalises it transparently without hardcoding company-specific figures or filing IDs, and presents the company’s journey in simple English—with every number traceable back to its original JSON record.

## Key Features

- **Company Brief & Latest Year Overview** — highlights incorporation details, the latest reported financial year (`FY 2024-25`), and a concise verification notice distinguishing **2 verification concerns** from **3 affected filing records**.
- **The Story So Far** — a factual, dynamically generated 60–80 word narrative covering milestones, losses, recovery, gaps, revisions, and the flagged year.
- **Linear Financial Visualisations & 5-Column Table** — separate SVG charts for annual revenue and diverging profit/loss anchored at `₹0`, leaving missing years blank (`No data`), marking revised accounts (`R`) and flagged filings (`!`), with coordinated hover/tap/focus highlighting.
- **Year-by-Year Company Timeline** — grouped by financial year with filing dates shown separately, category filters (`All`, `Financials`, `People & Capital`, `Loans`, `Flagged`), and oldest/newest sorting.
- **Directors, Capital & Loans** — records director changes, shareholder counts only for years with an `Annual return`, share allotment details, and separate unlinked loan rows (no calculated outstanding balance).
- **Data Notes, Transformation Log & Source Record Inspector** — three collapsed-by-default audit accordions plus an accessible desktop slide-over drawer / mobile bottom sheet showing original vs. normalised values, confirmed vs. inferred filing links, expandable verbatim JSON, and **Copy JSON**.
- **A4 Print / PDF View** — produces a 4-page portrait dossier replacing interactive instructions and collapsed accordions with a concise data-handling summary.

## Tech Stack

- **React 19** & **TypeScript 5.8**
- **Vite 6** (build & dev server)
- **Tailwind CSS v4** with a 3-layer CSS token system (`Primitive → Semantic → Component`)
- **Self-hosted IBM Plex Serif, Sans & Mono** (`.woff2` `latin` + `latin-ext` subsets only, keeping `₹` U+20B9 and financial glyphs while excluding unused Cyrillic, Greek, Vietnamese, and `.woff` files)
- **Custom linear SVG charts** (no charting library dependency)
- **`lucide-react`** for minimal outline icons
- **Vitest 5.1.2** for unit, traceability, and synthetic edge-case tests

## Local Setup

Requires Node.js 20+ (tested on Node `v22.23.2` / npm `10.9.8`).

```bash
npm ci
npm run dev
```

Available scripts:

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server |
| `npm run typecheck` | Run TypeScript checks (`tsc --noEmit`) |
| `npm test` | Run the Vitest suite once |
| `npm run build` | Typecheck and build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |

## Design Decisions & Reasoning

- **Editorial dossier layout (no boxed card soup):** Warm paper canvas (`#F9F9F7`), navy (`#1B365D`), teal (`#0F766E`), crimson (`#B91C1C`), and amber (`#B45309`/`#FEF3C7`) with hairline dividers and a single `2px` masthead rule. Keeps focus on numbers and prose like a statutory brief.
- **Latest FY over cumulative totals:** Highlights the most recent reported financial year (`FY 2024-25`: revenue `₹11,24,60,000`, profit `₹1,02,30,000`, margin `9.10%`) instead of misleading multi-year sums across mixed units and a flagged year.
- **Simple linear scales only:** Avoids log-scale toggles that can hide dramatic shifts for non-technical readers. Very small bars keep exact proportional heights without exaggeration and remain discoverable through full-column hit targets, readout strips, and the table.
- **Progressive disclosure:** Technical audit logs, transformation entries, and raw JSON live inside collapsed accordions and the Source Record Inspector drawer so first-time readers are not overwhelmed.
- **Accessibility:** Skip-to-content link, semantic landmarks and tables, visible `:focus-visible` rings, non-colour-only cues (`R`, `!`, `No data`, text labels), keyboard-trapped dialog with `Escape` close and focus restoration, `prefers-reduced-motion` support, and responsive reflow tested from `320px` to `1440px` plus 200% zoom.
- **Custom Ledger F brand mark:** Flat geometric SVG mark and matching favicon (`public/favicon.svg`) built from a vertical timeline spine and two stacked filing bars.

## Data Problems Discovered & Handling Decisions

`filings.json` is preserved unchanged (`19` raw records, `18` unique filing IDs, SHA-256 `BA2E47F2F4185975D3F34483F1397BAF8E0A6DB06C57D84D1BADDD862DADFF1C`). Every transformation is computed dynamically by `src/data/normalize.ts` and logged in the UI.

| Category | Filing ID(s) | Finding | Handling Decision |
| --- | --- | --- | --- |
| **Unverified anomaly** | `S1239` | `FY 2023-24` reported in `lakhs` (`₹8,91,000` revenue / `₹77,000` profit, `8.64%` margin): `71.60×` revenue drop (`70.13×` profit drop) vs. `FY 2022-23`, then `126.22×` rise (`132.86×` profit rise) to `FY 2024-25`. | Preserved verbatim and flagged as **possible unit mismatch**. No hypothetical crores figure is added. |
| **Unverified anomaly** | `S1102`, `S1190` | Loan repayment (`30 Jun 2019`) is dated **204 days before** loan registration (`20 Jan 2020`) for the same lender and amount (`₹1,20,00,000`). | Classified as **unverified** (no unique loan ID; filing dates may differ from transaction dates). Displayed separately with no calculated balance. |
| **Confirmed duplicate** | `S1081` (`#6`, `#7`) | Identical filing appears twice (`"29/10/2019"` and `"2019-10-29"`). | ISO entry `#7` kept active; `#6` marked `Duplicate merged` and excluded from totals. Both remain in Source Records. |
| **Processing issue** | `S1081` (`#6`) | Non-ISO date format (`DD/MM/YYYY`). | Normalised to `2019-10-29` for sorting; original string preserved verbatim. |
| **Processing issue** | `S1129`/`S1130`, `S1171`/`S1190` | Source array is out of chronological filing-date order. | Sorted by normalised filing date while keeping raw array order in Source Records. |
| **Dataset gap** | `FY 2020-21` | No `Accounts` filing present; `S1130`/`S1131` director changes (`2 Dec 2020`) exist in this window; `S1129` (`FY 2019-20` Accounts) was filed `12 Jan 2021`. | Rendered as an empty `No data` gap. Director events are retained, and `S1129` stays inside `FY 2019-20` with a cross-period note. |
| **Dataset gap** | 6 FYs | `Annual return` filings absent for `2018-19`, `2019-20`, `2020-21`, `2021-22`, `2023-24`, `2024-25`. | Neutral note only; shareholder counts shown strictly for available years (`2016-17`, `2017-18`, `2022-23`). |
| **Valid revision** | `S1166`, `S1171` | Two `Accounts` filings for `FY 2021-22` (`+₹10,00,000` revenue, `−₹1,70,000` profit vs. initial filing). | Later filing `S1171` shown in charts/table; `S1166` preserved as `Superseded`. Link marked **inferred** (no explicit `revises` field in JSON). |

## Assumptions & Limitations

- **25× anomaly threshold (heuristic):** Adjacent-year revenue drops or rises of `25×` or more raise an unverified review flag because Indian unit switches (`rupees`/`lakhs`/`crores`) span `100×` boundaries. This is a heuristic, **not proof of an incorrect filing**—genuine shocks `≥ 25×` would trigger it, and smaller errors below `25×` would not.
- **No inferred compliance or causes:** Missing filings do not prove non-compliance. No assumptions are made about business performance, loan status, or current director status beyond filings through `30 October 2025`.
- **Source schema limits:** The JSON has no unique loan ID, no explicit revision link field, no director DINs, no authorised vs. paid-up capital split, and no individual shareholder names or ownership percentages.
- **Numeric precision:** Values exceeding JavaScript’s `MAX_SAFE_INTEGER` are stored and formatted verbatim as exact decimal strings in tables and the inspector, and excluded from approximate chart bars.
- **Client-side dataset:** Built as a static single-page bundle importing `filings.json` directly (no backend API or file-upload UI).
- **Manual verification still recommended:** Physical mobile devices and assistive screen readers (NVDA/VoiceOver) were not tested in this environment.

## Testing

Run the full check sequence:

```bash
npm run typecheck
npm test
npm run build
```

The Vitest suite covers **6 test files (39 tests)**:

- `src/__tests__/foundation.test.ts` — app/dataset smoke check
- `src/__tests__/normalize.test.ts` — all real `filings.json` conversions, duplicates, revisions, missing FYs, loan chronology, out-of-order detection, story word count, and synthetic edge cases
- `src/__tests__/chartScale.test.ts` — linear scale ticks, zero baselines, negative profits, proportional bar heights, overflow, and gaps
- `src/__tests__/timeline.test.ts` — FY grouping, cross-period notes, filters, sorting, and missing fields
- `src/__tests__/audit.test.ts` — verbatim preservation of all 19 raw records, full revenue/profit source traceability, confirmed vs. inferred links, Data Notes, Transformation Log, and `"Loss ₹..."` wording
- `src/__tests__/qaEdgeCases.test.ts` — null/malformed roots, invalid calendar dates, extremely long company/director names, huge numbers beyond `MAX_SAFE_INTEGER`, zero revenue, negative profit, conflicting duplicates, multi-year gaps, revisions, and unknown currency units

## Project Structure

```text
├── filings.json                     # Untouched single source of truth (19 raw records)
├── index.html                       # Generic HTML shell (title set dynamically from data)
├── public/favicon.svg               # Ledger F SVG favicon
├── src/
│   ├── main.tsx                     # Entry point importing fonts, styles, and App
│   ├── App.tsx                      # Root wiring, dynamic title, skip link, inspector state
│   ├── assets/                      # Ledger F SVG mark and lockup assets
│   ├── styles/
│   │   ├── fonts.css                # woff2-only IBM Plex latin + latin-ext declarations
│   │   ├── tokens.css               # 3-layer Primitive -> Semantic -> Component tokens
│   │   └── index.css                # Tailwind v4 theme bridge, base rules, A4 print CSS
│   ├── data/
│   │   ├── types.ts                 # TypeScript interfaces for raw & processed data
│   │   ├── normalize.ts             # Pure dynamic parser, validator & anomaly detector
│   │   ├── format.ts                # Indian digit grouping, INR, %, factor & date helpers
│   │   ├── story.ts                 # Dynamic 60–80 word factual narrative builder
│   │   ├── chartScale.ts            # Zero-anchored linear SVG scale helpers
│   │   ├── timeline.ts              # FY-grouped timeline builder, filter & sort logic
│   │   └── audit.ts                 # Data Notes explanations & confirmed/inferred links
│   ├── components/                  # Focused presentational & interactive UI components
│   └── __tests__/                   # Vitest unit, traceability & edge-case test suites
├── package.json
├── package-lock.json
├── tsconfig.json
└── vite.config.ts
```

## AI-Assisted Development

This project was built iteratively with AI coding assistance (Antigravity) under the author’s direction and review. Every stage—data analysis, UI/UX planning, data-processing logic, visual implementation, and quality assurance—was reviewed by the author, including corrections to the initial AI analysis (for example, reclassifying the loan filing order as *unverified* rather than a confirmed error, and correcting the FY 2023-24 revenue drop factor to `71.60×` rather than rounding to `100×`). The complete conversation transcript is preserved for submission transparency.

## Deployment

This project builds to static files in `dist/` and requires no server-side runtime:

```bash
npm ci
npm run build
```

Deploy the generated `dist/` directory to any static host (for example, Vercel, Netlify, or Cloudflare Pages) with:
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Node version:** `20+`

No environment variables, API keys, or secrets are required.
