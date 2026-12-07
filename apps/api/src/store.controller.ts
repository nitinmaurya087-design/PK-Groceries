import { BadRequestException, Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { deliverySettingsSchema, policySettingsSchema } from '@pk-groceries/shared';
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
    const upiQrImageUrl = process.env.UPI_QR_IMAGE_URL?.trim() || null;
    const upiEnabled = Boolean(upiQrImageUrl);
    const razorpayEnabled = Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim(),
    );
    return {
      deliveryEnabled,
      upiEnabled,
      razorpayEnabled,
      upiQrImageUrl,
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

  @Get('policies')
  async getPolicies() {
    const settings = await this.prisma.storeSettings.findUnique({
      where: { id: 1 },
      select: {
        privacyPolicyText: true,
        termsText: true,
        shippingPolicyText: true,
        returnPolicyText: true,
        refundPolicyText: true,
        updatedAt: true,
      },
    });
    return (
      settings ?? {
        privacyPolicyText: null,
        termsText: null,
        shippingPolicyText: null,
        returnPolicyText: null,
        refundPolicyText: null,
        updatedAt: null,
      }
    );
  }

  @Patch('policies')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  async updatePolicies(@Body() body: unknown) {
    const parsed = policySettingsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const data = {
      ...(parsed.data.privacyPolicyText !== undefined
        ? { privacyPolicyText: parsed.data.privacyPolicyText }
        : {}),
      ...(parsed.data.termsText !== undefined ? { termsText: parsed.data.termsText } : {}),
      ...(parsed.data.shippingPolicyText !== undefined
        ? { shippingPolicyText: parsed.data.shippingPolicyText }
        : {}),
      ...(parsed.data.returnPolicyText !== undefined
        ? { returnPolicyText: parsed.data.returnPolicyText }
        : {}),
      ...(parsed.data.refundPolicyText !== undefined
        ? { refundPolicyText: parsed.data.refundPolicyText }
        : {}),
    };
    return this.prisma.storeSettings.upsert({
      where: { id: 1 },
      update: data,
      create: { id: 1, ...data },
    });
  }
}
