# PK Groceries — Phase 2 Android Implementation Report

## 1. Executive Summary

Phase 2 focused on resolving Android startup/compatibility issues and completing missing backend integrations in `apps/mobile` (`@pk-groceries/mobile`, package `in.pkgroceries.customer`, version `0.1.0`), verifying all workspace quality gates and Android export, generating a new EAS preview APK, and performing static APK inspection.

- **Workspace Quality Gate & Android Export**: Passed (`pnpm format`, `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm --filter @pk-groceries/mobile build` — 971 modules exported, Hermes bundle `entry-d95d60837ded1cf33e853c4f3dfc0e7e.hbc` at `2.79 MB`).
- **New EAS Android Preview Build**: `FINISHED` — Build ID `d95c5a6f-badc-447a-a65e-d1cf5f0dfc67`
  - **APK URL**: `https://expo.dev/artifacts/eas/dqn8kFf-tnRXyAf7CkUwBgYMXRZFHU4Q7PkLqkdj0mw.apk`
  - **EAS Project ID preserved**: `cccc1cdf-8017-430b-85bd-ad027a7d805e` (`@nit3iitr/pk-groceries`)
  - **Keystore preserved**: `Build Credentials F0MFZxkktf` (default)
- **Physical Device Verification**: **BLOCKED** — `adb devices -l` returned `List of devices attached` (no physical Android device connected to capture runtime logcat or verify on-device launch).

---

## 2. Startup & Dependency Investigation

### Root Cause & Fixes Applied

- **`expo-constants` missing direct dependency**: `expo-doctor` flagged `expo-constants` as a missing direct peer dependency required by `expo-router` (`~5.1.0`).
  - Installed via `npx --yes expo install expo-constants` in `apps/mobile`, adding `expo-constants` `~17.1.8` to `apps/mobile/package.json` and updating `pnpm-lock.yaml`.
- **`expo-doctor` Score**: Improved from `15/18` to `16/18`.
  - Remaining 2 non-blocking warnings intentionally retained:
    1. `expo-modules-autolinking` (`~2.1.15`) in `devDependencies` — required for pnpm EAS Gradle autolinking (`PackageList.java` / `ExpoModulesPackage`).
    2. `react-native@0.79.5` (vs `0.79.6`) and `typescript@5.9.3` (vs `~5.8.3`) — intentionally not upgraded to preserve monorepo stability.

---

## 3. Mobile Networking, Screens & Backend Integrations Completed

1. **Network Timeout & Error Hardening (`apps/mobile/lib/api.ts`)**
   - Added `REQUEST_TIMEOUT_MS = 15_000` with `AbortController` via `fetchWithTimeout`.
   - Returns clear timeout and offline error messages instead of hanging indefinitely or leaking raw network errors.
   - Preserved `EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'` and `SecureStore` token/refresh handling.

2. **Cart Variant Support (`apps/mobile/app/(tabs)/cart.tsx`)**
   - Added `variantId` and `variant` (`name`, `pricePaise`, `stockQty`) display, variant-aware subtotal calculation, variant-aware stock caps, and `PATCH`/`DELETE` payload support.

3. **Checkout Variant Stock & Pricing (`apps/mobile/app/checkout.tsx`)**
   - Updated `subtotal` and `available` stock checks to use `item.variant?.pricePaise ?? item.product.pricePaise` and `item.variant?.stockQty ?? item.product.stockQty`.

4. **Order Cancellation & Refund Display (`apps/mobile/app/orders/[id]/index.tsx`)**
   - Added `refundedPaise` display and `variantName` line-item display.
   - Added a `Cancel order` action (`POST /v1/orders/:id/cancel`) for `PENDING` and `CONFIRMED` orders with busy/error state handling and automatic order refresh.

---

## 4. Files Changed

