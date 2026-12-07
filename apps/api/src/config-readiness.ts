import { getInvoiceBusinessConfig } from './pdf-invoice';

export type IntegrationReadinessItem = {
  integration: string;
  codeImplemented: boolean;
  configured: boolean;
  mode?: string;
  missingVariables: string[];
  invalidVariables: string[];
  providerConnectivityVerified: boolean;
  liveDeliveryOrTransactionVerified: boolean;
};

function isValidUrl(value: string, requireHttps = false): boolean {
  try {
    const parsed = new URL(value);
    if (requireHttps) return parsed.protocol === 'https:';
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export type ReadinessDbFacts = {
  realInStockProducts?: number;
  deliveryEnabled?: boolean;
  serviceablePincodesCount?: number;
};

export function evaluateIntegrationReadiness(
  dbFacts?: ReadinessDbFacts,
): IntegrationReadinessItem[] {
  const rzpKeyId = process.env.RAZORPAY_KEY_ID?.trim() ?? '';
  const rzpSecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? '';
  const rzpWebhook = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? '';
  const rzpMissing = [
    !rzpKeyId ? 'RAZORPAY_KEY_ID' : null,
    !rzpSecret ? 'RAZORPAY_KEY_SECRET' : null,
    !rzpWebhook ? 'RAZORPAY_WEBHOOK_SECRET' : null,
  ].filter((x): x is string => Boolean(x));
  const rzpInvalid =
    rzpKeyId && !rzpKeyId.startsWith('rzp_test_') && !rzpKeyId.startsWith('rzp_live_')
      ? ['RAZORPAY_KEY_ID']
      : [];

  const upiUrl = process.env.UPI_QR_IMAGE_URL?.trim() ?? '';
  const upiMissing = !upiUrl ? ['UPI_QR_IMAGE_URL'] : [];
  const upiInvalid =
    upiUrl && !upiUrl.startsWith('/api/') && !isValidUrl(upiUrl, true) ? ['UPI_QR_IMAGE_URL'] : [];

  const smtpUrl = process.env.SMTP_WEBHOOK_URL?.trim() ?? '';
  const smtpFrom = process.env.SMTP_FROM?.trim() ?? '';
  const emailMissing = [
    !smtpUrl ? 'SMTP_WEBHOOK_URL' : null,
    !smtpFrom ? 'SMTP_FROM' : null,
  ].filter((x): x is string => Boolean(x));
  const emailInvalid = [
    smtpUrl && !isValidUrl(smtpUrl) ? 'SMTP_WEBHOOK_URL' : null,
    smtpFrom && !smtpFrom.includes('@') ? 'SMTP_FROM' : null,
  ].filter((x): x is string => Boolean(x));

  const expoToken = process.env.EXPO_ACCESS_TOKEN?.trim() ?? '';
  const pushMissing = !expoToken ? ['EXPO_ACCESS_TOKEN'] : [];

  const waToken = process.env.WHATSAPP_CLOUD_TOKEN?.trim() ?? '';
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? '';
  const waMissing = [
    !waToken ? 'WHATSAPP_CLOUD_TOKEN' : null,
    !waPhoneId ? 'WHATSAPP_PHONE_NUMBER_ID' : null,
  ].filter((x): x is string => Boolean(x));
  const waInvalid = waPhoneId && !/^\d{5,30}$/.test(waPhoneId) ? ['WHATSAPP_PHONE_NUMBER_ID'] : [];

  const gst = getInvoiceBusinessConfig();
  const gstMissing = gst.gstRegistered
    ? [
        !gst.legalName ? 'BUSINESS_LEGAL_NAME' : null,
        !gst.address ? 'BUSINESS_ADDRESS' : null,
        !gst.gstin ? 'BUSINESS_GSTIN' : null,
      ].filter((x): x is string => Boolean(x))
    : [];
  const gstInvalid = gst.gstRegistered && gst.gstin && !gst.gstinValid ? ['BUSINESS_GSTIN'] : [];

  const storageProvider = (process.env.STORAGE_PROVIDER ?? 'local').trim().toLowerCase();
  const s3Bucket = process.env.STORAGE_S3_BUCKET?.trim() ?? '';
  const s3Endpoint = process.env.STORAGE_S3_ENDPOINT?.trim() ?? '';
  const s3Key = process.env.STORAGE_S3_ACCESS_KEY_ID?.trim() ?? '';
  const s3Secret = process.env.STORAGE_S3_SECRET_ACCESS_KEY?.trim() ?? '';
  const storageMissing =
    storageProvider === 's3'
      ? [
          !s3Bucket ? 'STORAGE_S3_BUCKET' : null,
          !s3Endpoint ? 'STORAGE_S3_ENDPOINT' : null,
          !s3Key ? 'STORAGE_S3_ACCESS_KEY_ID' : null,
          !s3Secret ? 'STORAGE_S3_SECRET_ACCESS_KEY' : null,
        ].filter((x): x is string => Boolean(x))
      : [];
  const storageInvalid = [
    storageProvider !== 'local' && storageProvider !== 's3' ? 'STORAGE_PROVIDER' : null,
    storageProvider === 's3' && s3Endpoint && !isValidUrl(s3Endpoint, true)
      ? 'STORAGE_S3_ENDPOINT'
      : null,
  ].filter((x): x is string => Boolean(x));

  const mobileStagingUrl = process.env.EXPO_PUBLIC_API_URL?.trim() ?? '';
  const mobileMissing = !mobileStagingUrl ? ['EXPO_PUBLIC_API_URL'] : [];
  const mobileInvalid =
    mobileStagingUrl &&
    (!isValidUrl(mobileStagingUrl, true) ||
      /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)/i.test(mobileStagingUrl))
      ? ['EXPO_PUBLIC_API_URL']
      : [];

  const profileMissing = [
    !gst.legalName ? 'BUSINESS_LEGAL_NAME' : null,
    !gst.address ? 'BUSINESS_ADDRESS' : null,
  ].filter((x): x is string => Boolean(x));

  const realInStock = dbFacts?.realInStockProducts ?? 0;
  const deliveryReady = Boolean(
    dbFacts?.deliveryEnabled && (dbFacts?.serviceablePincodesCount ?? 0) > 0,
  );

  return [
    {
      integration: 'storeProfile',
      codeImplemented: true,
      configured: profileMissing.length === 0,
      missingVariables: profileMissing,
      invalidVariables: [],
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'catalogue',
      codeImplemented: true,
      configured: realInStock > 0,
      mode: `${realInStock} real in-stock`,
      missingVariables: realInStock > 0 ? [] : ['REAL_CATALOGUE_PRODUCTS'],
      invalidVariables: [],
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'deliverySettings',
      codeImplemented: true,
      configured: deliveryReady,
      missingVariables: deliveryReady ? [] : ['SERVICEABLE_PINCODES_AND_DELIVERY_ENABLED'],
      invalidVariables: [],
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'mobileStagingApi',
      codeImplemented: true,
      configured: mobileMissing.length === 0 && mobileInvalid.length === 0,
      missingVariables: mobileMissing,
      invalidVariables: mobileInvalid,
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'razorpay',
      codeImplemented: true,
      configured: rzpMissing.length === 0 && rzpInvalid.length === 0,
      ...(rzpKeyId.startsWith('rzp_test_')
        ? { mode: 'test' }
        : rzpKeyId.startsWith('rzp_live_')
          ? { mode: 'live' }
          : {}),
      missingVariables: rzpMissing,
      invalidVariables: rzpInvalid,
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'manualUpi',
      codeImplemented: true,
      configured: upiMissing.length === 0 && upiInvalid.length === 0,
      missingVariables: upiMissing,
      invalidVariables: upiInvalid,
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'email',
      codeImplemented: true,
      configured: emailMissing.length === 0 && emailInvalid.length === 0,
      missingVariables: emailMissing,
      invalidVariables: emailInvalid,
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'expoPush',
      codeImplemented: true,
      configured: pushMissing.length === 0,
      missingVariables: pushMissing,
      invalidVariables: [],
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'whatsapp',
      codeImplemented: true,
      configured: waMissing.length === 0 && waInvalid.length === 0,
      missingVariables: waMissing,
      invalidVariables: waInvalid,
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'gstInvoice',
      codeImplemented: true,
      configured: gst.gstRegistered ? gst.gstReady : true,
      mode: gst.gstRegistered ? 'gst-registered' : 'non-gst',
      missingVariables: gstMissing,
      invalidVariables: gstInvalid,
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
    {
      integration: 'storage',
      codeImplemented: true,
      configured: storageMissing.length === 0 && storageInvalid.length === 0,
      mode: storageProvider,
      missingVariables: storageMissing,
      invalidVariables: storageInvalid,
      providerConnectivityVerified: false,
      liveDeliveryOrTransactionVerified: false,
    },
  ];
}
