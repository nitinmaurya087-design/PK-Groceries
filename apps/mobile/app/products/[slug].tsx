import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { apiRequest, getToken } from '../../lib/api';
type Variant = {
  id: string;
  name: string;
  sku: string;
  pricePaise: number;
  stockQty: number;
};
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
  variants?: Variant[];
};
export default function ProductDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    apiRequest<Product>(`/v1/products/${encodeURIComponent(slug)}`)
      .then((p) => {
        setProduct(p);
        if (p.variants?.[0]) setSelectedVariantId(p.variants[0].id);
        void getToken().then((t) => {
          if (t)
            apiRequest(`/v1/products/${p.id}/view`, { method: 'POST' }, true).catch(() => null);
        });
      })
      .catch((e) => setMessage(e instanceof Error ? e.message : 'Product could not load.'));
  }, [slug]);
  const activeVariant = product?.variants?.find((v) => v.id === selectedVariantId) ?? null;
  const effectiveStock = activeVariant ? activeVariant.stockQty : (product?.stockQty ?? 0);
  const effectivePrice = activeVariant ? activeVariant.pricePaise : (product?.pricePaise ?? 0);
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
        {
          method: 'POST',
          body: JSON.stringify({
            productId: product.id,
            ...(activeVariant ? { variantId: activeVariant.id } : {}),
            quantity: 1,
          }),
        },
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
      <Pressable
        onPress={() =>
          void Share.share({
            message: `${product.name} — ₹${(effectivePrice / 100).toFixed(2)} at PK Groceries (pkgroceries://products/${product.slug})`,
          })
        }
        style={{ marginTop: 6 }}
      >
        <Text style={{ color: '#18683c', fontWeight: '600' }}>Share product link</Text>
      </Pressable>
      <Text style={s.price}>
        ₹{(effectivePrice / 100).toFixed(2)} ·{' '}
        {activeVariant ? activeVariant.name : product.unitLabel}
      </Text>
      {product.variants && product.variants.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {product.variants.map((v) => (
            <Pressable
              key={v.id}
              onPress={() => setSelectedVariantId(v.id)}
              style={{
                paddingVertical: 6,
                paddingHorizontal: 12,
                borderRadius: 8,
                borderWidth: v.id === selectedVariantId ? 2 : 1,
                borderColor: v.id === selectedVariantId ? '#18683c' : '#cbd5cb',
                backgroundColor: v.id === selectedVariantId ? '#edf7f0' : '#fff',
              }}
            >
              <Text style={{ fontWeight: '600', color: '#15271d' }}>
                {v.name} · ₹{(v.pricePaise / 100).toFixed(2)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {product.isDemo && (
        <Text style={s.demo}>
          DEMO LISTING · product details and price are not verified for sale.
        </Text>
      )}
      <Text style={s.body}>
        {product.description || 'Product details will be added by the store.'}
      </Text>
      <Text style={s.body}>
        {effectiveStock > 0 && !product.isDemo
          ? 'Available'
          : 'Unavailable until verified and in stock'}
      </Text>
      {message && (
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      )}
      <Pressable
        disabled={busy || product.isDemo || effectiveStock < 1}
        onPress={add}
        style={[s.button, (product.isDemo || effectiveStock < 1) && s.disabled]}
      >
        <Text style={s.buttonText}>
          {busy
            ? 'Adding…'
            : product.isDemo
              ? 'Demo · unavailable'
              : effectiveStock < 1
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