- `apps/mobile/package.json` — Added `expo-constants` `~17.1.8`
- `pnpm-lock.yaml` — Updated lockfile for `expo-constants`
- `apps/mobile/lib/api.ts` — Added `REQUEST_TIMEOUT_MS` (`15_000`) `AbortController` via `fetchWithTimeout`
- `apps/mobile/app/(tabs)/cart.tsx` — Added variant display, subtotal, stock cap, and `PATCH`/`DELETE` payload support
- `apps/mobile/app/checkout.tsx` — Updated `subtotal` and `available` stock checks for variants
- `apps/mobile/app/orders/[id]/index.tsx` — Added `refundedPaise`, `variantName`, and `Cancel order` (`POST /v1/orders/:id/cancel`)
- `docs/PHASE_2_ANDROID_IMPLEMENTATION_REPORT.md` — This report

---

## 5. Verification Results

### Local Quality Gate & Android Export (`task-1311`)

- `pnpm format` — Passed
- `pnpm format:check` — Passed
- `pnpm typecheck` — Passed
- `pnpm lint` — Passed
- `pnpm test` — Passed
- `pnpm --filter @pk-groceries/mobile build` (`expo export --platform android`) — Exited `0`, exported 971 modules, Hermes bundle `entry-d95d60837ded1cf33e853c4f3dfc0e7e.hbc` (`2.79 MB`).

### EAS Android Preview Build

- **Build ID**: `d95c5a6f-badc-447a-a65e-d1cf5f0dfc67`
- **Profile**: `preview` (`buildType: "apk"`, `sdkVersion: "53.0.0"`, `appIdentifier: "in.pkgroceries.customer"`, `appVersion: "0.1.0"`, `appBuildVersion: "1"`)
- **Status**: `FINISHED` (duration: ~581s)
- **Fingerprint**: `4adb1989b9fc3755ef12a063c48b203dca0a91f3`
- **Artifact**: `https://expo.dev/artifacts/eas/dqn8kFf-tnRXyAf7CkUwBgYMXRZFHU4Q7PkLqkdj0mw.apk`

### Static APK Inspection

Downloaded and inspected `dqn8kFf-tnRXyAf7CkUwBgYMXRZFHU4Q7PkLqkdj0mw.apk` (`64 MB`):

- `META-INF/com/android/build/gradle/app-metadata.properties` (`56` bytes)
- `classes.dex` (`7,694,312` bytes) and `classes2.dex` (`9,933,476` bytes)
- `lib/arm64-v8a/`: `16` native `.so` libraries including `libexpo-modules-core.so`, `libhermes.so`, `libhermestooling.so`, and `libreactnative.so`
- `assets/app.config` (`466` bytes)
- `assets/index.android.bundle` (`1,682,316` bytes)
- Temporary downloaded `.apk` file was removed after inspection.

### Physical Device QA

- `adb devices -l` output: `List of devices attached` (empty)
- **Status**: **BLOCKED** — No physical Android device or emulator was connected during this session, so on-device installation, startup verification, and `adb logcat` inspection remain unverified.

---

## 6. Remaining Owner Actions & Next Phase

1. **Configure `EXPO_PUBLIC_API_URL` for Preview/Production Builds**: `build.preview` in `apps/mobile/eas.json` currently has no `EXPO_PUBLIC_API_URL` configured (defaults to `http://localhost:4000`). Set `EXPO_PUBLIC_API_URL` to your HTTPS staging/production API URL in `eas.json` or EAS Environment Variables before distributing to physical devices.
2. **Physical Android Device QA**: Install `https://expo.dev/artifacts/eas/dqn8kFf-tnRXyAf7CkUwBgYMXRZFHU4Q7PkLqkdj0mw.apk` on a physical Android device (or connect via USB with `adb`) to confirm startup stability and capture `adb logcat` if any issue occurs.
3. **Recommended Next Phase**: **Phase 3 — Physical Android Device QA, Staging/Production URL Wiring (`EXPO_PUBLIC_API_URL`), Live Razorpay & Notification Verification, and Final Release Sign-off.**
