import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string; cookie?: string; origin?: string };
      method: string;
      user?: { sub: string; role: string; sessionId: string };
    }>();
    const bearer = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    const cookieToken = request.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('pk_session='))
      ?.slice('pk_session='.length);
    const token = bearer || cookieToken;
    if (!token) throw new UnauthorizedException('Sign in is required.');
    try {
      const claims = await this.jwt.verifyAsync<{ sub?: string; sid?: string }>(token);
      if (!claims.sub || !claims.sid) throw new Error('Missing subject or session');
      if (!bearer && !['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase())) {
        const allowedOrigins = (
          process.env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:3001'
        )
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean);
        if (!request.headers.origin || !allowedOrigins.includes(request.headers.origin))
          throw new ForbiddenException('A valid request origin is required.');
      }
      const [user, session] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: claims.sub },
          select: { id: true, role: true, isActive: true },
        }),
        this.prisma.authSession.findUnique({
          where: { id: claims.sid },
          select: { id: true, userId: true, expiresAt: true, revokedAt: true },
        }),
      ]);
      if (!user?.isActive) throw new Error('Inactive account');
      if (
        !session ||
        session.userId !== user.id ||
        session.revokedAt ||
        session.expiresAt <= new Date()
      )
        throw new Error('Inactive session');
      request.user = { sub: user.id, role: user.role, sessionId: session.id };
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new UnauthorizedException('Your sign-in has expired. Please sign in again.');
    }
  }
}
