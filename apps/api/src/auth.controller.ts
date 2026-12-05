import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { loginSchema, registerSchema } from '@pk-groceries/shared';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from './prisma.service';

@Controller('v1/auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('register')
  async register(@Body() body: unknown): Promise<unknown> {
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
    return { user, accessToken: await this.jwt.signAsync({ sub: user.id, role: user.role }) };
  }
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  async login(@Body() body: unknown): Promise<unknown> {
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
    return {
      user: safeUser,
      accessToken: await this.jwt.signAsync({ sub: user.id, role: user.role }),
    };
  }
}

function isUniqueError(error: unknown): error is { code: 'P2002' } {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
