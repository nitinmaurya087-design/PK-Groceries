# PK Groceries — Remaining Work Roadmap

Audit Date: 2026-12-06

## Priority 1 — Fix Android Startup Crash & Complete Physical Device QA (`BLOCKED_BY_PHYSICAL_DEVICE`)

1. Connect physical Android device via USB debugging (`adb devices -l`) or populate `/Users/nitinmaurya/Desktop/pkgroceries-crash.txt` with `adb logcat -d -v time`.
2. Diagnose the exact `FATAL EXCEPTION` (and resolve `expo-doctor` findings such as missing `expo-constants` peer dependency + staging `EXPO_PUBLIC_API_URL` in `eas.json`).
3. Rebuild preview APK (`eas build --platform android --profile preview`) and verify launch + full manual QA on the physical device.

## Priority 2 — Configure & Verify External Payment and Notification Providers (`BLOCKED_BY_EXTERNAL_CREDENTIALS`)

- **Depends on**: Staging HTTPS endpoint + owner credentials.
- Configure Razorpay **Test Mode** (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `UPI_QR_IMAGE_URL`) and run test checkout, webhook, and refund verification.
- Configure `SMTP_*`, `EXPO_ACCESS_TOKEN`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and authorized test recipients; verify real delivery.

## Priority 3 — Business Data & Missing Functional Modules (`NOT_IMPLEMENTED` / Owner Data)

- Replace `52` demo products (`isDemo = true`) with verified store catalogue, stock, pincodes, delivery fees, and legal/policy copy ([OWNER-PRODUCTION-DATA-CHECKLIST.md](file:///Users/nitinmaurya/PK-Groceries/docs/OWNER-PRODUCTION-DATA-CHECKLIST.md)).
- Implement **GST-compliant tax invoice / PDF generation** if required for launch.
- Render `ProductImage` thumbnails on `apps/web` home and search product cards (`apps/web/app/page.tsx`, `apps/web/app/search/page.tsx`).

## Priority 4 — Dependency Security & Production Cutover

- Execute staged major-upgrade plan (`zod 4`, `@nestjs/core 11`, Expo SDK 54+, Prisma CLI `deepmerge-ts`) and re-verify `pnpm audit --prod`.
- Provision production HTTPS domain, PostgreSQL 16+ with pooling, automated daily `pg_dump` backups, monitoring, and build production Android AAB (`eas build --platform android --profile production`) with `EXPO_PUBLIC_API_URL` pointing to production HTTPS API.
