# CreditFlow website

Public website and staff admin panel for CreditFlow Financial Services, built with React + TypeScript (Vite) and a small Node/Express API.

All figures come from the Excel workbook **CreditFlow Financial Services - System (1).xlsx**. The site only reads it: staff keep working in Excel. It runs in one of two ways:

- **On Vercel:** after saving the workbook in Excel, staff upload it with **Upload workbook** in the admin panel. Applications and documents are kept in a private Vercel Blob store.
- **On a server or PC** (`npm start`): the site reads the workbook file directly and picks up each save within a minute (or straight away with **Reload**). Applications and documents are kept in `data/`.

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

`vercel.json` runs `npm run build:vercel`. After the normal build, `scripts/build-vercel.mjs` writes `.vercel/output/`: the website, the API bundled into one Vercel Function (`server/vercel.ts`), and routes sending `/api/*` to it and every other address to the website.

One-time setup in the Vercel project:

1. **Storage → Create → Blob**, choose **Private** access (and the region closest to your customers), and connect it to the project. This adds `BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY` (the site uses Vercel's short-lived OIDC credentials with them; a `BLOB_READ_WRITE_TOKEN` also works but is not needed).
2. **Settings → Environment Variables:** add `CF_XLSX_PASSWORD`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` and `SESSION_SECRET` (see the table below). `CF_XLSX_PATH`, `PORT` and `HOST` are not used on Vercel.
3. **Redeploy** (Deployments → ⋯ → Redeploy) so the new settings take effect.
4. Sign in at `/admin` and **upload the workbook**. Until then the website says loan details are not available.

On Vercel the workbook is checked when it is uploaded: a file with the wrong password or missing sheets is refused and the previous one stays. It is kept as `workbook/current.xlsx` in the Blob store, and read again after each deploy. Documents are uploaded by the browser straight to the Blob store through presigned URLs that allow only that one upload, for 15 minutes (a Vercel Function accepts at most 4.5 MB per request); the server then checks each file's real type before saving the application. Uploads that are never sent with an application are deleted after a day.

## Settings (`.env`, or the Vercel project's Environment Variables)

| Variable | Purpose |
|---|---|
| `CF_XLSX_PATH` | Path to the workbook (relative to this folder or absolute) |
| `CF_XLSX_PASSWORD` | The workbook's open password (it is encrypted) |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Admin panel sign-in. **Change the password before going live.** |
| `SESSION_SECRET` | Long random string that signs admin session cookies |
| `PORT`, `HOST` | Where the API listens (default `127.0.0.1:3010`) |
| `BLOB_STORE_ID` (or `BLOB_READ_WRITE_TOKEN`) | Set by Vercel when a Blob store is connected. When present, the site uses the Blob store instead of the workbook file and `data/` |

`.env` holds secrets and is git-ignored. `.env.example` lists the variables without values.

## What is where

```
server/     API: reads and decrypts the workbook (workbook.ts), admin sign-in (auth.ts),
            website loan requests (requests.ts), documents (uploads.ts), routes (app.ts),
            Vercel Blob storage (blob.ts); started by index.ts (npm start) or vercel.ts (Vercel)
scripts/    build-vercel.mjs: packages the site and API for Vercel
shared/     Types and rules shared by server and browser: pricing.ts mirrors the workbook
            formulas; application.ts holds the document list, next-of-kin relationships
            and the office hours offered for valuation visits
src/landing Public website: shared layout (header, footer), pages/ (one file per page)
src/admin   Admin panel: dashboard, customers, applications, collateral, loans, repayments,
            cash book, reports, arrears, checks, website requests, settings
data/       loan-requests.json and uploads/ (documents), created by the first online application
            (server or PC only; on Vercel they live in the Blob store under requests/)
```

### Data flow

- **Public website:** `/api/public/info` returns only business details, products, rates, collateral rules and dropdown lists. No customer data ever reaches the public bundle.
- **Admin panel:** `/api/admin/*` requires sign-in and returns every register and report: Customers, Applications, Assessment, Collateral, Loans, Schedule, Repayments, Transactions, Arrears, Cash_Flow, Profitability, Portfolio, Checks, Settings and Lists. Values are the ones Excel calculated when the file was last saved.
- **Online applications:** saved to `data/loan-requests.json` (on Vercel, `requests/<reference>.json` in the Blob store), not into the workbook, because its rows are formula-driven ("never insert rows"). Staff review them under **Website requests**, call the applicant, then use **Copy customer row** / **Copy application row** to paste them into the Customers sheet (column B) and the Applications sheet (column E). The customer row includes the first next of kin and the employer.
- **What an application asks for:** personal details and the company the applicant works for, two next of kin (name, relationship, mobile), the loan and the item pledged, four documents (ID; bank slip or mobile money statement; photos of the item; proof of residence) and a day and hour for the valuation visit.
- **Documents:** JPG, PNG, WEBP or PDF, up to 8 MB each and 40 MB in all. Large phone photos are shrunk in the browser before upload. The server checks each file's real type from its contents and stores it under `data/uploads/<reference>/` (on Vercel, `requests/<reference>/` in the Blob store) with a random name. Files are never served publicly: staff open them from the request in the admin panel.
- **Valuation visits:** customers pick from the next 14 days, Monday to Friday 08:00–16:00 and Saturday 09:00–12:00 (hourly). Change `OFFICE_HOURS` in `shared/application.ts` to match your real hours.

Columns are matched by their heading text, so moving a column in Excel will not break the site. Renaming a heading will: update the matching name in `server/workbook.ts`.

## Before going live

- Change `ADMIN_PASSWORD` and keep `.env` private.
- Set your real office hours in `shared/application.ts`.
- `data/` (or, on Vercel, the Blob store) now holds copies of customers' IDs and statements. Keep it private, include it in backups, and delete documents you no longer need. On Vercel these copies are stored on Vercel's cloud servers, outside Zambia. Check your duties under Zambia's Data Protection Act with your lawyer.
- On a server: serve over HTTPS behind a reverse proxy (nginx, Caddy or IIS), with the app on `127.0.0.1`. Vercel provides HTTPS itself.
- Fill **Lending licence number** on the Settings sheet; the website footer shows it automatically.
- The workbook's own Checks sheet flags the product rates (268% to 521% a year, simple) as above the 48% reference rate, and recommends legal review. The website publishes these rates and the annualised cost, so confirm the pricing and disclosure wording with your lawyer first.
