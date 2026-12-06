# PK Groceries — Owner Store Data Entry Guide

## 1. Product Catalogue (`docs/CATALOGUE_IMPORT_TEMPLATE.csv`)

- Replace the `DEMO` rows in `docs/CATALOGUE_IMPORT_TEMPLATE.csv` with your actual store products.
- Prices must be entered in integer **paise** (`pricePaise`, e.g. ₹45.00 = `4500`).
- Every row must reference an active `categorySlug` and a unique `sku`.
- Import via `POST /api/v1/admin/products/import` (or add/edit individually in `/products` on the Admin Dashboard).
- Imported rows are marked `isDemo: false` and record `PRODUCT_IMPORT` stock movements for opening stock.

## 2. Delivery Zones & Charges (`/settings` in Admin Dashboard)

- Enter approved 6-digit serviceable pincodes (e.g. Musafirkhana / Amethi area pincodes).
- Set `deliveryChargePaise`, `minimumOrderPaise`, optional `freeDeliveryAbovePaise`, and `estimatedDeliveryText`.
- Enable delivery only after verifying all values.

## 3. Payment & Notification Credentials

- Set `UPI_QR_IMAGE_URL` to enable Manual UPI.
- Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` when Razorpay is activated.
- Set `SMTP_*`, `EXPO_ACCESS_TOKEN`, and `WHATSAPP_*` if automated external alerts are desired.
