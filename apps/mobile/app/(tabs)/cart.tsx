import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { apiRequest, getToken } from '../../lib/api';
type Cart = {
  items: Array<{
    id: string;
    quantity: number;
    productId: string;
    variantId?: string | null;
    variant?: { id: string; name: string; pricePaise: number; stockQty: number } | null;
    product: { name: string; pricePaise: number; stockQty: number; isDemo: boolean };
  }>;
};
export default function CartScreen() {
  const router = useRouter();
  const [cart, setCart] = useState<Cart | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getToken().then((token) => {
      if (!token) {
        setSignedOut(true);
        return;
      }
      apiRequest<Cart>('/v1/cart', {}, true)
        .then(setCart)
        .catch((e) => setError(e instanceof Error ? e.message : 'Cart could not load.'));
    });
  }, []);
  async function remove(itemId: string, productId: string, variantId?: string | null) {
    setBusy(true);
    try {
      await apiRequest(
        '/v1/cart/items',
        {
          method: 'DELETE',
          body: JSON.stringify({ productId, ...(variantId ? { variantId } : {}) }),
        },
        true,
      );
      setCart((c) => (c ? { ...c, items: c.items.filter((i) => i.id !== itemId) } : c));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Item could not be removed.');
    } finally {
      setBusy(false);
    }
  }
  async function changeQuantity(productId: string, quantity: number, variantId?: string | null) {
    setBusy(true);
    setError('');
    try {
      await apiRequest(
        '/v1/cart/items',
        {
          method: 'PATCH',
          body: JSON.stringify({ productId, quantity, ...(variantId ? { variantId } : {}) }),
        },
        true,
      );
      const next = await apiRequest<Cart>('/v1/cart', {}, true);
      setCart(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Quantity could not be changed.');
    } finally {
      setBusy(false);
    }
  }
  if (signedOut)
    return (
      <View style={s.page}>
        <Text style={s.title}>Your cart</Text>
        <Text style={s.body}>Sign in to see your saved cart.</Text>
        <Pressable style={s.button} onPress={() => router.push('/auth/login')}>
          <Text style={s.buttonText}>Sign in</Text>
        </Pressable>
      </View>
    );
  if (error)
    return (
      <View style={s.page}>
        <Text style={s.error}>{error}</Text>
      </View>
    );
  if (!cart)
    return (
      <View style={s.page}>
        <ActivityIndicator color="#18683c" />
      </View>
    );
  const total = cart.items.reduce(
    (sum, item) => sum + (item.variant?.pricePaise ?? item.product.pricePaise) * item.quantity,
    0,
  );
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>Your cart</Text>
      {cart.items.length === 0 ? (
        <Text style={s.body}>Your cart is empty. Browse the catalogue to add essentials.</Text>
      ) : (
        <>
          {cart.items.map((item) => {
            const unitPaise = item.variant?.pricePaise ?? item.product.pricePaise;
            const maxStock = item.variant?.stockQty ?? item.product.stockQty;
            return (
              <View style={s.item} key={item.id}>
                <Text style={s.name}>
                  {item.product.name}
                  {item.variant ? ` (${item.variant.name})` : ''} × {item.quantity}
                </Text>
                <Text style={s.body}>₹{((unitPaise * item.quantity) / 100).toFixed(2)}</Text>
                {item.product.isDemo && (
                  <Text style={s.error}>Demo listing · remove before checkout</Text>
                )}
                <Pressable
                  disabled={busy}
                  onPress={() => remove(item.id, item.productId, item.variantId)}
                >
                  <Text style={s.link}>Remove</Text>
                </Pressable>
                <View style={s.stepper}>
                  <Pressable
                    accessibilityLabel={`Decrease ${item.product.name}`}
                    disabled={busy}
                    onPress={() =>
                      changeQuantity(item.productId, item.quantity - 1, item.variantId)
                    }
                  >
                    <Text style={s.stepperButton}>−</Text>
                  </Pressable>
                  <Text>{item.quantity}</Text>
                  <Pressable
                    accessibilityLabel={`Increase ${item.product.name}`}
                    disabled={busy || item.quantity >= maxStock}
                    onPress={() =>
                      changeQuantity(item.productId, item.quantity + 1, item.variantId)
                    }
                  >
                    <Text style={s.stepperButton}>+</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
          <Text style={s.total}>Estimated subtotal ₹{(total / 100).toFixed(2)}</Text>
          <Text style={s.body}>Server rechecks prices and available stock at checkout.</Text>
          <Pressable
            disabled={cart.items.some(
              (item) => item.product.isDemo || item.product.stockQty < item.quantity,
            )}
            style={[
              s.button,
              cart.items.some(
                (item) => item.product.isDemo || item.product.stockQty < item.quantity,
              ) && s.disabled,
            ]}
            onPress={() => router.push('/checkout')}
          >
            <Text style={s.buttonText}>Checkout</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 20, paddingTop: 30 },
  title: { fontSize: 26, fontWeight: '800', color: '#15271d', marginBottom: 14 },
  body: { marginTop: 8, fontSize: 14, lineHeight: 21, color: '#68766d' },
  item: { backgroundColor: 'white', padding: 15, borderRadius: 12, marginBottom: 10 },
  name: { fontWeight: '700', fontSize: 15, color: '#15271d' },
  link: { color: '#18683c', fontWeight: '700', marginTop: 9 },
  total: { fontSize: 18, fontWeight: '800', marginTop: 12, color: '#15271d' },
  button: {
    backgroundColor: '#18683c',
    borderRadius: 10,
    padding: 13,
    alignItems: 'center',
    marginTop: 14,
  },
  buttonText: { color: 'white', fontWeight: '700' },
  error: { color: '#994b27', padding: 20 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 10 },
  stepperButton: { fontSize: 20, color: '#18683c', fontWeight: '800', paddingHorizontal: 8 },
  disabled: { backgroundColor: '#8d998f' },
});
