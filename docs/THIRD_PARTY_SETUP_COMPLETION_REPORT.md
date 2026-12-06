# PK Groceries — Third-Party Platform Setup Completion Report

Date: 2026-12-06  
Repository: `https://github.com/nitinmaurya087-design/PK-Groceries` (local `/Users/nitinmaurya/PK-Groceries`; `origin/main` at `7b71b48` with uncommitted local enhancements)

---

## 1. Platform Summary Matrix

| Platform                      | Account / Project Found or Created                                                                                                                                                               | Setup Status                                                                                | Verified?                 | Costs / Approval / Login Needed                                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A. Render**                 | Signed in (`My Workspace`, `tea-dbipo0rbc2fs73b015r0`, `Hobby` plan). Existing services: `realtime-api`, `realtime-db`, `leadpilot-backend`. No `pk-groceries` service yet.                      | Inspection complete; `render.yaml` Blueprint prepared in repo                               | Yes (browser)             | Confirm Free-tier Postgres slot/30-day expiry (or paid Postgres ~$7/mo if `realtime-db` uses the Free slot), target region (`oregon`), and GitHub push before deploying                          |
| **B. Expo / EAS**             | Signed in (`nit3iitr` / `nitinmaurya087@gmail.com`). Project `pk-groceries` (`cccc1cdf-8017-430b-85bd-ad027a7d805e`), Android `in.pkgroceries.customer`, Keystore `Build Credentials F0MFZxkktf` | Project, Android package, keystore, and SDK 58 config verified; FCM V1 key pending Firebase | Yes (browser + `eas-cli`) | Upload FCM V1 service account key after Firebase setup; no paid plan required                                                                                                                    |
| **C. Firebase**               | Not inspected yet (redirected to Google Sign-In `accounts.google.com`)                                                                                                                           | Blocked on user Google login                                                                | No                        | Sign in to `https://console.firebase.google.com` in the browser pane                                                                                                                             |
| **D. Brevo**                  | Not inspected yet (redirected to `https://login.brevo.com`)                                                                                                                                      | Blocked on user Brevo login                                                                 | No                        | Sign in to `https://app.brevo.com` in the browser pane, verify sender `nitinmaurya087@gmail.com`, and enter SMTP/API credentials privately                                                       |
| **E. Vercel**                 | CLI signed in (`nitinmaurya087-design` / `nitinmaurya087-designs-projects`, `Hobby` plan, 12 existing projects, no `pk-groceries` projects). Browser redirected to `https://vercel.com/login`    | CLI & repo state inspected; browser login needed for dashboard                              | Partial (CLI verified)    | Sign in to `https://vercel.com/dashboard` in browser; confirm Hobby non-commercial staging vs Pro ($20/user/mo) for commercial production; authorize GitHub push of local code before connecting |
| **F. Razorpay**               | Not inspected yet (redirected to `https://accounts.razorpay.com`)                                                                                                                                | Blocked on user Razorpay login / KYC                                                        | No                        | Sign in / complete KYC at `https://dashboard.razorpay.com` and enter test keys privately                                                                                                         |
| **G. Meta WhatsApp Business** | Not inspected yet (redirected to `https://business.facebook.com/business/loginpage/`)                                                                                                            | Blocked on user Meta Business login                                                         | No                        | Sign in at `https://business.facebook.com` and check Business Portfolio / WhatsApp Business verification                                                                                         |

---

## 2. Platform Details & Required Environment Variable Names (Names Only)

### A. Render (`apps/api` + PostgreSQL)

- **Completed:** Inspected `My Workspace` (`tea-dbipo0rbc2fs73b015r0`). Confirmed `realtime-api`, `realtime-db`, and `leadpilot-backend` were not touched. Confirmed `nitinmaurya087-design/PK-Groceries` is visible in Render's Git Provider list and `render.yaml` is ready (`healthCheckPath: /api/health/ready`, `prisma migrate deploy`).
- **Pending:** Creating `pk-groceries-api-staging` Web Service and a dedicated PK Groceries PostgreSQL database after owner confirms plan/region/cost and GitHub push.
- **Required Env Var Names:** `NODE_ENV`, `API_PORT`, `DATABASE_URL`, `JWT_SECRET`, `API_URL`, `CORS_ORIGINS`, `TRUSTED_HOSTS`, `SESSION_COOKIE_SAME_SITE`, `SESSION_COOKIE_DOMAIN`, `TRUSTED_PROXY_CIDRS`, `BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_GST_REGISTERED`, `STORAGE_PROVIDER`.

