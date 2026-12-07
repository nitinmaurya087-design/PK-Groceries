import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

const isolatedDbUrl = process.env.E2E_DATABASE_URL;
const apiPort = isolatedDbUrl ? Number(process.env.E2E_API_PORT || 4010) : 4000;
const webPort = isolatedDbUrl ? Number(process.env.E2E_WEB_PORT || 3010) : 3000;
const adminPort = isolatedDbUrl ? Number(process.env.E2E_ADMIN_PORT || 3011) : 3001;

const apiUrl = `http://localhost:${apiPort}`;
const webUrl = `http://localhost:${webPort}`;
const adminUrl = `http://localhost:${adminPort}`;
process.env.E2E_ADMIN_URL = adminUrl;
process.env.E2E_API_URL = apiUrl;

const e2eEnv: Record<string, string> = isolatedDbUrl
  ? {
      ...(process.env as Record<string, string>),
      NODE_ENV: 'development',
      DATABASE_URL: isolatedDbUrl,
      API_PORT: String(apiPort),
      CORS_ORIGINS: `${webUrl},${adminUrl}`,
      TRUSTED_HOSTS: 'localhost,127.0.0.1',
      API_URL: apiUrl,
      NEXT_PUBLIC_API_URL: apiUrl,
      E2E_ADMIN_URL: adminUrl,
      E2E_API_URL: apiUrl,
      JWT_SECRET: process.env.JWT_SECRET || 'e2e-isolated-jwt-secret-key-min-32-chars',
      DISABLE_NOTIFICATION_WORKER: 'true',
    }
  : (process.env as Record<string, string>);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: webUrl, headless: true },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: isolatedDbUrl ? 'node apps/api/dist/main.js' : 'pnpm --filter @pk-groceries/api dev',
      url: `${apiUrl}/api/health/live`,
      reuseExistingServer: !isolatedDbUrl && !process.env.CI,
      timeout: 180_000,
      env: e2eEnv,
    },
    {
      command: `pnpm --filter @pk-groceries/web dev -p ${webPort} --hostname localhost`,
      url: webUrl,
      reuseExistingServer: !isolatedDbUrl && !process.env.CI,
      timeout: 180_000,
      env: e2eEnv,
    },
    {
      command: `pnpm --filter @pk-groceries/admin dev -p ${adminPort} --hostname localhost`,
      url: adminUrl,
      reuseExistingServer: !isolatedDbUrl && !process.env.CI,
      timeout: 180_000,
      env: e2eEnv,
    },
  ],
});
