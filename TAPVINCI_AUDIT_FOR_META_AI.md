# TapVinci Technical Audit (Source-of-Truth Report for Meta AI)

> **Scope & Method:** Read-only audit of `d:\Websites\tapvinci.kit`. Every claim below is backed by direct file paths and line references in this repository. `.env.local` and secrets were **not** read. Anything not present in the repo is listed in **Section 12 (UNKNOWN)**.

---

## 1. PROJECT MAP

### File Tree (excluding `node_modules/`, `.next/`, `.git/`)

```text
tapvinci.kit/
├── .env.local                       # (Not read)
├── .vercel/
│   ├── project.json
│   └── README.txt
├── app/
│   ├── [username]/page.tsx          # Public profile route
│   ├── actions.ts                   # resetMyViewsAction
│   ├── admin/
│   │   ├── [section]/page.tsx       # Admin sub-sections (nfc, profiles, demos, feedbacks, etc.)
│   │   ├── actions.ts               # Admin server actions (orders, cards, unclaim, demo, QR settings)
│   │   ├── layout.tsx               # Verifies admin cookie and wraps AdminShell
│   │   ├── login/page.tsx           # Admin password login page
│   │   ├── overview/page.tsx        # Admin overview & "Needs your attention"
│   │   └── page.tsx                 # Admin Orders & Sales + legacy #profiles view
│   ├── api/
│   │   ├── admin/
│   │   │   ├── login/route.ts       # POST login / DELETE logout (sets tapvinci_admin_session)
│   │   │   └── status/route.ts      # GET { pwSet: boolean }
│   │   ├── checkout/route.ts        # Legacy/orphaned FormData checkout API (products/orders tables)
│   │   ├── payment-config/route.ts  # GET live GCash/Maya QR & number from `tapvinci` profile
│   │   ├── send-approval-email/route.ts # POST sends live email via Resend
│   │   ├── send-notification/route.ts   # POST sends admin email via Resend
│   │   └── track-view/route.ts      # POST calls Supabase RPC `increment_view`
│   ├── apple-icon.png
│   ├── auth/
│   │   ├── callback/route.ts        # OAuth PKCE code exchange + /c/[cardId] immediate claim
│   │   └── popup-done/page.tsx      # Desktop popup OAuth completion bridge
│   ├── c/[cardId]/
│   │   ├── ClaimScreen.tsx          # Google OAuth & Email OTP claim UI
│   │   ├── actions.ts               # claimCardAction, checkLinkedNfcCardAction, signOutAction
│   │   └── page.tsx                 # Physical NFC tap/claim entry page
│   ├── card/page.tsx                # Redirects to /create?package=card_digital&price=799&new=true
│   ├── create/
│   │   ├── CreateProfileClient.tsx  # Guest builder (localStorage draft + PaymentModal + Google auth)
│   │   └── page.tsx                 # Guest /create guard (redirects physical card holders)
│   ├── dashboard/
│   │   ├── DashboardClient.tsx      # Auth-guarded profile editor + live preview
│   │   ├── actions.ts               # saveDashboardProfileAction, submitDashboardPaymentAction, submitCompleteProfileOrderAction
│   │   ├── layout.tsx               # Mounts SessionTimeout (20 min auto sign-out)
│   │   └── page.tsx                 # Server auth + profile bootstrap/lookup
│   ├── favicon.ico
│   ├── favicon.svg
│   ├── globals.css                  # Global styles, Taply card CSS, marketing CSS, admin CSS
│   ├── globals.d.ts
│   ├── icon.png
│   ├── layout.tsx                   # Root metadata, viewport, JSON-LD schema
│   ├── login/page.tsx               # Card owner Google OAuth login page
│   ├── manifest.ts                  # PWA web app manifest
│   ├── page.tsx                     # Marketing homepage
│   ├── reviews/page.tsx             # Public customer reviews + submission form
│   ├── robots.ts                    # Crawler rules
│   └── sitemap.ts                   # Dynamic sitemap
├── components/
│   ├── admin/
│   │   ├── AdminContext.tsx         # Admin auth + Show Demos toggle context
│   │   ├── AdminSearchFilterBar.tsx # Search + Plan/Payment/Fulfillment filters + FoundersBadge
│   │   ├── AdminShell.tsx           # Admin sidebar/drawer + GlobalDemoToggleBar
│   │   └── BusinessProfilesSection.tsx # 7-step onboarding checklist + reminder modal
│   ├── dashboard/
│   │   ├── FormControls.tsx         # Shared inputCls, labelCls, Field, VisibilityToggle
│   │   ├── UnifiedEditForm.tsx      # Shared edit form (Create, Dashboard, EditDrawer)
│   │   └── useOwnerProfileEditor.ts # Client-side profile load/save hook for EditDrawer
│   ├── home/
│   │   ├── FaqAccordion.tsx         # Homepage FAQ accordion
│   │   ├── FlipCard.tsx             # Interactive 3D black/white NFC card preview
│   │   ├── FlowSections.tsx         # "What we offer" -> "How it works"
│   │   ├── GlowCard.tsx             # Cursor-tracking glass card
│   │   ├── ShareCard.tsx            # Homepage share/copy link widget
│   │   └── icons.tsx                # Thin-line gold SVG icons
│   ├── AudioPlayer.tsx              # Unused audio player component
│   ├── Dial.tsx                     # Rotating gold watch-dial SVG backdrop
│   ├── EditDrawer.tsx               # Slide-over/bottom-sheet owner editor on /[username]
│   ├── HamburgerMenu.tsx            # Global fixed menu + auth-aware CTA + lowkey `-ADMIN` link
│   ├── IntroOverlay.tsx             # 3.5s curtain + logo sweep overlay
│   ├── IntroWrapper.tsx             # Wraps `/` and `/[username]` (returns null until mounted!)
│   ├── LoginModal.tsx               # Owner sign-in modal (mobile redirect / desktop popup)
│   ├── PaymentModal.tsx             # 399 / 799 checkout modal + conditional delivery + GCash/Maya QR
│   ├── Pricing.tsx                  # Homepage pricing cards & feature comparison table
│   ├── SessionTimeout.tsx           # 20-minute inactivity/session timeout on /dashboard
│   ├── SiteFooter.tsx               # Marketing footer
│   ├── SpotifyPlayer.tsx            # Client-side Spotify oEmbed + lazy iframe player
│   ├── TapTracker.tsx               # Calls RPC `record_profile_tap` on /[username] load
│   ├── TaplyTemplate.tsx            # Public digital business card template
│   ├── ToastView.tsx                # Portal toast notification
│   └── ViewTracker.tsx              # POSTs `/api/track-view` on /[username] load
├── lib/
│   ├── admin-auth.ts                # resolveAdminProfile() (checks is_admin & id/owner_id)
│   ├── admin-helpers.ts             # Pricing meta, Founders Club, Print Queue, checklist helpers
│   ├── admin-session.ts             # Edge/Node Web Crypto HMAC verification for admin cookie
│   ├── claim-card.ts                # findLinkedPhysicalCard(), claimCardForVerifiedUser()
│   ├── ensure-profile.ts            # ensureUserProfileExists() using cookie client
│   ├── guest-draft.ts               # localStorage draft + client-side receipt compression
│   ├── payment-qr-config.ts         # Default GCash/Maya QR config
│   ├── profile-config.ts            # Socials config, visibility defaults, themes, Spotify regex
│   ├── profile-display.ts           # Tap/streak/education display helpers
│   ├── profile-ownership.ts         # isProfileOwner() (id, owner_id, email fallback)
│   ├── supabase-admin.ts            # Service-role client factory (bypasses RLS)
│   ├── supabase-browser.ts          # Singleton browser SSR client
│   ├── supabase-server.ts           # Per-request cookie SSR client
│   ├── supabase.ts                  # Direct anon client (used in reviews & some admin reads)
│   └── types.ts                     # Profile & legacy THEMES types
├── public/
│   ├── apple-icon-180.png, demoprofile.jpg, hero.png, icon-512.png
│   ├── logo.png, tapvinci-logo.png
│   ├── web-app-manifest-192x192.png, web-app-manifest-512x512.png
│   └── gallery/                     # cow.jpg, gcash-qr.jpg, leaf.jpg, lighthouse.jpg, maya-qr.jpg, sunrise.jpg, sunset.jpg, trees.jpg
├── supabase-*.sql                   # 11 incremental migration/patch SQL files
├── middleware.ts                    # Supabase session refresh + /admin & /dashboard route guards
├── next.config.js                   # ignoreBuildErrors, ignoreDuringBuilds, /student-card redirect
├── vercel.json                      # Security headers
├── tailwind.config.js
├── tsconfig.json
├── postcss.config.js
├── README.md                        # Legacy starter kit readme
├── TAPVINCI.md                      # Current TapVinci architecture & invariants guide
└── [stray root files]               # `backup_title-8px_single-line_20261030_1254.zip`, `et --hard HEAD~1`, `zip for starterkit.zip`
```

