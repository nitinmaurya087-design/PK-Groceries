import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { apiRequest, getToken } from '../lib/api';
type Product = {
  id: string;
  slug: string;
  name: string;
  pricePaise: number;
  unitLabel: string;
  stockQty: number;
  isDemo: boolean;
};
export default function SearchScreen() {
  const params = useLocalSearchParams<{ categoryId?: string }>();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function search(q = query) {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        pageSize: '50',
        ...(q ? { q } : {}),
        ...(params.categoryId ? { categoryId: params.categoryId } : {}),
      });
      const result = await apiRequest<{ items: Product[] }>(`/v1/products?${qs}`);
      setItems(result.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load products.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void search('');
  }, [params.categoryId]);
  async function add(p: Product) {
    if (!(await getToken())) {
      router.push('/auth/login');
      return;
    }
    try {
      await apiRequest(
        '/v1/cart/items',
        { method: 'POST', body: JSON.stringify({ productId: p.id, quantity: 1 }) },
        true,
      );
      setError(`${p.name} added to cart.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add to cart.');
    }
  }
  return (
    <View style={s.page}>
      <Text style={s.title}>{params.categoryId ? 'Category products' : 'Search groceries'}</Text>
      <View style={s.searchRow}>
        <TextInput
          style={s.input}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => search()}
          placeholder="Search by product name"
        />
        <Pressable style={s.button} onPress={() => search()}>
          <Text style={s.buttonText}>Search</Text>
        </Pressable>
      </View>
      {error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      {loading ? (
        <ActivityIndicator color="#18683c" />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => p.id}
          ListEmptyComponent={<Text style={s.body}>No matching products.</Text>}
          renderItem={({ item: p }) => (
            <View style={s.card}>
              <Text style={s.name}>{p.name}</Text>
              <Text style={s.body}>
                ₹{(p.pricePaise / 100).toFixed(2)} · {p.unitLabel} {p.isDemo ? '· DEMO' : ''}
              </Text>
              <Pressable onPress={() => router.push(`/products/${p.slug}`)}>
                <Text style={s.link}>View details</Text>
              </Pressable>
              <Pressable
                disabled={p.isDemo || p.stockQty < 1}
                style={[s.button, (p.isDemo || p.stockQty < 1) && s.disabled]}
                onPress={() => add(p)}
              >
                <Text style={s.buttonText}>
                  {p.isDemo ? 'Demo · unavailable' : p.stockQty < 1 ? 'Unavailable' : 'Add to cart'}
                </Text>
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3', padding: 18, paddingTop: 30 },
  title: { fontSize: 24, fontWeight: '800', color: '#15271d', marginBottom: 12 },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  input: {
    flex: 1,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#dce4dc',
    borderRadius: 10,
    padding: 11,
  },
  card: { backgroundColor: 'white', padding: 15, borderRadius: 12, marginVertical: 6 },
  name: { fontWeight: '700', color: '#15271d', fontSize: 16 },
  body: { color: '#68766d', marginTop: 6 },
  link: { color: '#18683c', fontWeight: '700', marginTop: 10 },
  button: {
    backgroundColor: '#18683c',
    padding: 11,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 9,
  },
  buttonText: { color: 'white', fontWeight: '700' },
  disabled: { backgroundColor: '#8d998f' },
  error: { color: '#994b27', marginVertical: 8 },
});
