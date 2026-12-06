# PK Groceries — Final Consolidated Owner Input Checklist

This is the single consolidated checklist of **genuinely missing** owner inputs and credentials required to complete staging deployment and authorize production cutover.

> **Already Verified (Do Not Re-Send):**
>
> - Store Name: **PK Groceries**
> - Owner: **Ghanshyam Maurya**
> - Location: **Musafirkhana, Amethi, Uttar Pradesh, India**
> - Hours: **06:00 – 22:00** | Currency: **INR** | Timezone: **Asia/Kolkata**
> - Android Package: `in.pkgroceries.customer` | EAS Project ID: `cccc1cdf-8017-430b-85bd-ad027a7d805e` | Keystore: `Build Credentials F0MFZxkktf`

---

## 1. Hosting Access & HTTPS Endpoints

- **Customer Website (Vercel):** Vercel project/account authorization and assigned HTTPS URL (or custom domain).
- **Admin Dashboard (Vercel):** Vercel project/account authorization and assigned HTTPS URL (or custom domain).
- **Backend API (Render / Docker host):** Hosting account/service authorization and provider-generated HTTPS API URL (required for `API_URL`, `NEXT_PUBLIC_API_URL`, `ADMIN_API_URL`, `EXPO_PUBLIC_API_URL`, `CORS_ORIGINS`, `TRUSTED_HOSTS`).
- **Managed PostgreSQL:** Staging/production `DATABASE_URL` (if moving off local Docker PostgreSQL).

## 2. Store Support Contact & Fulfilment Policies

- **Support Phone Number** (for website, mobile app, and PDF invoices).
- **Support Email Address** (for website, mobile app, and PDF invoices).
- **Serviceable Pincodes** (to enable delivery; currently `[]` with `deliveryEnabled: false`).
- **Delivery Charge (INR)**, **Free-Delivery Threshold (INR)**, **Minimum Order Value (INR)**, and **Estimated Delivery Text**.
- **Return & Cancellation Policy** copy.

## 3. Admin Account Authorization (Confirm Which Accounts Stay Active)

Current `ADMIN` accounts in the staging database (`pk_groceries`):

| Account ID                  | Name               | Masked Email             | Masked Phone    | Role    | Active | Action Needed                                          |
| --------------------------- | ------------------ | ------------------------ | --------------- | ------- | ------ | ------------------------------------------------------ |
| `cmx9zm48a0000rwgl5g69ihn4` | PK Groceries Admin | `a***@pkgroceries.local` | `********0000`  | `ADMIN` | `true` | Confirm keep or replace with owner email               |
| `cmxamc7n80000rwngu1el8v8d` | API Test Admin     | `a***@example.invalid`   | `*********9356` | `ADMIN` | `true` | Confirm whether to deactivate (prior API test account) |
| `cmxbf1cnr0000rw0tkk41zyru` | API Test Admin     | `a***@example.invalid`   | `*********8909` | `ADMIN` | `true` | Confirm whether to deactivate (prior API test account) |

## 4. Payment Credentials (Razorpay — Test Mode First)

- `RAZORPAY_KEY_ID` (`rzp_test_...` for staging; `rzp_live_...` only after release approval)
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- Optional: `UPI_QR_IMAGE_URL` (if enabling manual UPI QR payment)

## 5. Email / SMTP Credentials

- `SMTP_WEBHOOK_URL` and `SMTP_FROM` (required by `apps/api/src/config-readiness.ts`)
- If using direct SMTP relay: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
- Verified owner email address for safe test email delivery.

## 6. WhatsApp Cloud API Credentials

- `WHATSAPP_CLOUD_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- Approved Meta WhatsApp template names/locales and owner's verified phone number for safe test delivery.

## 7. Expo Push & Android Notification Credentials

- `EXPO_ACCESS_TOKEN` (for Expo Push worker in `apps/api`).
- Firebase Cloud Messaging (`google-services.json` / FCM server credentials) if required for standalone Android APK push delivery.

## 8. GST & Invoice Details

- Confirm whether PK Groceries is **GST-registered** (`Yes` / `No`).
- If `Yes`, provide:
  - `BUSINESS_LEGAL_NAME`
  - `BUSINESS_ADDRESS`
  - `BUSINESS_GSTIN` (15-character GSTIN)
  - Applicable GST slab/tax rules per product/category.

## 9. Android Physical Device Connection

- Connect an Android phone via USB with **Developer options → USB debugging** enabled and tap **Allow** on the RSA prompt (`adb devices -l` currently shows 0 attached devices).

## 10. Optional S3 / Cloudflare R2 Storage

_(Optional — local disk storage in `apps/api/uploads` remains active by default)_

- If enabling cloud storage, provide: `STORAGE_PROVIDER=s3`, `STORAGE_S3_BUCKET`, `STORAGE_S3_ENDPOINT` (`https://...`), `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`.
