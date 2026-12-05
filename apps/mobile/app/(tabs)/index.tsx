import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { apiRequest, getToken } from '../../lib/api';
type Product = {
  id: string;
  name: string;
  pricePaise: number;
  unitLabel: string;
  stockQty: number;
  isDemo: boolean;
  slug: string;
};
export default function HomeScreen() {
  const router = useRouter();
  const [items, setItems] = useState<Product[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    apiRequest<{ items: Product[] }>('/v1/products?pageSize=8')
      .then((result) => {
        setItems(result.items);
        setState('ready');
      })
      .catch(() => setState('error'));
  }, []);
  async function add(item: Product) {
    if (item.isDemo) {
      setNotice('Demo listing: the store must verify this product before it can be ordered.');
      return;
    }
    if (!(await getToken())) {
      router.push('/auth/login');
      return;
    }
    setBusy(item.id);
    setNotice('');
    try {
      await apiRequest(
        '/v1/cart/items',
        { method: 'POST', body: JSON.stringify({ productId: item.id, quantity: 1 }) },
        true,
      );
      setNotice(`${item.name} added to your cart.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Product could not be added.');
    } finally {
      setBusy('');
    }
  }
  async function search() {
    setState('loading');
    try {
      const result = await apiRequest<{ items: Product[] }>(
        `/v1/products?q=${encodeURIComponent(query)}&pageSize=24`,
      );
      setItems(result.items);
      setState('ready');
    } catch {
      setState('error');
    }
  }
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.kicker}>MUSAFIRKHANA · AMETHI</Text>
      <Text style={s.title}>Fresh essentials,{'\n'}close to home.</Text>
      <Text style={s.body}>
        Your neighbourhood grocery store, open every day from 6 AM to 10 PM.
      </Text>
      <View style={s.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={search}
          returnKeyType="search"
          placeholder="Search groceries"
          style={s.search}
        />
        <Pressable style={s.searchButton} onPress={search}>
          <Text style={s.buttonText}>Search</Text>
        </Pressable>
      </View>
      <View style={s.banner}>
        <Text style={s.bannerText}>Good groceries.{'\n'}Right around here.</Text>
        <Text style={s.leaf}>✳</Text>
      </View>
      <Text style={s.heading}>Popular picks</Text>
      <Text style={s.note}>
        Demo listings · sample prices and stock are not actual store information.
      </Text>
      {notice !== '' && (
        <Text accessibilityRole="alert" style={s.notice}>
          {notice}
        </Text>
      )}
      {state === 'loading' && <ActivityIndicator color="#18683c" />}
      {state === 'error' && (
        <Text style={s.error}>
          Catalogue unavailable. Start the API and database to load products.
        </Text>
      )}
      {items.map((item) => (
        <View style={s.item} key={item.id}>
          <Text style={s.product}>{item.name}</Text>
          <Text style={s.price}>
            ₹{(item.pricePaise / 100).toFixed(2)} · {item.unitLabel}
          </Text>
          <Text style={s.stock}>
            {item.isDemo
              ? 'DEMO · not verified for sale'
              : item.stockQty > 0
                ? 'Available'
                : 'Unavailable'}
          </Text>
          <Pressable onPress={() => router.push(`/products/${item.slug}`)}>
            <Text style={s.detailLink}>View details →</Text>
          </Pressable>
          <Pressable
            disabled={item.stockQty < 1 || item.isDemo || busy === item.id}
            onPress={() => add(item)}
            style={[s.button, (item.stockQty < 1 || busy === item.id) && s.disabled]}
          >
            <Text style={s.buttonText}>
              {busy === item.id
                ? 'Adding…'
                : item.isDemo
                  ? 'Demo · unavailable'
                  : item.stockQty < 1
                    ? 'Unavailable'
                    : 'Add to cart'}
            </Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 22, paddingTop: 38 },
  kicker: { fontSize: 11, letterSpacing: 1.3, fontWeight: '700', color: '#18683c' },
  title: { fontSize: 36, lineHeight: 40, fontWeight: '800', color: '#15271d', marginTop: 12 },
  body: { fontSize: 15, lineHeight: 22, color: '#68766d', marginTop: 12 },
  banner: {
    marginTop: 24,
    padding: 22,
    borderRadius: 20,
    backgroundColor: '#173f2b',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bannerText: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: 'white' },
  leaf: { fontSize: 60, color: '#d8f36a' },
  heading: { fontSize: 22, fontWeight: '700', marginTop: 26, color: '#15271d' },
  note: { fontSize: 12, color: '#80531d', marginVertical: 10 },
  item: {
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e8ece6',
  },
  product: { fontSize: 15, fontWeight: '700', color: '#15271d' },
  price: { marginTop: 6, fontWeight: '600', color: '#18683c' },
  stock: { fontSize: 12, color: '#68766d', marginTop: 4 },
  error: { color: '#994b27', lineHeight: 20 },
  notice: { color: '#18683c', marginBottom: 10 },
  button: {
    marginTop: 10,
    backgroundColor: '#18683c',
    borderRadius: 9,
    padding: 12,
    alignItems: 'center',
  },
  buttonText: { color: 'white', fontWeight: '700' },
  disabled: { backgroundColor: '#8d998f' },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 18 },
  search: {
    flex: 1,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#dce4dc',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  searchButton: { backgroundColor: '#18683c', borderRadius: 10, padding: 12 },
  detailLink: { color: '#18683c', fontWeight: '700', marginTop: 10 },
});