### B. Expo / EAS (`apps/mobile`)

- **Completed:** Verified project `pk-groceries` (`cccc1cdf-8017-430b-85bd-ad027a7d805e`), Android package `in.pkgroceries.customer`, upload keystore `Build Credentials F0MFZxkktf` (alias `ed6ecfb1d7a2cc10b521b0935b5c0aae`), and `eas.json` profiles (`preview` APK / `production` AAB).
- **Pending:** Uploading FCM V1 service account key (`Add a service account key` in Expo Credentials) and running a fresh SDK 58 `preview` APK build once the staging Render HTTPS `EXPO_PUBLIC_API_URL` is live.
- **Required Env Var Names:** `EXPO_PUBLIC_API_URL`, `EXPO_ACCESS_TOKEN`.

### C. Firebase (Android Push / FCM)

- **Pending:** User must sign in to Google / Firebase Console (`accounts.google.com`) in the browser pane so we can inspect/create a Firebase project, register Android package `in.pkgroceries.customer`, and generate the FCM V1 service account key for Expo.

### D. Brevo (Transactional Email / SMTP)

- **Pending:** User must sign in at `https://login.brevo.com`, verify sender `nitinmaurya087@gmail.com`, and configure transactional email credentials privately.
- **Required Env Var Names:** `SMTP_WEBHOOK_URL` (or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`), `SMTP_FROM`.

### E. Vercel (`apps/web` & `apps/admin`)

- **Completed:** Verified CLI account `nitinmaurya087-design` (`Hobby` plan, 12 existing projects, none for PK Groceries). Verified local `PK-Groceries` has uncommitted changes ahead of `origin/main` (`7b71b48`), so no outdated GitHub commit was deployed.
- **Pending:** Sign in to Vercel in browser, push approved local commits to GitHub `main`, and create two projects (`apps/web` root directory and `apps/admin` root directory) after confirming Render API URL and Vercel plan eligibility (Hobby is non-commercial; Pro is required for commercial production).
- **Required Env Var Names:** `API_URL`, `NEXT_PUBLIC_API_URL`, `ADMIN_API_URL`, `NEXT_PUBLIC_SITE_URL`.

### F. Razorpay

- **Pending:** User must sign in / complete KYC at `https://dashboard.razorpay.com` and enter Test Mode credentials privately.
- **Required Env Var Names:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `UPI_QR_IMAGE_URL` (optional manual UPI QR).

### G. Meta WhatsApp Business

- **Pending:** User must sign in at `https://business.facebook.com` to inspect Business Portfolio, WhatsApp Business Account, Phone Number ID, and approved message templates.
- **Required Env Var Names:** `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.

---

## 3. Immediate Next Actions Needed From You (In the Browser & Chat)

1. **Sign in directly in the browser pane** to the platforms that redirected to login:
   - **Firebase** (`https://console.firebase.google.com`)
   - **Brevo** (`https://app.brevo.com`)
   - **Vercel** (`https://vercel.com/dashboard`)
   - **Razorpay** (`https://dashboard.razorpay.com`)
   - **Meta Business** (`https://business.facebook.com`)
2. **Confirm Render & GitHub approvals:**
   - Whether to push the current local `PK-Groceries` code to `nitinmaurya087-design/PK-Groceries` (`main`).
   - Whether to create a Free-tier Render Web Service + Free-tier Render PostgreSQL in `Oregon (US West)` (noting Free Postgres expires after 30 days and may require a ~$7/mo Starter plan if `realtime-db` already uses the workspace's Free Postgres slot).
