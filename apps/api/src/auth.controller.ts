import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { loginSchema, registerSchema } from '@pk-groceries/shared';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from './prisma.service';
import { AuthGuard } from './auth/auth.guard';
import { CurrentUser, type AuthUser } from './auth/current-user';

type SessionRequest = { get(name: string): string | undefined };
type SessionResponse = {
  cookie(name: string, value: string, options: Record<string, unknown>): void;
  clearCookie(name: string, options: Record<string, unknown>): void;
};

@Controller('v1/auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body() body: unknown,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: SessionResponse,
  ): Promise<unknown> {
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
  logout(@Res({ passthrough: true }) response: SessionResponse) {
    response.clearCookie('pk_session', cookieOptions());
    return { success: true };
  }

  private async issueSession(
    user: { id: string; role: string; [key: string]: unknown },
    request: SessionRequest,
    response: SessionResponse,
  ) {
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    if (request.get('x-pk-session') === 'cookie' || request.get('origin')) {
      response.cookie('pk_session', accessToken, { ...cookieOptions(), maxAge: 60 * 60 * 1000 });
      return { user };
    }
    return { user, accessToken };
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/api',
  };
}

function isUniqueError(error: unknown): error is { code: 'P2002' } {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
