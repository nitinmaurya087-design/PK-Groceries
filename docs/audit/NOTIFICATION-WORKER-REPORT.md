# Notification Worker Report — PK Groceries

## Scope & Architecture

Implemented a PostgreSQL-backed outbox worker for asynchronous Email, Expo Push, and WhatsApp notifications without external queue dependencies.

## Database Changes

- **Migration `20261206101132_add_variants_images_notifications_razorpay`**:
  - Added `PushDeviceToken` model for storing user Expo push tokens.
  - Extended `NotificationOutbox` with `nextAttemptAt`, `sentAt`, `deadLetteredAt`, and `providerMessageId` for retry scheduling, delivery tracking, and dead-lettering.

## Worker Implementation

- `apps/api/src/notifications-worker.service.ts`:
  - Implements `OnModuleInit` and `OnModuleDestroy` lifecycle hooks for safe startup and graceful shutdown.
  - Claims pending outbox rows using `FOR UPDATE SKIP LOCKED` so multiple API instances cannot double-send a notification.
  - Implements exponential backoff (`computeBackoffMs`) and dead-letters rows after 5 failed attempts (`applyOutcome`).
  - Provides channel adapters for Email, Expo Push, and WhatsApp, plus `getMetrics()` for operational visibility.
- `apps/api/src/notifications.controller.ts`:
  - Added `POST /v1/notifications/push-token` for authenticated device token registration.
  - Added `GET /v1/admin/notifications/metrics` for admin monitoring.
- `apps/api/src/app.module.ts`: Registered `NotificationsWorkerService`.

## Verification

- `apps/api/src/notifications-worker.test.ts` (2/2 tests passed):
  - `computeBackoffMs increases exponentially`
  - `applyOutcome schedules retry on transient failure and dead-letters at max attempts`
- `apps/api/test/api.integration.test.ts`: Verified `POST /v1/notifications/push-token` and `GET /v1/admin/notifications/metrics` end-to-end against PostgreSQL.
- No live customer emails, push notifications, or WhatsApp messages were sent (provider credentials are not configured in `.env`).