### Folder Responsibilities
- `app/`: Next.js App Router pages, layouts, server actions, metadata routes (`manifest.ts`, `robots.ts`, `sitemap.ts`), and Route Handlers (`app/api/*`, `app/auth/callback`).
- `components/`: Client UI broken into marketing (`components/home/*`), public card (`TaplyTemplate.tsx`, `EditDrawer.tsx`, `SpotifyPlayer.tsx`), editor (`components/dashboard/*`), checkout (`PaymentModal.tsx`), and admin console (`components/admin/*`).
- `lib/`: Supabase clients (browser, server, admin service-role, plain anon), auth/session helpers, NFC card claim logic, guest draft persistence, and admin business-logic helpers.
- `public/`: Brand logos, PWA icons, default hero image, and sample/static gallery images.
- `supabase-*.sql`: Incremental SQL patch scripts (schema evolution, no single unified base schema).

---

## 2. STACK (`package.json`)

- **Framework:** `next`: `14.2.5` (App Router, Server Actions, Route Handlers, Edge Middleware)
- **UI Library:** `react`: `18.3.1`, `react-dom`: `18.3.1`
- **Database / Auth / Storage:** `@supabase/supabase-js`: `^2.45.0`, `@supabase/ssr`: `^0.12.7`
- **Styling:** `tailwindcss`: `^3.4.1`, `postcss`: `^8`, `autoprefixer`: `^10.4.19` (+ Font Awesome 6.5.0 via CSS CDN `@import` in `app/globals.css:2`)
- **Animations:** `framer-motion`: `^14.9.1` (used in `IntroWrapper.tsx`, `IntroOverlay.tsx`, `EditDrawer.tsx`)
- **Icons & QR:** `lucide-react`: `^1.71.0` (only `RotateCcw` in `app/admin/page.tsx:5`), `qrcode.react`: `^4.2.0` (`QRCodeSVG` in `app/admin/[section]/page.tsx:6`)
- **Email:** `resend`: `^6.37.0` (declared in `package.json:20`, though API routes call Resend REST API via `fetch` directly)
- **Language / Tooling:** `typescript`: `^5`, `@types/node`: `^20`, `@types/react`: `^18`, `@types/react-dom`: `^18`
- **Missing files noted by prompt:** `.env.example` does **not** exist in the workspace (`README.md:14` still references it).

---

## 3. ROUTES

