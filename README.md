# WashDesk

Laundry & dry-cleaning POS: multi-store, team roles, billing, tracking links, reports, and a customer
ordering page (`/order/<shop-slug>`) that sends the order to the shop on WhatsApp and into the **Requests** inbox.

Next.js 16 (App Router) · React 19 · Tailwind 4 · MongoDB (Mongoose) · JWT Auth.

## Run locally (demo mode, no setup)

```bash
npm install
npm run dev          # http://localhost:3000  -> Login -> "Preview Demo"
```

With no MongoDB configured the app runs on browser-local demo data. Customer demo page: `/order/demo`.
Demo mode is for local testing only; do not deploy it (the demo inbox is kept in server memory).

## Run with MongoDB

1. Start a local MongoDB instance (`mongod`) or use MongoDB Atlas.
2. Copy `.env.example` to `.env.local` and fill in `MONGODB_URI`, `JWT_SECRET`, and `NEXT_PUBLIC_APP_URL`.
3. Set `NEXT_PUBLIC_MONGODB_CONFIGURED=true`.
4. `npm run dev` — open http://localhost:3000.
5. Hit `/api/seed` (POST) once to create the super admin user and default plans.

## Install as a phone app (PWA)

WashDesk is an installable web app: full-screen, own home-screen icon, no app store.

- **Staff app**: open the site on a phone and tap *Install app* (login page, landing page or the menu). Opens on the dashboard.
- **Customer app**: the shop's ordering page (`/order/<shop-slug>`) has its own manifest, so a customer who saves it
  to their home screen gets that shop's "order laundry" app, not the staff app. Inside it the customer gets: *Call / WhatsApp /
  Directions* buttons, the 3-step order flow, and **Your orders** (kept on their own phone, no account needed): tracking links
  they opened from the shop's WhatsApp message with **live status**, and past orders with one-tap **Order again**.
  Tracking pages link back with *Order more clothes*. (On iPhone the installed app has separate storage from Safari, so
  tracking links opened in Safari are only listed in the Safari version.)
- Android/Chrome shows the native install dialog. iPhone/iPad shows a 3-step *Share > Add to Home Screen* guide.
- Offline: screens you already opened still load; anything new shows an "You're offline" page. Data is never cached
  (API calls always go live), so orders/payments need internet.

Needs **HTTPS** (a Vercel deploy is fine) or `localhost`. Over plain `http://<lan-ip>:3200` browsers will not offer
installation. The service worker (`public/sw.js`) only runs in production builds, so test with
`npm run build && npm start`, not `npm run dev`. Bump `VERSION` in `sw.js` to drop old caches.

## Customer Android app (APK)

`node android-customer/build.mjs` builds a signed APK for customers. See [android-customer/README.md](android-customer/README.md).

## Deploy (GitHub -> Vercel + MongoDB Atlas)

1. **MongoDB Atlas**: create a cluster and get the connection string.
2. **Vercel**: *Add New > Project*, import this GitHub repo. Before the first deploy add the variables from
   `.env.example` (`MONGODB_URI`, `JWT_SECRET`, `NEXT_PUBLIC_MONGODB_CONFIGURED=true`,
   `NEXT_PUBLIC_APP_URL`). `NEXT_PUBLIC_*` values are baked in at build time, so redeploy after changing them.
3. Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (8+ chars), then hit `/api/seed` (POST) once to create the super admin
   and default plans. Locally it falls back to `admin@washdesk.com` / `admin123`.
4. Open the site, sign up, finish onboarding (creates your business + first store), then
   *Settings > Customer ordering link* gives you the link, QR and printable poster for customers.

`MONGODB_URI` and `JWT_SECRET` are secrets: set them only in Vercel's environment settings, never in the repo.
