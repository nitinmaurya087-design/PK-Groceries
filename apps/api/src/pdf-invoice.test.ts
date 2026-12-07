import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertGstInvoiceReady,
  buildOrderInvoicePdf,
  getInvoiceBusinessConfig,
} from './pdf-invoice';

const sampleOrder = {
  orderNumber: 'PKG-20261206-TEST1',
  createdAt: new Date('2026-12-06T12:00:00Z'),
  channel: 'ONLINE',
  status: 'CONFIRMED',
  paymentMethod: 'RAZORPAY',
  paymentStatus: 'PAID',
  subtotalPaise: 45000,
  deliveryPaise: 3000,
  discountPaise: 5000,
  totalPaise: 43000,
  user: { name: 'Asha Devi', phone: '9876543210' },
  address: {
    line1: '12 Main Road',
    locality: 'Musafirkhana',
    city: 'Amethi',
    postalCode: '227813',
  },
  items: [
    {
      productName: 'Whole Wheat Atta',
      variantName: '5 kg',
      quantity: 1,
      unitPricePaise: 25000,
      lineTotalPaise: 25000,
    },
    {
      productName: 'Mustard Oil',
      variantName: '1 L',
      quantity: 1,
      unitPricePaise: 20000,
      lineTotalPaise: 20000,
    },
  ],
};

test('assertGstInvoiceReady rejects missing or invalid GSTIN configuration', () => {
  const prevName = process.env.BUSINESS_LEGAL_NAME;
  const prevAddr = process.env.BUSINESS_ADDRESS;
  const prevGstin = process.env.BUSINESS_GSTIN;
  try {
    delete process.env.BUSINESS_LEGAL_NAME;
    delete process.env.BUSINESS_ADDRESS;
    delete process.env.BUSINESS_GSTIN;
    assert.equal(getInvoiceBusinessConfig().gstReady, false);
    assert.throws(() => assertGstInvoiceReady(), /GST invoice configuration is incomplete/);

    process.env.BUSINESS_LEGAL_NAME = 'PK Groceries Pvt Ltd';
    process.env.BUSINESS_ADDRESS = 'Musafirkhana, Amethi, UP';
    process.env.BUSINESS_GSTIN = 'INVALID_GSTIN';
    assert.equal(getInvoiceBusinessConfig().gstinValid, false);
    assert.throws(() => assertGstInvoiceReady(), /GST invoice configuration is incomplete/);

    process.env.BUSINESS_GSTIN = '09AAACP1234A1Z5';
    const ready = assertGstInvoiceReady();
    assert.equal(ready.gstReady, true);
    assert.equal(ready.gstin, '09AAACP1234A1Z5');
  } finally {
    if (prevName === undefined) delete process.env.BUSINESS_LEGAL_NAME;
    else process.env.BUSINESS_LEGAL_NAME = prevName;
    if (prevAddr === undefined) delete process.env.BUSINESS_ADDRESS;
    else process.env.BUSINESS_ADDRESS = prevAddr;
    if (prevGstin === undefined) delete process.env.BUSINESS_GSTIN;
    else process.env.BUSINESS_GSTIN = prevGstin;
  }
});

test('buildOrderInvoicePdf generates valid PDF 1.4 buffer with order totals, variants, and GST breakdown', () => {
  const nonGstPdf = buildOrderInvoicePdf(sampleOrder, {
    legalName: null,
    address: null,
    gstRegistered: false,
    gstin: null,
    gstinValid: false,
    gstRatePercent: 0,
    gstReady: false,
  });
  const nonGstText = nonGstPdf.toString('utf8');
  assert.ok(nonGstText.startsWith('%PDF-1.4'));
  assert.ok(nonGstText.includes('ORDER INVOICE \\(NON-GST\\)'));
  assert.ok(nonGstText.includes('INV-PKG-20261206-TEST1'));
  assert.ok(nonGstText.includes('Whole Wheat Atta \\(5 kg\\)'));
  assert.ok(nonGstText.includes('Rs. 430.00'));
  assert.ok(nonGstText.includes('%%EOF'));

  const gstPdf = buildOrderInvoicePdf(sampleOrder, {
    legalName: 'PK Groceries Retail',
    address: 'Station Road, Amethi, UP',
    gstRegistered: true,
    gstin: '09AAACP1234A1Z5',
    gstinValid: true,
    gstRatePercent: 5,
    gstReady: true,
  });
  const gstText = gstPdf.toString('utf8');
  assert.ok(gstText.includes('TAX INVOICE'));
  assert.ok(gstText.includes('GSTIN: 09AAACP1234A1Z5'));
  assert.ok(gstText.includes('Taxable Value'));
  assert.ok(gstText.includes('CGST \\(2.5%\\)'));
});

test('buildOrderInvoicePdf wraps long names, escapes special characters, and paginates multi-page orders', () => {
  const manyItems = Array.from({ length: 55 }, (_, i) => ({
    productName:
      i === 0
        ? 'Extra Long Organic Cold-Pressed Mustard & Sesame Oil (Special \\ Edition)'
        : `Grocery Item ${i + 1}`,
    variantName: i === 0 ? '1 Litre Bottle' : null,
    quantity: 1,
    unitPricePaise: 1000,
    lineTotalPaise: 1000,
  }));
  const pdf = buildOrderInvoicePdf(
    { ...sampleOrder, items: manyItems, totalPaise: 55000 },
    {
      legalName: null,
      address: null,
      gstRegistered: false,
      gstin: null,
      gstinValid: false,
      gstRatePercent: 0,
      gstReady: false,
    },
  );
  const text = pdf.toString('utf8');
  assert.ok(text.includes('/Count 2'));
  assert.ok(text.includes('Special \\\\ Edition'));
  assert.ok(text.includes('Grocery Item 55'));
});
