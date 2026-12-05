import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { apiRequest } from '../../../lib/api';
type Order = {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalPaise: number;
  items: Array<{ id: string; productName: string; quantity: number; lineTotalPaise: number }>;
  events: Array<{ id: string; status: string; note: string | null; createdAt: string }>;
};
export default function OrderTracking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (id)
      apiRequest<Order>(`/v1/orders/${encodeURIComponent(id)}`, {}, true)
        .then(setOrder)
        .catch((e) => setError(e instanceof Error ? e.message : 'Order status could not load.'));
  }, [id]);
  if (error)
    return (
      <View style={s.page}>
        <Text style={s.error}>{error}</Text>
      </View>
    );
  if (!order)
    return (
      <View style={s.page}>
        <ActivityIndicator color="#18683c" />
      </View>
    );
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>{order.orderNumber}</Text>
      <Text style={s.status}>{order.status.replaceAll('_', ' ')}</Text>
      <Text style={s.note}>
        Payment: {order.paymentStatus}. Payment is not successful until store staff verify it.
      </Text>
      <View style={s.card}>
        {order.items.map((item) => (
          <Text style={s.row} key={item.id}>
            {item.productName} × {item.quantity} · ₹{(item.lineTotalPaise / 100).toFixed(2)}
          </Text>
        ))}
        <Text style={s.total}>Total ₹{(order.totalPaise / 100).toFixed(2)}</Text>
      </View>
      <Text style={s.heading}>Updates</Text>
      {order.events.map((event) => (
        <Text key={event.id} style={s.row}>
          {event.status.replaceAll('_', ' ')} · {event.note}
        </Text>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 20, paddingTop: 30 },
  title: { fontSize: 24, fontWeight: '800', color: '#15271d' },
  status: { fontSize: 18, color: '#18683c', fontWeight: '700', marginTop: 12 },
  note: { color: '#80531d', fontSize: 12, marginTop: 8 },
  card: { backgroundColor: 'white', padding: 15, borderRadius: 12, marginTop: 16 },
  row: { paddingVertical: 8, color: '#15271d' },
  total: { fontSize: 17, fontWeight: '800', marginTop: 10 },
  heading: { fontSize: 19, fontWeight: '700', marginTop: 22, marginBottom: 8 },
  error: { color: '#994b27', padding: 20 },
});
