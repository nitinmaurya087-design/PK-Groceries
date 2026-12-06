import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateIntegrationReadiness } from './config-readiness';

test('evaluateIntegrationReadiness reports missing and invalid env names without exposing secrets', () => {
  const prevRzpId = process.env.RAZORPAY_KEY_ID;
  const prevRzpSec = process.env.RAZORPAY_KEY_SECRET;
  const prevRzpWh = process.env.RAZORPAY_WEBHOOK_SECRET;
  const prevUpi = process.env.UPI_QR_IMAGE_URL;
  const prevStorage = process.env.STORAGE_PROVIDER;

  try {
    process.env.RAZORPAY_KEY_ID = 'bad_prefix_123';
    process.env.RAZORPAY_KEY_SECRET = 'super_secret_should_not_appear';
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    process.env.UPI_QR_IMAGE_URL = 'http://insecure.example.com/qr.png';
    process.env.STORAGE_PROVIDER = 'local';

    const report = evaluateIntegrationReadiness();
    const serialized = JSON.stringify(report);
    assert.equal(serialized.includes('super_secret_should_not_appear'), false);

    const rzp = report.find((i) => i.integration === 'razorpay');
    assert.equal(rzp?.configured, false);
    assert.deepEqual(rzp?.invalidVariables, ['RAZORPAY_KEY_ID']);
    assert.deepEqual(rzp?.missingVariables, ['RAZORPAY_WEBHOOK_SECRET']);

    const upi = report.find((i) => i.integration === 'manualUpi');
    assert.equal(upi?.configured, false);
    assert.deepEqual(upi?.invalidVariables, ['UPI_QR_IMAGE_URL']);

    const storage = report.find((i) => i.integration === 'storage');
    assert.equal(storage?.configured, true);
    assert.equal(storage?.mode, 'local');

    const gst = report.find((i) => i.integration === 'gstInvoice');
    assert.equal(gst?.configured, true);
    assert.equal(gst?.mode, 'non-gst');
    assert.deepEqual(gst?.missingVariables, []);
    assert.deepEqual(gst?.invalidVariables, []);
  } finally {
    if (prevRzpId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevRzpId;
    if (prevRzpSec === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevRzpSec;
    if (prevRzpWh === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevRzpWh;
    if (prevUpi === undefined) delete process.env.UPI_QR_IMAGE_URL;
    else process.env.UPI_QR_IMAGE_URL = prevUpi;
    if (prevStorage === undefined) delete process.env.STORAGE_PROVIDER;
    else process.env.STORAGE_PROVIDER = prevStorage;
  }
});
