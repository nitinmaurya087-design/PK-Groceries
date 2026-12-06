import { Prisma, PrismaClient } from '@pk-groceries/database';

export const REFRESH_TOKEN_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
export const REFRESH_TOKEN_RETENTION_BATCH_SIZE = 5_000;

type RawExecutor = Pick<PrismaClient, '$executeRaw'>;

export async function pruneExpiredRefreshTokenBatch(
  prisma: RawExecutor,
  now = new Date(),
  retentionMs = REFRESH_TOKEN_RETENTION_MS,
  batchSize = REFRESH_TOKEN_RETENTION_BATCH_SIZE,
): Promise<number> {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 10_000) {
    throw new RangeError('Refresh-token prune batch size must be between 1 and 10000.');
  }
  const cutoff = new Date(now.getTime() - retentionMs);
  return prisma.$executeRaw(Prisma.sql`
    WITH expired AS (
      SELECT token."tokenHash"
      FROM "SessionRefreshToken" AS token
      INNER JOIN "AuthSession" AS session ON session.id = token."sessionId"
      WHERE token."expiresAt" < ${cutoff}
        AND (
          session."revokedAt" IS NOT NULL
          OR session."expiresAt" <= ${now}
        )
      ORDER BY token."expiresAt" ASC
      LIMIT ${batchSize}
      FOR UPDATE OF token SKIP LOCKED
    )
    DELETE FROM "SessionRefreshToken" AS token
    USING expired
    WHERE token."tokenHash" = expired."tokenHash"
  `);
}
