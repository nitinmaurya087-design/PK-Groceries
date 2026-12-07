# Business Functionality Report — PK Groceries

## Verified Core Flows

All core grocery e-commerce and store operations were verified at the API integration and type/build levels:

1. **Catalog, Variants & Images**: Categories, products, active `ProductVariant` pricing/stock, and `ProductImage` upload/serving.
2. **Cart & Checkout**: Variant-aware cart items, integer-paise server-side order pricing (`order-pricing.ts`), idempotent checkout, delivery/pickup fulfilment rules, and `COD`, `UPI_MANUAL`, and `RAZORPAY` payment methods.
3. **Order Lifecycle & Refunds**: Order creation, stock deduction (product and variant), customer cancellation with stock restoration, reorder, and admin order/refund flows.
4. **POS, Inventory & Purchasing**: Existing POS sales, supplier management, purchase order receiving, and stock movement tracking (`StockMovement.variantId`).
5. **CRM, Coupons & Notifications**: Loyalty/CRM, coupons, push token registration, outbox queuing, and background worker retry/dead-letter handling.

## Verification Summary

- `apps/api/src/order-pricing.test.ts`: 4/4 tests passed (integer paise line totals, empty cart/invalid quantity rejection, unsafe total rejection, server-side order pricing).
- `apps/api/test/api.integration.test.ts`: Full integration suite passed against live local PostgreSQL 16 (`pk_groceries`).
