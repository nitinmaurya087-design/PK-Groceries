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
    const emailConfigured = Boolean(
      process.env.SMTP_WEBHOOK_URL?.trim() ||
      (process.env.SMTP_HOST?.trim() && process.env.SMTP_FROM?.trim()),
    );
    const pushConfigured = Boolean(process.env.EXPO_ACCESS_TOKEN?.trim());
    const whatsappConfigured = Boolean(
      process.env.WHATSAPP_CLOUD_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
    );

    const rows = [
      {
        userId: input.userId,
        channel: 'IN_APP' as const,
        eventType: input.eventType,
        title: input.title,
        body: input.body,
        status: 'SENT' as const,
        attempts: 1,
        lastError: null,
      },
      {
        userId: input.userId,
        channel: 'EMAIL' as const,
        eventType: input.eventType,
        title: input.title,
        body: input.body,
        status: (emailConfigured ? 'PENDING' : 'SKIPPED_UNCONFIGURED') as
          'PENDING' | 'SKIPPED_UNCONFIGURED',
        lastError: emailConfigured ? null : 'SMTP credentials not configured.',
      },
      {
        userId: input.userId,
        channel: 'PUSH' as const,
        eventType: input.eventType,
        title: input.title,
        body: input.body,
        status: (pushConfigured ? 'PENDING' : 'SKIPPED_UNCONFIGURED') as
          'PENDING' | 'SKIPPED_UNCONFIGURED',
        lastError: pushConfigured ? null : 'EXPO_ACCESS_TOKEN not configured.',
      },
      {
        userId: input.userId,
        channel: 'WHATSAPP' as const,
        eventType: input.eventType,
        title: input.title,
        body: input.body,
        status: (whatsappConfigured ? 'PENDING' : 'SKIPPED_UNCONFIGURED') as
          'PENDING' | 'SKIPPED_UNCONFIGURED',
        lastError: whatsappConfigured ? null : 'WhatsApp Business API credentials not configured.',
      },
    ];

    try {
      await this.prisma.notificationOutbox.createMany({ data: rows });
    } catch (error) {
      this.logger.warn(`Failed to enqueue order notification ${input.eventType}: ${String(error)}`);
    }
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
