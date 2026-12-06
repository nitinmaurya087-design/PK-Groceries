# PK Groceries — Phase 3 Admin Panel & Backend Business Workflows Report

## 1. Modules Inspected

- **Admin Dashboard (`apps/admin`)**:
  - Auth & API client: `apps/admin/lib/api.ts`, `apps/admin/app/login/page.tsx`
  - Pages: `dashboard`, `products`, `orders`, `inventory`, `purchases`, `pos`, `reports`, `crm`, `coupons`, `staff`, `settings`
- **Backend API (`apps/api/src`)**:
  - `admin.controller.ts` (products, variants, images, categories, CSV import, dashboard, audit logs, staff)
  - `admin-orders.controller.ts` (order list, payment review, status transitions, refunds)
  - `inventory.controller.ts` (low-stock, movements, valuation, stock adjustments)
  - `pos.controller.ts` (POS product search, shift open/close, idempotent POS sales, receipt)
  - `auth.controller.ts`, `purchases.controller.ts`, `reports.controller.ts`, `crm.controller.ts`, `coupons.controller.ts`, `store.controller.ts`
- **Mobile API Configuration (`apps/mobile`)**:
  - `apps/mobile/eas.json`, `apps/mobile/lib/api.ts`

---

## 2. Features Already Working

- **Admin Authentication & RBAC Backend**: Cookie-based session auth (`/v1/auth/login`, `/v1/auth/refresh`, `/v1/auth/logout`, `/v1/auth/me`) with `AuthGuard`, `RolesGuard`, `@Roles('ADMIN', 'STAFF')`, and `@Roles('ADMIN')` on staff management (`apps/api/src/admin.controller.ts`, `apps/api/src/auth.controller.ts`). — **COMPLETE**
- **Suppliers, Purchase Orders, Receiving, Payments & Returns**: Full workflow in `apps/admin/app/purchases/page.tsx` and `apps/api/src/purchases.controller.ts` with transactional stock updates. — **COMPLETE**
- **CRM, Loyalty & Support Tickets**: Customer listing, loyalty point adjustments, and ticket status updates in `apps/admin/app/crm/page.tsx` and `apps/api/src/crm.controller.ts`. — **COMPLETE**
- **Coupons Management**: Coupon creation and activation/deactivation in `apps/admin/app/coupons/page.tsx` and `apps/api/src/coupons.controller.ts`. — **COMPLETE**
- **Delivery & Pickup Settings**: Serviceable pincodes, delivery charge, minimum order, free delivery threshold, and pickup/delivery toggles in `apps/admin/app/settings/page.tsx` and `apps/api/src/store.controller.ts`. — **COMPLETE**
- **Staff & Audit Logs**: Admin-only staff creation/activation and audit log + notification outbox views in `apps/admin/app/staff/page.tsx`. — **COMPLETE**
- **Sales Reports & CSV Export**: Online vs POS breakdown, product performance, refund list, and CSV export in `apps/admin/app/reports/page.tsx` and `apps/api/src/reports.controller.ts`. — **COMPLETE**

---

## 3. New Implementations and Fixes

1. **Shared Admin Sidebar & Sign Out (`apps/admin/components/AdminSidebar.tsx`)** — **COMPLETE**
   - Created a shared `<AdminSidebar active="..." />` component used across all 11 admin pages, fixing missing navigation links on `orders`, `inventory`, `settings`, `purchases`, `coupons`, `crm`, and `products`.
   - Added a working **Sign out** button calling `POST /v1/auth/logout`, clearing local session state, and redirecting to `/login`.

2. **Dashboard Session Refresh & Expanded Metrics (`apps/api/src/admin.controller.ts`, `apps/admin/app/dashboard/page.tsx`)** — **COMPLETE**
   - Replaced raw `fetch` calls in `apps/admin/app/dashboard/page.tsx` with `adminRequest` and `adminSession` so expired access tokens automatically refresh via `/v1/auth/refresh`.
   - Extended `GET /v1/admin/dashboard` to return `todaysOrders`, `totalOrders`, `pendingOrders`, `completedOrders`, `cancelledOrders`, `refundedOrders`, `refundedTotalPaise`, `totalProducts`, and `outOfStockProducts` (while keeping `lowStockProducts` strictly for `stockQty > 0 && stockQty <= lowStockAt`).
   - Scoped `bestSellingProducts` (`orderItem.groupBy`) to `order: { createdAt: { gte: start }, status: { not: 'CANCELLED' } }` for date-range consistency.

