import { PrismaClient, UserRole } from '@prisma/client';
import { hash } from 'bcryptjs';

export type BootstrapAdminResult =
  | { status: 'created'; email: string }
  | { status: 'preserved'; email: string }
  | { status: 'skipped_existing_admin'; activeAdminCount: number }
  | { status: 'missing_configuration' };

export type BootstrapPrisma = Pick<PrismaClient, 'user'>;

export async function bootstrapAdminUser(
  prisma: BootstrapPrisma,
  env: Record<string, string | undefined>,
): Promise<BootstrapAdminResult> {
  const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase() ?? '';
  const adminPhone = env.ADMIN_PHONE?.trim() ?? '';
  const adminPassword = env.ADMIN_PASSWORD ?? '';

  if (!adminEmail && !adminPhone && !adminPassword) {
    const activeAdminCount = await prisma.user.count({
      where: { role: UserRole.ADMIN, isActive: true },
    });
    return activeAdminCount > 0
      ? { status: 'skipped_existing_admin', activeAdminCount }
      : { status: 'missing_configuration' };
  }

  if (!adminEmail || !adminPhone || !adminPassword) {
    throw new Error(
      'Set ADMIN_EMAIL, ADMIN_PHONE, and ADMIN_PASSWORD together to bootstrap an admin account.',
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error('ADMIN_EMAIL must be a valid email address.');
  }
  if (!/^\+[1-9]\d{7,14}$/.test(adminPhone)) {
    throw new Error('ADMIN_PHONE must be in E.164 format (for example +919876543210).');
  }
  if (adminPassword.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters long.');
  }

  const existing = await prisma.user.findUnique({
    where: { email: adminEmail },
    select: { id: true, email: true },
  });

  if (existing) {
    // Preserve existing passwordHash; only ensure role, phone, name, and active status are valid.
    await prisma.user.update({
      where: { email: adminEmail },
      data: {
        phone: adminPhone,
        name: 'PK Groceries Admin',
        role: UserRole.ADMIN,
        isActive: true,
      },
    });
    return { status: 'preserved', email: adminEmail };
  }

  await prisma.user.create({
    data: {
      name: 'PK Groceries Admin',
      email: adminEmail,
      phone: adminPhone,
      role: UserRole.ADMIN,
      isActive: true,
      passwordHash: await hash(adminPassword, 12),
    },
  });
  return { status: 'created', email: adminEmail };
}
