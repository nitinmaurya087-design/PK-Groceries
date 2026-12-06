# PK Groceries — Android Emulator & Physical Device QA Procedure

## Environment Status

- `adb` and Android `emulator` were not installed in this build environment (`~/Library/Android/sdk` absent), so runtime execution on a device/emulator was **not** performed here.
- `expo export --platform android`, `tsc --noEmit`, `eslint app`, and `apps/mobile/lib/checkout-idempotency.test.ts` all passed.

## Building an Installable APK / Development Client (EAS)

`apps/mobile/eas.json` defines `development` (APK with dev client), `preview` (internal APK), and `production` (Play Store `.aab`):

```sh
cd apps/mobile
EXPO_PUBLIC_API_URL=https://staging-api.example.com npx eas build --platform android --profile preview
```

## Prerequisites on QA Machine

1. Install Android Studio / Android SDK (`adb`, `emulator`) or Expo Go on a physical Android device.
2. Start PostgreSQL and the NestJS API:
   ```sh
   pnpm --filter @pk-groceries/api dev
   ```
3. Determine your Mac's LAN IP (for physical device) or use `http://10.0.2.2:4000` (for Android emulator):
   ```sh
   ipconfig getifaddr en0
   ```
4. Launch Expo with `EXPO_PUBLIC_API_URL` pointing to the API:
   ```sh
   EXPO_PUBLIC_API_URL=http://<LAN_IP>:4000 pnpm --filter @pk-groceries/mobile dev
   ```

## QA Checklist (Execute in Order)

1. **Auth & SecureStore**: Register or sign in on `/auth/login`, force-close the app, reopen, and verify session persists via `expo-secure-store` and refresh token rotation works.
2. **Browse & Search**: Browse home, categories, `/search`, and `/products/[slug]`; verify demo products are clearly marked and disabled.
3. **Wishlist**: Tap **Save to wishlist** on a verified product, open **Profile → Saved wishlist**, verify item appears, add to cart, and remove.
4. **Cart & Coupons**: Adjust quantities in Cart, proceed to `/checkout`, apply a valid coupon code, verify discount calculation, and verify delivery charge / free-delivery threshold.
5. **Checkout Retry Identity**: Toggle airplane mode on submit or kill app before response, reopen `/checkout`, and verify the same `Idempotency-Key` prevents duplicate orders.
6. **Orders & Notifications**: Verify `/orders` & `/orders/[id]` show the placed order, test eligible cancellation/reorder, and open **Profile → Loyalty & notifications** to verify `ORDER_PLACED` notification and support ticket submission.
