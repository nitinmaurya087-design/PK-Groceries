import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async enqueueOrderNotification(input: {
    userId: string;
    eventType: string;
    title: string;
    body: string;
  }) {
    await this.prisma.notificationOutbox.create({
      data: {
        userId: input.userId,
        channel: 'IN_APP',
        eventType: input.eventType,
        title: input.title,
        body: input.body,
        status: 'SENT',
        attempts: 1,
      },
    });

    const emailConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
    await this.prisma.notificationOutbox.create({
      data: {
        userId: input.userId,
        channel: 'EMAIL',
        eventType: input.eventType,
        title: input.title,
        body: input.body,
        status: emailConfigured ? 'PENDING' : 'SKIPPED_UNCONFIGURED',
        lastError: emailConfigured ? null : 'SMTP credentials not configured.',
      },
    });
  }

  async enqueueAdminAlert(eventType: string, title: string, body: string) {
    try {
      await this.prisma.notificationOutbox.create({
        data: {
          channel: 'IN_APP',
          eventType,
          title,
          body,
          status: 'SENT',
          attempts: 1,
        },
      });
    } catch (error) {
      this.logger.warn(`Failed to enqueue admin alert ${eventType}: ${String(error)}`);
    }
  }
}
