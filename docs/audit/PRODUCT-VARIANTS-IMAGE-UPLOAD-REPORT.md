# Product Variants & Image Upload Report — PK Groceries

## Database & Validation Changes

- **Migration `20261206101132_add_variants_images_notifications_razorpay`**:
  - Added `ProductVariant` and `ProductImage` models.
  - Added `variantId` to `StockMovement`, `CartItem`, and `OrderItem` (plus `variantName` snapshot on `OrderItem`).
  - Replaced `@@unique([cartId, productId])` on `CartItem` with `@@index([cartId, productId, variantId])` so different variants of the same product can coexist in a cart.
- **Shared Package (`packages/shared/src/index.ts`)**: Added optional `variantId` to `addCartItemSchema` and `setCartItemSchema`.

## Backend Implementation

- `apps/api/src/storage.service.ts`:
  - Enforces a 2 MB maximum image size.
  - Validates both declared MIME type (`image/png`, `image/jpeg`, `image/webp`) and file magic bytes (`validateImageBuffer`).
  - Generates UUID filenames and supports local disk storage (`uploads/products`) with explicit `503` guard if `STORAGE_PROVIDER=s3` is selected without S3 credentials.
- `apps/api/src/catalog.controller.ts`:
  - Added `GET /v1/uploads/products/:fileName` with `X-Content-Type-Options: nosniff` and immutable cache headers.
  - Included active `variants` and `images` on product queries.
- `apps/api/src/cart.controller.ts`, `apps/api/src/orders.controller.ts`, `apps/api/src/admin-orders.controller.ts`, `apps/api/src/admin.controller.ts`:
  - Updated cart, order creation, cancellation, reorder, and refund stock restoration to handle `variantId`.
  - Added variant CRUD and image upload / set-primary / delete endpoints in `AdminController`.

## Frontend & Mobile UI

- `apps/admin/app/products/page.tsx`: Added variant management and product image upload/primary/delete controls.
- `apps/web/components/add-to-cart.tsx` & `apps/web/app/products/[slug]/page.tsx`: Added variant selector and product image display.
- `apps/mobile/app/products/[slug].tsx`: Added variant selection and product image display.

## Verification

- `apps/api/src/storage.test.ts` (1/1 test passed): `validateImageBuffer accepts valid PNG/JPEG magic bytes and rejects mismatched or oversized payloads`.
- `apps/api/test/api.integration.test.ts`: Verified variant creation, cart/order/cancel stock restoration with `variantId`, and admin image upload -> public fetch (`GET /api/v1/uploads/products/:fileName` with `X-Forwarded-Proto: https`) -> image delete.
