# PK Groceries — Owner Available Details Execution Report

Date: 2026-12-06  
Repository: `/Users/nitinmaurya/PK-Groceries`

---

## 1. Status Overview

| Workstream                                              | Status                         | Summary                                                                                                                                                                         |
| ------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner Business Profile & Contact Details                | COMPLETE                       | Verified owner details configured across shared constants, Admin Settings, Web Contact, `.env.example`, and non-GST PDF invoices                                                |
| `StoreSettings(id=1)` & Pincode `227813`                | COMPLETE                       | Validated via `deliverySettingsSchema` and persisted in staging `pk_groceries` DB (`deliveryEnabled: false`, `pickupEnabled: true`)                                             |
| GST Non-Registration Handling                           | COMPLETE                       | Explicitly configured as non-GST (`BUSINESS_GST_REGISTERED=false`); ordinary non-GST PDF invoices enabled; missing GSTIN no longer flagged as incomplete                        |
| UPI QR Asset Inspection                                 | PARTIALLY COMPLETE             | No UPI QR image found in repo/uploads; `upiEnabled` kept `false` and exact upload/config path documented                                                                        |
| Masked Admin Authorization Audit                        | PARTIALLY COMPLETE             | Read-only masked report produced for all 3 active `ADMIN` accounts; no accounts modified or deleted                                                                             |
| Dependency Security & Expo Doctor                       | PARTIALLY COMPLETE             | `expo-doctor` now **20/20** (`@expo/dom-webview@~58.0.2` aligned); `pnpm audit --prod` remains at **3** upstream advisories (`1` high `deepmerge-ts`, `2` moderate `minimatch`) |
| Hosting Preparation (Vercel & Render)                   | PARTIALLY COMPLETE             | Env templates, CORS/trusted-host/cookie rules, and deployment checklist prepared; deployment **NOT** executed (awaiting authorization)                                          |
| Android Physical Device QA                              | BLOCKED — OWNER INPUT REQUIRED | Phone disconnected and USB debugging not enabled; exact USB debugging setup steps provided; no APK installed or rebuilt                                                         |
| External Services (Razorpay, SMTP, WhatsApp, Expo Push) | BLOCKED — OWNER INPUT REQUIRED | Existing adapters preserved; no credentials fabricated, no transactions or test messages sent                                                                                   |

---

## 2. Owner Information Configured

- **Store Name:** `PK Groceries`
- **Owner Name:** `Ghanshyam Maurya`
- **Address:** `Musafirkhana, Amethi, Uttar Pradesh, India`
- **Opening Hours:** `6:00 AM–10:00 PM` (`06:00` – `22:00`)
- **Currency & Timezone:** `INR` / `Asia/Kolkata`
- **Support Phone:** `+91 8317010462` (updated in `packages/shared/src/index.ts`, `apps/web/app/contact/page.tsx`, `apps/admin/app/settings/page.tsx`, and `apps/api/src/pdf-invoice.ts`)
- **Support Email:** `nitinmaurya087@gmail.com`
- **GST Status:** Not GST registered

---

## 3. `StoreSettings(id=1)` Read-Back & Pincode Handling

- Inspected `StoreSettings(id=1)` in `pk_groceries`, preserved existing values, validated with `deliverySettingsSchema`, and added supplied pincode `227813` while keeping `deliveryEnabled: false` until delivery fees, minimum order, and return policy are confirmed.
- **PostgreSQL Read-Back Result:**
  ```json
  {
    "id": 1,
    "serviceablePincodes": ["227813"],
    "deliveryChargePaise": 0,
    "minimumOrderPaise": 0,
    "freeDeliveryAbovePaise": 10000,
    "estimatedDeliveryText": "Same day 6 AM - 10 PM",
    "pickupEnabled": true,
    "deliveryEnabled": false,
    "updatedAt": "2026-12-06T15:57:50.706Z"
  }
  ```

---

## 4. GST Non-Registration Handling

- Updated `apps/api/src/pdf-invoice.ts` (`InvoiceBusinessConfig.gstRegistered`) and `apps/api/src/config-readiness.ts`:
  - When `BUSINESS_GST_REGISTERED` is `'false'` (or unset without a `BUSINESS_GSTIN`), `gstRegistered` is `false` and `gstReady` is `false`.
  - Ordinary invoices render with header `ORDER INVOICE (NON-GST)`, store name `PK Groceries`, address `Musafirkhana, Amethi, Uttar Pradesh, India`, and support contact `+91 8317010462 | nitinmaurya087@gmail.com` — never falsely labelled as `TAX INVOICE`.
  - Readiness reporting (`gstInvoice`) reports `configured: true`, `mode: "non-gst"`, `missingVariables: []`, `invalidVariables: []`.
- Verified by unit tests in `apps/api/src/pdf-invoice.test.ts` and `apps/api/src/config-readiness.test.ts`.

---

## 5. UPI QR Asset Status

- Inspected `apps/api/uploads/products/` (contains only a 12-byte test placeholder `b96e766d-b055-4d1a-a558-6a12e7c36cde.png`), `apps/web/public/`, and `apps/admin/public/`.
- **Result:** No owner UPI QR image file was found in the repository.
- **Handling:** `UPI_QR_IMAGE_URL` remains unset (`upiEnabled: false` in `StoreController.checkoutConfig`).
- **To Enable:** Upload the owner's UPI QR PNG/JPEG via Admin (`POST /api/v1/admin/uploads/product-image`) or host it over HTTPS and set `UPI_QR_IMAGE_URL` in `.env` / deployment secrets.

---

## 6. Masked Admin Authorization Report

