# WashDesk — Knowledge Base

Laundry & dry-cleaning POS/SaaS. Next.js 16 (App Router) + React 19 + Tailwind 4 + Supabase (Postgres/Auth/RLS). ~6,300 lines, 1 commit.

> AGENTS.md: Next 16 has breaking changes. Read `node_modules/next/dist/docs/01-app/` before writing Next code (e.g. `middleware` is now `proxy.ts`, see `01-getting-started/16-proxy.md`).

## Run
1. `npm install`
2. `.env.local` needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`.
   Currently they are placeholders (`your-project`, `your-anon-key`) → app runs in **demo mode** (localStorage).
3. `npm run dev` → http://localhost:3000 → Login page → "Preview Demo".
4. Real mode: create Supabase project, run `supabase/migration.sql` in SQL editor, put real keys in `.env.local`.

## Routes (src/app)
| Route | Purpose |
|---|---|
| `/` | Marketing landing |
| `/login` | Email/password login + signup + "Preview Demo" |
| `/dashboard` | Stats (today orders, ready queue, backlog, collections), search, recent orders |
| `/orders` | Order cards, status tabs, advance status, record payment, print, WhatsApp |
| `/orders/new` | POS: phone lookup → customer → pick services → cart → advance → delivery date |
| `/orders/[id]` | Order detail, status stepper, payment |
| `/orders/[id]/print` | 80mm thermal bill + garment tags (QR) |
| `/settings` | Shop details, UPI, WhatsApp key, rate list CRUD |
| `/super-admin` | Create/edit shops, lock/unlock subscription |
| `/track/[shopSlug]/[orderNumber]` | Public SSR order tracking + UPI pay |
| `/api/notify-whatsapp` | Builds message; AiSensy API if key set, else returns wa.me link |

## Data model (supabase/migration.sql)
`shops` (slug, upi, whatsapp key, subscription_status, valid_till) · `users` (id→auth.users, shop_id, role: super_admin|shop_admin|staff) · `service_items` (rate list per shop) · `customers` (unique shop+phone) · `orders` (items JSONB, totals, payment_status, order_status, per-shop `order_number`).
Triggers: auto order_number (MAX+1), auto balance/payment_status. RLS by `get_user_shop_id()` / `is_super_admin()`.

## Key code
- `components/providers/app-provider.tsx` — loads auth user + shop into context; demo mode flag in localStorage.
- `lib/demo-data.ts` — demo shop/services/orders (localStorage), `isSupabaseConfigured()`.
- `components/layout/dashboard-layout.tsx` — sidebar shell. Nav has no role filtering, no super-admin link.
- `lib/i18n/translations.ts` + `language-provider.tsx` — en/hi/gu.
- `components/ui/*` — Button, Card, Modal, Tabs, Input... ; `garment-icon.tsx` SVG icons.
- Every page is a client component calling Supabase directly from the browser; each page has a duplicated `if (demoMode)` branch.

## Known problems / gaps
**Security (critical)**
1. RLS: `Public can read orders/shops/customers USING (true)` → anyone with the anon key can dump every shop's orders, customers' names/phones, and shops' `whatsapp_api_key`. Tracking must go through a server route / RPC instead.
2. `users` UPDATE policy lets a user edit own row incl. `role` and `shop_id` → self-promote to super_admin.
3. Signup creates only `auth.users`; no trigger creates `public.users` → new signup has no shop, app shows nothing.
4. `/api/notify-whatsapp` trusts `shopId` from body; no auth check.
5. Subscription `expired` / `valid_till` is never enforced. No `proxy.ts` route protection. `/super-admin` guard is client-side only; demo user is `super_admin`.
6. WhatsApp API key stored plaintext, readable from browser.

**Correctness**
- `get_next_order_number` uses MAX+1 → race condition for concurrent staff (unique violation).
- Payment update: client computes `advance + amount` (lost update with 2 users); no overpay cap; no payment history/ledger (can't audit cash).
- Dashboard "today collections" = sum of `advance_paid` of orders *created* today, not money received today.
- Order creation = 2 separate inserts (customer, order), not atomic.
- Status can't go backwards/cancel; no status history/audit; no edit of order.
- `/orders` fetches only 200, no pagination; search uses ILIKE per query.
- Order detail "Ready" opens wa.me, not the API route (inconsistent with /orders).
- Tracking URL is guessable (sequential order number) and exposes customer name + amounts.
- `service_type` CHECK constraint hard-codes 6 types; seed icon names (`ruler`, `ribbon`) don't match garment-icon keys.
- Logo `/image_5.png` referenced everywhere but **missing from `public/`** (only default Next svgs) → broken images.
- `@tailwindcss/turbopack` pinned 4.3.3 / tailwind 4.3.3 vs postcss 4.3.5 — verify build.

**Design/UX**
- Single hard-coded blue/navy theme, no per-shop branding; mobile POS works but is dense; no dark mode, no keyboard-first POS flow, no toasts (uses `alert`), no loading/error states for failed queries, status colors repeated inline in 5 places.

## Multi-tenancy today
One `shop_id` per user. A user belongs to exactly one shop. No concept of owner/chain with multiple stores/branches, no per-store staff roles beyond 3 coarse ones, no shop switcher.
