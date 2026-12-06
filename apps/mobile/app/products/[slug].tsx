import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { apiRequest, getToken } from '../../lib/api';
type Product = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  pricePaise: number;
  unitLabel: string;
  stockQty: number;
  isDemo: boolean;
  sku: string;
  category: { name: string };
};
export default function ProductDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    apiRequest<Product>(`/v1/products/${encodeURIComponent(slug)}`)
      .then(setProduct)
      .catch((e) => setMessage(e instanceof Error ? e.message : 'Product could not load.'));
  }, [slug]);
  async function add() {
    if (!product) return;
    if (!(await getToken())) {
      router.push('/auth/login');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await apiRequest(
        '/v1/cart/items',
        { method: 'POST', body: JSON.stringify({ productId: product.id, quantity: 1 }) },
        true,
      );
      setMessage('Added to your cart.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not add product.');
    } finally {
      setBusy(false);
    }
  }
  async function saveToWishlist() {
    if (!product) return;
    if (!(await getToken())) {
      router.push('/auth/login');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await apiRequest(
        '/v1/wishlist',
        { method: 'POST', body: JSON.stringify({ productId: product.id }) },
        true,
      );
      setMessage('Saved to wishlist.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save to wishlist.');
    } finally {
      setBusy(false);
    }
  }
  if (message && !product)
    return (
      <View style={s.page}>
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      </View>
    );
  if (!product)
    return (
      <View style={s.page}>
        <ActivityIndicator color="#18683c" />
      </View>
    );
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.kicker}>{product.category.name}</Text>
      <Text style={s.title}>{product.name}</Text>
      <Text style={s.price}>
        ₹{(product.pricePaise / 100).toFixed(2)} · {product.unitLabel}
      </Text>
      {product.isDemo && (
        <Text style={s.demo}>
          DEMO LISTING · product details and price are not verified for sale.
        </Text>
      )}
      <Text style={s.body}>
        {product.description || 'Product details will be added by the store.'}
      </Text>
      <Text style={s.body}>
        {product.stockQty > 0 && !product.isDemo
          ? 'Available'
          : 'Unavailable until verified and in stock'}
      </Text>
      {message && (
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      )}
      <Pressable
        disabled={busy || product.isDemo || product.stockQty < 1}
        onPress={add}
        style={[s.button, (product.isDemo || product.stockQty < 1) && s.disabled]}
      >
        <Text style={s.buttonText}>
          {busy
            ? 'Adding…'
            : product.isDemo
              ? 'Demo · unavailable'
              : product.stockQty < 1
                ? 'Unavailable'
                : 'Add to cart'}
        </Text>
      </Pressable>
      {!product.isDemo && (
        <Pressable
          disabled={busy}
          onPress={saveToWishlist}
          style={[
            s.button,
            { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#18683c' },
          ]}
        >
          <Text style={[s.buttonText, { color: '#18683c' }]}>Save to wishlist</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 22, paddingTop: 34 },
  kicker: { color: '#18683c', fontWeight: '700' },
  title: { fontSize: 30, fontWeight: '800', color: '#15271d', marginTop: 10 },
  price: { fontSize: 19, color: '#18683c', fontWeight: '700', marginTop: 12 },
  body: { lineHeight: 23, color: '#68766d', marginTop: 14 },
  demo: { color: '#80531d', marginTop: 14, fontWeight: '700' },
  error: { color: '#994b27', marginTop: 12 },
  button: {
    backgroundColor: '#18683c',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 18,
  },
  buttonText: { color: 'white', fontWeight: '700' },
  disabled: { backgroundColor: '#8d998f' },
});