| Account ID                  | Name               | Masked Email             | Masked Phone    | Role    | Active | Authorization Evidence                                                          |
| --------------------------- | ------------------ | ------------------------ | --------------- | ------- | ------ | ------------------------------------------------------------------------------- |
| `cmx9zm48a0000rwgl5g69ihn4` | PK Groceries Admin | `a***@pkgroceries.local` | `********0000`  | `ADMIN` | `true` | Seeded initial admin (`pk_groceries`); awaiting owner email update/confirmation |
| `cmxamc7n80000rwngu1el8v8d` | API Test Admin     | `a***@example.invalid`   | `*********9356` | `ADMIN` | `true` | Created during prior API test run; awaiting owner confirmation to deactivate    |
| `cmxbf1cnr0000rw0tkk41zyru` | API Test Admin     | `a***@example.invalid`   | `*********8909` | `ADMIN` | `true` | Created during prior API test run; awaiting owner confirmation to deactivate    |

No admin accounts were modified, reset, or deactivated.

---

## 7. Security Remediation & Expo Doctor Result

- **Expo Doctor:** Aligned optional peer `@expo/dom-webview@~58.0.2` in `apps/mobile/package.json` (`optionalDependencies`) per SDK 58 `bundledNativeModules.json`. Result: **`20/20 checks passed. No issues detected!`**
- **Remaining `pnpm audit --prod` Advisories (3 Total: 1 High, 2 Moderate):**
  1. `deepmerge-ts` (`<8.0.0 -> >=8.0.0`, **High**) under `packages/database > @prisma/client > prisma > @prisma/config@6.19.3`: Upstream `@prisma/config@7.10.1` uses `deepmerge-ts@8.0.2`, which requires a major Prisma 6 → 7 migration. Held on Prisma `6.19.3` to preserve database/migration stability without blind overrides.
  2. `minimatch` (`<11.0.1` & `<=11.0.7`, **2 Moderate**) under `apps/mobile > expo@58.1.1 > @expo/fingerprint@0.22.0`: Upstream `@expo/fingerprint@0.22.0` pins `minimatch: ^10.2.6` (build-time CLI tooling only, not shipped in Android runtime).

---

## 8. Hosting Preparation Status

- **Prepared:** `.env.example`, `docker-compose.staging.yml`, and `docs/DEPLOYMENT_CHECKLIST.md` cover Customer Web (Vercel), Admin Panel (Vercel), NestJS API (Render/Docker), PostgreSQL `DATABASE_URL`, `CORS_ORIGINS`, `TRUSTED_HOSTS`, `SESSION_COOKIE_SAME_SITE`, `BUSINESS_GST_REGISTERED=false`, and Android `EXPO_PUBLIC_API_URL`.
- **Not Executed:** No remote services created or deployed because staging deployment authorization has not been granted yet.

---

## 9. Android Connection Instructions

Physical-device QA is **BLOCKED — OWNER INPUT REQUIRED** (device disconnected, USB debugging disabled; ADB not polled; no APK installed or rebuilt):

1. Open **Settings → About phone** and tap **Build number** 7 times to unlock **Developer options**.
2. Open **Settings → System → Developer options** (or **Settings → Developer options**) and enable **USB debugging**.
3. Connect the Android phone via a data-capable USB cable in **File Transfer / MTP** mode.
4. Unlock the screen and tap **Allow** (check _Always allow from this computer_) on the RSA fingerprint dialog.
5. Verify in Terminal with `adb devices -l` that the device shows status `device` (not `unauthorized`).

---

## 10. Pending External Services & Exact Actions Requiring New Owner Approval

- **Still Pending Credentials:** Razorpay (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`), SMTP (`SMTP_WEBHOOK_URL`, `SMTP_FROM` / SMTP relay), WhatsApp Cloud (`WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`), Expo Push (`EXPO_ACCESS_TOKEN` / FCM for standalone APK), and optional S3/R2 storage.
- **Still Pending Business Inputs:** Delivery fee, minimum order value, free-delivery threshold, return/cancellation policy, UPI QR image upload, and real product catalogue.
- **Actions Requiring Explicit New Owner Approval:**
  1. Staging deployment to Vercel (Web + Admin) and Render (API) + building fresh Android APK with live HTTPS `EXPO_PUBLIC_API_URL`.
  2. Deactivating/removing the 2 prior `API Test Admin` accounts (`cmxamc7n80000rwngu1el8v8d`, `cmxbf1cnr0000rw0tkk41zyru`).
  3. Sending owner test push/email/WhatsApp messages and running Razorpay test transactions.
  4. Final production cutover.

---

## 11. Verification Evidence

- `pnpm format:check`: **Passed**
- `pnpm typecheck`: **8/8** packages passed (including `@pk-groceries/mobile` after removing obsolete `expo-router/types` from `apps/mobile/tsconfig.json`)
- `pnpm lint`: **6/6** packages passed
- `pnpm test`: **40/40** unit/integration tests passed (`database` 4, `shared` 5, `api` 23, `web` 2, `admin` 3, `mobile` 3)
- `pnpm build`: **6/6** packages built (including Android SDK 58 `.hbc` export)
- `pnpm test:e2e`: **3/3** Playwright Chromium journeys passed (`29.8s`) against isolated `pk_groceries_e2e`
- `npx expo-doctor`: **20/20** checks passed
- `pnpm audit --prod`: **3** vulnerabilities (`1` high, `2` moderate)
- `prisma validate` & `prisma migrate status`: valid, **11** migrations up to date on both `pk_groceries_e2e` and `pk_groceries`
- `curl -s http://localhost:4000/api/health/ready`: `{"status":"ready","database":"connected"}`
