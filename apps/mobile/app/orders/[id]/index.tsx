import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { apiRequest } from '../../../lib/api';

type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalPaise: number;
  refundedPaise?: number;
  items: Array<{
    id: string;
    productName: string;
    variantName?: string | null;
    quantity: number;
    lineTotalPaise: number;
  }>;
  events: Array<{ id: string; status: string; note: string | null; createdAt: string }>;
};

export default function OrderTracking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadOrder = useCallback(() => {
    if (!id) return;
    apiRequest<Order>(`/v1/orders/${encodeURIComponent(id)}`, {}, true)
      .then(setOrder)
      .catch((e) => setError(e instanceof Error ? e.message : 'Order status could not load.'));
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  async function cancelOrder() {
    if (!id || busy) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/v1/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST' }, true);
      loadOrder();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Order could not be cancelled.');
    } finally {
      setBusy(false);
    }
  }

  if (error && !order)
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

  const canCancel = order.status === 'PENDING' || order.status === 'CONFIRMED';

  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>{order.orderNumber}</Text>
      <Text style={s.status}>{order.status.replaceAll('_', ' ')}</Text>
      <Text style={s.note}>
        Payment: {order.paymentStatus}. Payment is not successful until store staff verify it.
      </Text>
      {(order.refundedPaise ?? 0) > 0 && (
        <Text style={s.refund}>Refunded: ₹{((order.refundedPaise ?? 0) / 100).toFixed(2)}</Text>
      )}
      {error ? <Text style={s.errorInline}>{error}</Text> : null}
      <View style={s.card}>
        {order.items.map((item) => (
          <Text style={s.row} key={item.id}>
            {item.productName}
            {item.variantName ? ` (${item.variantName})` : ''} × {item.quantity} · ₹
            {(item.lineTotalPaise / 100).toFixed(2)}
          </Text>
        ))}
        <Text style={s.total}>Total ₹{(order.totalPaise / 100).toFixed(2)}</Text>
      </View>
      {canCancel && (
        <Pressable
          style={[s.cancelBtn, busy && s.cancelBtnDisabled]}
          onPress={() => void cancelOrder()}
          disabled={busy}
        >
          <Text style={s.cancelText}>{busy ? 'Cancelling…' : 'Cancel order'}</Text>
        </Pressable>
      )}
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
  refund: { color: '#18683c', fontSize: 13, fontWeight: '700', marginTop: 6 },
  errorInline: { color: '#994b27', marginTop: 10 },
  card: { backgroundColor: 'white', padding: 15, borderRadius: 12, marginTop: 16 },
  row: { paddingVertical: 8, color: '#15271d' },
  total: { fontSize: 17, fontWeight: '800', marginTop: 10 },
  cancelBtn: {
    marginTop: 14,
    backgroundColor: '#994b27',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelBtnDisabled: { opacity: 0.6 },
  cancelText: { color: 'white', fontWeight: '700' },
  heading: { fontSize: 19, fontWeight: '700', marginTop: 22, marginBottom: 8 },
  error: { color: '#994b27', padding: 20 },
});
