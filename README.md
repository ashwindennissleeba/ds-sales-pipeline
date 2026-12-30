# Dennis Sleeba Sales Pipeline
**Connect. Follow Up. Convert. Grow.**

Sales pipeline & CRM for business development in interior fit-out, MEP, civil works and general contracting across Saudi Arabia and the GCC.

**Stack:** React 18 + TypeScript + Tailwind CSS (Vite) · Supabase (PostgreSQL, Auth, Row-Level Security, Storage, Realtime, Edge Functions).
**Defaults:** SAR currency · Asia/Riyadh time zone (UTC+3) · DD/MM/YYYY dates · English & Arabic (RTL) · light & dark mode · installable on phones (PWA).

---

## 1. Set up (about 15 minutes)

### 1.1 Create the Supabase project
1. Sign in at https://supabase.com → **New project** (choose a region close to KSA, e.g. *Middle East (Bahrain)* or *Frankfurt*).
2. Open **SQL Editor** and run the three files in `supabase/migrations/` **in order**:
   1. `20261126000001_schema.sql` – tables, roles, categories
   2. `20261126000002_logic_security.sql` – triggers, activity history, row-level security, storage buckets, realtime, search
   3. `20261126000003_sample_data.sql` – removable sample-data functions

   *(Or with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.)*
3. **Authentication → URL Configuration:** set *Site URL* to where you'll host the app (e.g. `https://pipeline.yourdomain.com`) and add `http://localhost:5173` for local use.

### 1.2 Run the app
```bash
cp .env.example .env          # paste your Project URL and anon key (Project Settings → API)
npm install
npm run dev                   # http://localhost:5173
```
The **first account you create becomes Administrator**. Everyone after that starts as *Business Development Executive*; change roles in **Settings → Users**.

### 1.3 Load (and later remove) sample data
On the empty dashboard click **Load sample data**, or use **Settings → Data & backups**. Every sample row is flagged `is_sample`, so **Remove sample data** deletes only the demo records and never touches yours.

### 1.4 Deploy
```bash
npm run build                 # outputs dist/
```
Host `dist/` on Netlify, Vercel, Cloudflare Pages or any static host. SPA redirects are included (`public/_redirects`, `vercel.json`). Set the two `VITE_SUPABASE_*` variables in the host's environment settings.

---

## 2. Integrations that need keys or extra configuration

| Feature | What to configure | Without it |
|---|---|---|
| **AI assistant** (email/WhatsApp drafts, meeting summaries, business-card scanning, management reports) | Deploy `supabase/functions/ai-assistant` and set `ANTHROPIC_API_KEY` (from console.anthropic.com). Optional `AI_MODEL` (default `claude-sonnet-5-5`). | AI buttons show “AI is not configured”. Everything else works. |
| **Daily reminder emails** | Deploy `supabase/functions/reminders-digest`; set `RESEND_API_KEY`, `DIGEST_FROM` (a verified sender), `APP_URL`; schedule via `supabase/cron.sql`. | In-app reminders, red overdue highlighting, the notification bell and browser notifications still work. |
| **Automated nightly backups** | Deploy `supabase/functions/backup`; schedule via `supabase/cron.sql` (needs pg_cron + pg_net extensions, your project ref and service-role key). | Manual “Run server backup now” (after deploying the function) and “Download my data (JSON)” still work. Supabase Pro plans also include daily database backups. |
| **Email sign-in confirmations / password reset** | Supabase sends these by default (rate-limited). For production add your own SMTP under Auth → SMTP. | Works on the default mailer with low limits. |

```bash
# Deploy the edge functions (Supabase CLI)
supabase functions deploy ai-assistant
supabase functions deploy backup --no-verify-jwt
supabase functions deploy reminders-digest --no-verify-jwt
supabase secrets set ANTHROPIC_API_KEY=sk-ant-... RESEND_API_KEY=re_... DIGEST_FROM="Sales Pipeline <crm@yourdomain.com>" APP_URL=https://pipeline.yourdomain.com
```
Then edit `<PROJECT_REF>` and `<SERVICE_ROLE_KEY>` in `supabase/cron.sql` and run it in the SQL editor. **Never put the service-role key in the frontend `.env`.**

**Sending communications:** the AI never sends anything. Drafts are saved as *pending approval*; after a user approves, **Open in email / Open in WhatsApp** opens the user's own mail app or WhatsApp with the text filled in, and logs it to the client's communication history. (Direct sending through the WhatsApp Business API or an SMTP provider can be added later; it needs a Meta Business account / email provider.)

---

## 3. Feature map

