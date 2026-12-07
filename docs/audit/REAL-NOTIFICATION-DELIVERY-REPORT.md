# Real Notification Delivery Report — PK Groceries

Updated: 2026-12-06

## Worker & Outbox Verification — **VERIFIED**

- `apps/api/src/notifications-worker.service.ts`: `FOR UPDATE SKIP LOCKED` claiming, exponential backoff, dead-lettering at 5 attempts, and Email/Expo Push/WhatsApp adapters.
- `apps/api/src/notifications-worker.test.ts` (2/2) and `api.integration.test.ts` (`POST /v1/notifications/push-token`, `GET /v1/admin/notifications/metrics`): **VERIFIED**.

## Live Provider Delivery — **BLOCKED**

- **Email (SMTP) — BLOCKED**: Missing `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and authorized test recipient.
- **Expo Push — BLOCKED**: Missing `EXPO_ACCESS_TOKEN` and physical Android device push token.
- **WhatsApp Cloud API — BLOCKED**: Missing `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, approved template, and authorized test number.
