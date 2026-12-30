# Eethappazham Challenge Management System

**ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയർ**
*(Oorakam Panchayath Jeddah KMCC & Palliative Care)*

A complete, mobile-first, bilingual (Malayalam / English) charity campaign web application built with **HTML5, CSS3, Bootstrap 5.3, Vanilla JavaScript, Supabase (PostgreSQL + Auth + RLS), html2canvas, and SheetJS**.

---

## Key Features

- **Public Website (`index.html`)**
  - Luxury dark emerald green, antique gold, and ivory cream Islamic charity design with `Noto Sans Malayalam`.
  - Bilingual Malayalam / English toggle with instant UI switching.
  - Live aggregated campaign stats (Total Boxes Collected, Total Participants, Target Progress Bar) fetched exclusively via the safe `get_public_stats()` RPC.
  - Validated contribution form (Full Name, Mobile Number, Integer Boxes >= 1) with quick-select box chips, duplicate submission protection, and server-side duplicate phone protection.
  - Automatic campaign open/closed handling.
  - **Strict Privacy**: Public visitors can **never** view contributors' names, phone numbers, payment statuses, or admin information.

- **Participation Card (`success.html`)**
  - Automatically generated after successful submission.
  - Contains campaign title (`ഈത്തപ്പഴം ചലഞ്ച്`), organisation name, contributor name, boxes contributed, unique unpredictable participation ID (`EPZ-YYYY-XXXXXX`), `"I Participated!"`, and `"നിങ്ങളുടെ വിലപ്പെട്ട പങ്കാളിത്തത്തിന് നന്ദി!"`.
  - High-resolution PNG export (`1680×1680` via `html2canvas` at `scale: 3`).
  - One-click **WhatsApp Share** (shares actual PNG image via Web Share API on supported mobile browsers, falling back cleanly to `wa.me`).
  - Never displays payment status or phone number on the card.

- **Secure Admin Portal (`admin/login.html` & `admin/dashboard.html`)**
  - Supabase Auth login verified server-side via `public.is_admin()` RPC and `public.admins` table.
  - KPI Cards: Total Contributors, Total Boxes, Paid Boxes, Unpaid Boxes, Paid Contributors, Unpaid Contributors, and Payment Collection Rate.
  - Responsive Bootstrap table (desktop) & card layout (mobile) with server-side pagination (15/page).
  - Live search (name, mobile number, or participation ID), filter (All / Paid / Unpaid), and sorting.
  - Full CRUD: Add offline contributors, View details (with Call & WhatsApp shortcuts), Edit details, quick toggle Paid/Unpaid, Delete with confirmation dialog.
  - **Excel Export** (`.xlsx` via SheetJS) with separate `Contributors` and `Summary` sheets, preserving leading zeros in phone numbers.
  - **Campaign Settings**: Open/close the campaign, toggle duplicate mobile protection, update target boxes, and edit bilingual campaign/organisation titles.

---

## Project Structure

```text
eethappazham-challenge/
├── index.html                  # Public homepage & contribution form
├── success.html                # Participation card download & WhatsApp share
├── admin/
│   ├── login.html              # Secure admin sign-in
│   └── dashboard.html          # Full admin management dashboard
├── assets/
│   ├── css/
│   │   ├── style.css           # Public & card design system
│   │   └── admin.css           # Admin portal styles
│   ├── js/
│   │   ├── translations.js     # Malayalam / English dictionary
│   │   ├── supabase.js         # Supabase client config & shared helpers
│   │   ├── public.js           # Homepage stats & submission logic
│   │   ├── certificate.js      # html2canvas card generator & sharing
│   │   └── admin.js            # Admin auth, CRUD, settings & Excel export
│   └── images/
│       ├── hero-dates.jpg      # Hero banner imagery
│       ├── card-bg.jpg         # Participation card ornamental frame
│       └── campaign-logo.jpg   # Campaign emblem logo
├── supabase/
│   ├── schema.sql              # Tables, triggers, normalization & RPCs
│   └── policies.sql            # Strict RLS policies & privilege grants
└── README.md
```

---

## 1. Configure Supabase Project