| # | Requirement | Where |
|---|---|---|
| 1 | Executive dashboard: leads, active opps, pipeline value, weighted forecast, target progress, won/lost, conversion, interactive charts | **Dashboard** – clickable KPI cards; period & team-member filters; monthly won vs target, pipeline by stage (click a bar to drill in), category donut |
| 2 | Drag-and-drop pipeline with the 17 stages | **Pipeline** – drag cards between columns (touch-friendly); probability auto-updates; “Lost” asks for a reason; “Project Awarded” auto-creates the award record |
| 3 | Client database, multiple contacts, communication history | **Clients** → client page: contacts (primary star), communication timeline, opportunities, follow-ups, vendor regs, documents |
| 4 | Opportunity management | **Opportunities** + detail page: all fields, attachments, stage progress bar, stage history, change history |
| 5 | Tender & quotation tracker | **Tenders & Quotations**: RFQ/BOQ/drawings uploads, deadlines (red overdue / amber < 72 h), revisions with discount, cost, GP and margin calculated in the database; submitting a revision updates the opportunity's quotation value and stage |
| 6 | Automated follow-up reminders, overdue in red | Reminders are created automatically from *next follow-up date*, tender deadlines and vendor-registration expiry. **Follow-ups** page, bell icon, browser notifications, optional daily email |
| 7 | Industry categories + custom | 10 defaults (EN/AR); add/edit/colour custom ones in **Settings → Industry categories**; unknown categories in imports are created automatically |
| 8 | Forecasting | **Forecast & Targets**: annual + monthly sales and GP targets (team or per person), weighted / commit / best-case by expected award month, gap to target, conversion by category and work type, average sales cycle |
| 9 | Vendor registration tracker | **Vendor Registrations**: status, codes, expiry with renewal reminders, documents with expiry dates |
| 10 | AI assistant with approval | **AI Assistant**: email & WhatsApp (EN/AR), meeting summaries → communication log, business-card scanning (camera on phones), management reports; **Drafts & approvals** queue |
| 11 | Daily/weekly/monthly/annual reports, Excel/CSV/PDF | **Reports**: daily, weekly (Sun–Sat), monthly, annual or custom; branded PDF, multi-sheet Excel, CSV per section |
| 12 | Imports, duplicates, card scan, global search, filters, bulk edit, secure storage | Excel/CSV import with column matching & duplicate review (clients and opportunities); live duplicate warning in the client form (fuzzy name/email/phone match in PostgreSQL); **Ctrl K** global search; advanced filters; bulk edit/delete; private storage bucket with signed URLs |
| 13 | Clickable phone/WhatsApp/email/LinkedIn/web/Maps | One-tap buttons on clients, contacts, opportunities and follow-ups (Saudi 05x numbers converted for WhatsApp) |
| 14 | Calendar | **Calendar**: month view (Sun-first week), meetings, follow-ups, tender deadlines, vendor expiries, project starts, expected awards; double-click a day to add |
| 15 | Login, permissions, history, backups | Supabase Auth; roles editable in **Settings → Roles & permissions** (per-module read/write/delete + “see all team records”), enforced by RLS in the database; **Activity history** logs every insert/update/delete with field-level diffs; backups as above |
| 16 | Award & handover | **Awards & Handover**: contract value, PO, dates, scope, payment terms, advance/retention, PM, handover status, project documents |

### Security model
* All tables have **row-level security**. Permissions live in the `roles` table and are checked by `has_perm()` inside every policy, so a user cannot bypass them through the API.
* Roles without *see all team records* only see clients/opportunities/tenders/follow-ups they own.
* Only admins can change roles or deactivate users (database trigger).
* Documents live in a **private** bucket; downloads use 5-minute signed URLs.

### Mobile
The layout is responsive (sidebar becomes a drawer, tables become cards, Kanban scrolls horizontally with touch drag). On a phone open the site and choose **Add to Home Screen** to install it like an app. If you later need App Store / Play Store builds, wrap `dist/` with Capacitor (`npm i @capacitor/core @capacitor/cli && npx cap init && npx cap add ios android`).

### Arabic
Navigation, page titles, buttons, KPI labels, pipeline stages, priorities, activity types and categories are translated, and the whole layout mirrors to right-to-left. Some form field labels and help text are still English only — add entries to `src/lib/i18n.tsx` to extend. Excel and CSV exports handle Arabic text; the built-in PDF fonts do not, so Arabic names in PDF reports need an Arabic TTF font registered in `src/lib/exporters.ts` (jsPDF `addFont`).

---

## 4. Project structure
```
supabase/
  migrations/          SQL schema, security, sample data (tested on PostgreSQL 16)
  functions/           ai-assistant · backup · reminders-digest (Deno edge functions)
  cron.sql             optional schedules (backup, digest, vendor expiry)
src/
  lib/                 supabase client, auth/permissions, i18n, theme, formatting (SAR / Riyadh / DD-MM-YYYY), metrics, exports
  components/          layout, data table, forms, documents, import, card scanner, activity list…
  pages/               dashboard, pipeline, clients, opportunities, tenders, follow-ups, calendar, forecast, vendors, awards, reports, assistant, settings
```

## 5. Verification status
* Database migrations were run end-to-end on PostgreSQL 16 with a Supabase-compatible auth stub: schema, triggers (stage history, auto-award, auto-reminders, audit log), RLS (admin vs. sales visibility, role-escalation guard), global search, fuzzy duplicate detection, bulk update, and load/clear sample data all behaved as expected.
* Date/currency/forecast logic was unit-checked.
* The frontend was type-checked against stub library types. **It has not yet been compiled with the real npm packages or clicked through in a browser** — run `npm install && npm run typecheck && npm run build`, and walk through the main flows once against your Supabase project before rolling out to the team.
