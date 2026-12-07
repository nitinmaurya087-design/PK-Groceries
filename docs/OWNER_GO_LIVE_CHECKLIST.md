# PK Groceries — Owner Go-Live & Data Entry Guide

This guide separates **already completed automated work** from the **owner-only actions** required to populate real store data and go live safely at **₹0**.

---

## Automated vs Owner-Only Summary

| Area                                                                                    | Status                | Who Acts  |
| --------------------------------------------------------------------------------------- | --------------------- | --------- |
| Live Staging Infrastructure (Neon DB, Render API/Web/Admin, EAS APK)                    | **Completed**         | Automated |
| Security Hardening (HTTPS, CORS, RBAC, Non-GST default, Delivery/UPI/Razorpay disabled) | **Completed**         | Automated |
| First Admin Account Bootstrap                                                           | **Owner-Only Action** | Owner     |
| Categories, Real Product CSV Import, Images & Opening Stock                             | **Owner-Only Action** | Owner     |
| Store Details, Payment & Pickup/Delivery Verification                                   | **Owner-Only Action** | Owner     |
| Physical Android APK Installation & QA                                                  | **Owner-Only Action** | Owner     |
| Optional Free Email (Brevo) & Push Notifications (Firebase)                             | **Owner-Only Action** | Owner     |

---

## 1. First Admin Account Setup (One-Time, Secure)

- **Current status:** `0` admin users exist in `pk-groceries-staging`. Public registration (`POST /api/v1/auth/register`) always creates `CUSTOMER` accounts and can never grant `ADMIN` or `STAFF` privileges.
- **How to provision safely (never commit credentials or use `db:seed`, which inserts demo products):**
  1. In **Render Dashboard** (`pk-groceries-api-staging` -> **Shell**, or locally with the Neon `DATABASE_URL` in a temporary shell session that is not saved to Git):
     ```bash
     ADMIN_EMAIL="nitinmaurya087@gmail.com" \
     ADMIN_PHONE="+918317010462" \
     ADMIN_PASSWORD="<choose-a-strong-12+-char-password>" \
     pnpm --filter @pk-groceries/database admin:bootstrap
     ```
  2. Rules enforced by `bootstrapAdminUser`:
     - `ADMIN_EMAIL`, `ADMIN_PHONE` (E.164 format, e.g. `+918317010462`), and `ADMIN_PASSWORD` (min 12 chars) must all be provided together.
     - If the email already exists, its existing password hash is preserved (never overwritten).
  3. Sign in at `https://pk-groceries-admin-staging.onrender.com/login` using your new admin credentials.

---

## 2. Category Setup

Categories must be created **before** importing products via CSV because every product row validates `categorySlug` against active categories.

1. Sign in to `https://pk-groceries-admin-staging.onrender.com/products`.
2. Create each store category (for example: `Atta & Flours` -> slug `atta-flours`, `Rice & Grains` -> `rice-grains`, `Dal & Pulses` -> `dal-pulses`, `Cooking Oils` -> `cooking-oils`, `Spices` -> `spices`, `Dairy` -> `dairy`, `Snacks` -> `snacks`, `Beverages` -> `beverages`, `Household Essentials` -> `household-essentials`).
3. Ensure each category is marked **Active** and **not** marked Demo.

---

## 3. Real Product Catalogue CSV Import

