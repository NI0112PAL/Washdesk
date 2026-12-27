# WashDesk — Knowledge Base

Laundry & dry-cleaning POS/SaaS. Next.js 16 (App Router) + React 19 + Tailwind 4 + MongoDB (Mongoose) + JWT Auth. ~6,300 lines.

> AGENTS.md: Next 16 has breaking changes. Read `node_modules/next/dist/docs/01-app/` before writing Next code.

## Run
1. `npm install`
2. `.env.local` needs `MONGODB_URI`, `JWT_SECRET`, `NEXT_PUBLIC_MONGODB_CONFIGURED`, `NEXT_PUBLIC_APP_URL`.
   Without `MONGODB_URI` the app runs in **demo mode** (localStorage).
3. `npm run dev` → http://localhost:3000 → Login page → "Preview Demo".
4. Real mode: set up MongoDB (local or Atlas), put connection string in `.env.local`, hit `/api/seed` (POST) once.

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
| `/photos` | All bag photos, customer by customer; search by name, phone or order number |
| `/super-admin` | Orgs, stores, plans management (super_admin role) |
| `/shop/[shopSlug]` | Public customer website (3D scroll site, live prices, links to `/order`). Shop details, delivery charges and rates come from Settings; its orders arrive in Requests. Staff open/share it from Settings ("Your website"), Dashboard and Stores. The sample shop `/shop/demo` reads the demo admin's edits from the same browser (`lib/data/use-public-shop.ts`). Code in `components/site`, media in `public/site` |
| `/track/[shopSlug]/[orderNumber]` | Public SSR order tracking + UPI pay |
| `/api/order-photo/[id]` | Bag photo; needs a staff login or the order's tracking token |
| `/api/notify-whatsapp` | Builds message; AiSensy API if key set, else returns wa.me link |

## Data model (MongoDB — src/lib/mongodb/models.ts)
Models: User, Plan, Organization, Store, Membership, Invite, ServiceItem, Customer, Order, Payment, OrderEvent, OrderRequest, OrderPhoto, Counter.
OrderPhoto holds the bag photos (JPEG, about 100 KB each, one at pickup and one at delivery); MongoDB deletes them after 90 days (`PHOTO_KEEP_DAYS` in `lib/photos.ts`).
Auto order_number via Counter collection with atomic `$inc`. JWT auth with `jose` and `bcryptjs` for password hashing.

## Key code
- `components/providers/app-provider.tsx` — loads auth user + shop into context; demo mode flag in localStorage.
- `lib/demo-data.ts` — demo shop/services/orders (localStorage), `isMongoConfigured()`.
- `lib/data/mongo-repo.ts` — `Repo` interface implementation using fetch calls to `/api/data/*` routes.
- `lib/bill.ts` — draws the customer's bill in the browser; the same drawing gives the image and the PDF.
- `lib/auth.ts` — JWT auth utilities (signToken, verifyToken, loginUser, signupUser, etc.).
- `lib/mongodb/connection.ts` — MongoDB singleton connection with global cache for Next.js hot reload.
- `middleware.ts` — JWT-based route protection.
- `components/layout/dashboard-layout.tsx` — sidebar shell.
- `lib/i18n/translations.ts` + `language-provider.tsx` — en/hi/gu.
- `components/ui/*` — Button, Card, Modal, Tabs, Input... ; `garment-icon.tsx` SVG icons.

## Multi-tenancy
Organization → Stores → Memberships model. Users belong to orgs via memberships with roles (owner, manager, cashier, operator). Super admin manages all orgs/stores/plans.
