import { ConflictException } from '@nestjs/common';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export type InvoiceBusinessConfig = {
  legalName: string | null;
  address: string | null;
  gstRegistered: boolean;
  gstin: string | null;
  gstinValid: boolean;
  gstRatePercent: number;
  gstReady: boolean;
};

export type InvoiceOrderData = {
  orderNumber: string;
  createdAt: Date | string;
  channel: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  subtotalPaise: number;
  deliveryPaise: number;
  discountPaise: number;
  totalPaise: number;
  user: { name: string; phone: string; email?: string | null };
  address: { line1: string; locality: string; city: string; postalCode: string } | null;
  items: Array<{
    productName: string;
    variantName?: string | null;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
  refunds?: Array<{ amountPaise: number; reason: string }>;
};

export function getInvoiceBusinessConfig(): InvoiceBusinessConfig {
  const legalName = process.env.BUSINESS_LEGAL_NAME?.trim() || null;
  const address = process.env.BUSINESS_ADDRESS?.trim() || null;
  const rawGstin = process.env.BUSINESS_GSTIN?.trim().toUpperCase() || null;
  const gstRegistered =
    process.env.BUSINESS_GST_REGISTERED?.trim().toLowerCase() === 'true' || Boolean(rawGstin);
  const gstinValid = rawGstin ? GSTIN_REGEX.test(rawGstin) : false;
  const rawRate = Number(process.env.BUSINESS_DEFAULT_GST_RATE_PERCENT ?? '0');
  const gstRatePercent = Number.isFinite(rawRate) && rawRate >= 0 && rawRate <= 28 ? rawRate : 0;
  const gstReady = Boolean(gstRegistered && legalName && address && gstinValid);
  return {
    legalName,
    address,
    gstRegistered,
    gstin: rawGstin,
    gstinValid,
    gstRatePercent,
    gstReady,
  };
}

export function assertGstInvoiceReady(): InvoiceBusinessConfig {
  const config = getInvoiceBusinessConfig();
  if (!config.gstReady) {
    throw new ConflictException(
      'GST invoice configuration is incomplete. Configure BUSINESS_LEGAL_NAME, BUSINESS_ADDRESS, and a valid BUSINESS_GSTIN.',
    );
  }
  return config;
}

function formatRs(paise: number): string {
  return `Rs. ${(paise / 100).toFixed(2)}`;
}

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replaceAll('\\', '\\\\')
    .replaceAll('(', '\\(')
    .replaceAll(')', '\\)');
}

export function buildOrderInvoicePdf(
  order: InvoiceOrderData,
  config: InvoiceBusinessConfig = getInvoiceBusinessConfig(),
): Buffer {
  const lines: string[] = [];
  const invoiceDate = new Date(order.createdAt).toISOString().slice(0, 10);
  const refundedPaise = (order.refunds ?? []).reduce((sum, r) => sum + r.amountPaise, 0);

  lines.push(config.gstReady ? 'TAX INVOICE' : 'ORDER INVOICE (NON-GST)');
  lines.push(config.legalName ?? 'PK Groceries');
  lines.push(config.address ?? 'Musafirkhana, Amethi, Uttar Pradesh, India');
  lines.push('Support: +91 8317010462 | nitinmaurya087@gmail.com');
  if (config.gstReady && config.gstin) {
    lines.push(`GSTIN: ${config.gstin}`);
  }
  lines.push('------------------------------------------------------------------------');
  lines.push(`Invoice No: INV-${order.orderNumber}   Date: ${invoiceDate}`);
  lines.push(
    `Order Ref : ${order.orderNumber}   Channel: ${order.channel}   Status: ${order.status}`,
  );
  lines.push(`Payment   : ${order.paymentMethod.replaceAll('_', ' ')} (${order.paymentStatus})`);
  lines.push(`Customer  : ${order.user.name} (${order.user.phone})`);
  lines.push(
    order.address
      ? `Delivery  : ${order.address.line1}, ${order.address.locality}, ${order.address.city} ${order.address.postalCode}`
      : 'Delivery  : Store pickup / Counter POS',
  );
  lines.push('------------------------------------------------------------------------');
  lines.push('Item                                     Qty   Unit Price    Line Total');
  lines.push('------------------------------------------------------------------------');

  for (const item of order.items) {
    const label = item.variantName ? `${item.productName} (${item.variantName})` : item.productName;
    const firstChunk = label.slice(0, 38).padEnd(38, ' ');
    const qty = String(item.quantity).padStart(4, ' ');
    const unit = formatRs(item.unitPricePaise).padStart(12, ' ');
    const total = formatRs(item.lineTotalPaise).padStart(13, ' ');
    lines.push(`${firstChunk} ${qty} ${unit} ${total}`);
    for (let offset = 38; offset < label.length; offset += 38) {
      lines.push(`  ${label.slice(offset, offset + 36)}`);
    }
  }

  lines.push('------------------------------------------------------------------------');
  lines.push(`Subtotal      : ${formatRs(order.subtotalPaise)}`);
  if (order.deliveryPaise > 0) {
    lines.push(`Delivery      : ${formatRs(order.deliveryPaise)}`);
  }
  if (order.discountPaise > 0) {
    lines.push(`Discount      : -${formatRs(order.discountPaise)}`);
  }
  if (config.gstReady && config.gstRatePercent > 0) {
    const taxablePaise = Math.round(order.totalPaise / (1 + config.gstRatePercent / 100));
    const taxPaise = order.totalPaise - taxablePaise;
    const halfTax = Math.floor(taxPaise / 2);
    lines.push(`Taxable Value : ${formatRs(taxablePaise)}`);
    lines.push(
      `CGST (${(config.gstRatePercent / 2).toFixed(1)}%): ${formatRs(halfTax)} | SGST (${(config.gstRatePercent / 2).toFixed(1)}%): ${formatRs(taxPaise - halfTax)}`,
    );
  }
  lines.push(`Total Payable : ${formatRs(order.totalPaise)}`);
  if (refundedPaise > 0) {
    lines.push(`Refunded      : ${formatRs(refundedPaise)}`);
  }

  const LINES_PER_PAGE = 48;
  const pageChunks: string[][] = [];
  for (let i = 0; i < lines.length; i += LINES_PER_PAGE) {
    pageChunks.push(lines.slice(i, i + LINES_PER_PAGE));
  }
  if (pageChunks.length === 0) pageChunks.push(['']);

  const fontObjNum = 3;
  const pageObjNums: number[] = [];
  const pageAndContentObjs: string[] = [];
  let nextObjNum = 4;

  for (const chunk of pageChunks) {
    const pageObjNum = nextObjNum++;
    const contentObjNum = nextObjNum++;
    pageObjNums.push(pageObjNum);

    const contentOps = [
      'BT',
      '/F1 10 Tf',
      '40 770 Td',
      '14 TL',
      ...chunk.map((line, idx) =>
        idx === 0 ? `(${escapePdfText(line)}) Tj` : `T* (${escapePdfText(line)}) Tj`,
      ),
      'ET',
    ].join('\n');

    pageAndContentObjs.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontObjNum} 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`,
    );
    pageAndContentObjs.push(
      `${contentObjNum} 0 obj\n<< /Length ${Buffer.byteLength(contentOps, 'utf8')} >>\nstream\n${contentOps}\nendstream\nendobj\n`,
    );
  }

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`,
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
    ...pageAndContentObjs,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}
