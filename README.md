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
            loan requests and decisions (requests.ts), documents (uploads.ts), routes (app.ts),
            Vercel Blob storage (blob.ts); started by index.ts (npm start) or vercel.ts (Vercel)
scripts/    build-vercel.mjs: packages the site and API for Vercel
shared/     Types and rules shared by server and browser: pricing.ts mirrors the workbook
            formulas; application.ts holds the document list, next-of-kin relationships
            and the office hours offered for valuation visits; agreement.ts works out an
            approved loan's terms and payment plan
src/landing Public website: shared layout (header, footer), pages/ (one file per page);
            contact.ts holds the phone numbers and offices, terms.ts the late-payment and
            collateral policy from the office's loan terms sheet
src/admin   Admin panel: dashboard, customers, applications, collateral, loans, repayments,
            cash book, reports, arrears, checks, loan requests, settings;
            agreementPdf.ts fills in the office's agreement form (agreement-template.pdf)
data/       loan-requests.json and uploads/ (documents), created by the first online application
            (server or PC only; on Vercel they live in the Blob store under requests/)
```

### Data flow

- **Public website:** `/api/public/info` returns only business details, products, rates, collateral rules and dropdown lists. No customer data ever reaches the public bundle.
- **Rates:** the website and new approvals offer, for each term, the last product code in the workbook's Settings table. To change a rate, add a new code for that term below the old one (the workbook's rule: never edit a code already used on a loan, because Excel looks rates up live) and upload the workbook. Older codes stay for the loans that use them; Settings in the admin panel marks them "Replaced".
- **Admin panel:** `/api/admin/*` requires sign-in and returns every register and report: Customers, Applications, Assessment, Collateral, Loans, Schedule, Repayments, Transactions, Arrears, Cash_Flow, Profitability, Portfolio, Checks, Settings and Lists. Values are the ones Excel calculated when the file was last saved.
- **Loan requests:** applications from the website, and clients staff add with **Add client** (on the Loan requests or Customers page: same details, no visit booked, documents optional). They are saved to `data/loan-requests.json` (on Vercel, `requests/<reference>.json` in the Blob store), not into the workbook, because its rows are formula-driven ("never insert rows"). Staff review each one under **Loan requests**, call the applicant, then use **Copy customer row** / **Copy application row** to paste them into the Customers sheet (column B) and the Applications sheet (column E). The customer row includes the first next of kin and the employer.
- **Approve or reject:** each request is decided once, by a signed-in staff member, and the decision cannot be changed. Rejecting needs a reason. Approving fixes the loan as it will be given: amount, term, repayment, the day the money is paid out (today or up to 60 days ahead) and the security as valued. Pricing, instalments and due dates use the workbook's own formulas (Applications and Schedule sheets). As on the Loans sheet, lending more than the security supports (forced-sale value × maximum LTV) needs a written reason.
- **Loan agreement:** an approved request gets agreement number `AGR-<reference>` and the office's own three-page Collateral Loan Agreement form (`src/admin/agreement-template.pdf`), filled in: client details and next of kin, the loan (amount in words, the term ticked, interest, total, due date, payout method, repayment), the collateral (condition, accessories, who holds it, storage place), a payment plan in words, the borrower's name on the signature page and the client's uploaded ID copies on the NRC page. What the system does not know (date of birth, transaction reference, signatures, dates of receipt) is left to be written by hand. Staff open, download or share it (on a phone, e.g. by WhatsApp) from the request. The terms are saved at approval, so the PDF never changes later. The terms and conditions are printed in the form itself: to change them, replace the PDF with a new version of the same design (if boxes move, update the positions at the top of `agreementPdf.ts`).
- **What an application asks for:** personal details and the company the applicant works for, two next of kin (name, relationship, mobile), the loan and the item pledged, four documents (ID; bank slip or mobile money statement; photos of the item; proof of residence) and a day and hour for the valuation visit.
- **Documents:** JPG, PNG, WEBP or PDF, up to 8 MB each and 40 MB in all. Large phone photos are shrunk in the browser before upload. The server checks each file's real type from its contents and stores it under `data/uploads/<reference>/` (on Vercel, `requests/<reference>/` in the Blob store) with a random name. Files are never served publicly: staff open them from the request in the admin panel.
- **Valuation visits:** customers pick from the next 14 days, Monday to Friday 08:00–16:00 and Saturday 09:00–12:00 (hourly). Change `OFFICE_HOURS` in `shared/application.ts` to match your real hours.

Columns are matched by their heading text, so moving a column in Excel will not break the site. Renaming a heading will: update the matching name in `server/workbook.ts`.

## Before going live

- Change `ADMIN_PASSWORD` and keep `.env` private.
- Set your real office hours in `shared/application.ts`.
- Have a lawyer confirm the agreement form's wording, including the 5% late-payment charge (the workbook's Guide notes that the Banking and Financial Services Act No. 9 of 2026, once in force, prohibits penal interest). The Money-lenders Act (Cap. 398) s.9 asks for a signed written memorandum before money is lent and a copy to the borrower within 7 days: print the agreement, sign it with the client and give them a copy.
- `data/` (or, on Vercel, the Blob store) now holds copies of customers' IDs and statements. Keep it private, include it in backups, and delete documents you no longer need. On Vercel these copies are stored on Vercel's cloud servers, outside Zambia. Check your duties under Zambia's Data Protection Act with your lawyer.
- On a server: serve over HTTPS behind a reverse proxy (nginx, Caddy or IIS), with the app on `127.0.0.1`. Vercel provides HTTPS itself.
- Fill **Lending licence number** on the Settings sheet (it now holds a description, not a number); the website footer and the agreement show it once it contains a number.
- The workbook's own Checks sheet flags the product rates (about 380% to 780% a year, simple, at 15–35% per term) as above the 48% reference rate, and recommends legal review. The website publishes these rates and the annualised cost, so confirm the pricing and disclosure wording with your lawyer first.
