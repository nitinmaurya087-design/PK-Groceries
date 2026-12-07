import assert from 'node:assert/strict';
import test from 'node:test';
import { UserRole } from '@prisma/client';
import { bootstrapAdminUser, type BootstrapPrisma } from './admin-bootstrap';

function createMockPrisma(
  existingUsers: Array<{ id: string; email: string; passwordHash: string }>,
) {
  const users = [...existingUsers];
  const prisma = {
    user: {
      count: async ({ where }: { where: { role: UserRole; isActive: boolean } }) =>
        where.role === UserRole.ADMIN && where.isActive ? users.length : 0,
      findUnique: async ({ where }: { where: { email: string } }) =>
        users.find((u) => u.email === where.email) ?? null,
      update: async ({
        where,
        data,
      }: {
        where: { email: string };
        data: { phone: string; name: string; role: UserRole; isActive: boolean };
      }) => {
        const target = users.find((u) => u.email === where.email);
        if (!target) throw new Error('Not found');
        Object.assign(target, data);
        return target;
      },
      create: async ({
        data,
      }: {
        data: { email: string; passwordHash: string; role: UserRole; isActive: boolean };
      }) => {
        const created = { id: `usr_${users.length + 1}`, ...data };
        users.push(created);
        return created;
      },
    },
  };
  return { prisma: prisma as unknown as BootstrapPrisma, users };
}

test('bootstrapAdminUser creates new ADMIN user when env is valid', async () => {
  const { prisma, users } = createMockPrisma([]);
  const res = await bootstrapAdminUser(prisma, {
    ADMIN_EMAIL: 'Owner@Example.com',
    ADMIN_PHONE: '+919876543210',
    ADMIN_PASSWORD: 'StrongTestPassword!123',
  });
  assert.deepEqual(res, { status: 'created', email: 'owner@example.com' });
  assert.equal(users.length, 1);
  assert.notEqual(users[0]?.passwordHash, 'StrongTestPassword!123');
});

test('bootstrapAdminUser preserves existing admin passwordHash without overwriting', async () => {
  const originalHash = '$2a$12$existingpreservedhashvalue';
  const { prisma, users } = createMockPrisma([
    { id: 'usr_1', email: 'admin@pkgroceries.local', passwordHash: originalHash },
  ]);
  const res = await bootstrapAdminUser(prisma, {
    ADMIN_EMAIL: 'admin@pkgroceries.local',
    ADMIN_PHONE: '+919876543210',
    ADMIN_PASSWORD: 'DifferentPassword!123',
  });
  assert.deepEqual(res, { status: 'preserved', email: 'admin@pkgroceries.local' });
  assert.equal(users[0]?.passwordHash, originalHash);
});

test('bootstrapAdminUser skips safely when env omitted and active admin exists, and reports missing_configuration when none exist', async () => {
  const withAdmin = createMockPrisma([
    { id: 'usr_1', email: 'admin@pkgroceries.local', passwordHash: 'hash' },
  ]);
  assert.deepEqual(await bootstrapAdminUser(withAdmin.prisma, {}), {
    status: 'skipped_existing_admin',
    activeAdminCount: 1,
  });

  const withoutAdmin = createMockPrisma([]);
  assert.deepEqual(await bootstrapAdminUser(withoutAdmin.prisma, {}), {
    status: 'missing_configuration',
  });
});

test('bootstrapAdminUser rejects partial or weak configuration with clear errors', async () => {
  const { prisma } = createMockPrisma([]);
  await assert.rejects(
    () => bootstrapAdminUser(prisma, { ADMIN_EMAIL: 'admin@example.com' }),
    /Set ADMIN_EMAIL, ADMIN_PHONE, and ADMIN_PASSWORD together/,
  );
  await assert.rejects(
    () =>
      bootstrapAdminUser(prisma, {
        ADMIN_EMAIL: 'admin@example.com',
        ADMIN_PHONE: '+919876543210',
        ADMIN_PASSWORD: 'short',
      }),
    /at least 12 characters/,
  );
});
