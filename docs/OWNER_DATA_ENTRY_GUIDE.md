# PK Groceries — Owner Store Data Entry Guide

> **Important**: Never enter fabricated products, prices, stock quantities, GST numbers, or delivery zones. Only enter verified, store-approved business data.

## 1. Store Profile & Contact Information

- Configure customer-facing contact details, store hours, and support channels before launch.
- Ensure the admin account created via bootstrap (`ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PHONE`) has a strong, private password stored outside source control.

## 2. Product Catalogue (`docs/CATALOGUE_IMPORT_TEMPLATE.csv` or Admin `/products`)

- **Template**: Download or edit `docs/CATALOGUE_IMPORT_TEMPLATE.csv` (replace `DEMO` rows with real products; do **not** activate or overwrite `isDemo: true` records unless intentionally retiring demo data).
- **Required fields**:
  - `name`: Product display name (e.g. `Basmati Rice 5 kg`)
  - `sku`: Unique SKU across all products
  - `categorySlug`: Must match an active category in `/products`
  - `pricePaise`: Integer paise (e.g. ₹45.00 = `4500`, ₹165.00 = `16500`)
  - `stockQty`: Integer non-negative opening stock
  - `unitLabel`: Pack/unit label (e.g. `1 kg`, `500 ml`, `each`)
- **Optional fields**: `brand`, `imageUrl`, `isActive` (`true`/`false`), `lowStockAt` (default `5`), `description`.
- **Categories & Subcategories**: Create/manage categories in Admin `/products` before importing CSV rows referencing their `categorySlug`.
- **Variants**: Add pack/size variants (`name`, unique `sku`, `pricePaise`, `stockQty`, `isActive`) directly on each product card in `/products`.
- **Images**: Upload PNG, JPEG, or WEBP files (max 2 MB each) on `/products`, set a primary image, or provide a verified HTTPS `imageUrl`.
- **CSV Import Workflow**:
  1. Upload `.csv` in Admin `/products` → **Bulk CSV product import**.
  2. Review the preview table (valid rows, duplicate SKUs, invalid prices, or missing categories).
  3. Confirm import only after resolving any invalid rows. Imported products are marked `isDemo: false` and record `PRODUCT_IMPORT` stock movements.

## 3. Pricing & Stock Management

- All prices are stored in integer paise (`₹1.00 = 100 paise`).
- Adjust ongoing stock in Admin `/inventory` (supports both base products and variants with audit reasons) or via Supplier Purchase Receiving in `/purchases`.
- Zero-stock items cannot be sold at POS or ordered online.

## 4. Delivery Zones, Fees & Free-Delivery Thresholds (`/settings`)

- **Serviceable Pincodes**: Enter only verified 6-digit delivery pincodes (one per line).
- **Delivery Charge**: Set `deliveryChargePaise` (INR converted to paise).
- **Minimum Order**: Set `minimumOrderPaise` for delivery orders.
- **Free Delivery Threshold**: Optional `freeDeliveryAbovePaise` (subtotal at or above which delivery is free).
- **Estimated Delivery Text**: Customer-facing delivery window (e.g. `Same day delivery between 9 AM and 8 PM`).
- **Toggles**: Enable `pickupEnabled` and/or `deliveryEnabled` only after verifying all charges and pincodes.

## 5. Business Hours, Return & Cancellation Policies

- Customers can self-cancel `PENDING` or `CONFIRMED` orders before packing; staff handle cancellations and refunds (`OrderRefund` + optional restock) in Admin `/orders`.
- Publish your approved store hours, return window, and perishable-item rules on the customer storefront (`apps/web/app/about/page.tsx` and `contact/page.tsx`).

## 6. GST & Invoice Configuration (If Applicable)

- Set these environment variables on the API server to issue statutory Tax Invoices:
  - `BUSINESS_LEGAL_NAME`: Registered legal entity name
  - `BUSINESS_ADDRESS`: Complete registered business address
  - `BUSINESS_GSTIN`: Valid 15-character Indian GSTIN
  - `BUSINESS_DEFAULT_GST_RATE_PERCENT`: Applicable rate (`0`–`28`)
- If these fields are omitted, `?gst=true` invoice requests are blocked (`409 Conflict`) and standard downloads are clearly labeled `NON-GST - GSTIN NOT CONFIGURED`.

## 7. Payments & Notifications (Environment Variables)

- **Manual UPI**: `UPI_QR_IMAGE_URL`
- **Razorpay**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **Email**: `SMTP_WEBHOOK_URL`, `SMTP_FROM`, optional `SMTP_WEBHOOK_SECRET`
- **Expo Push**: `EXPO_ACCESS_TOKEN`
- **WhatsApp**: `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, approved `WHATSAPP_TEMPLATE_NAME`
- **S3 Storage (optional)**: `STORAGE_PROVIDER=s3`, `STORAGE_S3_BUCKET`, `STORAGE_S3_ENDPOINT`, `STORAGE_S3_REGION`, `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`
