import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { apiRequest, getToken } from '../lib/api';

type WishlistEntry = {
  id: string;
  product: {
    id: string;
    name: string;
    slug: string;
    pricePaise: number;
    unitLabel: string;
    stockQty: number;
    isDemo: boolean;
  };
};

export default function WishlistScreen() {
  const router = useRouter();
  const [items, setItems] = useState<WishlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    const token = await getToken();
    if (!token) {
      router.replace('/auth/login');
      return;
    }
    setItems(await apiRequest<WishlistEntry[]>('/v1/wishlist', {}, true));
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : 'Wishlist could not load.'))
      .finally(() => setLoading(false));
  }, []);

  async function addToCart(productId: string) {
    setError('');
    setNotice('');
    try {
      await apiRequest(
        '/v1/cart/items',
        { method: 'POST', body: JSON.stringify({ productId, quantity: 1 }) },
        true,
      );
      setNotice('Added to cart.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add to cart.');
    }
  }

  async function remove(productId: string) {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/v1/wishlist/${productId}`, { method: 'DELETE' }, true);
      setItems((curr) => curr.filter((i) => i.product.id !== productId));
      setNotice('Removed from wishlist.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove item.');
    }
  }

  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>Wishlist</Text>
      {error ? <Text style={s.error}>{error}</Text> : null}
      {notice ? <Text style={s.notice}>{notice}</Text> : null}
      {loading ? (
        <ActivityIndicator color="#18683c" />
      ) : items.length === 0 ? (
        <Text style={s.body}>Your wishlist is empty.</Text>
      ) : (
        items.map((entry) => (
          <View key={entry.id} style={s.card}>
            <Link href={`/products/${entry.product.slug}`} style={s.name}>
              {entry.product.name}
            </Link>
            <Text style={s.meta}>
              {entry.product.unitLabel} · ₹{(entry.product.pricePaise / 100).toFixed(2)}
            </Text>
            <View style={s.row}>
              <Pressable
                style={[
                  s.button,
                  (entry.product.isDemo || entry.product.stockQty < 1) && s.disabled,
                ]}
                disabled={entry.product.isDemo || entry.product.stockQty < 1}
                onPress={() => void addToCart(entry.product.id)}
              >
                <Text style={s.buttonText}>Add to cart</Text>
              </Pressable>
              <Pressable style={s.secondary} onPress={() => void remove(entry.product.id)}>
                <Text style={s.secondaryText}>Remove</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 20, gap: 12 },
  title: { fontSize: 24, fontWeight: '800', color: '#15271d' },
  body: { color: '#68766d', fontSize: 15 },
  error: { color: '#9c261c', fontWeight: '600' },
  notice: { color: '#18683c', fontWeight: '600' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, gap: 6 },
  name: { fontSize: 16, fontWeight: '700', color: '#15271d' },
  meta: { color: '#68766d', fontSize: 14 },
  row: { flexDirection: 'row', gap: 10, marginTop: 6 },
  button: {
    backgroundColor: '#18683c',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  disabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontWeight: '700' },
  secondary: {
    borderWidth: 1,
    borderColor: '#18683c',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  secondaryText: { color: '#18683c', fontWeight: '700' },
});
