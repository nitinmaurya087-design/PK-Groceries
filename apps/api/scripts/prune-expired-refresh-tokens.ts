import { PrismaClient } from '@pk-groceries/database';
import {
  pruneExpiredRefreshTokenBatch,
  REFRESH_TOKEN_RETENTION_BATCH_SIZE,
} from '../src/auth/session-retention';

const prisma = new PrismaClient();

async function main() {
  let removed = 0;
  while (true) {
    const batch = await pruneExpiredRefreshTokenBatch(prisma);
    removed += batch;
    if (batch < REFRESH_TOKEN_RETENTION_BATCH_SIZE) break;
  }
  process.stdout.write(
    'Removed ' + removed + ' expired refresh-token hashes; session audit rows were retained.\n',
  );
}

main()
  .catch((error: unknown) => {
    process.stderr.write('Refresh-token retention cleanup failed.\n');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
