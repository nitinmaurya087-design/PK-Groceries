import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}
  async canActivate(context: ExecutionContext) {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: { authorization?: string }; user?: { sub: string; role: string } }>();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException('Sign in is required.');
    try {
      const claims = await this.jwt.verifyAsync<{ sub?: string }>(token);
      if (!claims.sub) throw new Error('Missing subject');
      const user = await this.prisma.user.findUnique({
        where: { id: claims.sub },
        select: { id: true, role: true, isActive: true },
      });
      if (!user?.isActive) throw new Error('Inactive account');
      request.user = { sub: user.id, role: user.role };
      return true;
    } catch {
      throw new UnauthorizedException('Your sign-in has expired. Please sign in again.');
    }
  }
}
