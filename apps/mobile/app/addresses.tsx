import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { addressSchema } from '@pk-groceries/shared';
import { apiRequest } from '../lib/api';
type Address = {
  id: string;
  label: string;
  recipient: string;
  phone: string;
  line1: string;
  line2: string | null;
  locality: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
};
const fields = [
  'label',
  'recipient',
  'phone',
  'line1',
  'line2',
  'locality',
  'city',
  'state',
  'postalCode',
] as const;
const labels: Record<(typeof fields)[number], string> = {
  label: 'Label',
  recipient: 'Recipient name',
  phone: 'Phone',
  line1: 'Address line',
  line2: 'Apartment or landmark (optional)',
  locality: 'Locality',
  city: 'City',
  state: 'State',
  postalCode: '6-digit pincode',
};
export default function AddressesScreen() {
  const [items, setItems] = useState<Address[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({
    label: 'Home',
    state: 'Uttar Pradesh',
  });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    async () => setItems(await apiRequest<Address[]>('/v1/addresses', {}, true)),
    [],
  );
  useFocusEffect(
    useCallback(() => {
      void load().catch((e) =>
        setError(e instanceof Error ? e.message : 'Addresses could not load.'),
      );
    }, [load]),
  );
  async function save() {
    setError('');
    setMessage('');
    const parsed = addressSchema.safeParse({ ...values, isDefault: !items?.length });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the address fields.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest(
        '/v1/addresses',
        { method: 'POST', body: JSON.stringify(parsed.data) },
        true,
      );
      setValues({ label: 'Home', state: 'Uttar Pradesh' });
      await load();
      setMessage('Address saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Address could not be saved.');
    } finally {
      setBusy(false);
    }
  }
  async function makeDefault(id: string) {
    try {
      await apiRequest(`/v1/addresses/${id}/default`, { method: 'POST' }, true);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Default address could not be changed.');
    }
  }
  async function remove(id: string) {
    try {
      await apiRequest(`/v1/addresses/${id}`, { method: 'DELETE' }, true);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Address could not be removed.');
    }
  }
  if (!items)
    return (
      <View style={s.center}>
        <ActivityIndicator color="#18683c" />
      </View>
    );
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>Saved addresses</Text>
      <Text style={s.note}>
        Delivery is available only for pincodes configured by the store. Your pincode is checked
        again when an order is placed.
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      {!!message && (
        <Text accessibilityRole="alert" style={s.success}>
          {message}
        </Text>
      )}
      {items.map((item) => (
        <View key={item.id} style={s.card}>
          <Text style={s.name}>
            {item.label}
            {item.isDefault ? ' · Default' : ''}
          </Text>
          <Text style={s.body}>
            {item.recipient} · {item.phone}
          </Text>
          <Text style={s.body}>
            {item.line1}
            {item.line2 ? `, ${item.line2}` : ''}, {item.locality}, {item.city}, {item.state}{' '}
            {item.postalCode}
          </Text>
          {!item.isDefault && (
            <Pressable onPress={() => void makeDefault(item.id)}>
              <Text style={s.link}>Make default</Text>
            </Pressable>
          )}
          <Pressable onPress={() => void remove(item.id)}>
            <Text style={s.delete}>Remove address</Text>
          </Pressable>
        </View>
      ))}
      <View style={s.card}>
        <Text style={s.name}>Add an address</Text>
        {fields.map((field) => (
          <TextInput
            key={field}
            accessibilityLabel={labels[field]}
            placeholder={labels[field]}
            value={values[field] ?? ''}
            onChangeText={(value) => setValues((current) => ({ ...current, [field]: value }))}
            keyboardType={field === 'phone' || field === 'postalCode' ? 'phone-pad' : 'default'}
            autoCapitalize={field === 'postalCode' ? 'characters' : 'sentences'}
            style={s.input}
          />
        ))}
        <Pressable disabled={busy} onPress={() => void save()} style={s.button}>
          <Text style={s.buttonText}>{busy ? 'Saving…' : 'Save address'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 20, paddingBottom: 36 },
  center: { flex: 1, justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: '#15271d' },
  note: { color: '#68766d', lineHeight: 20, marginTop: 8 },
  card: { backgroundColor: 'white', borderRadius: 14, padding: 15, marginTop: 15 },
  name: { fontSize: 16, fontWeight: '800', color: '#15271d' },
  body: { color: '#526259', marginTop: 7, lineHeight: 20 },
  link: { color: '#18683c', fontWeight: '700', marginTop: 12 },
  delete: { color: '#994b27', fontWeight: '700', marginTop: 12 },
  input: {
    padding: 11,
    borderWidth: 1,
    borderColor: '#dce4dc',
    borderRadius: 9,
    marginTop: 10,
    fontSize: 15,
  },
  button: {
    backgroundColor: '#18683c',
    borderRadius: 9,
    padding: 13,
    alignItems: 'center',
    marginTop: 14,
  },
  buttonText: { color: 'white', fontWeight: '700' },
  error: { color: '#994b27', marginTop: 12 },
  success: { color: '#18683c', marginTop: 12 },
});