Use the clean header template at [product-catalogue-template.csv](file:///Users/nitinmaurya/PK-Groceries/docs/templates/product-catalogue-template.csv) (or click **Download CSV template** inside Admin `/products` — remove any `DEMO` / `isDemo=true` sample row before importing).

### CSV Columns & Validation Rules

| Column         | Required | Rules & Format                                                                                                          |
| -------------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `name`         | **Yes**  | 2–150 characters (e.g., `Aashirvaad Whole Wheat Atta 5 kg`).                                                            |
| `sku`          | **Yes**  | 2–60 characters, **globally unique** (case-insensitive duplicate check inside CSV and against existing catalog).        |
| `categorySlug` | **Yes**  | Must match an existing **active** category slug in Admin.                                                               |
| `pricePaise`   | **Yes**  | Non-negative integer in **paise** (`₹1 = 100 paise`, e.g. `₹245.00` = `24500`).                                         |
| `brand`        | No       | Up to 80 characters.                                                                                                    |
| `description`  | No       | Up to 1,000 characters.                                                                                                 |
| `stockQty`     | No       | Non-negative integer (defaults to `0`). Opening `stockQty > 0` automatically records a `PRODUCT_IMPORT` stock movement. |
| `unitLabel`    | No       | 1–30 characters (defaults to `each`, e.g., `5 kg`, `1 L`, `500 g`, `1 pack`).                                           |
| `imageUrl`     | No       | Valid `http://` or `https://` URL (max 500 chars).                                                                      |
| `isActive`     | No       | `true`/`1` or `false`/`0` (defaults to `true`).                                                                         |
| `lowStockAt`   | No       | Integer `0–100000` (defaults to `5`).                                                                                   |
| `isDemo`       | No       | Must **not** be `true` or `1` (the Admin CSV parser blocks `isDemo=true` rows from real imports).                       |

### Import Error Handling & Duplicate Detection

- The Admin `/products` importer validates every row client-side before submission, highlighting row-level errors (missing fields, invalid integer `pricePaise`/`stockQty`, duplicate `sku` in file or existing catalog, unknown `categorySlug`, or `isDemo=true`).
- On submit, `POST /api/v1/admin/products/import` accepts up to `500` rows per batch in a single database transaction and rejects duplicate SKUs (`409 Conflict`) or inactive/unknown category slugs (`400 Bad Request`).

---

## 4. Product Image Upload

- **Local disk (`STORAGE_PROVIDER=local`)** is active at ₹0, but Render Free instances have ephemeral local disks across redeploys.
- **Recommended ₹0 persistent option:** Upload product photos via Admin `/products` once persistent S3/R2/Supabase Storage (`1 GB` free) is configured, or paste verified `https://` image URLs in `imageUrl`.
- Accepted formats: JPEG or PNG (validated by magic bytes on upload).

---

## 5. Inventory Entry & Stock Management

- **Opening stock:** Can be entered directly in `stockQty` during CSV import or product creation.
- **Ongoing adjustments & batches:** Use Admin `/inventory` (`PATCH /api/v1/admin/inventory/:id`) to add/deduct stock with an audit reason, or record FEFO expiry batches and purchase receipts.
- Stock cannot be reduced below `0`.

---

## 6. Store Details, Pickup, Delivery & Payment Settings

1. Open Admin `/settings` (`https://pk-groceries-admin-staging.onrender.com/settings`):
   - **Store profile:** Confirm `PK Groceries`, `Ghanshyam Maurya`, `Musafirkhana, Amethi, Uttar Pradesh, India`, `06:00–22:00`, `+91 8317010462`, `nitinmaurya087@gmail.com`, and **NON-GST** invoice mode.
   - **Pickup & Pay at Store:** Keep **Enabled** (`pickupEnabled: true`, `payAtStoreEnabled: true`).
   - **Delivery & COD:** Currently **Disabled** (`deliveryEnabled: false`). Keep disabled until delivery operations are ready; when ready, enable Delivery and add serviceable pincode `227813` + delivery charge.
   - **UPI Manual QR:** Currently **Disabled**. Do **not** enable until your genuine store UPI QR image URL is set in `UPI_QR_IMAGE_URL` on `pk-groceries-api-staging` and verified by scanning.
   - **Razorpay:** Currently **Disabled** (incurs ~2% + GST fees and requires KYC). Keep disabled for ₹0 operation.

---

## 7. Physical Android Installation & Testing Checklist

Download and install the preview APK on an Android phone:
`https://expo.dev/artifacts/eas/Z9RXvj0kyEP8vYrwoHZ5xLnFo7CI3LRzPj0du96RouM.apk`

- [ ] App launches cleanly (no crash or missing API URL banner).
- [ ] Storefront loads categories and real products from `https://pk-groceries-api-staging.onrender.com`.
- [ ] Customer registration and login work; token persists across app restart.
- [ ] Adding/updating cart items enforces stock limits.
- [ ] Checkout shows **Pickup / Pay at Store** enabled and **Delivery / UPI / Razorpay** disabled (unless intentionally enabled).
- [ ] Airplane-mode / offline test shows a friendly network/timeout error (`15s` timeout) without crashing.

---

## 8. Final Go-Live Checks

1. Verify at least 1 real order end-to-end (create Pickup / Pay at Store order -> confirm in Admin `/orders` -> mark Paid / Delivered -> download Non-GST PDF invoice -> test cancellation/stock restoration on a test order).
2. Optional free integrations: Sign in to **Brevo** (`https://app.brevo.com/`) for 300 free transactional emails/day, and authorize a **Firebase Spark (Free)** project for FCM push notifications.
3. Review and merge GitHub PR #1 (`https://github.com/nitinmaurya087-design/PK-Groceries/pull/1`) to `main` when ready.
