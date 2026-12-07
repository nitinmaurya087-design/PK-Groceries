# PK Groceries — Website, Admin & Mobile Integration Audit

Audit Date: 2026-12-06

## 1. Customer Website (`apps/web`) — `IMPLEMENTED_AND_VERIFIED`

- **Routes (`17` App Router pages)**: `/`, `/categories`, `/search`, `/products/[slug]`, `/cart`, `/checkout`, `/login`, `/register`, `/account`, `/account/addresses`, `/account/support`, `/orders`, `/orders/[id]`, `/wishlist`, `/about`, `/contact`.
- **API Integration**: Uses real NestJS API endpoints and PostgreSQL data (`API_URL` / `NEXT_PUBLIC_API_URL`, defaulting to `http://localhost:4000` in dev). No mock database or fake checkout state.
- **UI Gaps Found**:
  - `apps/web/app/page.tsx` and `apps/web/app/search/page.tsx` still render placeholder `🥬` emoji cards instead of `ProductImage` thumbnails (while `/products/[slug]` renders uploaded images).
  - `apps/web/app/about/page.tsx` and `apps/web/app/contact/page.tsx` contain static store copy that must be verified by the owner before launch.

## 2. Admin Dashboard (`apps/admin`) — `IMPLEMENTED_AND_VERIFIED`

- **Routes (`13` pages)**: `/login`, `/dashboard`, `/products`, `/orders`, `/inventory`, `/purchases`, `/pos`, `/coupons`, `/crm`, `/reports`, `/settings`, `/staff`, `/`.
- **API Integration**: Uses `ADMIN_API_URL` and HttpOnly `pk_session` cookie authentication (`sessionStorage` token check verified in Playwright E2E). Covers products, categories, variants, image upload, CSV import, refunds, delivery settings, POS, suppliers, and CRM.

## 3. Android Mobile App (`apps/mobile`) — `BLOCKED_BY_PHYSICAL_DEVICE`

- **Routes (`16` Expo Router screens)**: Tabs (`index`, `categories`, `cart`, `profile`), `products/[slug]`, `search`, `wishlist`, `checkout`, `addresses`, `orders/index`, `orders/[id]/index`, `notifications`, `auth/login`, `auth/register`.
- **API Integration (`apps/mobile/lib/api.ts`)**: Uses `EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'` and `expo-secure-store` for token persistence.
- **Critical Startup Crash & Build Findings**:
  - EAS preview APK `f04c25e3-645d-43ed-bb17-e558324394a6` (`67.51 MB`, `in.pkgroceries.customer`) built cleanly after adding `expo-modules-autolinking` to `apps/mobile/package.json`, but **crashes immediately on launch on the owner's physical phone**.
  - **Root Cause Status**: Unconfirmed — `adb devices -l` is empty and `/Users/nitinmaurya/Desktop/pkgroceries-crash.txt` is `0` bytes.
  - **Static Suspects (`npx expo-doctor`)**: Missing direct peer dependency **`expo-constants`** (required by `expo-router`: _"Your app may crash outside of Expo Go without this dependency"_), `react-native@0.79.5` vs `0.79.6`, and `eas.json` `preview` profile omitting `EXPO_PUBLIC_API_URL` (leaving `http://localhost:4000` baked into the APK).
  - **Play Protect Warning**: _"Unable to find information for this app. Please use it with caution."_ is standard for sideloaded internal APKs not distributed via Google Play Store.