| Route | File | Access | What It Does |
| :--- | :--- | :--- | :--- |
| `/` | `app/page.tsx` | **Public** | Marketing homepage: Hero, About, Offer/How It Works, Socials + Share + FlipCard, FAQ, Pricing (399/799), Reviews teaser, Footer. Wrapped in `IntroWrapper`. |
| `/create` | `app/create/page.tsx` | **Public** (redirects logged-in users unless `?complete=1`) | Guest profile builder (`localStorage` draft) + Live Preview + `PaymentModal`. Logged-in physical card holders redirect to `/dashboard`. `?complete=1` auto-submits guest order after Google OAuth. |
| `/card` | `app/card/page.tsx` | **Public** | Permanent-style server redirect (`redirect`) to `/create?package=card_digital&price=799&new=true`. |
| `/student-card` | `next.config.js:12` | **Public** | 308 permanent redirect to `/card`. |
| `/reviews` | `app/reviews/page.tsx` | **Public** | Displays `approved = true` reviews from `reviews` table and lets anyone submit a new review directly via anon Supabase client. |
| `/login` | `app/login/page.tsx` | **Public** | Card-owner Google OAuth login page; checks `cards.claimed_by` / `profiles.id` if already signed in and routes to `/dashboard` or `returnTo`. |
| `/auth/callback` | `app/auth/callback/route.ts` | **Public** | Exchanges OAuth/OTP `code` for Supabase session cookies; if `next` is `/c/[cardId]?claim=1`, immediately calls `claimCardForVerifiedUser()`; otherwise calls `ensureUserProfileExists()` (except on `/create`). |
| `/auth/popup-done` | `app/auth/popup-done/page.tsx` | **Public** | Desktop OAuth popup completion page; notifies opener via `BroadcastChannel('tapvinci-auth')` and `window.opener.postMessage` then closes. |
| `/c/[cardId]` | `app/c/[cardId]/page.tsx` | **Public** (tap) / **Auth required** (to claim) | NFC tap/claim flow. Calls `get_card_status` RPC: if unclaimed & activated & logged out → shows Google/Email OTP sign-in (`ClaimScreen`); if logged in → shows `ClaimPanel` button; if already claimed → redirects to `/[username]`. |
| `/[username]` | `app/[username]/page.tsx` | **Public** (owner controls gated) | Dynamic digital business card (`TaplyTemplate`). Returns 404 for missing/deactivated/unpaid/failed (demos always public). Shows "Pending Verification" screen if `payment_status = 'pending'`. Fires `ViewTracker` & `TapTracker`. |
| `/dashboard` | `app/dashboard/page.tsx` | **Protected** (Middleware + Server Supabase Auth) | Profile editor + Live Preview (`DashboardClient` + `UnifiedEditForm`). Auto-creates profile if missing; physical card holders bypass payment; non-card unpaid accounts trigger `PaymentModal` on save. |
| `/admin/login` | `app/admin/login/page.tsx` | **Public** (redirects to `/admin/overview` if admin cookie valid) | Password gate posting to `/api/admin/login`. |
| `/admin` | `app/admin/page.tsx` | **Protected** (Middleware `tapvinci_admin_session` cookie) | Orders & Sales Management table (plus `#profiles` legacy view, receipt viewer, CSV export, invoice print, shipping modal, demo/VIP generator, edit/delete modals). |
| `/admin/overview` | `app/admin/overview/page.tsx` | **Protected** (Middleware `tapvinci_admin_session` cookie) | KPI cards, "Needs your attention" (pending GCash/Maya verifications with Mark as Paid / Ask to Resend + order alerts + incomplete checklists), 6-mo revenue chart, pipeline, recent orders. |
| `/admin/[section]` | `app/admin/[section]/page.tsx` | **Protected** (Middleware `tapvinci_admin_session` cookie) | Valid sections: `nfc` / `cards` (Print Queue + Print Sheet + NFC URLs + Claimed Unclaim/Reuse + Pre-Sale Inventory), `profiles` (7-step Business Profiles checklist), `review-stands`, `demos`, `feedbacks`, `analytics`, `cms`, `packages` / `pricing` (incl. TapVinci Payment QR & number upload), `account`. |
| `/api/admin/login` | `app/api/admin/login/route.ts` | **Public** (`POST` checks `ADMIN_PASSWORD`; `DELETE` clears cookie) | Sets/clears `tapvinci_admin_session` `httpOnly` cookie. |
| `/api/admin/status` | `app/api/admin/status/route.ts` | **Public** | Returns `{ pwSet: boolean }` (whether `ADMIN_PASSWORD` is configured). |
| `/api/payment-config` | `app/api/payment-config/route.ts` | **Public** | Reads `gcash_*` and `maya_*` columns from `profiles` where `username = 'tapvinci'`, merged over `PAYMENT_QR_CONFIG` defaults. |
| `/api/track-view` | `app/api/track-view/route.ts` | **Public** | `POST { username }` calls Supabase RPC `increment_view` via anon client. |
| `/api/send-notification` | `app/api/send-notification/route.ts` | **Public (Unauthenticated!)** | `POST { username, type }` sends Resend email to `ADMIN_EMAIL` (15s in-memory throttle per `type:username`). |
| `/api/send-approval-email` | `app/api/send-approval-email/route.ts` | **Public (Unauthenticated! Security hole)** | `POST { username }` fetches profile email and sends "Your TapVinci Profile is Now Live!" via Resend. |
| `/api/checkout` | `app/api/checkout/route.ts` | **Public (Orphaned/Broken)** | `POST` multipart FormData checkout querying `products` and `orders` tables + `payment-proofs` bucket. Not called anywhere in the app. |
| `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest` | `app/sitemap.ts`, `robots.ts`, `manifest.ts` | **Public** | Next.js metadata routes. |

---

## 4. AUTH

