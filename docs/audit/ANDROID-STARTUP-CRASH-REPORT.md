# Android Startup Crash Investigation Report — PK Groceries

Generated: 2026-12-06

## Status

- **Crash Reproduction on Physical Device**: **BLOCKED** — `adb devices -l` returned `List of devices attached` (no physical Android device connected to this Mac).
- **APK Inspection**: **VERIFIED** (Build `f04c25e3-645d-43ed-bb17-e558324394a6`)
- **New Preview APK Rebuild**: **NOT EXECUTED** (waiting for actual `adb logcat` crash stack trace before applying a fix and rebuilding)

---

## 1. Device & Crash Log Status

- **Device Model / Android Version**: Not available (`adb devices -l` returned empty).
- **Exact Crash Log**: Not yet captured. `/Users/nitinmaurya/Desktop/pkgroceries-crash.txt` exists at `0` bytes, and no physical device is connected to run `adb logcat -c` / `adb logcat -d -v time`.

---

## 2. APK Verification (`f04c25e3-645d-43ed-bb17-e558324394a6`)

Inspected the downloaded artifact (`https://expo.dev/artifacts/eas/QeoRewtSjcH-mjbfVHSfOp5FmqEwAtuWjaJsQsw07UM.apk`, `64 MiB` / `67,514,653` bytes):

- **Package / Version**: `in.pkgroceries.customer`, `version: 0.1.0`, `sdkVersion: 53.0.0`, `androidGradlePluginVersion: 8.8.2`
- **Assets**: `assets/app.config` (`466` bytes), `assets/index.android.bundle` (`1,679,976` bytes Hermes bytecode), `classes.dex` (`7.69 MB`), `classes2.dex` (`9.93 MB`)
- **Native Libraries (`lib/`)**: Includes `arm64-v8a`, `armeabi-v7a`, and `x86` (`libreactnative.so`, `libhermes.so`, `libexpo-modules-core.so`, `librnscreens.so`, `libreact_codegen_rnscreens.so`, `libreact_codegen_safeareacontext.so`, `libappmodules.so`).
- **Signing**: Signed with APK Signature Scheme v2/v3 via EAS remote keystore `Build Credentials F0MFZxkktf` (`keytool -printcert -jarfile` reports `Not a signed jar file` because v1 JAR signing is omitted on modern APKs).

---

## 3. Static Diagnostics (`expo-doctor` & API Configuration)

Running `npx --yes expo-doctor` in `apps/mobile` passed `15/18` checks and flagged 3 potential issues (cannot be confirmed as the startup crash cause until `adb logcat` is captured):

1. **Missing direct peer dependency `expo-constants`** (required by `expo-router`): `expo-doctor` warns _"Your app may crash outside of Expo Go without this dependency. Native module peer dependencies must be installed directly."_
2. **Version mismatches**: `react-native@0.79.5` (expected `0.79.6`), `typescript@5.9.3` (expected `~5.8.3`).
3. **Direct `expo-modules-autolinking` entry** in `apps/mobile/package.json` (added to resolve pnpm symlink autolinking).
4. **API URL (`apps/mobile/lib/api.ts`)**: `process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'`. `build.preview` in `apps/mobile/eas.json` has no `EXPO_PUBLIC_API_URL` configured, so requests on a physical phone target `localhost:4000` (failing with network errors rather than reaching staging, though `HomeScreen` catches fetch errors).

---

## 4. Investigation of Android Warning

> _"Unable to find information for this app. Please use it with caution."_

- This is an **expected Android Play Protect / Package Installer sideloading warning** for an internal (`distribution: "internal"`) APK installed outside Google Play Store and signed with a newly created keystore that has no Play Store provenance yet. It is **not** a signing error and does **not** cause the app to crash on launch.

---

## 5. Next Steps Required From Owner

Connect the physical Android phone to this Mac with **USB debugging** enabled (and accept the RSA authorization prompt), then either tell Antigravity to capture the logs or run:

```sh
adb devices -l
adb logcat -c
# Tap "PK Groceries" on the phone to reproduce the crash, then run:
adb logcat -d -v time | grep -E "FATAL EXCEPTION|AndroidRuntime|ReactNative|ExpoModules|SoLoader|UnsatisfiedLinkError|ClassNotFoundException|NoClassDefFoundError"
```
