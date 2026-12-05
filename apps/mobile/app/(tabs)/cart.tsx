import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { apiRequest, getToken } from '../../lib/api';
type Cart = {
  items: Array<{
    id: string;
    quantity: number;
    productId: string;
    product: { name: string; pricePaise: number; stockQty: number };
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
  async function remove(productId: string) {
    setBusy(true);
    try {
      await apiRequest(
        '/v1/cart/items',
        { method: 'DELETE', body: JSON.stringify({ productId }) },
        true,
      );
      setCart((c) => (c ? { ...c, items: c.items.filter((i) => i.productId !== productId) } : c));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Item could not be removed.');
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
  const total = cart.items.reduce((sum, item) => sum + item.product.pricePaise * item.quantity, 0);
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>Your cart</Text>
      {cart.items.length === 0 ? (
        <Text style={s.body}>Your cart is empty. Browse the catalogue to add essentials.</Text>
      ) : (
        <>
          {cart.items.map((item) => (
            <View style={s.item} key={item.id}>
              <Text style={s.name}>
                {item.product.name} × {item.quantity}
              </Text>
              <Text style={s.body}>
                ₹{((item.product.pricePaise * item.quantity) / 100).toFixed(2)}
              </Text>
              <Pressable disabled={busy} onPress={() => remove(item.productId)}>
                <Text style={s.link}>Remove</Text>
              </Pressable>
            </View>
          ))}
          <Text style={s.total}>Estimated subtotal ₹{(total / 100).toFixed(2)}</Text>
          <Text style={s.body}>Server rechecks prices and available stock at checkout.</Text>
          <Pressable style={s.button} onPress={() => router.push('/checkout')}>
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
});
