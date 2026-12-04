# TapVinci Project Map

Read this file first before exploring the repo to save tokens.

## 1. Overview & Stack
- **Brand**: TapVinci (Philippines) — "Tap. Connect. Remember." | Founder: Shua Vallinas
- **Product**: Physical NFC PVC card + hosted digital calling card page (`https://tapvinci.vercel.app/[username]`).
- **Stack**: Next.js 14 (App Router), TypeScript, Tailwind CSS, Supabase (Auth, Postgres, Storage), Vercel free tier.
- **No paid services or 3rd-party payment gateways.**

## 2. Pricing & Payments
- **Digital Only**: ₱399 one-time (landing page only; skips Delivery Details).
- **Card + Digital**: ₱799 one-time (NFC PVC card + landing page; requires Delivery Details before payment).
- **Founders Club**: Lifetime access for first 200 real paid customers (computed via `created_at` oldest-first, excluding demos). Never a selectable plan tier.
- **No monthly fees.** Manual **GCash / Maya** QR or number payment only -> Reference number + optional receipt -> Admin manual verification.

## 3. Routes
- `/` — Public homepage ([app/page.tsx](app/page.tsx), [components/Pricing.tsx](components/Pricing.tsx))
- `/create` — Public guest Create Profile form (`localStorage` draft + Live Preview + Payment Modal + Google login completion)
- `/dashboard` — Auth-guarded Profile Editor ([middleware.ts](middleware.ts) + server guard redirect to `/login?returnTo=/dashboard`)
- `/login` — Card owner Google login ("Sign in to edit your card") -> `/auth/callback`
- `/admin/login` — Separate Admin password login (`ADMIN_PASSWORD` -> `tapvinci_admin_session` cookie)
- `/admin`, `/admin/overview`, `/admin/[section]` — Admin console (Overview, Orders, NFC Cards & URLs + Print Queue, Business Profiles, Packages & Pricing, etc.)
- `/c/[cardId]` — Physical NFC card tap / claim flow -> immediate claim on Google/Email login -> `/dashboard`
- `/[username]` — Public profile page (blocks unpaid/deactivated; shows Pending Verification message when `payment_status = 'pending'`)
- `/auth/callback` — OAuth PKCE cookie setter (`getAll`/`setAll`), immediate `/c/[cardId]?claim=1` claim, profile bootstrap
- `/api/payment-config` — Public live GCash / Maya QR & number reader (from `tapvinci` profile + defaults)
- `/api/admin/*` — Admin password auth/status endpoints

## 4. Key Files Map
- **Guest Create**: `app/create/page.tsx`, `app/create/CreateProfileClient.tsx`, `lib/guest-draft.ts` (`localStorage` draft + receipt compression)
- **Dashboard Edit**: `app/dashboard/page.tsx` (server auth/profile guard), `app/dashboard/DashboardClient.tsx` (editor + Live Preview), `app/dashboard/actions.ts` (`saveDashboardProfileAction`, `submitDashboardPaymentAction`, `submitCompleteProfileOrderAction`)
- **Profile Form & Preview**: `components/dashboard/UnifiedEditForm.tsx`, `components/TaplyTemplate.tsx`
- **Payment Modal**: `components/PaymentModal.tsx` (399 skips delivery, 799 shows delivery, fetches `/api/payment-config`, `requireGoogleLogin` mode for guests, never blocks submit if QR missing)
- **Payment QR Defaults**: `lib/payment-qr-config.ts`, `app/api/payment-config/route.ts`
- **NFC Claim & Bypass**: `app/c/[cardId]/page.tsx`, `app/c/[cardId]/ClaimScreen.tsx`, `app/c/[cardId]/actions.ts`, `lib/claim-card.ts` (`findLinkedPhysicalCard`, `claimCardForVerifiedUser`)
- **Profile Bootstrap & Auth**: `lib/ensure-profile.ts` (`id = auth.uid()`, `owner_id = auth.uid()`), `app/auth/callback/route.ts`, `app/login/page.tsx`, `middleware.ts`, `lib/supabase-browser.ts`, `lib/supabase-server.ts`
- **Admin Console**: `app/admin/actions.ts` (Order updates, Card generation, `unclaimCardAction`, `unclaimAndDeleteTestProfileAction`, `saveAdminPaymentSettingsAction`), `app/admin/[section]/page.tsx` (Print Queue + Delivery Details, Claimed Cards Unclaim/Reuse, Pre-Sale Inventory, Payment QR/Number Upload), `app/admin/overview/page.tsx` (Needs Your Attention -> New payment to verify, Mark as Paid, Ask to Resend), `components/admin/BusinessProfilesSection.tsx`, `components/admin/AdminSearchFilterBar.tsx`, `lib/admin-helpers.ts`
- **Navigation**: `components/HamburgerMenu.tsx` (`-ADMIN` link always visible)

