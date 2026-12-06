import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { apiRequest, getToken } from '../lib/api';

type ShoppingList = {
  id: string;
  name: string;
  items: Array<{
    id: string;
    quantity: number;
    product: { name: string; slug: string; pricePaise: number; stockQty: number; isDemo: boolean };
  }>;
};

export default function ShoppingListsScreen() {
  const router = useRouter();
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState('');

  async function load() {
    const token = await getToken();
    if (!token) {
      router.replace('/auth/login');
      return;
    }
    try {
      const data = await apiRequest<ShoppingList[]>('/v1/shopping-lists', {}, true);
      setLists(data);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not load shopping lists.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createList() {
    if (!name.trim()) return;
    setNotice('');
    try {
      await apiRequest(
        '/v1/shopping-lists',
        { method: 'POST', body: JSON.stringify({ name: name.trim() }) },
        true,
      );
      setName('');
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not create list.');
    }
  }

  async function addListToCart(listId: string) {
    setNotice('');
    try {
      const res = await apiRequest<{
        addedCount: number;
        unavailableItems: Array<{ name: string; reason: string }>;
      }>(`/v1/shopping-lists/${listId}/add-to-cart`, { method: 'POST' }, true);
      setNotice(`Added ${res.addedCount} item(s) to cart.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Could not add list to cart.');
    }
  }

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load();
          }}
        />
      }
    >
      <Text style={styles.title}>Saved shopping lists</Text>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Weekly Essentials"
        />
        <Pressable style={styles.btn} onPress={createList}>
          <Text style={styles.btnText}>Create</Text>
        </Pressable>
      </View>
      {!!notice && <Text style={styles.notice}>{notice}</Text>}
      {loading ? (
        <ActivityIndicator />
      ) : lists.length === 0 ? (
        <Text style={styles.empty}>No saved lists yet.</Text>
      ) : (
        lists.map((l) => (
          <View style={styles.card} key={l.id}>
            <View style={styles.cardHead}>
              <Text style={styles.cardTitle}>{l.name}</Text>
              <Pressable style={styles.btn} onPress={() => addListToCart(l.id)}>
                <Text style={styles.btnText}>Add to cart</Text>
              </Pressable>
            </View>
            {l.items.map((item) => (
              <Link key={item.id} href={`/products/${item.product.slug}`} style={styles.itemLink}>
                {item.product.name} × {item.quantity} (₹{(item.product.pricePaise / 100).toFixed(2)}
                )
              </Link>
            ))}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f8faf8' },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#142318' },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  btn: {
    backgroundColor: '#18683c',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontWeight: '600' },
  notice: { color: '#18683c', fontWeight: '500' },
  empty: { color: '#6b7280' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    gap: 6,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#111827' },
  itemLink: { color: '#18683c', paddingVertical: 2 },
});