### `/dashboard` Authentication (Card Owners)
- **Middleware (`middleware.ts:10-33, 62-72`):** Refreshes the Supabase Auth SSR session via `createServerClient` (`getAll`/`setAll`) and `supabase.auth.getUser()`. If `pathname` is `/dashboard` or `/dashboard/*` and `error || !data.user`, redirects to `/login?returnTo=<encoded path+query>`.
- **Server Page Guard (`app/dashboard/page.tsx:26-37`):** Re-checks `supabase.auth.getUser()` server-side and redirects to `/login?returnTo=...` if unauthenticated.
- **Profile Resolution & Bootstrap (`app/dashboard/page.tsx:61-131`):**
  - Looks up `profiles` by `?edit=` (allowed if `targetRow.id === user.id || targetRow.owner_id === user.id`, or if caller's profile has `is_admin === true` or `role === 'admin'`).
  - Otherwise loads owned row (`.or("id.eq.${user.id},owner_id.eq.${user.id}")`) or linked card's `profile_id`.
  - If no profile exists, calls `ensureUserProfileExists(supabase, user)` (`lib/ensure-profile.ts:44-138`) using the cookie-authenticated client (honors RLS).
- **Session Timeout (`app/dashboard/layout.tsx`, `components/SessionTimeout.tsx:9-37`):** Client-side timer calls `supabase.auth.signOut()` after **20 minutes** (`20 * 60 * 1000` ms) and redirects to `/login?message=session_expired`.
- **Owner Editing on `/[username]` (`components/TaplyTemplate.tsx:97-211`, `lib/profile-ownership.ts:24-43`):** `isProfileOwner(userId, profile, userEmail)` grants edit access if `userId === profile.id`, `userId === profile.owner_id`, or `userEmail === profile.email` (fallback). On desktop, `LoginModal.tsx` opens Google OAuth in a popup redirecting to `/auth/popup-done`; on mobile (`< 768px` or mobile UA), does full-page redirect with `?edit_profile=1`.

### `/admin` Authentication (Admin Console)
- **Completely separate from Supabase Auth / Google login** (`middleware.ts:37-60`, `app/admin/actions.ts:167-185`).
- **Middleware (`middleware.ts:39-60`):** On `/admin` or `/admin/*`, calls `await verifyAdminSessionToken(request.cookies.get('tapvinci_admin_session')?.value)`.
  - Unauthenticated requests to `/admin*` redirect to `/admin/login`.
  - Authenticated requests to `/admin/login` redirect to `/admin/overview`.
- **Layout & Shell (`app/admin/layout.tsx:8-13`, `components/admin/AdminContext.tsx`, `AdminShell.tsx:84-92`):** Server layout verifies cookie and passes `initialAuthed` to `AdminProvider` (which mirrors `'1'` in `sessionStorage.tapvinci_admin_ok`).
- **Server Actions (`app/admin/actions.ts:147-185`):** Every admin mutation/query action (`requireAdmin()`) re-verifies `tapvinci_admin_session` with Node `crypto.createHmac` + `timingSafeEqual` before instantiating the service-role client (`supabaseAdmin()`).

### `lib/admin-session.ts` Cookie Verification (`lines 26-61`)
- Reads `secret = process.env.ADMIN_PASSWORD` and splits `rawToken` into `[issuedAt, nonce, signatureHex]` (`parts.length === 3`).
- Validates token age: `age = Date.now() - Number(issuedAt)` must be finite, `>= 0`, and `<= 28,800,000` ms (`8 hours`).
- Imports `ADMIN_PASSWORD` as a Web Crypto HMAC-SHA256 key, signs `${issuedAt}.${nonce}`, converts digest to lowercase hex, and compares against `signatureHex.toLowerCase()` using `constantTimeHexEqual` (constant-time XOR loop).

### Cookie Flags in `/api/admin/login` (`app/api/admin/login/route.ts:44-54`)
```ts
res.cookies.set({
  name: 'tapvinci_admin_session',
  value: sessionToken(expected), // `${Date.now()}.${randomBytes(16).toString('hex')}.${hmacHex}`
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: 60 * 60 * 8, // 28800 seconds (8 hours)
})
```
*(Password check uses SHA-256 hashing of both input and `ADMIN_PASSWORD` + `timingSafeEqual` at lines 10-15.)*

---

## 5. SUPABASE

### Is there a single setup file or many fragments?
- **There is NO single setup SQL file in the repo.** There are **11 incremental patch/migration SQL files** (`supabase-*.sql`), all consisting of `ALTER TABLE`, `UPDATE`, triggers, functions, and RLS patches.
- `README.md:9` refers to `supabase.sql`, and `app/admin/page.tsx:939, 1047, 1189` refer to `supabase-admin.sql` and `supabase-orders.sql`, **none of which exist in the repository**.
- **Real source of truth for schema:** No single SQL file contains the complete schema. The effective live schema must be reconstructed from `TAPVINCI.md` (Section 6), `lib/admin-helpers.ts`, `lib/types.ts`, and the 11 `supabase-*.sql` files combined.

### Tables & Columns Observed Across Repo
1. **`public.profiles`** (columns from `TAPVINCI.md:50`, `supabase-*.sql`, `app/dashboard/actions.ts`, `lib/admin-helpers.ts`):
   - **Identity/Ownership:** `id` (FK to `auth.users` per `app/admin/actions.ts:561`), `owner_id`, `username` (unique index in `supabase-plan-tier.sql:45`), `role` (`'professional' | 'admin'`, default `'professional'`), `tier` (legacy `'student' | 'professional'`), `is_admin` (`boolean`, default `false`), `is_demo` (`boolean`, default `false`), `is_active` (`boolean`, default `true`), `deactivated_at` (`timestamptz`), `created_at` (`timestamptz`), `updated_at` (queried in `app/sitemap.ts:16`, listed in `PROTECTED_KEYS`, not in SQL fragments).
   - **Card Content:** `name`, `business` (legacy alias), `title`, `bio`, `about`, `hero_image`, `avatar_url`, `photoFocus`, `phone`, `email`, `address`, `mapsLink` (also `maps_link` read fallback), `accent_color`, `theme`, `galleryTitle`, `gallerySubtitle`, `gallery` (json/array), `socials` (json), `socials_visible` (json), `spotify_url` (`text`), `school`, `course`, `year_level`.
   - **Visibility & Analytics:** `views`, `show_views` (`boolean default true`), `show_phone`, `show_email`, `show_address`, `show_school`, `show_year_level`, `show_course`, `show_bio`, `show_about`, `show_spotify`, `show_stats` (`boolean not null default true`), `taps` (`integer default 0`), `streak` (`integer default 1`), `last_tap_date` (`date`).
   - **Client Payment QRs & Brand Config (`tapvinci` row):** `gcash_qr_url`, `gcash_name`, `gcash_number`, `maya_qr_url`, `maya_name`, `maya_number`.
   - **Order / Payment / Fulfillment:** `card_code`, `plan_tier` (`'digital' | 'card'`), `package`, `plan_amount` (`numeric(10,2)`), `payment_method` (`'gcash' | 'maya'`), `payment_status` (`'unpaid' | 'pending' | 'paid' | 'failed'`, default `'pending'`), `payment_reference`, `payment_receipt_url`, `payment_submitted_at`, `payment_note`, `receipt_url`, `paid_at`, `fulfillment` (`default 'pending'`; values `'pending' | 'printing' | 'shipped' | 'completed' | 'vip'`), `fulfilled_at`, `courier`, `tracking_number`, `delivery_name`, `delivery_phone`, `delivery_address`, `delivery_courier`, `delivery_note`.
2. **`public.cards`** (`TAPVINCI.md:51`, `supabase-nfc-programmed.sql`, `app/admin/actions.ts`, `lib/claim-card.ts`):
   - `id`, `card_code`, `card_tier` (`cards_tier_check`: `'student' | 'professional'`), `status` (`'shipped'`, `'unclaimed'`, `'claimed'`), `claimed_by`, `profile_id`, `owner_id` (optional per `lib/claim-card.ts:52`), `claimed_at`, `is_nfc_programmed` (`boolean not null default false`), `created_at`.
3. **`public.reviews`** (referenced in `app/reviews/page.tsx:72,118`, `app/admin/page.tsx:439,536`, `app/admin/[section]/page.tsx:1502,1508`):
   - Observed columns: `id`, `name`, `rating`, `comment`, `created_at`, `approved` (`boolean`). *(No SQL file in repo creates this table.)*
4. **`public.student_profiles` (Legacy)** (referenced in `supabase-student-role.sql`, `supabase-profile-visibility.sql`, `supabase-unify-professional.sql`):
   - Legacy columns: `id`, `school`, `course`, `year_level`, `spotify_url`, `tap_count`, `streak_count`, `show_school`, `show_year_level`, `show_course`. Has trigger `sync_student_counts` (`supabase-student-role.sql:137`) syncing `tap_count`/`streak_count` to `profiles`.
5. **`public.products` & `public.orders` (Orphaned/Unverified)** (referenced only in `app/api/checkout/route.ts:78-136`):
   - `products(sku, price_php, includes_card, active)`, `orders(id, order_no, sku, amount_php, buyer_name, buyer_email, buyer_phone, ship_*, payment_method, payment_ref, receipt_url, created_at)`. *(Not in any SQL file.)*

### Functions / RPCs Referenced
- `record_profile_tap(p_username text)` — Defined in `supabase-unify-professional.sql:107-126` (`security definer`, granted to `anon, authenticated`).
- `get_card_status(p_code text)` — Called in `app/c/[cardId]/page.tsx:371` and `app/auth/callback/route.ts:82` (returns `found, claimed, activated, owned_by_me, username`). **Definition SQL not in repo.**
- `increment_view(profile_username text)` — Called in `app/api/track-view/route.ts:10`. **Definition SQL not in repo.**

### RLS Policies (from SQL files & code comments)
- `supabase-plan-tier.sql:86-92` **sets completely open RLS on `public.profiles`:**
  - `"Public read"` `on public.profiles for select using (true)`
  - `"Allow insert/update"` `on public.profiles for all using (true) with check (true)`
- `app/c/[cardId]/page.tsx:366` states *"cards has no public policy"* (relying on `get_card_status` RPC and `createSupabaseAdmin()`).
- `components/dashboard/useOwnerProfileEditor.ts:154` & `lib/ensure-profile.ts:42` assume `profiles` has owner-scoped RLS in production (`id = auth.uid()` / `owner_id = auth.uid()`), which **contradicts `supabase-plan-tier.sql:92`** unless tightened manually in Supabase Dashboard.
- `reviews` RLS is unconfirmed in SQL files, but `app/admin/[section]/page.tsx:1510` notes `"check the Supabase update policy"` and `app/admin/page.tsx:536` runs `delete()` from the anon browser client.

### Storage Buckets Referenced
- `profile-images` — Used for user avatars, gallery photos, and client/TapVinci payment QRs (`UnifiedEditForm.tsx:9`, `app/admin/page.tsx:89`, `app/admin/actions.ts:852`, `BusinessProfilesSection.tsx:34`).
- `payment-proofs` — Used for customer payment receipt screenshots (`app/create/CreateProfileClient.tsx:22`, `app/dashboard/DashboardClient.tsx:13`, `app/api/checkout/route.ts:8`). Both buckets call `.getPublicUrl(path)`.
- `images` — Mentioned only in legacy `README.md:10`.

---

## 6. PAYMENT + FULFILLMENT

### Is payment automated or manual?
- **100% Manual.** There is no automated payment gateway (no PayMongo, Stripe, or webhook verification), despite outdated UI copy in `app/admin/page.tsx:1281,1296` mentioning `"PayMongo checkout"`.

### How GCash / Maya QR & Payment Verification Work
1. **Live Payment Settings (`app/api/payment-config/route.ts`, `app/admin/[section]/page.tsx:1766-2052`, `app/admin/actions.ts:859-979`):**
   - Admin uploads TapVinci's GCash & Maya QR images (to `profile-images/tapvinci/payment/...`) and saves account name/number on the `tapvinci` row in `profiles`.
   - `PaymentModal.tsx:193` fetches `/api/payment-config` (`no-store`) and falls back to `lib/payment-qr-config.ts` (`qrSrc: null`).
2. **Checkout Submission (`components/PaymentModal.tsx`, `app/create/CreateProfileClient.tsx`, `app/dashboard/DashboardClient.tsx`, `app/dashboard/actions.ts`):**
   - User picks **₱399 (`digital`)** or **₱799 (`card`)**. If `799`, Delivery Details (receiver name, phone, structured address, courier, note) are required.
   - User pays manually via GCash or Maya, enters a **Reference Number** (required), and optionally uploads a **Receipt Screenshot** (≤ 2 MB PNG/JPG/WEBP, stored in `payment-proofs`).
   - On `/create` (guest), profile + payment draft + compressed receipt data URL are saved to `localStorage` (`lib/guest-draft.ts`), user signs in with Google, redirects to `/create?complete=1`, uploads receipt, and calls `submitCompleteProfileOrderAction`.
   - Saved state: `payment_status = 'pending'`, `is_active = false`, `fulfillment = 'pending'`. Public `/[username]` shows **"Pending Verification"** (`app/[username]/page.tsx:63-95`).
3. **Admin Verification (`app/admin/overview/page.tsx:195-234`, `BusinessProfilesSection.tsx:262-297`, `app/admin/page.tsx:1224-1235`):**
   - Pending real orders appear under **Overview → Needs your attention → New payment to verify**.
   - **Mark as Paid** sets `payment_status = 'paid'`, `is_active = true`, `paid_at = now`, `payment_note = null`, and `fulfillment = 'pending'` (for `card`) or `'completed'` (for `digital`).
   - **Ask to Resend** sets `payment_status = 'unpaid'`, `is_active = false`, `payment_note = 'Your reference was not found, please check and resend.'` (surfaces alert banner in `/dashboard`).

### Fulfillment & NFC Programmed Cards
- **Stages (`lib/admin-helpers.ts:12-17`):** `pending` → `printing` → `shipped` (prompts optional courier + tracking number in `app/admin/page.tsx:2470-2541`) → `completed` (plus `vip` for demos/VIPs).
- **Print Queue (`lib/admin-helpers.ts:317-323`):** Only active, non-demo, `card` tier, `paid` orders with fulfillment `pending` or `printing` appear in `/admin/nfc#print-queue` and the printable **Print Sheet**.
- **Pre-Sale NFC Cards (`app/admin/actions.ts:484-513, 299-327`, `app/admin/[section]/page.tsx`):**
  - Admin generates blank card codes (`TAPV` + 4 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, avoiding `0/O/1/I`) in `public.cards` with `status = 'shipped'`, `claimed_by = null`.
  - Admin writes `https://tapvinci.vercel.app/c/[CARD_CODE]` to the physical NFC chip externally (e.g. NFC Tools) and toggles `cards.is_nfc_programmed` in Pre-Sale Inventory.
  - Physical NFC card holders who claim via `/c/[cardId]` bypass `PaymentModal` completely (`lib/claim-card.ts:232-238, 332-343`, `app/dashboard/actions.ts:218-223`) — physical card = proof of payment (`payment_status = 'paid'`, `is_active = true`, `fulfillment = 'completed'`).
  - Admin can **Unclaim Only** or **Unclaim + Delete Test** (`app/admin/actions.ts:697-846`), resetting `cards.status = 'shipped'` while preserving `card_code` and `is_nfc_programmed`.

---

## 7. BRAND + UI RULES

- **Colors (`app/globals.css:14-30, 898`, `lib/profile-config.ts:48-55`):**
  - Core surface: `#050505` (black background for ALL themes), `#121214` / `#151515` (cards), `#1E1E20` (inputs/surface), `#27272a` / `#2A2A2A` (borders).
  - Brand Gold: `#D4AF37` (primary gold), `#E8C766` (hover/accent gold), `#FFC21C` (highlight gold), `#FFFBF7` / `#FFF8E7` (ivory headings).
  - 6 Profile Theme Accent Packs (`lib/profile-config.ts:48-55`): `gold` (`#D4AF37`), `purple` (`#a855f7`), `blue` (`#2563eb`), `green` (`#22c55e`), `pink` (`#ec4899`), `orange` (`#f97316`). *(Note: `lib/types.ts:61` lists `rose` `#f43f5e` instead of `pink`.)*
  - Payment brand colors: GCash `#007DFE`, Maya `#00D632`.
- **Logo:** `public/logo.png` (and identical `public/tapvinci-logo.png`, both 147,295 bytes). Used on homepage, `HamburgerMenu`, `SiteFooter`, `AdminShell`, `[username]` pending screen, and `/c/[cardId]` (`tapvinci-logo.png`).
- **Icons & Favicon:**
  - UI icons: Font Awesome 6.5.0 CDN (`app/globals.css:2`), inline thin-line gold SVGs (`components/home/icons.tsx`), inline SVG in `PaymentModal.tsx`, and `lucide-react` (`RotateCcw` in `app/admin/page.tsx`).
  - Favicons/Manifest: `app/favicon.ico` (15 KB), `app/favicon.svg` (196 KB), `app/icon.png` (3.6 KB), `app/apple-icon.png` (3.5 KB), `public/apple-icon-180.png`, `public/icon-512.png`, `public/web-app-manifest-192x192.png`, `public/web-app-manifest-512x512.png`. *(Note: `app/layout.tsx:72` references `/apple-touch-icon.png`, which is missing.)*
- **Home Button Rules (`components/TaplyTemplate.tsx:974-983`):**
  - Floating top-left `HOME` pill on public profile cards renders **only** when `profile.username === 'shuashushu'`.
  - `/reviews` has `Back to Home` (`mr-11` to avoid overlapping fixed `HamburgerMenu` button); `/login`, `/[username]` pending screen, and `/c/[cardId]` have `Back to home` / `Back to TapVinci` links.
- **Admin Button Rules (`components/HamburgerMenu.tsx:285-286`, `app/globals.css:1265-1287`):**
  - `-ADMIN` link is **always visible** as the absolute last element in `HamburgerMenu` footer, styled lowkey (`.admin-lowkey`: `font-size: 10px`, `opacity: 0.2`, hover `0.5`, no icon, no button), linking to `/admin/overview`. Real access is enforced by middleware + `requireAdmin()`.
- **Pricing (`components/Pricing.tsx`, `components/PaymentModal.tsx`, `lib/admin-helpers.ts:19-24`):**
  - **Digital Only:** `₱399` one-time.
  - **Card + Digital:** `₱799` one-time.
  - **Legacy fallback:** `LEGACY_CARD_PRICE = 899` (`lib/admin-helpers.ts:24,146`) applied only when an old row has no `plan_amount`, no `plan_tier`, and `package !== 'digital'`.
  - **Founders Club:** First `200` real paid customers (`created_at` oldest-first, demos excluded); badge only, never a selectable plan.
- **Shipping (`components/PaymentModal.tsx:9-14`, `components/Pricing.tsx:37`, `app/admin/page.tsx:2492`):**
  - Supported couriers: `Lalamove`, `J&T Express`, `LBC`, `Flash Express` (default `'Lalamove'`), collected only on the `₱799` plan. `Pricing.tsx:37` states `"calculated at checkout"`, though `PaymentModal` does not compute or add a shipping fee.

---

## 8. CONFIG

### `next.config.js`
- `typescript: { ignoreBuildErrors: true }` (`line 4`)
- `eslint: { ignoreDuringBuilds: true }` (`line 7`)
- `redirects()`: Permanent redirect from `/student-card` → `/card` (`lines 9-17`)
- **No** `images` config (`remotePatterns` not set) and **no** `headers()` in `next.config.js`.

### `vercel.json`
- Applies security headers to `/(.*)`:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`

### `middleware.ts`
- **Matcher (`lines 77-82`):** `'/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'` (runs on all pages & API routes except static assets/images).
- **Actions:** Refreshes Supabase SSR session on every matched request, enforces `tapvinci_admin_session` on `/admin*`, and enforces Supabase user session on `/dashboard*`.

---

## 9. SEO + PERFORMANCE

### Metadata, Open Graph, Sitemap & Robots
- **Root Metadata (`app/layout.tsx:16-77`):** Sets `metadataBase` (`https://tapvinci.vercel.app`), title, description, canonical `/`, `en_PH` Open Graph (`/logo.png` 1200x630), Twitter `summary_large_image`, robots `index: true`, and JSON-LD (`Organization`, `WebSite`, `FAQPage`, 2 `Product` schemas for ₱399 & ₱799).
- **Dynamic Profile Metadata (`app/[username]/page.tsx:43-54`):** Sets `${p.name} — TapVinci`, description, and `openGraph.images` (`[p.hero_image]`). Blocks leaking metadata for `pending` or `blocked` profiles.
- **Missing Metadata:** `/create`, `/reviews`, `/login`, `/c/[cardId]` rely on root metadata without route-specific `title`/`description`.
- **Sitemap (`app/sitemap.ts:4-50`):** Lists `/`, `/reviews`, `/card`, plus `profiles` where `is_active = true`. **Bug:** Selects `username, updated_at` (`line 16`) — if `updated_at` column does not exist on `profiles`, the query errors and omits all user profiles from `/sitemap.xml`! Also does not filter out `payment_status = 'pending'` or `deactivated_at IS NOT NULL`.
- **Robots (`app/robots.ts:3-36`):** Allows `/`, disallows `/api/`, `/admin/`, `/dashboard/`, `/auth/`, `/login/`, `/c/`, and blocks AI training bots (`GPTBot`, `ClaudeBot`, `Google-Extended`, `CCBot`, `Bytespider`, `meta-externalagent`).

### Image Optimization & Loading Issues
- **Critical SSR/SEO Blocker (`components/IntroWrapper.tsx:49`):** Returns `null` when `!isMounted`, causing **both `/` and `/[username]` to SSR empty HTML** (`0` visible text/DOM for initial paint and non-JS crawlers) and forces a **3.5-second curtain animation** on every visit (`IntroOverlay.tsx:13`, no `sessionStorage` skip).
- **Double Hydration Skeleton on `/[username]` (`components/TaplyTemplate.tsx:887-924`):** Returns a gray skeleton when `!mounted`, delaying First Contentful Paint of the digital card after JS loads.
- **Unoptimized Images:** `TaplyTemplate.tsx`, `app/reviews/page.tsx`, `PaymentModal.tsx`, `BusinessProfilesSection.tsx`, `app/admin/page.tsx`, and `app/admin/[section]/page.tsx` use raw `<img>` instead of `next/image`, and `next.config.js` lacks `images.remotePatterns` for Supabase Storage.
- **Render-Blocking Font/Icon Imports (`app/globals.css:1-2`):** External `@import url(...)` for Google Fonts (`Playfair Display`, `Montserrat`) and Font Awesome 6.5.0 CSS blocks rendering across all routes, overlapping with `next/font/google` (`Fraunces`, `DM_Sans`, `Space_Grotesk`, `Inter`).
- **Large Assets:** `app/favicon.svg` is **196 KB** (embeds a 1200x340 base64 PNG inside SVG).

---

## 10. BUGS + GAPS

### Security Holes
1. **Unauthenticated Email Relay (`app/api/send-approval-email/route.ts:4-72`):** No auth check (`requireAdmin()` missing). Any anonymous POST `{ "username": "..." }` triggers a live approval email via Resend.
2. **Unauthenticated Notification Spoofing (`app/api/send-notification/route.ts:20-96`):** Public `POST` with only an instance-local `Map` throttle; when `type === 'deleted'` (`line 45`), reads unverified `name/email/phone/theme` from request body and emails `ADMIN_EMAIL`.
3. **Open `profiles` RLS in Repo SQL (`supabase-plan-tier.sql:86-92`):** `"Public read"` (`using (true)`) and `"Allow insert/update"` (`for all using (true) with check (true)`) expose all profile columns (including `payment_reference`, `delivery_address`, `delivery_phone`, `email`, `is_admin`) and allow unauthenticated writes via Supabase REST API unless manually overridden in Supabase.
4. **Client-Side Anon Writes in Admin (`app/admin/page.tsx:536`, `app/admin/[section]/page.tsx:1502,1508`):** Admin deletes/hides `reviews` directly from the browser using the public anon `supabase` client (`lib/supabase.ts`), implying open RLS on `reviews` too (anyone can delete/hide reviews).
5. **Public `payment-proofs` Storage URLs (`CreateProfileClient.tsx:208`, `DashboardClient.tsx:283`, `app/api/checkout/route.ts:135`):** Customer payment receipts are fetched via `.getPublicUrl()` instead of signed URLs in a private bucket.
6. **Client-Exposed "Secret" Demo Code (`app/dashboard/actions.ts:367`):** Checks `process.env.NEXT_PUBLIC_DEMO_SECRET_CODE` — `NEXT_PUBLIC_*` variables are baked into client JS bundles and publicly readable.
7. **Admin Cookie & Brute-Force Weaknesses (`app/api/admin/login/route.ts:23-55`, `lib/admin-session.ts:29`):** `ADMIN_PASSWORD` is reused as the HMAC key directly, and `/api/admin/login` has no rate limiting or account lockout.
8. **Public Unauthenticated Review Auto-Approval (`app/reviews/page.tsx:118-123`):** Client directly inserts into `reviews` with `approved: true` hardcoded, no CAPTCHA, no auth, and no rate limit.
9. **View/Tap Counter Inflation (`app/api/track-view/route.ts`, `components/TapTracker.tsx`):** No deduplication, session guard, or bot filtering; refreshing a card inflates `views`, `taps`, and `streak`.

### Bugs & Broken Links
10. **Unreachable "Review Stands & QRs" in Admin Sidebar (`components/admin/AdminShell.tsx:16` vs `app/admin/[section]/page.tsx:2155`):** `AdminShell.tsx` sets `{ label: 'Review Stands & QRs', href: '/admin/qr', soon: true }` (disabled), whereas the working section is registered at `SECTIONS['review-stands']` (`/admin/review-stands`).
11. **Missing `/apple-touch-icon.png` (`app/layout.tsx:72`):** Links to `/apple-touch-icon.png` which does not exist in `public/` or `app/` (actual files are `app/apple-icon.png` and `public/apple-icon-180.png`).
12. **`app/sitemap.ts:16` Queries Potentially Non-Existent `updated_at`:** `supabase-*.sql` never adds `updated_at` to `profiles`; if missing in DB, `profiles` query returns an error (`null`) and `/sitemap.xml` omits all user profiles. Also fails to filter out `payment_status = 'pending'` or `deactivated_at`.
13. **Inconsistent "View Demo" & "Create a Profile" Links:**
    - `HamburgerMenu.tsx:223,251` links View Demo to `/shuashushu`, while `app/page.tsx:63` links to `/shuashushu`.
    - `SiteFooter.tsx:14` links "Create a Profile" to `/dashboard` (forces `/login` for guests), while `app/page.tsx:62` and `HamburgerMenu.tsx:243` link to `/create`.
14. **Inconsistent Approval Email Trigger (`app/admin/overview/page.tsx:195` & `BusinessProfilesSection.tsx:262` vs `app/admin/page.tsx:1224`):** Clicking **Mark as Paid** in Overview or Business Profiles does **not** trigger `/api/send-approval-email`; only `handleApprove` in `app/admin/page.tsx` calls it.
15. **Theme ID Mismatch (`lib/profile-config.ts:53` vs `lib/types.ts:61`):** `profile-config.ts` and Admin use `'pink'` (`#ec4899`), while `lib/types.ts` and `README.md` define `'rose'` (`#f43f5e`).
16. **Build Checks Disabled (`next.config.js:3-8`):** `ignoreBuildErrors: true` and `ignoreDuringBuilds: true` hide TypeScript/ESLint errors on build.
17. **Outdated UI Copy:**
    - `app/admin/page.tsx:1281,1296` references `"PayMongo checkout"` (PayMongo is not integrated).
    - `app/admin/[section]/page.tsx:2114` claims `/admin/*` uses Supabase Auth `profiles.is_admin` (it actually uses `tapvinci_admin_session` cookie).
    - `components/Pricing.tsx:238,255` hardcodes `#200/200 left` instead of dynamic remaining Founders Club count.
    - `components/Pricing.tsx:37` states shipping is `"calculated at checkout"`, but `PaymentModal.tsx` never calculates or adds shipping fees.
    - `app/reviews/page.tsx:303` omits `copyright` prop on `<SiteFooter />`.
    - `app/page.tsx:52,60,150,158,161` and `FlowSections.tsx:7,11` render empty elements where copy/numbers were removed.

### Missing Features
18. **Single Authoritative `supabase-schema.sql`:** Base `profiles`, `cards`, `reviews`, RPCs (`get_card_status`, `increment_view`), and storage bucket/RLS definitions are missing from repo.
19. **Automated Payment Gateway & Receipt OCR/Webhooks:** PayMongo/Xendit/GCash API integration (currently 100% manual ref check).
20. **Automated Customer Lifecycle Emails:** Receipt-received confirmation, "Ask to Resend" email notification, and Shipping + Tracking Number email notification.
21. **Dynamic Shipping Fee Calculation & Courier Webhook/Tracking:** Currently flat `₱799` with manual courier text entry.
22. **Dynamic Founders Club Counter:** Live `200 - count` query on homepage & `PaymentModal`.
23. **Server-Side Admin Data Loading & Pagination:** Admin pages currently fetch all `profiles` and `reviews` into the client via anon Supabase client with no pagination.
24. **Custom Domain Support / Profile Analytics Dashboard:** Owners only see raw `views`, `taps`, and `streak`; no click-level analytics (per-social/vCard/QR clicks) or time-series charts.
25. **Multi-Card / Team / Bulk Ordering:** "Bulk orders" in `app/admin/page.tsx:1334` is disabled with `SOON`.

### Outdated Dependencies & Dead Code
- **Dead/Orphaned Code:**
  - `app/api/checkout/route.ts` (references non-existent `products`/`orders` tables; zero callers).
  - `components/AudioPlayer.tsx` (zero imports anywhere).
  - `app/dashboard/DashboardClient.tsx:88-89,133-135,340-341` (`adminSession`, `forceAdminPreview` dead state).
  - `components/TaplyTemplate.tsx:321-343` (redundant `switch (t)` returning identical values).
  - `app/admin/page.tsx:315-487, 1239-1271` (duplicate inline admin login form unreachable behind `middleware.ts` + `AdminShell.tsx`).
  - `app/admin/actions.ts:147-165` duplicates `verifyAdminSessionToken` from `lib/admin-session.ts`.
  - `package.json:20`: `resend` (`^6.37.0`) is installed but unused (routes use raw `fetch`).
  - `public/gallery/` sample JPGs + `public/demoprofile.jpg` + `public/tapvinci-logo.png` (duplicate of `logo.png`) + stray root `.zip` files and `et --hard HEAD~1`.
- **Dependencies (`package.json`):** `next` `14.2.5` (behind 14.2.x security patches / Next 15), `@supabase/supabase-js` `^2.45.0`, `framer-motion` `^14.9.1` (note: check `package-lock.json`/registry; listed as `^14.9.1` in `package.json:14`).

---

## 11. DO NOT BREAK LIST

Derived from `TAPVINCI.md` (Section 5) and live route/data contracts:
1. **`/c/[cardId]` NFC Claim Flow & Pre-Sale Codes:** Never delete `cards` rows or alter `card_code` (`TAPV*`) or `is_nfc_programmed`. Unclaiming must reset `status = 'shipped'`, `claimed_by = null`, `profile_id = null` so physical cards remain tap-to-claim without reprogramming (`app/admin/actions.ts:639-667`).
2. **Physical Card = Paid Bypass:** Profiles with `profiles.card_code` or a matching `public.cards` row must ALWAYS bypass `PaymentModal` and remain `payment_status = 'paid'`, `is_active = true` (`lib/claim-card.ts`, `app/dashboard/actions.ts`).
3. **Pricing & Founders Club Rules:** `Digital Only` = `₱399`, `Card + Digital` = `₱799` (`₱399` skips delivery; `₱799` requires delivery). `LEGACY_CARD_PRICE = 899` preserved for legacy rows without `plan_amount`. Founders Club = first 200 real paid customers (computed, never selectable).
4. **Separate Admin Auth Gate:** `/admin/*` must remain guarded by the `tapvinci_admin_session` password cookie (`ADMIN_PASSWORD`) + `requireAdmin()` server checks — never unlock `/admin` via Google owner login.
5. **Owner RLS Safety:** User-initiated writes in `/dashboard` and `/create` must use cookie-authenticated `@/lib/supabase-server` (never `createSupabaseAdmin()`), and `/[username]` `TaplyTemplate` must keep strict `isProfileOwner` checks.
6. **Navigation & Demo Invariants:** `-ADMIN` link stays always visible in `HamburgerMenu.tsx`; `HOME` button stays exclusive to `shuashushu` in `TaplyTemplate.tsx`; `tapvinci` and `shuashushu` stay live/editable and excluded from real revenue, Print Queue, Needs Your Attention, and Founders Club counts when `Show demos` is OFF.
7. **Core Preserved UI & Compatibility:** Homepage design (`app/page.tsx`), public card layout (`TaplyTemplate.tsx`), `UnifiedEditForm.tsx`, `/login`, and `/student-card` → `/card` → `/create` redirects.

---

## 12. UNKNOWN (Cannot Confirm from Workspace Files)

- **Live Supabase Database State:** Actual live RLS policies on `profiles`, `cards`, `reviews`, `student_profiles`; whether `supabase-plan-tier.sql`'s wide-open RLS was tightened directly in the Supabase Dashboard; exact `CREATE TABLE` definitions for `profiles`, `cards`, `reviews`, `student_profiles`; whether `updated_at` exists on `profiles`; whether `products`/`orders` tables exist in Supabase.
- **Live RPC Definitions:** Exact SQL bodies and `SECURITY DEFINER` / permission grants for `get_card_status(p_code)` and `increment_view(profile_username)` (and legacy `record_student_tap`).
- **Live Storage Bucket Policies:** Access rules (public vs private, max size, MIME restrictions, RLS write policies) for `profile-images` and `payment-proofs` in Supabase Storage.
- **Supabase Auth / OAuth Configuration:** Google OAuth redirect URLs, Email OTP templates, and whether a `handle_new_user` database trigger (mentioned in `app/admin/actions.ts:597`) is active in production.
- **Environment Variables & Secrets:** Values or presence in production Vercel / `.env.local` of `ADMIN_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `FROM_EMAIL`, `ADMIN_EMAIL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_DEMO_USERNAME`, `NEXT_PUBLIC_DEMO_SECRET_CODE` (not read per audit rules).
- **Live Brand Row Data:** Current contents of the `tapvinci` and `shuashushu` rows in `profiles` (e.g., whether live GCash/Maya QRs are uploaded).
- **Current Build/Typecheck Status:** `tsc --noEmit` and `next build` were not executed (read-only audit).

---

## PRIORITIZED FIX LIST (Ordered by Impact)

| Priority | Fix | Impact | Effort | Key Files |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Lock down `/api/send-approval-email` & `/api/send-notification`** (require `verifyAdminSessionToken` on approval email; validate/disable arbitrary body fields on `deleted` notifications; add rate limiting) | Critical Security | **Small** | `app/api/send-approval-email/route.ts`, `app/api/send-notification/route.ts` |
| **2** | **Remove `IntroWrapper` `if (!isMounted) return null` & `TaplyTemplate` `!mounted` blanking; make IntroOverlay session-cached or skippable** | Massive SEO + LCP/Tap Speed | **Small** | `components/IntroWrapper.tsx`, `components/IntroOverlay.tsx`, `components/TaplyTemplate.tsx` |
| **3** | **Audit & harden Supabase RLS + make `payment-proofs` bucket private with signed URLs**; move admin `profiles`/`reviews` reads & mutations off anon browser client into `requireAdmin()` server actions | Critical Security & Privacy | **Medium** | `supabase-plan-tier.sql`, `app/admin/page.tsx`, `app/admin/overview/page.tsx`, `app/admin/[section]/page.tsx`, `app/admin/actions.ts` |
| **4** | **Re-enable TypeScript & ESLint checks in `next.config.js`** and fix all surfaced type/lint errors; delete dead `/api/checkout` or align schema | High Reliability | **Small–Medium** | `next.config.js`, `app/api/checkout/route.ts` |
| **5** | **Fix broken links & admin inconsistencies:** enable `/admin/review-stands` in `AdminShell.tsx`, fix `/apple-touch-icon.png`, unify `/shuashushu` vs `/shuashushu`, point footer CTA to `/create`, fix `sitemap.ts` `updated_at` + pending/deactivated filtering, trigger approval email from Overview/BusinessProfiles `Mark as Paid` | High UX / Ops | **Small** | `components/admin/AdminShell.tsx`, `app/layout.tsx`, `app/sitemap.ts`, `components/HamburgerMenu.tsx`, `components/SiteFooter.tsx`, `app/admin/overview/page.tsx` |
| **6** | **Consolidate a single canonical `supabase-schema.sql`** (tables, constraints, indexes, RPCs `get_card_status`/`increment_view`/`record_profile_tap`, RLS, storage policies) | High Maintainability | **Medium** | `supabase-*.sql` |
| **7** | **Rate-limit `/api/admin/login`, derive separate HMAC secret, remove `NEXT_PUBLIC_DEMO_SECRET_CODE`, and moderate `/reviews`** (rate limit + default `approved: false` or Turnstile) | High Security | **Small–Medium** | `app/api/admin/login/route.ts`, `lib/admin-session.ts`, `app/dashboard/actions.ts`, `app/reviews/page.tsx` |
| **8** | **Optimize images & fonts:** add `images.remotePatterns` in `next.config.js`, migrate `<img>` to `next/image`, replace blocking CSS `@import` fonts with `next/font/google`, shrink 196 KB `favicon.svg` | Medium–High Performance | **Medium** | `next.config.js`, `app/globals.css`, `app/layout.tsx`, `components/TaplyTemplate.tsx`, `app/favicon.svg` |
| **9** | **Upgrade `next` (`14.2.5` → latest 14.2.x or 15) & clean dead code/assets** (remove `AudioPlayer.tsx`, `zip` files in root, unused `resend` dep or actually use SDK, deduplicate admin helpers/monoliths) | Medium Maintainability | **Medium–Large** | `package.json`, `app/admin/page.tsx`, `app/admin/[section]/page.tsx`, `components/AudioPlayer.tsx` |
| **10** | **Million-Dollar Product Upgrades:** Automated PayMongo/GCash/Maya webhook checkout, dynamic Founders Club counter, courier shipping calculator & tracking emails, owner analytics dashboard (taps, link clicks, vCard saves over time), bulk corporate/team card management | High Revenue / Scale | **Large** | `components/Pricing.tsx`, `components/PaymentModal.tsx`, `app/api/*`, `app/dashboard/*`, `app/admin/*` |
