import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { apiRequest, getToken } from '../../lib/api';
type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalPaise: number;
};
export default function OrdersScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    getToken().then((token) => {
      if (!token) {
        router.replace('/auth/login');
        return;
      }
      apiRequest<Order[]>('/v1/orders', {}, true)
        .then(setOrders)
        .catch((e) => setError(e instanceof Error ? e.message : 'Orders could not load.'));
    });
  }, [router]);
  if (error)
    return (
      <View style={s.page}>
        <Text style={s.error}>{error}</Text>
      </View>
    );
  if (!orders)
    return (
      <View style={s.page}>
        <ActivityIndicator color="#18683c" />
      </View>
    );
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>Your orders</Text>
      {orders.length === 0 ? (
        <Text style={s.body}>You have not placed an order yet.</Text>
      ) : (
        orders.map((order) => (
          <Pressable
            style={s.card}
            key={order.id}
            onPress={() => router.push(`/orders/${order.id}`)}
          >
            <Text style={s.name}>{order.orderNumber}</Text>
            <Text style={s.body}>
              {order.status.replaceAll('_', ' ')} · Payment {order.paymentStatus}
            </Text>
            <Text style={s.total}>₹{(order.totalPaise / 100).toFixed(2)} · View updates →</Text>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 20, paddingTop: 30 },
  title: { fontSize: 26, fontWeight: '800', color: '#15271d', marginBottom: 14 },
  card: { backgroundColor: 'white', padding: 15, borderRadius: 12, marginBottom: 10 },
  name: { fontWeight: '700', fontSize: 15, color: '#15271d' },
  body: { marginTop: 6, color: '#68766d' },
  total: { marginTop: 8, color: '#18683c', fontWeight: '700' },
  error: { color: '#994b27', padding: 20 },
});
