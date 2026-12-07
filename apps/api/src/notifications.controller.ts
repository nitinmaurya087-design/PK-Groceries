import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { Roles } from './auth/roles';
import { RolesGuard } from './auth/roles.guard';
import { PrismaService } from './prisma.service';
import { NotificationsWorkerService } from './notifications-worker.service';

const pushTokenSchema = z
  .object({
    token: z.string().trim().min(10).max(255),
    platform: z.enum(['ANDROID', 'IOS', 'WEB']).default('ANDROID'),
  })
  .strict();

@Controller('v1')
export class NotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly worker: NotificationsWorkerService,
  ) {}

  @Get('notifications')
  @UseGuards(AuthGuard)
  myNotifications(@CurrentUser() user: AuthUser) {
    return this.prisma.notificationOutbox.findMany({
      where: { userId: user.sub, channel: 'IN_APP' },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Patch('notifications/:id/read')
  @UseGuards(AuthGuard)
  async markRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const updated = await this.prisma.notificationOutbox.updateMany({
      where: { id, userId: user.sub, channel: 'IN_APP' },
      data: { readAt: new Date() },
    });
    if (!updated.count) throw new NotFoundException('Notification not found.');
    return { ok: true };
  }

  @Post('notifications/push-token')
  @UseGuards(AuthGuard)
  async registerPushToken(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = pushTokenSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return this.prisma.pushDeviceToken.upsert({
      where: { token: parsed.data.token },
      update: { userId: user.sub, platform: parsed.data.platform },
      create: { userId: user.sub, token: parsed.data.token, platform: parsed.data.platform },
    });
  }

  @Delete('notifications/push-token')
  @UseGuards(AuthGuard)
  async unregisterPushToken(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const token =
      body && typeof body === 'object' && 'token' in body && typeof body.token === 'string'
        ? body.token.trim()
        : '';
    if (!token) throw new BadRequestException('Push token is required.');
    const deleted = await this.prisma.pushDeviceToken.deleteMany({
      where: { userId: user.sub, token },
    });
    return { removed: deleted.count };
  }

  @Get('admin/notifications/metrics')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  metrics() {
    return this.worker.getMetrics();
  }

  @Get('admin/notifications/outbox')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  outbox() {
    return this.prisma.notificationOutbox.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
