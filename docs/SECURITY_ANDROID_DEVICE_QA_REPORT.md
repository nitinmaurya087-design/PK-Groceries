# PK Groceries — Dependency Security & Android Physical Device QA Report

Date: 2026-12-06  
Repository: `/Users/nitinmaurya/PK-Groceries`

---

## 1. Dependency Security (`pnpm audit --prod`)

### 1.1 Before / After Advisory Counts

| Metric                      | Baseline | Final | Delta |
| --------------------------- | -------- | ----- | ----- |
| Total production advisories | 30       | 30    | 0     |
| Critical                    | 0        | 0     | 0     |
| High                        | 23       | 23    | 0     |
| Moderate                    | 7        | 7     | 0     |
| Low / Info                  | 0        | 0     | 0     |

- Audited dependency tree: `711` production dependencies, `90` optional dependencies (`801` total).
- `pnpm -r outdated --compatible` returned **0** compatible production package updates (only `eslint (dev)` at `9.39.5`).

### 1.2 Upgrade Assessment & Why No Mutations Were Applied

Every one of the 30 advisories has its patched version on a **higher major version** than the currently installed semver range. Per project safety rules (_do not blindly upgrade NestJS, Zod, or Expo major versions_, and avoid breaking transitive APIs via forced major overrides), **no `package.json` or `pnpm-lock.yaml` mutations were applied**.

| Package        | Severity (Count)        | Installed / Spec       | Patched Version         | Dependency Path(s)                                                           | Reason Not Upgraded                                              |
| -------------- | ----------------------- | ---------------------- | ----------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `@nestjs/core` | Moderate (1)            | `10.4.22` (`^10.4.15`) | `>=11.1.18`             | `apps/api` (`@nestjs/core`, `@nestjs/platform-express`, `@nestjs/throttler`) | Major upgrade (`10.x -> 11.x`)                                   |
| `zod`          | High (1)                | `3.24.x` (`^3.24.1`)   | `>=4.6.6`               | `apps/api`, `apps/mobile`, `packages/shared`                                 | Major upgrade (`3.x -> 4.x`)                                     |
| `deepmerge-ts` | High (1)                | `<8.0.0`               | `>=8.0.0`               | `packages/database > @prisma/client > prisma > @prisma/config`               | Major upgrade (`<8 -> 8.x`) inside Prisma CLI/config             |
| `tar`          | High (18), Moderate (1) | `7.x`                  | `>=8.0.0` / `>=8.0.2`   | `apps/mobile > expo@53.0.27 > @expo/cli@0.24.24`                             | Major upgrade (`7.x -> 8.x`); Expo CLI build-time tool only      |
| `glob`         | Moderate (2)            | `10.x`                 | `>=13.0.7` / `>=14.0.6` | `apps/mobile > expo > @expo/cli > @expo/config / sucrase`                    | Major upgrade (`10.x -> 13/14.x`); Expo CLI build-time tool only |
| `minimatch`    | Moderate (2)            | `9.x/10.x`             | `>=11.0.1` / `>=11.0.8` | `apps/mobile > expo > @expo/cli > glob`                                      | Major upgrade (`<11 -> 11.x`); Expo CLI build-time tool only     |
| `image-size`   | High (2)                | `1.2.1` (`^1.0.2`)     | `>=2.0.3`               | `apps/mobile > expo > react-native > metro@0.82.5`                           | Major upgrade (`1.x -> 2.x`); Metro asset bundler only           |
| `uuid`         | Moderate (1)            | `7.0.3` (`^7.0.3`)     | `>=11.1.1`              | `apps/mobile > expo > @expo/cli > @expo/config-plugins > xcode@3.0.1`        | Major upgrade (`7.x -> 11.x`); iOS `xcode` config plugin only    |

### 1.3 Risk Context for Unresolved Advisories

- **26 of 30** advisories (`tar` x19, `glob` x2, `minimatch` x2, `image-size` x2, `uuid` x1) exist exclusively in `apps/mobile` (`expo@53.0.27` CLI/Metro/Xcode tooling) and are not shipped in the NestJS API, Next.js web/admin servers, or Android runtime JS bundle.
- **1 of 30** (`deepmerge-ts`) is inside Prisma's `@prisma/config` CLI dependency.
- **2 of 30** (`@nestjs/core`, `zod`) are direct dependencies intentionally held on NestJS 10 and Zod 3 until a planned major-version migration.

---

## 2. Android Physical Device QA

### 2.1 Execution Summary

- **Command executed (once):** `adb devices -l` (using `/opt/homebrew/bin/adb`)
- **Output observed:**
  ```text
  List of devices attached
  ```
- **Status:** **BLOCKED** — No authorized Android physical device (or emulator) was connected at execution time.
- **Skipped / Not Executed:** APK installation, startup verification, navigation/permission/screen rendering checks, and `adb logcat` capture could not run without a connected device. Backend-dependent workflows remain out of scope because HTTPS staging configuration is postponed.

### 2.2 Preserved Build Identity (Unchanged)

- Package: `in.pkgroceries.customer`
- Prior EAS preview APK build ID: `d95c5a6f-badc-447a-a65e-d1cf5f0dfc67`
- EAS project ID: `cccc1cdf-8017-430b-85bd-ad027a7d805e`
- Keystore: `Build Credentials F0MFZxkktf`

### 2.3 Exact USB Debugging Setup Steps (To Unblock)

1. On the Android phone, open **Settings → About phone** and tap **Build number** 7 times until **Developer options** is enabled.
2. Open **Settings → System → Developer options** (or **Settings → Developer options**) and enable **USB debugging**.
3. Connect the phone to the Mac using a data-capable USB cable (avoid charge-only cables) and switch USB mode to **File Transfer / MTP** if prompted.
4. Unlock the phone screen and tap **Allow** on the _"Allow USB debugging?"_ RSA fingerprint prompt (check **Always allow from this computer**).
5. Verify connection from Terminal:
   ```bash
   adb devices -l
   ```
   Confirm the device appears with status `device` (not `unauthorized` or `offline`).
6. Once authorized, verify the APK build matches the current `apps/mobile` code, install it (`adb install -r <path-to-apk>`), launch `in.pkgroceries.customer`, and capture `adb logcat` output.
