import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@pk-groceries/database';
export { Prisma } from '@pk-groceries/database';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  async onModuleDestroy() {
    await this.$disconnect();
  }
  async isReady() {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
