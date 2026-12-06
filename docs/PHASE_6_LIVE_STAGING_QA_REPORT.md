# PK Groceries — Phase 6: APK Completion & Live Staging QA Report

Date: 2026-12-07  
Branch: `release/staging-free-launch` (PR #1 `OPEN`, not merged to `main`)  
Budget Spent: `₹0` (no paid plans, trials, billing, or credit cards used)

---

## 1. Live Staging Infrastructure Summary

| Component           | Platform / Plan                           | Service / Project ID                                              | Live URL                                                                         | Status                                     |
| ------------------- | ----------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------ |
| PostgreSQL Database | Neon Free (`$0/mo`, AWS US West 2, PG 16) | `polished-water-77754787` (`pk-groceries-staging`)                | Managed Neon endpoint (`neondb`)                                                 | `ACTIVE` (12 Prisma migrations applied)    |
| NestJS API          | Render Free Web Service (`$0/mo`, Oregon) | `srv-dcar8gjrjlhs73b0jsc0` (`pk-groceries-api-staging`)           | `https://pk-groceries-api-staging.onrender.com`                                  | `Live` (`HTTP 200` on `/api/health/ready`) |
| Customer Website    | Render Free Web Service (`$0/mo`, Oregon) | `srv-dcarddgm7kps7399la3g` (`pk-groceries-web-staging`)           | `https://pk-groceries-web-staging.onrender.com`                                  | `Live` (`HTTP 200`)                        |
| Admin Dashboard     | Render Free Web Service (`$0/mo`, Oregon) | `srv-dcardqrrjlhs73b13ti0` (`pk-groceries-admin-staging`)         | `https://pk-groceries-admin-staging.onrender.com`                                | `Live` (`HTTP 307` -> `/login` `HTTP 200`) |
| Android Preview APK | Expo EAS Free (`$0/mo`)                   | `fde1a9ef-015f-48ba-8e34-83efe4b4e18c` (`@nit3iitr/pk-groceries`) | `https://expo.dev/artifacts/eas/Z9RXvj0kyEP8vYrwoHZ5xLnFo7CI3LRzPj0du96RouM.apk` | `FINISHED` (`94,183,647` bytes)            |

Unrelated resources (`realtime-db`, `realtime-api`, `leadpilot-backend`, `leadpilot-prod-test`, `pg_staging_data`, `pk_groceries_e2e`) were not modified.

---

## 2. Existing Android Build Verification

- **Build ID:** `fde1a9ef-015f-48ba-8e34-83efe4b4e18c`
- **Status:** `FINISHED` (`completedAt: 2026-12-06T19:46:42.155Z`, expires `2026-12-20T19:25:35.468Z`)
- **Profile / Distribution:** `preview` / `INTERNAL` (`in.pkgroceries.customer`, version `0.1.0`, build `1`, Expo SDK `58.0.0`)
- **Injected Env:** `EXPO_PUBLIC_API_URL=https://pk-groceries-api-staging.onrender.com` (EAS `preview` environment)
- **APK Download URL:** `https://expo.dev/artifacts/eas/Z9RXvj0kyEP8vYrwoHZ5xLnFo7CI3LRzPj0du96RouM.apk`
- **Artifact Header Check (`curl -I -L`):** `HTTP/2 200`, `content-type: application/octet-stream`, `content-length: 94183647`

---

## 3. Live Customer Website QA (`https://pk-groceries-web-staging.onrender.com`)

- **Initial QA finding & resolution:** During initial browser QA, SSR pages (`/`, `/categories`, `/search`) displayed `"fetch failed"` / `"Catalogue service is unavailable"` because `apps/web` SSR pages read `process.env.API_URL`, whereas only `NEXT_PUBLIC_API_URL` had been configured on `pk-groceries-web-staging`. Added `API_URL=https://pk-groceries-api-staging.onrender.com` on `srv-dcarddgm7kps7399la3g` and redeployed (`dep-dcaro60u01pc73e7i5n0`, `Live`).
- **Post-fix SSR verification (`curl`):**
  - `/` -> `HTTP 200`, no error banner
  - `/categories` -> `HTTP 200`, no error banner
  - `/search` -> `HTTP 200`, no error banner
  - `/policies` -> `HTTP 200`, no error banner
  - `/sitemap.xml` -> `HTTP 200`, no error banner
- **Browser QA:**
  - `/login` & `/register` returned `HTTP 200` and rendered cleanly with `0` console errors and `0` failed network requests.
  - `/cart` returned `HTTP 200` (`"Please sign in to view your saved cart."`).
  - `/checkout` enforced authentication (`GET /api/v1/auth/me` -> `401`, `POST /api/v1/auth/refresh` -> `401`, redirected to `/login`) with no CORS errors.
  - **Minor UI note on `/search`:** Duplicate Sort dropdown and `In stock` / `In stock only` filter rows appear in the filter form.
  - **Scope limitation:** `0` products/categories exist in the fresh `pk-groceries-staging` database (no fake business data was created), so live product detail pages and authenticated live order placement were not executed.

---

## 4. Live Admin Dashboard QA (`https://pk-groceries-admin-staging.onrender.com`)

- `/` redirected cleanly to `/login` (`HTTP 200`, `"Store sign in"`, `0` console errors, `0` failed API requests).
- Protected routes (`/orders`, `/products`, `/inventory`) all called `/api/v1/admin/*` and `/api/v1/auth/refresh` (receiving `HTTP 401`) and redirected unauthenticated users to `/login`, with `0` console errors.
- **UX note:** `/orders` and `/inventory` briefly render the admin shell chrome before the client-side `401` redirect to `/login` completes.
- **Scope limitation:** Admin login and authenticated CRUD/order/inventory operations were not executed on live staging because no admin user/seed data was provisioned and auth was not bypassed.

---

## 5. API & Database QA (`https://pk-groceries-api-staging.onrender.com`)

- `GET /api/health/ready` -> `HTTP 200` `{"status":"ready","database":"connected"}`
- `GET /api/v1/products` -> `HTTP 200` `{"items":[],"page":1,"pageSize":24,"total":0}`
- `GET /api/v1/categories` -> `HTTP 200` `[]`
- `GET /api/v1/store/checkout-config` -> `HTTP 200` `{"deliveryEnabled":false,"upiEnabled":false,"razorpayEnabled":false,"upiQrImageUrl":null,"deliveryChargePaise":null,"minimumOrderPaise":0,"freeDeliveryAbovePaise":null,"estimatedDeliveryText":null,"pickupEnabled":true,"serviceablePincodes":[],"payAtStoreEnabled":true}`
- `GET /api/v1/admin/orders` (no auth) -> `HTTP 401` `{"code":"UNAUTHORIZED","message":"Sign in is required."}`
- `GET /api/v1/store/settings` (no auth) -> `HTTP 401` `{"code":"UNAUTHORIZED","message":"Sign in is required."}`
- `POST /api/v1/auth/login` (invalid payload) -> `HTTP 400` `{"code":"BAD_REQUEST",...}`
- `GET /api/nonexistent-route-check` -> `HTTP 404` `{"code":"NOT_FOUND",...}`
- **CORS:** Verified `access-control-allow-origin` header for both `https://pk-groceries-web-staging.onrender.com` and `https://pk-groceries-admin-staging.onrender.com`.

---

## 6. Android Device QA

- `adb devices -l`: `0` attached Android devices.
- Physical-device APK installation and runtime QA were **not executed** (no device connected).

---

## 7. Notifications, Email, and Security/Payment Safety

- **Firebase Console (`https://console.firebase.google.com/`):** Signed in as `Nitin Maurya (nitinmaurya087@gmail.com)`; `0` Firebase projects exist. Push notifications remain disabled/unconfigured.
- **Brevo (`https://app.brevo.com/`):** Not signed in (still on Login + reCAPTCHA screen); `MAIL_TRANSPORT=console` remains active and no real customer emails are sent.
- **Payment & Order Safety (live verified):**
  - Razorpay Live: **Disabled** (`razorpayEnabled: false`)
  - UPI QR: **Disabled** (`upiEnabled: false`, `upiQrImageUrl: null`)
  - Delivery: **Disabled** (`deliveryEnabled: false`, `serviceablePincodes: []`)
  - Pickup & Pay at Store: **Enabled** (`pickupEnabled: true`, `payAtStoreEnabled: true`)
  - Non-GST invoices: Preserved in backend configuration
  - Secrets: Zero secrets committed to GitHub

---

## 8. Remaining Owner-Only Actions

1. **Install & test APK on Android device:** Download `https://expo.dev/artifacts/eas/Z9RXvj0kyEP8vYrwoHZ5xLnFo7CI3LRzPj0du96RouM.apk` on a physical Android phone and verify login, browsing, cart, checkout, and offline/timeout handling.
2. **Optional Free Notifications & Email:**
   - Sign in to **Brevo** (`https://app.brevo.com/`) in the browser pane to verify `nitinmaurya087@gmail.com` and generate a Free SMTP key (300 emails/day).
   - Authorize creating a **Firebase Spark (Free)** project in the already signed-in Firebase Console for FCM V1 push credentials.
3. **Production Readiness Inputs:** Provision the first real admin account and catalogue CSV on `pk-groceries-staging`, upload the genuine UPI QR image before enabling UPI, and review/merge PR #1 (`https://github.com/nitinmaurya087-design/PK-Groceries/pull/1`) when ready.
