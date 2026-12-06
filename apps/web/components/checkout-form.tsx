'use client';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/api';
import { clearPendingCheckoutKey, getPendingCheckoutKey } from '@/lib/checkout-idempotency';
type Address = {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  line1: string;
  locality: string;
  city: string;
  postalCode: string;
  isDefault: boolean;
};
type Cart = {
  items: Array<{
    id: string;
    quantity: number;
    product: { id: string; name: string; pricePaise: number; stockQty: number };
  }>;
};
type Config = {
  deliveryEnabled: boolean;
  upiEnabled: boolean;
  razorpayEnabled?: boolean;
  deliveryChargePaise: number | null;
  payAtStoreEnabled: boolean;
  pickupEnabled: boolean;
  minimumOrderPaise: number;
  freeDeliveryAbovePaise: number | null;
  estimatedDeliveryText: string | null;
  serviceablePincodes: string[];
  upiQrImageUrl: string | null;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open(): void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window !== 'undefined' && window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}
export function CheckoutForm() {
  const router = useRouter();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [cart, setCart] = useState<Cart | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [method, setMethod] = useState<
    'PAY_AT_STORE' | 'CASH_ON_DELIVERY' | 'UPI_MANUAL' | 'RAZORPAY'
  >('PAY_AT_STORE');
  const [addressId, setAddressId] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountPaise: number;
  } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void import('@/lib/api').then(({ customerSession }) =>
      customerSession().then((signedIn) => {
        if (!signedIn) router.replace('/login');
        else setReady(true);
      }),
    );
    Promise.all([
      apiRequest<Address[]>('/v1/addresses', {}, true),
      apiRequest<Cart>('/v1/cart', {}, true),
      apiRequest<Config>('/v1/store/checkout-config'),
    ])
      .then(([a, c, settings]) => {
        setAddresses(a);
        setCart(c);
        setConfig(settings);
        setAddressId(a.find((x) => x.isDefault)?.id ?? a[0]?.id ?? '');
      })
      .catch((e) => setMessage(e instanceof Error ? e.message : 'Checkout could not load.'));
  }, [router]);
  async function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage('');
    try {
      const address = await apiRequest<Address>(
        '/v1/addresses',
        {
          method: 'POST',
          body: JSON.stringify({
            recipient: String(data.get('recipient')),
            phone: String(data.get('phone')),
            line1: String(data.get('line1')),
            locality: String(data.get('locality')),
            city: String(data.get('city')),
            postalCode: String(data.get('postalCode')),
            isDefault: addresses.length === 0,
          }),
        },
        true,
      );
      setAddresses((current) => [address, ...current]);
      setAddressId(address.id);
      form.reset();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save the address.');
    } finally {
      setBusy(false);
    }
  }
  async function applyCoupon() {
    if (!couponInput.trim()) return;
    setCouponError('');
    try {
      const res = await apiRequest<{ code: string; discountPaise: number }>(
        '/v1/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: couponInput.trim(), subtotalPaise: subtotal }),
        },
        true,
      );
      setAppliedCoupon({ code: res.code, discountPaise: res.discountPaise });
    } catch (e) {
      setAppliedCoupon(null);
      setCouponError(e instanceof Error ? e.message : 'Coupon could not be applied.');
    }
  }
  async function placeOrder() {
    setBusy(true);
    setMessage('');
    try {
      const payload = {
        paymentMethod: method,
        ...(method !== 'PAY_AT_STORE' ? { addressId } : {}),
        ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
      };
      const idempotencyKey = await getPendingCheckoutKey(
        {
          ...payload,
          items:
            cart?.items
              .map(({ product, quantity }) => ({ productId: product.id, quantity }))
              .sort((left, right) => left.productId.localeCompare(right.productId)) ?? [],
        },
        window.localStorage,
      );
      const order = await apiRequest<{ id: string; orderNumber: string }>(
        '/v1/orders',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify(payload),
        },
        true,
      );
      clearPendingCheckoutKey(window.localStorage);
      if (method === 'RAZORPAY') {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setMessage(
            'Order created, but Razorpay checkout script failed to load. Retry from your order page.',
          );
          router.push(`/orders/${order.id}`);
          return;
        }
        const rzpOrder = await apiRequest<{
          keyId: string;
          razorpayOrderId: string;
          amountPaise: number;
        }>(
          '/v1/payments/razorpay/create-order',
          { method: 'POST', body: JSON.stringify({ orderId: order.id }) },
          true,
        );
        const rzp = new window.Razorpay({
          key: rzpOrder.keyId,
          amount: rzpOrder.amountPaise,
          currency: 'INR',
          name: 'PK Groceries',
          description: `Order ${order.orderNumber}`,
          order_id: rzpOrder.razorpayOrderId,
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              await apiRequest(
                '/v1/payments/razorpay/verify',
                {
                  method: 'POST',
                  body: JSON.stringify({
                    orderId: order.id,
                    razorpayOrderId: resp.razorpay_order_id,
                    razorpayPaymentId: resp.razorpay_payment_id,
                    razorpaySignature: resp.razorpay_signature,
                  }),
                },
                true,
              );
              router.push(`/orders/${order.id}`);
            } catch (verifyErr) {
              setMessage(
                verifyErr instanceof Error
                  ? verifyErr.message
                  : 'Payment verification failed. Check your order status.',
              );
            }
          },
          modal: {
            ondismiss: () => {
              setMessage(
                'Payment cancelled. Your order is saved as pending; you can retry payment.',
              );
              router.push(`/orders/${order.id}`);
            },
          },
        });
        rzp.open();
        return;
      }
      router.push(`/orders/${order.id}`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Order could not be placed.');
    } finally {
      setBusy(false);
    }
  }
  const subtotal =
    cart?.items.reduce((sum, item) => sum + item.product.pricePaise * item.quantity, 0) ?? 0;
  if (!ready) return <p>Checking your account…</p>;
  if (message && !cart)
    return (
      <p role="alert" className="apierror">
        {message}
      </p>
    );
  if (!cart) return <p>Loading checkout…</p>;
  if (!cart.items.length)
    return (
      <div className="panel">
        <p>Your cart is empty.</p>
        <a href="/search">Browse products</a>
      </div>
    );
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(280px,1.3fr) minmax(260px,1fr)',
        gap: 22,
        marginTop: 20,
      }}
    >
      <section className="panel">
        <h2>Payment and fulfilment</h2>
        <label style={{ display: 'block', padding: '12px 0' }}>
          <input
            type="radio"
            disabled={!config?.pickupEnabled}
            checked={method === 'PAY_AT_STORE'}
            onChange={() => setMethod('PAY_AT_STORE')}
          />{' '}
          &nbsp;Pay at store · collect your order in person{' '}
          {!config?.pickupEnabled && '(unavailable)'}
        </label>
        <label
          style={{
            display: 'block',
            padding: '12px 0',
            opacity: config?.deliveryEnabled ? 1 : 0.5,
          }}
        >
          <input
            type="radio"
            disabled={!config?.deliveryEnabled}
            checked={method === 'CASH_ON_DELIVERY'}
            onChange={() => setMethod('CASH_ON_DELIVERY')}
          />{' '}
          &nbsp;Cash on delivery {!config?.deliveryEnabled && '(delivery not configured)'}
        </label>
        <label
          style={{ display: 'block', padding: '12px 0', opacity: config?.upiEnabled ? 1 : 0.5 }}
        >
          <input
            type="radio"
            disabled={!config?.upiEnabled}
            checked={method === 'UPI_MANUAL'}
            onChange={() => setMethod('UPI_MANUAL')}
          />{' '}
          &nbsp;Manual UPI {!config?.upiEnabled && '(not configured)'}
        </label>
        <label
          style={{
            display: 'block',
            padding: '12px 0',
            opacity: config?.razorpayEnabled ? 1 : 0.5,
          }}
        >
          <input
            type="radio"
            disabled={!config?.razorpayEnabled || !config?.deliveryEnabled}
            checked={method === 'RAZORPAY'}
            onChange={() => setMethod('RAZORPAY')}
          />{' '}
          &nbsp;Online Payment (Razorpay) {!config?.razorpayEnabled && '(gateway not configured)'}
        </label>
        {method !== 'PAY_AT_STORE' && (
          <>
            <h3>Delivery address</h3>
            {addresses.map((a) => (
              <label key={a.id} style={{ display: 'block', padding: '8px 0' }}>
                <input
                  type="radio"
                  checked={addressId === a.id}
                  onChange={() => setAddressId(a.id)}
                />{' '}
                &nbsp;{a.label}: {a.line1}, {a.locality}, {a.city} – {a.postalCode}
                {config?.serviceablePincodes.includes(a.postalCode) ? '' : ' · not serviceable'}
              </label>
            ))}
            <form onSubmit={saveAddress} className="address-form">
              <h4>Add an address</h4>
              <input name="recipient" required placeholder="Recipient name" />
              <input name="phone" required placeholder="Mobile number" />
              <input name="line1" required placeholder="House / street" />
              <input name="locality" required placeholder="Locality" />
              <input name="city" required placeholder="City" />
              <input
                name="postalCode"
                required
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                placeholder="6-digit pincode"
              />
              <button disabled={busy}>Save address</button>
            </form>
            {!config?.deliveryEnabled && (
              <p className="demo">
                Delivery orders are unavailable until the store sets serviceable areas and charges.
              </p>
            )}
          </>
        )}
        {method === 'UPI_MANUAL' && config?.upiQrImageUrl && (
          <div className="panel">
            <h3>Pay by UPI</h3>
            <img
              src={config.upiQrImageUrl}
              alt="Store UPI payment QR code"
              style={{ width: 220, maxWidth: '100%' }}
            />
            <p>
              After paying, keep the UPI reference. Your order remains pending until store staff
              verify the payment.
            </p>
          </div>
        )}
        {message && (
          <p role="alert" className="apierror">
            {message}
          </p>
        )}
      </section>
      <aside className="panel">
        <h2>Order summary</h2>
        {cart.items.map((item) => (
          <p key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <span>
              {item.product.name} × {item.quantity}
            </span>
            <strong>₹{((item.product.pricePaise * item.quantity) / 100).toFixed(2)}</strong>
          </p>
        ))}
        <hr />
        <p>
          Subtotal <strong>₹{(subtotal / 100).toFixed(2)}</strong>
        </p>
        <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}>
          <input
            aria-label="Coupon code"
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value)}
            placeholder="Coupon code"
          />
          <button type="button" onClick={applyCoupon} disabled={busy || !couponInput.trim()}>
            Apply
          </button>
        </div>
        {couponError && (
          <p role="alert" className="apierror">
            {couponError}
          </p>
        )}
        {appliedCoupon && (
          <p>
            Coupon ({appliedCoupon.code}){' '}
            <strong>-₹{(appliedCoupon.discountPaise / 100).toFixed(2)}</strong>{' '}
            <button type="button" onClick={() => setAppliedCoupon(null)}>
              Remove
            </button>
          </p>
        )}
        {method !== 'PAY_AT_STORE' && (
          <p>
            Delivery{' '}
            <strong>
              ₹
              {(
                (config?.freeDeliveryAbovePaise !== null &&
                config?.freeDeliveryAbovePaise !== undefined &&
                subtotal >= config.freeDeliveryAbovePaise
                  ? 0
                  : (config?.deliveryChargePaise ?? 0)) / 100
              ).toFixed(2)}
            </strong>
          </p>
        )}
        {method !== 'PAY_AT_STORE' && subtotal < (config?.minimumOrderPaise ?? 0) && (
          <p role="alert" className="apierror">
            Delivery minimum is ₹{((config?.minimumOrderPaise ?? 0) / 100).toFixed(2)}.
          </p>
        )}
        <small>
          Taxes and delivery are confirmed by the store. Checkout rechecks stock and current prices.
        </small>
        <p>
          <button
            className="cta"
            style={{ border: 0, cursor: 'pointer' }}
            disabled={
              busy ||
              !config ||
              (method === 'PAY_AT_STORE' && !config.pickupEnabled) ||
              !cart.items.every((x) => x.product.stockQty >= x.quantity) ||
              (method !== 'PAY_AT_STORE' &&
                (!config.deliveryEnabled ||
                  !addressId ||
                  !addresses.find(
                    (a) => a.id === addressId && config.serviceablePincodes.includes(a.postalCode),
                  ) ||
                  subtotal < config.minimumOrderPaise))
            }
            onClick={placeOrder}
          >
            {busy ? 'Placing…' : method === 'PAY_AT_STORE' ? 'Place pickup order' : 'Place order'}
          </button>
        </p>
        <small>
          Payment stays pending until store staff record verification. This will not charge a
          payment method.
        </small>
      </aside>
    </div>
  );
}
