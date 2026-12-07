# k6 Performance & Load Testing Report — PK Groceries

Updated: 2026-12-06  
Status: **VERIFIED** (1-VU Smoke, 50-VU & 100-VU Trusted-Proxy Load, and Rate-Limit Burst)  
Target: Isolated local Docker staging (`http://127.0.0.1:4000`, `pk-groceries-api-1` + `pk-groceries-postgres-1`)  
Script: [pk-groceries-k6.js](file:///Users/nitinmaurya/PK-Groceries/loadtests/pk-groceries-k6.js)

## Root Cause & Optimization

1. **429 Throttling Analysis**: `apps/api/src/app.module.ts` enforces `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])`. Single-IP `k6` traffic from `127.0.0.1` hit expected `429`s after 100 req/min. Multi-client capacity was measured safely in isolated staging using Docker bridge/NAT `TRUSTED_PROXY_CIDRS` (`127.0.0.1/32,172.16.0.0/12,192.168.0.0/16`) and simulated `X-Forwarded-For` client IPs, then staging was restored to `.env.staging.local`.
2. **100-VU Latency Optimization**: `CatalogController.products` (`apps/api/src/catalog.controller.ts`) previously wrapped read-only `product.findMany` and `product.count` in `this.prisma.$transaction([...])`, holding a connection across `BEGIN`/`COMMIT` on every catalog/search call. Switching to `Promise.all([...])` reduced 100-VU `p95` latency by **12.2x** (`642.39 ms` -> **`52.61 ms`**).

## Measured Comparison

| Scenario                                       | Requests   | Throughput       | Success Rate | p50         | p95          | p99          | Max           |
| :--------------------------------------------- | :--------- | :--------------- | :----------- | :---------- | :----------- | :----------- | :------------ |
| 1-VU Smoke (single IP)                         | 105        | 6.70 req/s       | **100.00%**  | 5.03 ms     | 12.00 ms     | 12.60 ms     | 17.55 ms      |
| 50-VU Trusted Proxy (before)                   | 6,741      | 188.14 req/s     | **100.00%**  | 8.19 ms     | 245.45 ms    | 1.04 s       | 2.71 s        |
| 100-VU Trusted Proxy (before)                  | 7,602      | 213.80 req/s     | **100.00%**  | 8.62 ms     | 642.39 ms    | —            | 1.96 s        |
| **100-VU Trusted Proxy (after `Promise.all`)** | **13,132** | **367.12 req/s** | **100.00%**  | **4.87 ms** | **52.61 ms** | **76.79 ms** | **128.89 ms** |
| 10-VU Single-IP Throttle Burst                 | 68,050     | 6,799.33 req/s   | 99.18% `429` | 1.17 ms     | 2.50 ms      | —            | 52.18 ms      |
