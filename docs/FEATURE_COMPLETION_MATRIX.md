# PK Groceries — Feature Completion Matrix

Audit Date: 2026-12-06

Allowed Statuses: `IMPLEMENTED_AND_VERIFIED` | `IMPLEMENTED_BUT_NOT_VERIFIED` | `PARTIALLY_IMPLEMENTED` | `NOT_IMPLEMENTED` | `BLOCKED_BY_EXTERNAL_CREDENTIALS` | `BLOCKED_BY_PHYSICAL_DEVICE`

## Customer Journey

| Feature                         | Web / API Status                  | Mobile Status                     | Notes                                                             |
| :------------------------------ | :-------------------------------- | :-------------------------------- | :---------------------------------------------------------------- |
| Registration & Login            | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | Verified in `api.integration.test.ts` & Playwright E2E            |
| Logout & Session Persistence    | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | HttpOnly cookie + refresh rotation on web; SecureStore on mobile  |
| Browse Categories & Products    | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | Web listing cards still show emoji `🥬` instead of `ProductImage` |
| Search, Sort & Filters          | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | API `/v1/products` & `/v1/products/suggestions` verified          |
| Product Details & Variants      | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | `ProductVariant` + `ProductImage` rendered on `/products/[slug]`  |
| Cart & Stock Validation         | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | Variant-aware `CartItem`, server-side stock checks                |
| Wishlist                        | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | Backed by `WishlistItem` table                                    |
| Address Management              | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | CRUD + default address via `/v1/addresses`                        |
| Delivery Pincode, Fee & Pickup  | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | Enforced server-side via `StoreSettings`                          |
| Coupon Validation               | `IMPLEMENTED_AND_VERIFIED`        | `IMPLEMENTED_BUT_NOT_VERIFIED`    | `/v1/coupons/validate` & checkout discount calculation            |
| Checkout (`COD` / `UPI_MANUAL`) | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | Idempotency-Key + server-side integer paise pricing               |
| Razorpay Online Payment         | `BLOCKED_BY_EXTERNAL_CREDENTIALS` | `BLOCKED_BY_EXTERNAL_CREDENTIALS` | HMAC/pricing unit tests verified; live/test keys missing          |
| Order Tracking & Cancellation   | `IMPLEMENTED_AND_VERIFIED`        | `BLOCKED_BY_PHYSICAL_DEVICE`      | Customer cancel restores product & variant stock                  |
| Notifications (Email/Push/WA)   | `BLOCKED_BY_EXTERNAL_CREDENTIALS` | `BLOCKED_BY_PHYSICAL_DEVICE`      | Outbox worker verified; provider credentials missing              |

## Admin & Business Operations

| Feature                        | Status                     | Notes                                                               |
| :----------------------------- | :------------------------- | :------------------------------------------------------------------ |
| Admin Login & RBAC             | `IMPLEMENTED_AND_VERIFIED` | Verified with ephemeral admin; owner `.env` `ADMIN_*` unset         |
| Dashboard & Reports            | `IMPLEMENTED_AND_VERIFIED` | `/dashboard` & `/reports` wired to `/v1/admin/reports/*`            |
| Product, Variant & Image CRUD  | `IMPLEMENTED_AND_VERIFIED` | Local disk storage (`StorageService`); S3 requires presigned config |
| Bulk CSV Import                | `IMPLEMENTED_AND_VERIFIED` | Tested in `csv-import.test.ts` + Admin `/products`                  |
| Inventory & Stock Adjustments  | `IMPLEMENTED_AND_VERIFIED` | `StockMovement` audit trail                                         |
| Suppliers & Purchase Receiving | `IMPLEMENTED_AND_VERIFIED` | Partial/full receiving verified in E2E                              |
| POS Counter Sales              | `IMPLEMENTED_AND_VERIFIED` | Verified in `grocery-journey.spec.ts`                               |
| Order Status & Refunds         | `IMPLEMENTED_AND_VERIFIED` | Full/partial refund controls + stock restoration                    |
| Store Settings & Coupons & CRM | `IMPLEMENTED_AND_VERIFIED` | Delivery thresholds, coupons, loyalty, support tickets              |
| GST / PDF Invoice Generation   | `NOT_IMPLEMENTED`          | No invoice generator or PDF endpoint in `apps/api/src`              |
