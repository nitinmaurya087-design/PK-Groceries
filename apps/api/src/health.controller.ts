import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('live') live() {
    return { status: 'ok', service: 'pk-groceries-api' };
  }
  @Get('ready') async ready() {
    const database = await this.prisma.isReady();
    if (!database)
      throw new ServiceUnavailableException({ status: 'not_ready', database: 'unavailable' });
    return { status: 'ready', database: 'connected' };
  }
}
