# CreditFlow website

Public website and staff admin panel for CreditFlow Financial Services, built with React + TypeScript (Vite) and a small Node/Express API.

All figures come from the Excel workbook **CreditFlow Financial Services - System (1).xlsx**. The site only reads it: staff keep working in Excel, and the site picks up each save within a minute (or straight away with **Reload** in the admin panel).

## Run it

Requires Node.js 22.18 or newer (TypeScript runs natively).

```bash
npm install
npm run dev          # website  http://localhost:5180
                     # admin    http://localhost:5180/admin
```

Website pages: `/` (home), `/loans`, `/calculator`, `/how-it-works`, `/what-we-accept`, `/apply`, `/faq`, `/contact`.
"Apply with these figures" on the Calculator and Loans pages opens `/apply` with the amount, term and repayment filled in.

Production (one process serves the site and the API):

```bash
npm run build
npm start            # http://127.0.0.1:3010
```

### Vercel

`vercel.json` lets Vercel build and serve the website pages from `dist/`. Vercel does **not** run the API: it has no copy of the workbook and cannot keep uploaded documents. So on Vercel the rates, the online application and the admin panel will not work. Run the full site with `npm start` on a machine that holds the workbook.

## Settings (`.env`)

| Variable | Purpose |
|---|---|
| `CF_XLSX_PATH` | Path to the workbook (relative to this folder or absolute) |
| `CF_XLSX_PASSWORD` | The workbook's open password (it is encrypted) |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Admin panel sign-in. **Change the password before going live.** |
| `SESSION_SECRET` | Long random string that signs admin session cookies |
| `PORT`, `HOST` | Where the API listens (default `127.0.0.1:3010`) |

`.env` holds secrets and is git-ignored. `.env.example` lists the variables without values.

## What is where

```
server/     API: reads and decrypts the workbook (workbook.ts), admin sign-in (auth.ts),
            website loan requests (requests.ts), routes (index.ts)
shared/     Types and rules shared by server and browser: pricing.ts mirrors the workbook
            formulas; application.ts holds the document list, next-of-kin relationships
            and the office hours offered for valuation visits
src/landing Public website: shared layout (header, footer), pages/ (one file per page)
src/admin   Admin panel: dashboard, customers, applications, collateral, loans, repayments,
            cash book, reports, arrears, checks, website requests, settings
data/       loan-requests.json and uploads/ (documents), created by the first online application
```

### Data flow

- **Public website:** `/api/public/info` returns only business details, products, rates, collateral rules and dropdown lists. No customer data ever reaches the public bundle.
- **Admin panel:** `/api/admin/*` requires sign-in and returns every register and report: Customers, Applications, Assessment, Collateral, Loans, Schedule, Repayments, Transactions, Arrears, Cash_Flow, Profitability, Portfolio, Checks, Settings and Lists. Values are the ones Excel calculated when the file was last saved.
- **Online applications:** saved to `data/loan-requests.json`, not into the workbook, because its rows are formula-driven ("never insert rows"). Staff review them under **Website requests**, call the applicant, then use **Copy customer row** / **Copy application row** to paste them into the Customers sheet (column B) and the Applications sheet (column E). The customer row includes the first next of kin and the employer.
- **What an application asks for:** personal details and the company the applicant works for, two next of kin (name, relationship, mobile), the loan and the item pledged, four documents (ID; bank slip or mobile money statement; photos of the item; proof of residence) and a day and hour for the valuation visit.
- **Documents:** JPG, PNG, WEBP or PDF, up to 8 MB each and 40 MB in all. Large phone photos are shrunk in the browser before upload. The server checks each file's real type from its contents and stores it under `data/uploads/<reference>/` with a random name. Files are never served publicly: staff open them from the request in the admin panel.
- **Valuation visits:** customers pick from the next 14 days, Monday to Friday 08:00–16:00 and Saturday 09:00–12:00 (hourly). Change `OFFICE_HOURS` in `shared/application.ts` to match your real hours.

Columns are matched by their heading text, so moving a column in Excel will not break the site. Renaming a heading will: update the matching name in `server/workbook.ts`.

## Before going live

- Change `ADMIN_PASSWORD` and keep `.env` private.
- Set your real office hours in `shared/application.ts`.
- `data/` now holds copies of customers' IDs and statements. Keep it private, include it in backups, and delete documents you no longer need. Check your duties under Zambia's Data Protection Act with your lawyer.
- Serve over HTTPS behind a reverse proxy (nginx, Caddy or IIS), with the app on `127.0.0.1`.
- Fill **Lending licence number** on the Settings sheet; the website footer shows it automatically.
- The workbook's own Checks sheet flags the product rates (268% to 521% a year, simple) as above the 48% reference rate, and recommends legal review. The website publishes these rates and the annualised cost, so confirm the pricing and disclosure wording with your lawyer first.
