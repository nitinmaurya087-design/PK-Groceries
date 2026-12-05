import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { apiRequest, getToken } from '../lib/api';
type Cart = {
  items: Array<{
    id: string;
    quantity: number;
    product: { name: string; pricePaise: number; stockQty: number; isDemo: boolean };
  }>;
};
export default function CheckoutScreen() {
  const router = useRouter();
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getToken().then((token) => {
      if (!token) {
        router.replace('/auth/login');
        return;
      }
      apiRequest<Cart>('/v1/cart', {}, true)
        .then(setCart)
        .catch((e) => setError(e instanceof Error ? e.message : 'Cart could not load.'));
    });
  }, [router]);
  async function place() {
    setBusy(true);
    setError('');
    try {
      const order = await apiRequest<{ id: string }>(
        '/v1/orders',
        { method: 'POST', body: JSON.stringify({ paymentMethod: 'PAY_AT_STORE' }) },
        true,
      );
      router.replace(`/orders/${order.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Order could not be placed.');
    } finally {
      setBusy(false);
    }
  }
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
      <Text style={s.title}>Pay at store</Text>
      <Text style={s.body}>
        Place a pickup order and pay when you collect it. No payment is charged in this app.
      </Text>
      <View style={s.card}>
        {cart.items.map((item) => (
          <Text key={item.id} style={s.row}>
            {item.product.name} × {item.quantity} — ₹
            {((item.product.pricePaise * item.quantity) / 100).toFixed(2)}
          </Text>
        ))}
        <Text style={s.total}>Estimated total ₹{(total / 100).toFixed(2)}</Text>
        <Text style={s.note}>
          The server will confirm current price and stock. Payment remains pending until store staff
          verify collection.
        </Text>
        <Pressable
          disabled={
            busy ||
            !cart.items.length ||
            !cart.items.every(
              (item) => !item.product.isDemo && item.product.stockQty >= item.quantity,
            )
          }
          onPress={place}
          style={s.button}
        >
          <Text style={s.buttonText}>{busy ? 'Placing…' : 'Place pickup order'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 20, paddingTop: 30 },
  title: { fontSize: 26, fontWeight: '800', color: '#15271d' },
  body: { fontSize: 14, lineHeight: 20, color: '#68766d', marginTop: 8 },
  card: { backgroundColor: 'white', padding: 16, borderRadius: 14, marginTop: 18 },
  row: { paddingVertical: 9, color: '#15271d' },
  total: { fontSize: 18, fontWeight: '800', marginTop: 12, color: '#15271d' },
  note: { fontSize: 12, color: '#68766d', lineHeight: 18, marginTop: 10 },
  button: {
    backgroundColor: '#18683c',
    borderRadius: 10,
    padding: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonText: { color: 'white', fontWeight: '700' },
  error: { color: '#994b27', padding: 20 },
});