## 5. Strict Invariants & Rules
- **Do NOT touch**: homepage design (`app/page.tsx`), public profile layout (`components/TaplyTemplate.tsx`), NFC claim flow (`app/c/[cardId]/*`), `/login` card owner login, `/admin/login` password gate, or `UnifiedEditForm.tsx`.
- **Navigation & Security**: `-ADMIN` stays always visible in HamburgerMenu; server middleware + `requireAdmin()` enforce real admin access.
- **RLS & Data Safety**: Never use `createSupabaseAdmin()` for user-initiated profile writes in `/dashboard` or `/create` — always use cookie-authenticated `@/lib/supabase-server` respecting `id = auth.uid() OR owner_id = auth.uid()`.
- **Demos**: `tapvinci` (brand + admin) and `shuashushu` (founder demo) always stay public/editable and excluded from real revenue, Print Queue, Needs Your Attention, and Founders Club counts when Show demos is OFF. Never delete demo profiles or `cards` rows.
- **Physical NFC Card = Paid**: If `profiles.card_code` is set OR a `public.cards` row matches `claimed_by`, `profile_id`, `owner_id`, or `card_code`, Save bypasses `PaymentModal` completely and keeps `payment_status = 'paid'`, `is_active = true`.
- **Website Profile = Payment Gate**: Guest `/create` and unpaid non-card profiles open `PaymentModal` on Save -> `payment_status = 'pending'`, `is_active = false` until Admin clicks **Mark as Paid**. Unclaiming resets `cards` to `status = 'shipped'` (unclaimed) keeping `card_code` and `is_nfc_programmed` intact.

## 6. Database Tables (Reference Only)
- **`public.profiles`**: `id`, `owner_id`, `username`, `name`, `email`, `phone`, `title`, `bio`, `about`, `address`, `socials`, `gallery`, `theme`, `card_code`, `plan_tier`, `package`, `plan_amount`, `payment_method`, `payment_status` (`unpaid` | `pending` | `paid` | `failed`), `payment_reference`, `payment_receipt_url`, `payment_submitted_at`, `payment_note`, `receipt_url`, `paid_at`, `delivery_name`, `delivery_phone`, `delivery_address`, `delivery_courier`, `delivery_note`, `fulfillment`, `fulfilled_at`, `courier`, `tracking_number`, `gcash_qr_url`, `gcash_name`, `gcash_number`, `maya_qr_url`, `maya_name`, `maya_number`, `is_active`, `is_admin`, `is_demo`, `deactivated_at`, `role`, `views`, `created_at`
- **`public.cards`**: `id`, `card_code`, `card_tier`, `status` (`shipped` = pre-sale unclaimed/active, `claimed`), `claimed_by`, `profile_id`, `owner_id`, `claimed_at`, `is_nfc_programmed`, `created_at`

## 7. How to Work in This Repo
1. Read `TAPVINCI.md` first.
2. Read **only** the specific files relevant to the current task — never scan the entire repository.
3. Do not re-run SQL migrations or alter tables unless a column is proven missing.
4. Preserve all existing invariants above, then verify with `npx tsc --noEmit` and `npm run build` (both must exit 0).
