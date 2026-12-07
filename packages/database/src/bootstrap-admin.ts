import { PrismaClient } from '@prisma/client';
import { bootstrapAdminUser } from './admin-bootstrap';

const prisma = new PrismaClient();

async function main() {
  const result = await bootstrapAdminUser(prisma, process.env);
  if (result.status === 'created') {
    console.log(`Bootstrapped new admin account ${result.email}.`);
  } else if (result.status === 'preserved') {
    console.log(`Preserved existing admin account ${result.email} (password unchanged).`);
  } else if (result.status === 'skipped_existing_admin') {
    console.log(
      `Skipped admin bootstrap: ${result.activeAdminCount} active admin account(s) already exist.`,
    );
  } else {
    console.error(
      'No ADMIN_* bootstrap variables set and no active admin exists. Set ADMIN_EMAIL, ADMIN_PHONE, and ADMIN_PASSWORD.',
    );
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
