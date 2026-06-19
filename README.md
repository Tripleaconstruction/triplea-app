# Triple A Construction — Quote & Invoice Tracker

A simple, branded web app for managing customers, quotes, invoices, and job status — built for Triple A Construction.

## What it does

- **Customers** — store name, phone, address, notes. Duplicate guard on save. Can't delete a customer with linked quotes/invoices/jobs.
- **Quotes** — build a quote with line items, set VAT rate, mark as draft/sent/accepted/declined. When marked **Accepted**, a Job is automatically created.
- **Invoices** — create from scratch or from an accepted quote. Supports three payment methods: cash (5% discount auto-applied), bank transfer, and card (no discount). Tracks amount paid, balance due, and due date.
- **Jobs** — lightweight ticket tracking (open / in progress / done) tied to a quote and, once invoiced, to that invoice. Marking the linked invoice "Paid" automatically marks the job "Done".
- **Dashboard** — this month vs last month earnings, outstanding invoice total, open jobs, overdue flags.
- **PDF export** — every quote and invoice can be downloaded as a clean, branded PDF (20mm margins, logo, gold accent, payment details box on invoices).

## Tech stack

Single HTML file (`index.html`) + one JS file (`app.js`), vanilla JavaScript, no build step. Uses:
- [Supabase](https://supabase.com) (via CDN) for auth + database
- [jsPDF](https://github.com/parallax/jsPDF) (via CDN) for PDF generation
- Hosted on GitHub Pages

## Setup (one-time)

### 1. Database
In the Supabase project dashboard → **SQL Editor**, run the full contents of `SUPABASE_SETUP.sql` (provided separately). This creates the `customers`, `quotes`, `invoices`, and `jobs` tables with row-level security.

### 2. Create Harvey's login
Supabase dashboard → **Authentication → Users → Add user**. Set an email and password — this is what's used to sign into the app.

### 3. Auth URL settings
Supabase dashboard → **Authentication → URL Configuration**:
- **Site URL:** `https://tripleaconstruction.github.io/triplea-app/`
- **Redirect URLs:** add both
  - `https://tripleaconstruction.github.io/triplea-app/`
  - `https://tripleaconstruction.github.io/triplea-app/**`

### 4. Enable GitHub Pages
In this repo (**triplea-app**): **Settings → Pages → Source: Deploy from branch → main → / (root)**. Leave the **Custom domain** field empty — the app should live at its own `github.io` URL, separate from Harvey's main website repo. The app will then be live at the URL above.

## Editing business details

All business details (email, phone, bank account for invoices) live near the top of `app.js` in the `BUSINESS` constant. Update there if anything changes (e.g. if Harvey gets a company registration number, or if payment details change).

## Notes

- This is a **single login** app — only Harvey signs in. There's no multi-user support.
- The cash discount rate (5%) is hardcoded in `BUSINESS.cashDiscountRate` — change it there if needed.
- VAT rate defaults to 0% on every quote/invoice (Harvey is not currently VAT registered) but can be overridden per-document if that changes.
