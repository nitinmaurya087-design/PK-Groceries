import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Patch,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { loginSchema, registerSchema } from '@pk-groceries/shared';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from './prisma.service';
import { AuthGuard } from './auth/auth.guard';
import { CurrentUser, type AuthUser } from './auth/current-user';
import { SessionsService } from './auth/sessions.service';
import { profileSchema, passwordChangeSchema } from '@pk-groceries/shared';
import {
  cookieOptions,
  isAllowedOrigin,
  refreshCookiePath,
  securityConfig,
} from './security-config';

type SessionRequest = {
  get(name: string): string | undefined;
  headers: { cookie?: string };
  ip?: string;
};
type SessionResponse = {
  cookie(name: string, value: string, options: Record<string, unknown>): void;
  clearCookie(name: string, options: Record<string, unknown>): void;
};

@Controller('v1/auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
  ) {}
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body() body: unknown,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: SessionResponse,
  ): Promise<unknown> {
    assertBrowserOrigin(request);
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const input = parsed.data;
    const exists = await this.prisma.user.findFirst({
      where: { OR: [{ email: input.email.toLowerCase() }, { phone: input.phone }] },
      select: { id: true },
    });
    if (exists) throw new ConflictException('An account with this email or phone already exists.');
    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          name: input.name,
          email: input.email.toLowerCase(),
          phone: input.phone,
          passwordHash: await hash(input.password, 12),
        },
        select: { id: true, name: true, email: true, phone: true, role: true },
      });
    } catch (error) {
      if (isUniqueError(error))
        throw new ConflictException('An account with this email or phone already exists.');
      throw error;
    }
    return this.issueSession(user, request, response);
  }
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  async login(
    @Body() body: unknown,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: SessionResponse,
  ): Promise<unknown> {
    assertBrowserOrigin(request);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const identifier = parsed.data.identifier.toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { phone: parsed.data.identifier }] },
    });
    if (!user || !user.isActive || !(await compare(parsed.data.password, user.passwordHash)))
      throw new UnauthorizedException('Invalid email/phone or password.');
    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
    return this.issueSession(safeUser, request, response);
  }

  @UseGuards(AuthGuard)
  @Get('me')
  async me(@CurrentUser() current: AuthUser) {
    return this.prisma.user.findUnique({
      where: { id: current.sub },
      select: { id: true, name: true, email: true, phone: true, role: true },
    });
  }

  @UseGuards(AuthGuard)
  @HttpCode(200)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: SessionResponse,
  ) {
    await this.sessions.revokeSession(user.sessionId);
    clearSessionCookies(response);
    return { success: true };
  }

  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  async refresh(
    @Body() body: unknown,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: SessionResponse,
  ) {
    const cookieToken = readCookie(request.headers.cookie, 'pk_refresh');
    const browserRequest =
      Boolean(cookieToken) ||
      Boolean(request.get('origin')) ||
      request.get('x-pk-session') === 'cookie';
    if (browserRequest && !isAllowedOrigin(request.get('origin'), securityConfig))
      throw new ForbiddenException('A valid request origin is required.');
    const supplied =
      typeof body === 'object' &&
      body !== null &&
      'refreshToken' in body &&
      typeof body.refreshToken === 'string'
        ? body.refreshToken
        : undefined;
    const result = await this.sessions.rotate(cookieToken ?? supplied ?? '');
    if (cookieToken || request.get('x-pk-session') === 'cookie' || request.get('origin')) {
      setSessionCookies(response, result);
      return { user: await this.safeUser(result.sessionId) };
    }
    return { ...result, user: await this.safeUser(result.sessionId) };
  }

  @UseGuards(AuthGuard)
  @Get('sessions')
  async listSessions(@CurrentUser() user: AuthUser) {
    return this.prisma.authSession
      .findMany({
        where: { userId: user.sub, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, userAgent: true, createdAt: true, lastUsedAt: true, expiresAt: true },
        orderBy: { lastUsedAt: 'desc' },
      })
      .then((sessions) =>
        sessions.map((session) => ({ ...session, current: session.id === user.sessionId })),
      );
  }

  @UseGuards(AuthGuard)
  @Delete('sessions/:id')
  async revokeDevice(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const result = await this.prisma.authSession.updateMany({
      where: { id, userId: user.sub, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!result.count) throw new BadRequestException('Session not found.');
    return { revoked: true, current: id === user.sessionId };
  }

  @UseGuards(AuthGuard)
  @Post('logout-all')
  @HttpCode(200)
  async logoutAll(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: SessionResponse,
  ) {
    await this.prisma.authSession.updateMany({
      where: { userId: user.sub, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    clearSessionCookies(response);
    return { success: true };
  }

  @UseGuards(AuthGuard)
  @Patch('profile')
  async updateProfile(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = profileSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const existing = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: { email: true, phone: true, passwordHash: true },
    });
    if (!existing) throw new UnauthorizedException('Account is unavailable.');
    const contactChanged =
      parsed.data.email.toLowerCase() !== existing.email || parsed.data.phone !== existing.phone;
    if (
      contactChanged &&
      (!parsed.data.currentPassword ||
        !(await compare(parsed.data.currentPassword, existing.passwordHash)))
    )
      throw new UnauthorizedException('Enter your current password to change your email or phone.');
    const profile = { name: parsed.data.name, email: parsed.data.email, phone: parsed.data.phone };
    try {
      return await this.prisma.user.update({
        where: { id: user.sub },
        data: { ...profile, email: profile.email.toLowerCase() },
        select: { id: true, name: true, email: true, phone: true, role: true },
      });
    } catch (error) {
      if (isUniqueError(error))
        throw new ConflictException('That email or phone number is already in use.');
      throw error;
    }
  }

  @UseGuards(AuthGuard)
  @Patch('password')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async changePassword(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = passwordChangeSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const account = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: { passwordHash: true },
    });
    if (!account || !(await compare(parsed.data.currentPassword, account.passwordHash)))
      throw new UnauthorizedException('Current password is incorrect.');
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.sub },
        data: { passwordHash: await hash(parsed.data.newPassword, 12) },
      });
      await tx.authSession.updateMany({
        where: { userId: user.sub, id: { not: user.sessionId }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
    return { changed: true, otherSessionsRevoked: true };
  }

  private async issueSession(
    user: { id: string; role: string; [key: string]: unknown },
    request: SessionRequest,
    response: SessionResponse,
  ) {
    const session = await this.sessions.create(user, {
      userAgent: request.get('user-agent'),
      ipAddress: request.ip,
    });
    if (request.get('x-pk-session') === 'cookie' || request.get('origin')) {
      setSessionCookies(response, session);
      return { user };
    }
    return {
      user,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      sessionId: session.sessionId,
    };
  }

  private safeUser(sessionId: string) {
    return this.prisma.authSession
      .findUnique({
        where: { id: sessionId },
        select: {
          user: { select: { id: true, name: true, email: true, phone: true, role: true } },
        },
      })
      .then((result) => result?.user);
  }
}

const REFRESH_COOKIE_MAX_AGE = 30 * 24 * 60 * 60 * 1000;
function setSessionCookies(
  response: SessionResponse,
  session: { accessToken: string; refreshToken: string },
) {
  response.cookie('pk_session', session.accessToken, {
    ...cookieOptions(securityConfig),
    maxAge: 10 * 60 * 1000,
  });
  response.cookie('pk_refresh', session.refreshToken, {
    ...cookieOptions(securityConfig, refreshCookiePath()),
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
}
function clearSessionCookies(response: SessionResponse) {
  response.clearCookie('pk_session', cookieOptions(securityConfig));
  response.clearCookie('pk_refresh', cookieOptions(securityConfig, refreshCookiePath()));
}

function assertBrowserOrigin(request: SessionRequest) {
  if (
    (request.get('origin') || request.get('x-pk-session') === 'cookie') &&
    !isAllowedOrigin(request.get('origin'), securityConfig)
  ) {
    throw new ForbiddenException('A valid request origin is required.');
  }
}
function readCookie(header: string | undefined, name: string) {
  return header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}
function isUniqueError(error: unknown): error is { code: 'P2002' } {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
