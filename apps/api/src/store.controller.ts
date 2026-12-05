import { Controller, Get } from '@nestjs/common';
@Controller('v1/store')
export class StoreController {
  @Get('checkout-config') config() {
    const deliveryEnabled =
      (process.env.DELIVERY_ENABLED ?? 'false').toLowerCase() === 'true' &&
      (process.env.DELIVERY_PINCODES ?? '').split(',').some((pincode) => pincode.trim().length > 0);
    const upiEnabled = deliveryEnabled && Boolean(process.env.UPI_QR_IMAGE_URL);
    return {
      deliveryEnabled,
      upiEnabled,
      deliveryChargePaise: deliveryEnabled ? Number(process.env.DELIVERY_CHARGE_PAISE ?? 0) : null,
      payAtStoreEnabled: true,
    };
  }
}