3. **Catalogue Search, Filters, Sorting, Pagination & Variant/Image Controls (`apps/admin/app/products/page.tsx`)** — **COMPLETE**
   - Added client-side search (name/SKU/variant), category filter, status/type filter (`ALL`, `STORE`, `DEMO`, `ACTIVE`, `INACTIVE`), sort (`NEWEST`, `NAME_ASC`, `PRICE_ASC`, `STOCK_ASC`), and pagination (`10` items per page).
   - Added product **Activate / Deactivate** button (`PATCH /v1/admin/products/:id`).
   - Added variant **Disable / Enable** (`PATCH /v1/admin/products/:id/variants/:variantId`) and **Delete** (`DELETE /v1/admin/products/:id/variants/:variantId`) controls.
   - Added product image **Make primary** (`PATCH /v1/admin/products/:id/images/:imageId/primary`) and **Remove image** (`DELETE /v1/admin/products/:id/images/:imageId`) controls.

4. **Order Search, Filters, Variant Details & Timeline (`apps/api/src/admin-orders.controller.ts`, `apps/admin/app/orders/page.tsx`)** — **COMPLETE**
   - Updated `GET /v1/admin/orders` to include `events` (`orderBy: { createdAt: 'desc' }`).
   - Added search (by order number, customer name, or phone) and filters (order status and payment status) in `apps/admin/app/orders/page.tsx`.
   - Rendered `variantName`, `lineTotalPaise`, and order timeline (`events`) on each order card.

5. **Inventory Overview, Out-of-Stock Indicators & Variant Stock Adjustments (`apps/api/src/inventory.controller.ts`, `apps/admin/app/inventory/page.tsx`)** — **COMPLETE**
   - Extended `PATCH /v1/admin/inventory/:id` to accept optional `variantId` and atomically adjust `productVariant.stockQty` with `stockMovement` logging.
   - Updated `apps/admin/app/inventory/page.tsx` to load active store products, support `Low & out of stock` / `Out of stock only` / `All active store products` filters + search, display explicit `Out of stock` vs `Low stock` tags, and adjust both base product and active variant stock.

6. **POS Variant Selection & Receipt View (`apps/api/src/pos.controller.ts`, `apps/admin/app/pos/page.tsx`)** — **COMPLETE**
   - Updated `GET /v1/admin/pos/products` and `POST /v1/admin/pos/sales` to support `variantId`: atomic variant stock decrement, variant pricing, `variantId`/`variantName`/`sku` on `OrderItem`, and `variantId` on `StockMovement`.
   - Updated `apps/admin/app/pos/page.tsx` to list active in-stock variants for selection and fetch/display the printable POS receipt (`GET /v1/admin/pos/sales/:id/receipt`) after recording a sale.

7. **Android API Configuration Readiness (`apps/mobile/lib/api.ts`)** — **COMPLETE (Code Guard) / BLOCKED — OWNER INPUT REQUIRED (Staging HTTPS URL)**
   - Added `API_CONFIG_ERROR` validation in `apps/mobile/lib/api.ts`: non-dev builds (`!__DEV__`) refuse to silently fall back to `localhost` / `127.0.0.1` / `0.0.0.0` and throw a clear configuration error if `EXPO_PUBLIC_API_URL` is missing or local.
   - Did **not** invent a URL or trigger a new EAS APK build.

---

## 4. Files Changed

- `apps/api/src/admin.controller.ts`
- `apps/api/src/admin-orders.controller.ts`
- `apps/api/src/inventory.controller.ts`
- `apps/api/src/pos.controller.ts`
- `apps/admin/components/AdminSidebar.tsx` (new)
- `apps/admin/app/dashboard/page.tsx`
- `apps/admin/app/products/page.tsx`
- `apps/admin/app/orders/page.tsx`
- `apps/admin/app/inventory/page.tsx`
- `apps/admin/app/pos/page.tsx`
- `apps/admin/app/purchases/page.tsx`
- `apps/admin/app/reports/page.tsx`
- `apps/admin/app/crm/page.tsx`
- `apps/admin/app/coupons/page.tsx`
- `apps/admin/app/staff/page.tsx`
- `apps/admin/app/settings/page.tsx`
- `apps/mobile/lib/api.ts`
- `docs/PHASE_3_ADMIN_BUSINESS_WORKFLOWS_REPORT.md` (this report)

