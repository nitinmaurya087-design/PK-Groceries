import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { apiRequest, getToken } from '../lib/api';
import { clearPendingCheckoutKey, getPendingCheckoutKey } from '../lib/checkout-idempotency';
type Address = {
  id: string;
  label: string;
  recipient: string;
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
    variantId?: string | null;
    variant?: { id: string; name: string; pricePaise: number; stockQty: number } | null;
    product: { id: string; name: string; pricePaise: number; stockQty: number; isDemo: boolean };
  }>;
};
type Config = {
  deliveryEnabled: boolean;
  upiEnabled: boolean;
  razorpayEnabled?: boolean;
  deliveryChargePaise: number | null;
  minimumOrderPaise: number;
  freeDeliveryAbovePaise: number | null;
  pickupEnabled: boolean;
  serviceablePincodes: string[];
};
type Fulfilment = 'PICKUP' | 'DELIVERY' | 'UPI_MANUAL';
export default function CheckoutScreen() {
  const router = useRouter();
  const [cart, setCart] = useState<Cart | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [config, setConfig] = useState<Config | null>(null);
  const [fulfilment, setFulfilment] = useState<Fulfilment>('PICKUP');
  const [addressId, setAddressId] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountPaise: number;
  } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void getToken().then(async (token) => {
      if (!token) {
        router.replace('/auth/login');
        return;
      }
      try {
        const [currentCart, savedAddresses, settings] = await Promise.all([
          apiRequest<Cart>('/v1/cart', {}, true),
          apiRequest<Address[]>('/v1/addresses', {}, true),
          apiRequest<Config>('/v1/store/checkout-config'),
        ]);
        setCart(currentCart);
        setAddresses(savedAddresses);
        setConfig(settings);
        setAddressId(
          savedAddresses.find((address) => address.isDefault)?.id ?? savedAddresses[0]?.id ?? '',
        );
        if (!settings.pickupEnabled && settings.deliveryEnabled) setFulfilment('DELIVERY');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Checkout could not load.');
      }
    });
  }, [router]);
  const subtotal = useMemo(
    () =>
      cart?.items.reduce(
        (sum, item) => sum + (item.variant?.pricePaise ?? item.product.pricePaise) * item.quantity,
        0,
      ) ?? 0,
    [cart],
  );
  const selectedAddress = addresses.find((address) => address.id === addressId);
  const freeDelivery =
    config?.freeDeliveryAbovePaise !== null &&
    config?.freeDeliveryAbovePaise !== undefined &&
    subtotal >= config.freeDeliveryAbovePaise;
  const deliveryCharge =
    fulfilment !== 'PICKUP' ? (freeDelivery ? 0 : (config?.deliveryChargePaise ?? 0)) : 0;
  const available = Boolean(
    cart?.items.length &&
    cart.items.every(
      (item) =>
        !item.product.isDemo && (item.variant?.stockQty ?? item.product.stockQty) >= item.quantity,
    ),
  );
  const serviceable = Boolean(
    selectedAddress && config?.serviceablePincodes.includes(selectedAddress.postalCode),
  );
  const belowMinimum = fulfilment !== 'PICKUP' && subtotal < (config?.minimumOrderPaise ?? 0);
  async function place() {
    setError('');
    if (!cart?.items.length || !available) {
      setError('Your cart has unavailable items. Return to the cart and review them.');
      return;
    }
    if (fulfilment !== 'PICKUP' && (!selectedAddress || !serviceable || belowMinimum)) {
      setError('Choose a serviceable address and meet the store minimum before placing delivery.');
      return;
    }
    if (fulfilment === 'PICKUP' && !config?.pickupEnabled) {
      setError('Pickup is currently unavailable.');
      return;
    }
    setBusy(true);
    try {
      const payload =
        fulfilment === 'PICKUP'
          ? {
              paymentMethod: 'PAY_AT_STORE' as const,
              ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
            }
          : {
              paymentMethod:
                fulfilment === 'UPI_MANUAL'
                  ? ('UPI_MANUAL' as const)
                  : ('CASH_ON_DELIVERY' as const),
              addressId,
              ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
            };
      const idempotencyKey = await getPendingCheckoutKey({
        ...payload,
        items:
          cart?.items
            .map(({ product, quantity }) => ({ productId: product.id, quantity }))
            .sort((left, right) => left.productId.localeCompare(right.productId)) ?? [],
      });
      const order = await apiRequest<{ id: string }>(
        '/v1/orders',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify(payload),
        },
        true,
      );
      await clearPendingCheckoutKey();
      router.replace(`/orders/${order.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Order could not be placed.');
    } finally {
      setBusy(false);
    }
  }
  if (error && !cart)
    return (
      <View style={s.center}>
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      </View>
    );
  if (!cart || !config)
    return (
      <View style={s.center}>
        <ActivityIndicator color="#18683c" />
      </View>
    );
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>Checkout</Text>
      <Text style={s.body}>
        The server verifies product prices, store configuration, address coverage, order minimum and
        stock before creating the order.
      </Text>
      <View style={s.card}>
        <Text style={s.heading}>Fulfilment</Text>
        {config.pickupEnabled && (
          <Option
            title="Pickup · Pay at store"
            active={fulfilment === 'PICKUP'}
            onPress={() => setFulfilment('PICKUP')}
          />
        )}
        {config.deliveryEnabled && (
          <Option
            title="Delivery · Cash on delivery"
            active={fulfilment === 'DELIVERY'}
            onPress={() => setFulfilment('DELIVERY')}
          />
        )}
        {config.deliveryEnabled && config.upiEnabled && (
          <Option
            title="Delivery · Manual UPI"
            active={fulfilment === 'UPI_MANUAL'}
            onPress={() => setFulfilment('UPI_MANUAL')}
          />
        )}
        {!config.deliveryEnabled && (
          <Text style={s.note}>
            Delivery is not enabled for this store. Pickup remains available when configured.
          </Text>
        )}
        {fulfilment === 'DELIVERY' && (
          <>
            <Text style={s.heading}>Delivery address</Text>
            {addresses.map((address) => (
              <Option
                key={address.id}
                title={`${address.label}${address.isDefault ? ' · Default' : ''} — ${address.line1}, ${address.locality}, ${address.city} ${address.postalCode}`}
                active={addressId === address.id}
                onPress={() => setAddressId(address.id)}
              />
            ))}
            {!addresses.length && (
              <Text style={s.note}>Add a saved address before choosing delivery.</Text>
            )}
            <Link href="/addresses" style={s.link}>
              Manage saved addresses →
            </Link>
            {selectedAddress && !serviceable && (
              <Text style={s.error}>This pincode is not currently configured for delivery.</Text>
            )}
            {belowMinimum && (
              <Text style={s.error}>
                Delivery minimum is ₹{((config.minimumOrderPaise ?? 0) / 100).toFixed(2)}.
              </Text>
            )}
          </>
        )}
      </View>
      <View style={s.card}>
        <Text style={s.heading}>Coupon</Text>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput
            value={couponInput}
            onChangeText={setCouponInput}
            placeholder="Coupon code"
            autoCapitalize="characters"
            style={{
              flex: 1,
              borderWidth: 1,
              borderColor: '#d7ded7',
              borderRadius: 8,
              padding: 10,
            }}
          />
          <Pressable
            style={{
              borderWidth: 1,
              borderColor: '#18683c',
              borderRadius: 8,
              paddingVertical: 10,
              paddingHorizontal: 14,
            }}
            onPress={async () => {
              setError('');
              try {
                const res = await apiRequest<{ code: string; discountPaise: number }>(
                  '/v1/coupons/validate',
                  {
                    method: 'POST',
                    body: JSON.stringify({ code: couponInput.trim(), subtotalPaise: subtotal }),
                  },
                  true,
                );
                setAppliedCoupon(res);
              } catch (e) {
                setAppliedCoupon(null);
                setError(e instanceof Error ? e.message : 'Invalid coupon.');
              }
            }}
          >
            <Text style={{ color: '#18683c', fontWeight: '700' }}>Apply</Text>
          </Pressable>
        </View>
        {appliedCoupon && (
          <Text style={s.note}>
            Applied {appliedCoupon.code}: -₹{(appliedCoupon.discountPaise / 100).toFixed(2)}
          </Text>
        )}
      </View>
      <View style={s.card}>
        <Text style={s.heading}>Order summary</Text>
        {cart.items.map((item) => (
          <Text key={item.id} style={s.row}>
            {item.product.name} × {item.quantity} · ₹
            {((item.product.pricePaise * item.quantity) / 100).toFixed(2)}
          </Text>
        ))}
        <Text style={s.row}>Items · ₹{(subtotal / 100).toFixed(2)}</Text>
        {fulfilment === 'DELIVERY' && (
          <Text style={s.row}>Delivery charge · ₹{(deliveryCharge / 100).toFixed(2)}</Text>
        )}
        <Text style={s.total}>
          Total · ₹
          {((subtotal + deliveryCharge - (appliedCoupon?.discountPaise ?? 0)) / 100).toFixed(2)}
        </Text>
        <Text style={s.note}>
          {fulfilment === 'PICKUP'
            ? 'No payment is taken in this app. Payment remains pending until store staff record collection.'
            : 'Cash on delivery is recorded as pending. No payment is collected by this app.'}
        </Text>
        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        <Pressable
          disabled={
            busy ||
            !available ||
            (fulfilment !== 'PICKUP' && (!serviceable || belowMinimum || !config.deliveryEnabled))
          }
          onPress={() => void place()}
          style={[s.button, (busy || !available) && s.disabled]}
        >
          <Text style={s.buttonText}>
            {busy
              ? 'Placing order…'
              : fulfilment === 'PICKUP'
                ? 'Place pickup order'
                : 'Place delivery order'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
function Option({
  title,
  active,
  onPress,
}: {
  title: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[s.option, active && s.optionActive]}>
      <Text style={s.optionText}>
        {active ? '● ' : '○ '}
        {title}
      </Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 20, paddingTop: 30, paddingBottom: 36 },
  center: { flex: 1, justifyContent: 'center', padding: 22 },
  title: { fontSize: 26, fontWeight: '800', color: '#15271d' },
  body: { fontSize: 14, lineHeight: 20, color: '#68766d', marginTop: 8 },
  card: { backgroundColor: 'white', padding: 16, borderRadius: 14, marginTop: 18 },
  heading: { fontSize: 16, fontWeight: '800', color: '#15271d', marginBottom: 8 },
  row: { paddingVertical: 8, color: '#15271d' },
  total: { fontSize: 18, fontWeight: '800', marginTop: 12, color: '#15271d' },
  note: { fontSize: 12, color: '#68766d', lineHeight: 18, marginTop: 10 },
  option: { padding: 11, borderWidth: 1, borderColor: '#dce4dc', borderRadius: 10, marginTop: 8 },
  optionActive: { borderColor: '#18683c', backgroundColor: '#f3f8f3' },
  optionText: { color: '#15271d', lineHeight: 20 },
  link: { color: '#18683c', fontWeight: '700', marginTop: 12 },
  button: {
    backgroundColor: '#18683c',
    borderRadius: 10,
    padding: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  disabled: { opacity: 0.45 },
  buttonText: { color: 'white', fontWeight: '700' },
  error: { color: '#994b27', paddingTop: 10 },
});
