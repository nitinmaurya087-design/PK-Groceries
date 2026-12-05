import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma.service';

const REFRESH_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
const ACCESS_LIFETIME = '10m';
type SessionMeta = { userAgent?: string | undefined; ipAddress?: string | undefined };
type SafeUser = { id: string; role: string };

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async create(user: SafeUser, meta: SessionMeta) {
    const id = randomUUID();
    const familyId = randomUUID();
    const expiresAt = new Date(Date.now() + REFRESH_LIFETIME_MS);
    const refreshToken = `${id}.${randomBytes(32).toString('base64url')}`;
    await this.prisma.$transaction(async (tx) => {
      await tx.authSession.create({
        data: {
          id,
          familyId,
          userId: user.id,
          userAgent: meta.userAgent?.slice(0, 500) ?? null,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          expiresAt,
        },
      });
      await tx.sessionRefreshToken.create({
        data: { tokenHash: digest(refreshToken), sessionId: id, familyId, expiresAt },
      });
    });
    return {
      sessionId: id,
      accessToken: await this.accessToken(user, id),
      refreshToken,
      refreshExpiresAt: expiresAt,
    };
  }

  async rotate(refreshToken: string) {
    if (!/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/.test(refreshToken)) {
      throw new UnauthorizedException('Refresh token is invalid.');
    }
    const tokenHash = digest(refreshToken);
    const current = await this.prisma.sessionRefreshToken.findUnique({
      where: { tokenHash },
      include: { session: { include: { user: true } } },
    });
    if (!current) throw new UnauthorizedException('Refresh token is invalid.');
    if (current.usedAt) {
      // A near-simultaneous second request is a legitimate client race. Reject
      // it without burning the family; older replays revoke the device session.
      if (Date.now() - current.usedAt.getTime() < 10_000) {
        throw new ConflictException(
          'Refresh request is already being processed. Retry with the latest session.',
        );
      }
      await this.revokeFamily(current.familyId);
      throw new UnauthorizedException('Refresh token reuse detected; sign in again.');
    }
    const now = new Date();
    if (
      current.expiresAt <= now ||
      current.session.expiresAt <= now ||
      current.session.revokedAt ||
      !current.session.user.isActive
    ) {
      await this.revokeSession(current.sessionId);
      throw new UnauthorizedException('Session has expired or was revoked. Sign in again.');
    }

    const nextRefreshToken = `${current.sessionId}.${randomBytes(32).toString('base64url')}`;
    const nextHash = digest(nextRefreshToken);
    try {
      await this.prisma.$transaction(
        async (tx) => {
          const consumed = await tx.sessionRefreshToken.updateMany({
            where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
            data: { usedAt: now },
          });
          if (consumed.count !== 1) throw new ConcurrentRefreshError();
          const active = await tx.authSession.updateMany({
            where: { id: current.sessionId, revokedAt: null, expiresAt: { gt: now } },
            data: { lastUsedAt: now },
          });
          if (active.count !== 1)
            throw new UnauthorizedException('Session has expired or was revoked.');
          await tx.sessionRefreshToken.create({
            data: {
              tokenHash: nextHash,
              sessionId: current.sessionId,
              familyId: current.familyId,
              expiresAt: current.session.expiresAt,
            },
          });
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (error instanceof ConcurrentRefreshError || isSerializationConflict(error)) {
        throw new ConflictException(
          'Refresh request is already being processed. Retry with the latest session.',
        );
      }
      throw error;
    }
    return {
      sessionId: current.sessionId,
      accessToken: await this.accessToken(current.session.user, current.sessionId),
      refreshToken: nextRefreshToken,
      refreshExpiresAt: current.session.expiresAt,
    };
  }

  async revokeSession(sessionId: string) {
    await this.prisma.authSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeFamily(familyId: string) {
    await this.prisma.authSession.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private accessToken(user: SafeUser, sessionId: string) {
    return this.jwt.signAsync(
      { sub: user.id, role: user.role, sid: sessionId },
      { expiresIn: ACCESS_LIFETIME },
    );
  }
}

class ConcurrentRefreshError extends Error {}
function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
function isSerializationConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2034';
}
