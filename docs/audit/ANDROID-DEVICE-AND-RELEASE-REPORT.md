# Android Device & Release Report — PK Groceries

Updated: 2026-12-06

## Configuration & Root-Cause Fix

- **App Identity (`apps/mobile/app.json`)**: `PK Groceries`, slug `pk-groceries`, scheme `pkgroceries`, version `0.1.0`, Android package `in.pkgroceries.customer`, EAS projectId `cccc1cdf-8017-430b-85bd-ad027a7d805e`, owner `nit3iitr`.
- **Root Cause of Previous Gradle Failure (`f20fb33e-a867-4add-a6df-f9140b227cb5`)**:
  - `expo-modules-autolinking` (`config.js`) failed silently when loading `apps/mobile/node_modules/expo/react-native.config.js` because `expo-modules-autolinking` was not linked in `apps/mobile/node_modules`, causing `PackageList.java` to fall back to `import expo.core.ExpoModulesPackage;` instead of `import expo.modules.ExpoModulesPackage;`.
  - **Fix**: Added `"expo-modules-autolinking": "~2.1.15"` to `apps/mobile/package.json` `devDependencies` (preserving `app.json`, project ID, package ID, Expo SDK 53, React Native 0.79.5, and remote keystore `Build Credentials F0MFZxkktf`).

## Build Verification — **VERIFIED**

- **Local Expo Export (`pnpm --filter @pk-groceries/mobile build`)**: **VERIFIED** (`expo export --platform android`, 971 modules).
- **EAS Preview APK (`f04c25e3-645d-43ed-bb17-e558324394a6`)**: **VERIFIED (`FINISHED`)**
  - **Build Duration**: `566,705 ms`
  - **Profile / Distribution**: `preview` / `INTERNAL`
  - **Package / Version**: `in.pkgroceries.customer`, `version: 0.1.0`, `appBuildVersion: 1`, `sdkVersion: 53.0.0`
  - **APK Artifact URL**: `https://expo.dev/artifacts/eas/QeoRewtSjcH-mjbfVHSfOp5FmqEwAtuWjaJsQsw07UM.apk`
  - **APK File Size**: `67,514,653` bytes (~64.4 MiB)
- **Production AAB (`production` profile)**: **NOT EXECUTED** (deferred until physical device QA passes and `EXPO_PUBLIC_API_URL` is set to production HTTPS).

## Physical Android Device QA — **BLOCKED**

- `adb devices -l` returned an empty attached device list (`List of devices attached`).
- **Owner Manual QA Checklist (Run on Physical Android Device)**:
  1. Enable **Settings -> Developer options -> USB debugging** on the Android device, connect via USB, and confirm with `adb devices -l`.
  2. Download the preview APK (`67,514,653` bytes, `in.pkgroceries.customer`, `v0.1.0`) from `https://expo.dev/artifacts/eas/QeoRewtSjcH-mjbfVHSfOp5FmqEwAtuWjaJsQsw07UM.apk` and install via `adb install -r <apk-file>`.
  3. Verify **App Launch & Auth**: cold launch, signup, login, logout, and session persistence across app kill/relaunch.
  4. Verify **Browsing & Discovery**: home, categories, product details, variants, search, and filters.
  5. Verify **Cart, Wishlist & Addresses**: add/update/remove cart items, wishlist toggle, add/edit/select address, and delivery charge / minimum-order calculation.
  6. Verify **Checkout & Orders**: place a `COD` / `PICKUP` test order (no live Razorpay payment), view order history & order detail status, and check profile screen.
  7. Verify **Resilience & Logs**: toggle airplane mode / network loss to confirm error & loading states, and capture `adb logcat` for any crashes or unhandled rejections.
