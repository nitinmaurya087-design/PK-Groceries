import { Controller, Get, NotFoundException, Param, Patch, UseGuards } from '@nestjs/common';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { Roles } from './auth/roles';
import { RolesGuard } from './auth/roles.guard';
import { PrismaService } from './prisma.service';

@Controller('v1')
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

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
