import { BadRequestException, Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { deliverySettingsSchema } from '@pk-groceries/shared';
import { AuthGuard } from './auth/auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles';
import { PrismaService } from './prisma.service';
@Controller('v1/store')
export class StoreController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('checkout-config') async config() {
    const settings = await this.prisma.storeSettings.findUnique({ where: { id: 1 } });
    const deliveryEnabled =
      settings?.deliveryEnabled === true && settings.serviceablePincodes.length > 0;
    const upiEnabled = deliveryEnabled && Boolean(process.env.UPI_QR_IMAGE_URL);
    return {
      deliveryEnabled,
      upiEnabled,
      upiQrImageUrl: upiEnabled ? process.env.UPI_QR_IMAGE_URL : null,
      deliveryChargePaise: deliveryEnabled ? (settings?.deliveryChargePaise ?? null) : null,
      minimumOrderPaise: settings?.minimumOrderPaise ?? 0,
      freeDeliveryAbovePaise: settings?.freeDeliveryAbovePaise ?? null,
      estimatedDeliveryText: settings?.estimatedDeliveryText ?? null,
      pickupEnabled: settings?.pickupEnabled ?? true,
      serviceablePincodes: deliveryEnabled ? (settings?.serviceablePincodes ?? []) : [],
      payAtStoreEnabled: settings?.pickupEnabled ?? true,
    };
  }

  @Get('settings')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  async getSettings() {
    const settings = await this.prisma.storeSettings.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1 },
    });
    return settings;
  }

  @Patch('settings')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  async updateSettings(@Body() body: unknown) {
    const parsed = deliverySettingsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const { freeDeliveryAbovePaise, estimatedDeliveryText, ...rest } = parsed.data;
    const data = {
      ...rest,
      ...(freeDeliveryAbovePaise !== undefined ? { freeDeliveryAbovePaise } : {}),
      ...(estimatedDeliveryText !== undefined ? { estimatedDeliveryText } : {}),
    };
    return this.prisma.storeSettings.upsert({
      where: { id: 1 },
      update: data,
      create: { id: 1, ...data },
    });
  }
}