---

## 5. API and Database Integration Status

- **Admin Dashboard & Analytics (`/v1/admin/dashboard`)**: **COMPLETE** — Real PostgreSQL counts and aggregations.
- **Catalogue, Variants & Images (`/v1/admin/products*`, `/v1/admin/categories*`)**: **COMPLETE** — Real PostgreSQL CRUD and image storage.
- **Orders, Payments, Status & Refunds (`/v1/admin/orders*`)**: **COMPLETE** — Transactional updates with `OrderEvent` timeline and `StockMovement` restocking.
- **Inventory & Valuation (`/v1/admin/inventory*`)**: **COMPLETE** — Transactional product and variant stock adjustments with non-negative stock guards.
- **POS Shifts, Sales & Receipts (`/v1/admin/pos*`)**: **COMPLETE** — Serializable transactions, idempotency keys, variant stock deduction, and `POS`-channel isolation.
- **Prisma Schema & Migrations**: Unchanged (no schema modifications required; existing `pg_staging_data` preserved).

---

## 6. Admin Workflow Test Results

Executed via `pnpm test` (`turbo test`, all packages exited `0`):

- `@pk-groceries/shared:test`: `5/5` passed
- `@pk-groceries/database:test`: `4/4` passed (admin bootstrap, password preservation)
- `@pk-groceries/admin:test`: `2/2` passed (CSV import validation)
- `@pk-groceries/web:test`: `2/2` passed (checkout idempotency)
- `@pk-groceries/mobile:test`: `2/2` passed (Android checkout idempotency)
- `@pk-groceries/api:test`: `14/14` passed, including `api.integration.test.ts` running against PostgreSQL (registration, admin authorization, categories, stock, cart, pickup order, cancellation).

---

## 7. Security and Authorization Findings

- All `/v1/admin/*` controllers enforce `@UseGuards(AuthGuard, RolesGuard)` and `@Roles('ADMIN', 'STAFF')` (with `@Roles('ADMIN')` on staff management and store settings).
- Customer accounts are rejected from admin endpoints and from the admin dashboard login (`result.user.role !== 'ADMIN' && result.user.role !== 'STAFF'`).
- Existing administrator password hashes and PostgreSQL data were not modified or reset.
- Non-dev mobile builds now fail explicitly if `EXPO_PUBLIC_API_URL` is missing or points to `localhost`.

---

## 8. Build and Verification Results

Executed after all code changes (`task-1479`, exited `0`):

- `pnpm format` & `pnpm format:check`: Passed
- `pnpm typecheck`: Passed (all workspace packages)
- `pnpm lint`: Passed (all workspace packages)
- `pnpm test`: Passed (`29/29` tests across 6 packages)
- `pnpm build`: Passed (`6/6` packages built: `shared`, `database`, `api`, `web`, `admin`, `mobile`)

---

## 9. Known Bugs and Blockers

- **Android Preview API URL**: **BLOCKED — OWNER INPUT REQUIRED** — `build.preview` in `apps/mobile/eas.json` still has no `EXPO_PUBLIC_API_URL` configured because no HTTPS staging API URL was supplied.
- **Physical Android Device QA**: **BLOCKED — OWNER INPUT REQUIRED** — Postponed until an HTTPS staging API URL is configured, a new preview APK is built, and a physical Android device is tested.
- **Live Razorpay & Real Notification Delivery**: **NOT STARTED** — Explicitly restricted in Phase 3 (no live payments or real notifications).

---

## 10. Exact Owner Actions Still Required

1. **Supply HTTPS Staging API URL for Mobile Preview**: Set `EXPO_PUBLIC_API_URL` to your HTTPS staging API URL in `apps/mobile/eas.json` (`build.preview.env.EXPO_PUBLIC_API_URL`) or in EAS Environment Variables for the `preview` environment, then trigger a new EAS preview build.
2. **Physical Device QA**: Install the resulting preview APK on a physical Android phone and verify login, catalog browsing, cart, checkout, and order tracking against the staging API.
3. **Production Data & Secrets**: Replace demo catalog items with real store products, configure Razorpay live/test credentials and notification provider keys when ready for Phase 4 go-live verification.