1. Go to [supabase.com](https://supabase.com/) and create a new project.
2. Wait for the database to finish provisioning.
3. Open **Project Settings → API** and copy:
   - **Project URL** (e.g., `https://abcdefghijkl.supabase.co`)
   - **anon / publishable key**

> **IMPORTANT SECURITY RULE:**
> **Never** copy or expose the `service_role` key in any frontend HTML/JS file. Only use the `anon` / `publishable` key in `assets/js/supabase.js`.

---

## 2. Execute the SQL Files

1. In the Supabase Dashboard, open **SQL Editor → New Query**.
2. Paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Open another **New Query**, paste the entire contents of [`supabase/policies.sql`](supabase/policies.sql), and click **Run**.

What this creates:
- `public.admins` — Server-side authorized admin registry.
- `public.campaign_settings` — Singleton row (`id = 1`) for campaign title, target boxes, open/close toggle, and duplicate phone rule.
- `public.contributors` — Private contributor records with normalized phone column, unique unpredictable `participation_id`, and validation trigger.
- `public.get_public_stats()` — Safe RPC returning **only** aggregated totals and public campaign metadata.
- `public.submit_contribution(p_name, p_phone, p_boxes)` — Safe RPC enforcing campaign open status, validation, advisory-locked duplicate phone protection, forcing `payment_status = 'unpaid'`, and returning only the card receipt.
- `public.is_admin()` & `public.get_admin_stats()` — Protected server-side admin verification and stats RPCs.
- Strict Row Level Security (`ENABLE` + `FORCE ROW LEVEL SECURITY`) blocking all direct `anon` reads/writes/deletes on private tables.

---

## 3. Create the First Administrator

1. In Supabase Dashboard, go to **Authentication → Users → Add user → Create new user**.
2. Enter the admin email and a strong password, and enable **Auto Confirm User**.
3. Copy the created user's **UUID**.
4. In **SQL Editor**, run (replacing the values):

```sql
insert into public.admins (user_id, email, full_name, role, is_active)
values (
  'PASTE-USER-UUID-HERE',
  'admin@yourdomain.com',
  'Campaign Admin',
  'super_admin',
  true
);
```

5. Optional: In **Authentication → Providers → Email**, disable public sign-ups if you want only admins created from the dashboard.

---

## 4. Configure Frontend API Keys

Open [`assets/js/supabase.js`](assets/js/supabase.js) and replace the two placeholder strings:

```js
const EPZ_CONFIG = {
  SUPABASE_URL: 'https://YOUR_PROJECT_ID.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY',
};
```

Save the file. No build step is required.

---

## 5. Run the Project Locally

Because `html2canvas` and ES/browser features require HTTP (not `file://`), serve the folder with any static server:

**Using Python (built-in on most systems):**
```bash
cd eethappazham-challenge
python -m http.server 8000
```

**Using Node.js (`npx`):**
```bash
cd eethappazham-challenge
npx serve -l 8000 .
```

Then open:
- Public site: `http://localhost:8000/index.html`
- Admin login: `http://localhost:8000/admin/login.html`

---

## 6. Deploy to Vercel

1. Push the `eethappazham-challenge/` directory to a GitHub/GitLab/Bitbucket repository (or deploy directly via Vercel CLI).
2. On [vercel.com](https://vercel.com/), click **Add New → Project** and import your repo.
3. Configure:
   - **Root Directory**: `eethappazham-challenge` (if your repo wraps this folder)
   - **Framework Preset**: `Other`
   - **Build Command**: *(leave empty)*
   - **Output Directory**: `.`
4. Click **Deploy**.
5. Once live, copy your Vercel domain (e.g., `https://your-site.vercel.app`) and add it under **Supabase → Authentication → URL Configuration → Site URL / Redirect URLs**.

> **Vercel CLI shortcut:**
> ```bash
> cd eethappazham-challenge
> npx vercel --prod
> ```

---

## 7. Security Verification Checklist

You can verify public access restrictions directly from the browser console or `curl` using only the `anon` key:

1. **Direct read on contributors (MUST fail / return empty or 401/403):**
   `GET https://YOUR_PROJECT_ID.supabase.co/rest/v1/contributors?select=*`
2. **Direct read on admins (MUST fail / return 401/403):**
   `GET https://YOUR_PROJECT_ID.supabase.co/rest/v1/admins?select=*`
3. **Direct read on settings (MUST fail / return 401/403):**
   `GET https://YOUR_PROJECT_ID.supabase.co/rest/v1/campaign_settings?select=*`
4. **Admin stats RPC as anon (MUST fail with 401/403):**
   `POST https://YOUR_PROJECT_ID.supabase.co/rest/v1/rpc/get_admin_stats`
5. **Public stats RPC as anon (MUST succeed with totals only):**
   `POST https://YOUR_PROJECT_ID.supabase.co/rest/v1/rpc/get_public_stats`

---

## Notes

- No dummy/sample records are included in the production application or SQL files.
- To update the campaign target or close registrations temporarily, log into `admin/dashboard.html` and open **Campaign Settings**.
