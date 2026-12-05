import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { CatalogController } from './catalog.controller';
import { HealthController } from './health.controller';
import { CartController } from './cart.controller';
import { OrdersController } from './orders.controller';
import { AdminController } from './admin.controller';
import { AddressesController } from './addresses.controller';
import { InventoryController } from './inventory.controller';
import { StoreController } from './store.controller';
import { AdminOrdersController } from './admin-orders.controller';
import { PosController } from './pos.controller';
import { ReportsController } from './reports.controller';
import { AuthGuard } from './auth/auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { PrismaService } from './prisma.service';
import { SessionsService } from './auth/sessions.service';

const jwtSecret =
  process.env.JWT_SECRET ??
  (process.env.NODE_ENV === 'production'
    ? undefined
    : 'local-development-secret-change-before-deploy-please');
if (!jwtSecret || (process.env.NODE_ENV === 'production' && jwtSecret.length < 32))
  throw new Error('Production JWT_SECRET must be set and contain at least 32 characters.');

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    JwtModule.register({ secret: jwtSecret, signOptions: { expiresIn: '10m' } }),
  ],
  controllers: [
    HealthController,
    CatalogController,
    AuthController,
    CartController,
    OrdersController,
    AdminController,
    AddressesController,
    InventoryController,
    StoreController,
    AdminOrdersController,
    PosController,
    ReportsController,
  ],
  providers: [
    PrismaService,
    SessionsService,
    AuthGuard,
    RolesGuard,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
