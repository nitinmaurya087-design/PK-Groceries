# Owner Production Data & Business Readiness Checklist — PK Groceries

Generated: 2026-12-06

## 1. Verified Business Capabilities in Codebase

- **Catalog & Categories**: Category tree, active/inactive visibility, product search, sorting, featured flags (`apps/api/src/catalog.controller.ts`, `apps/admin/app/products/page.tsx`).
- **Product Variants & Images**: `ProductVariant` (per-variant SKU, price, stock, sortOrder) and `ProductImage` upload/primary/delete (`apps/api/src/storage.service.ts`, `apps/admin/app/products/page.tsx`).
- **Inventory & Purchasing**: Stock adjustments, `StockMovement` audit trail, suppliers, purchase orders, partial/full receiving (`apps/api/src/inventory.controller.ts`, `apps/api/src/purchases.controller.ts`).
- **Pricing, Coupons & Discounts**: Integer-paise server-side pricing (`apps/api/src/order-pricing.ts`), percentage/flat coupons (`apps/api/src/coupons.controller.ts`, `apps/admin/app/coupons/page.tsx`).
- **Delivery & Pickup Rules**: Serviceable pincodes, delivery charge, minimum order, free-delivery threshold, estimated delivery text, pickup toggle (`StoreSettings`, `apps/admin/app/settings/page.tsx`).
- **Orders, Cancellations & Refunds**: Customer order history, status transitions, cancellation with automatic product/variant stock restoration, admin full/partial refund controls (`apps/api/src/orders.controller.ts`, `apps/api/src/admin-orders.controller.ts`).
- **CRM, Support & Roles**: Customer loyalty points, support tickets, role-based access (`ADMIN`, `STAFF`, `CUSTOMER`) (`apps/api/src/crm.controller.ts`, `apps/api/src/auth/roles.guard.ts`).
- **Invoicing / Receipts**: Order detail & POS sale summaries are implemented (`apps/web/app/orders/[id]/page.tsx`, `apps/admin/app/orders/page.tsx`), while **dedicated GST/PDF invoice generation is not currently implemented** (no `invoice` module in `apps/api/src`).

---

## 2. Real Business Data the Owner Must Supply / Verify Before Launch

> Do not launch with demo/seed data (`isDemo = true` items or test settings).

1. **Catalogue & Pricing**:
   - Replace/deactivate all demo categories and demo products (`Demo ...` rows from `seed.ts`).
   - Provide real product names, SKUs, categories, brand names, unit labels, MRP (`comparePaise`), selling prices (`pricePaise`), variants, opening stock quantities, low-stock thresholds, and verified product photos.
2. **Delivery & Store Policy (`Admin -> Settings`)**:
   - Exact serviceable 6-digit pincodes (`serviceablePincodes`).
   - Real delivery fee (`deliveryChargePaise`), minimum order value (`minimumOrderPaise`), free-delivery threshold (`freeDeliveryAbovePaise`), and estimated delivery window text (`estimatedDeliveryText`).
   - Confirm whether store pickup (`pickupEnabled`) and delivery (`deliveryEnabled`) are enabled at launch.
3. **Store & Legal Details (`apps/web/app/about`, `apps/web/app/contact`)**:
   - Verified store name, physical address (Musafirkhana, Amethi, UP), store hours, customer support phone, WhatsApp number, and support email.
   - GSTIN (if applicable), FSSAI license number (if required for grocery/food retail), refund/cancellation policy, privacy policy, and terms of service.
4. **Payment & Operations**:
   - Store UPI QR image URL (`UPI_QR_IMAGE_URL`) if `UPI_MANUAL` is enabled.
   - Live Razorpay merchant KYC & bank settlement account (when enabling `RAZORPAY`).
   - Staff/admin accounts with strong unique passwords (deactivate any test/E2E accounts).
