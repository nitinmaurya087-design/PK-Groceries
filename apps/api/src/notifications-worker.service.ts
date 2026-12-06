import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from './prisma.service';

export type DispatchOutcome =
  | { status: 'SENT'; providerMessageId?: string }
  | { status: 'SKIPPED_UNCONFIGURED'; reason: string }
  | { status: 'FAILED'; error: string };

export type NotificationDispatcher = (item: {
  id: string;
  channel: string;
  userId: string | null;
  title: string;
  body: string;
  userEmail: string | null;
  userPhone: string | null;
  pushTokens: string[];
}) => Promise<DispatchOutcome>;

export const MAX_NOTIFICATION_ATTEMPTS = 5;

export function computeBackoffMs(attempts: number): number {
  return 30_000 * Math.pow(2, Math.max(0, attempts - 1));
}

export function formatWhatsAppPhone(phone: string): string | null {
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

@Injectable()
export class NotificationsWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsWorkerService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private stopped = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.DISABLE_NOTIFICATION_WORKER === 'true') {
      return;
    }
    const intervalMs = Math.max(
      5_000,
      Number(process.env.NOTIFICATION_WORKER_INTERVAL_MS || 15_000),
    );
    this.timer = setInterval(() => {
      void this.processPendingBatch();
    }, intervalMs);
  }

  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async getMetrics() {
    const groups = await this.prisma.notificationOutbox.groupBy({
      by: ['status'],
      _count: { id: true },
    });
    const deadLettered = await this.prisma.notificationOutbox.count({
      where: { deadLetteredAt: { not: null } },
    });
    return {
      countsByStatus: Object.fromEntries(groups.map((g) => [g.status, g._count.id])),
      deadLettered,
    };
  }

  async processPendingBatch(customDispatcher?: NotificationDispatcher): Promise<number> {
    if (this.running || this.stopped) return 0;
    this.running = true;
    try {
      const claimed = await this.prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "NotificationOutbox"
          WHERE status = 'PENDING'
            AND "nextAttemptAt" <= NOW()
            AND attempts < ${MAX_NOTIFICATION_ATTEMPTS}
          ORDER BY "createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 20
        `;
        if (rows.length === 0) return [];
        const ids = rows.map((r) => r.id);
        await tx.notificationOutbox.updateMany({
          where: { id: { in: ids } },
          data: { attempts: { increment: 1 } },
        });
        return tx.notificationOutbox.findMany({
          where: { id: { in: ids } },
          include: {
            user: {
              select: {
                email: true,
                phone: true,
                pushTokens: { select: { token: true } },
              },
            },
          },
        });
      });

      const dispatch = customDispatcher ?? ((item) => this.defaultDispatch(item));
      for (const item of claimed) {
        const outcome = await dispatch({
          id: item.id,
          channel: item.channel,
          userId: item.userId,
          title: item.title,
          body: item.body,
          userEmail: item.user?.email ?? null,
          userPhone: item.user?.phone ?? null,
          pushTokens: item.user?.pushTokens.map((t) => t.token) ?? [],
        });
        await this.applyOutcome(item.id, item.attempts, outcome);
      }
      return claimed.length;
    } catch (error) {
      this.logger.warn(`Notification batch failed: ${String(error)}`);
      return 0;
    } finally {
      this.running = false;
    }
  }

  async applyOutcome(id: string, attempts: number, outcome: DispatchOutcome) {
    if (outcome.status === 'SENT') {
      await this.prisma.notificationOutbox.update({
        where: { id },
        data: {
          status: 'SENT',
          sentAt: new Date(),
          lastError: null,
          ...(outcome.providerMessageId ? { providerMessageId: outcome.providerMessageId } : {}),
        },
      });
      return;
    }
    if (outcome.status === 'SKIPPED_UNCONFIGURED') {
      await this.prisma.notificationOutbox.update({
        where: { id },
        data: { status: 'SKIPPED_UNCONFIGURED', lastError: outcome.reason },
      });
      return;
    }
    const deadLetter = attempts >= MAX_NOTIFICATION_ATTEMPTS;
    await this.prisma.notificationOutbox.update({
      where: { id },
      data: {
        status: deadLetter ? 'FAILED' : 'PENDING',
        lastError: outcome.error.slice(0, 500),
        ...(deadLetter
          ? { deadLetteredAt: new Date() }
          : { nextAttemptAt: new Date(Date.now() + computeBackoffMs(attempts)) }),
      },
    });
  }

  async defaultDispatch(item: {
    id: string;
    channel: string;
    title: string;
    body: string;
    userEmail: string | null;
    userPhone: string | null;
    pushTokens: string[];
  }): Promise<DispatchOutcome> {
    if (item.channel === 'IN_APP') {
      return { status: 'SENT' };
    }
    if (item.channel === 'EMAIL') {
      const webhookUrl = process.env.SMTP_WEBHOOK_URL?.trim();
      const smtpHost = process.env.SMTP_HOST?.trim();
      if (!webhookUrl && !smtpHost) {
        return { status: 'SKIPPED_UNCONFIGURED', reason: 'SMTP credentials not configured.' };
      }
      if (!item.userEmail) {
        return { status: 'FAILED', error: 'Recipient email address missing.' };
      }
      if (webhookUrl) {
        try {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          const secret = process.env.SMTP_WEBHOOK_SECRET?.trim();
          if (secret) headers.Authorization = `Bearer ${secret}`;
          const res = await fetch(webhookUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              from: process.env.SMTP_FROM?.trim() || undefined,
              to: item.userEmail,
              subject: item.title,
              text: item.body,
            }),
            signal: AbortSignal.timeout(10_000),
          });
          if (!res.ok) return { status: 'FAILED', error: `Email relay returned ${res.status}` };
          const data = (await res.json().catch(() => null)) as {
            id?: string;
            messageId?: string;
          } | null;
          return {
            status: 'SENT',
            ...(data?.messageId || data?.id
              ? { providerMessageId: data.messageId ?? data.id }
              : {}),
          };
        } catch (err) {
          return { status: 'FAILED', error: String(err) };
        }
      }
      return {
        status: 'SKIPPED_UNCONFIGURED',
        reason: 'Direct SMTP transport requires SMTP_WEBHOOK_URL relay.',
      };
    }
    if (item.channel === 'PUSH') {
      const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
      if (!accessToken) {
        return { status: 'SKIPPED_UNCONFIGURED', reason: 'EXPO_ACCESS_TOKEN not configured.' };
      }
      if (item.pushTokens.length === 0) {
        return { status: 'SKIPPED_UNCONFIGURED', reason: 'No registered push tokens for user.' };
      }
      try {
        const res = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(
            item.pushTokens.map((to) => ({ to, title: item.title, body: item.body })),
          ),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) return { status: 'FAILED', error: `Expo Push returned ${res.status}` };
        const json = (await res.json().catch(() => null)) as {
          data?: Array<{ id?: string; status?: string; details?: { error?: string } }>;
        } | null;
        const tickets = Array.isArray(json?.data) ? json.data : [];
        const invalidTokens: string[] = [];
        let okTicketId: string | undefined;
        tickets.forEach((ticket, idx) => {
          if (ticket.status === 'ok' && !okTicketId && ticket.id) okTicketId = ticket.id;
          if (
            ticket.status === 'error' &&
            ticket.details?.error === 'DeviceNotRegistered' &&
            item.pushTokens[idx]
          ) {
            invalidTokens.push(item.pushTokens[idx]!);
          }
        });
        if (invalidTokens.length > 0) {
          await this.prisma.pushDeviceToken
            .deleteMany({ where: { token: { in: invalidTokens } } })
            .catch(() => null);
        }
        if (tickets.length > 0 && tickets.every((t) => t.status === 'error')) {
          return {
            status: 'FAILED',
            error: tickets[0]?.details?.error ?? 'Expo Push ticket failed.',
          };
        }
        return {
          status: 'SENT',
          ...(okTicketId ? { providerMessageId: okTicketId } : {}),
        };
      } catch (err) {
        return { status: 'FAILED', error: String(err) };
      }
    }
    if (item.channel === 'WHATSAPP') {
      const token = process.env.WHATSAPP_CLOUD_TOKEN?.trim();
      const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
      if (!token || !phoneId) {
        return {
          status: 'SKIPPED_UNCONFIGURED',
          reason: 'WhatsApp Business API credentials not configured.',
        };
      }
      if (!item.userPhone) {
        return { status: 'FAILED', error: 'Recipient phone number missing.' };
      }
      const formattedPhone = formatWhatsAppPhone(item.userPhone);
      if (!formattedPhone) {
        return { status: 'FAILED', error: 'Recipient phone number is invalid for WhatsApp.' };
      }
      const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim();
      const payload = templateName
        ? {
            messaging_product: 'whatsapp',
            to: formattedPhone,
            type: 'template',
            template: {
              name: templateName,
              language: { code: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en' },
              components: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: item.title },
                    { type: 'text', text: item.body },
                  ],
                },
              ],
            },
          }
        : {
            messaging_product: 'whatsapp',
            to: formattedPhone,
            type: 'text',
            text: { body: `${item.title}: ${item.body}` },
          };
      try {
        const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) return { status: 'FAILED', error: `WhatsApp API returned ${res.status}` };
        const json = (await res.json().catch(() => null)) as {
          messages?: Array<{ id?: string }>;
        } | null;
        const messageId = json?.messages?.[0]?.id;
        return {
          status: 'SENT',
          ...(messageId ? { providerMessageId: messageId } : {}),
        };
      } catch (err) {
        return { status: 'FAILED', error: String(err) };
      }
    }
    return { status: 'FAILED', error: `Unsupported channel ${item.channel}` };
  }
}
