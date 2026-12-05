import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { ActivityIndicator, FlatList, StyleSheet, Text, View, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
type Category = { id: string; name: string; isDemo: boolean };
export default function CategoriesScreen() {
  const router = useRouter();
  const [items, setItems] = useState<Category[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    apiRequest<Category[]>('/v1/categories')
      .then(setItems)
      .catch(() => setError('Categories could not be loaded. Check the API connection.'));
  }, []);
  return (
    <View style={s.page}>
      <Text style={s.title}>Shop by aisle</Text>
      {error ? (
        <Text style={s.error}>{error}</Text>
      ) : items.length === 0 ? (
        <ActivityIndicator color="#18683c" />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(x) => x.id}
          renderItem={({ item }) => (
            <Pressable style={s.row} onPress={() => router.push(`/search?categoryId=${item.id}`)}>
              <Text style={s.item}>{item.name}</Text>
              {item.isDemo && <Text style={s.demo}>DEMO</Text>}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3', padding: 20, paddingTop: 30 },
  title: { fontSize: 26, fontWeight: '800', color: '#15271d', marginBottom: 16 },
  row: {
    backgroundColor: 'white',
    padding: 17,
    borderRadius: 12,
    marginBottom: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  item: { fontSize: 15, fontWeight: '600', color: '#15271d' },
  demo: { fontSize: 10, color: '#80531d' },
  error: { color: '#994b27' },
});
