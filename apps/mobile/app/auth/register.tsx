import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { registerSchema } from '@pk-groceries/shared';
import { apiRequest, setToken } from '../../lib/api';
export default function RegisterScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    setError('');
    const parsed = registerSchema.safeParse({ name, email, phone, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your details.');
      return;
    }
    setBusy(true);
    try {
      const result = await apiRequest<{ accessToken: string; refreshToken: string }>(
        '/v1/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        },
      );
      await setToken(result.accessToken, result.refreshToken);
      router.replace('/(tabs)/profile');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Account could not be created.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.card}>
          <Text style={s.brand}>PK Groceries</Text>
          <Text style={s.title}>Create your account</Text>
          <Text style={s.label}>Full name</Text>
          <TextInput
            style={s.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Karan Kamal"
            autoComplete="name"
          />
          <Text style={s.label}>Email</Text>
          <TextInput
            style={s.input}
            value={email}
            onChangeText={setEmail}
            placeholder="e.g. john@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <Text style={s.label}>Mobile number</Text>
          <TextInput
            style={s.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="e.g. 9780419971"
            keyboardType="phone-pad"
            autoComplete="tel"
          />
          <Text style={s.label}>Password (10+ characters)</Text>
          <TextInput
            style={s.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
          />
          <Pressable style={s.button} onPress={submit} disabled={busy}>
            <Text style={s.buttonText}>{busy ? 'Creating…' : 'Create account'}</Text>
          </Pressable>
          {error !== '' && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          <Pressable onPress={() => router.push('/auth/login')}>
            <Text style={s.link}>Already registered? Sign in</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: {
    backgroundColor: 'white',
    borderRadius: 18,
    padding: 22,
    borderColor: '#e8ece6',
    borderWidth: 1,
  },
  brand: { color: '#18683c', fontWeight: '800', fontSize: 15 },
  title: { fontSize: 25, fontWeight: '800', color: '#15271d', marginTop: 18 },
  label: { fontSize: 13, fontWeight: '700', color: '#15271d', marginTop: 16 },
  input: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#dce4dc',
    borderRadius: 9,
    marginTop: 6,
    fontSize: 15,
  },
  button: {
    backgroundColor: '#18683c',
    borderRadius: 9,
    padding: 13,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonText: { color: 'white', fontWeight: '700' },
  error: { color: '#994b27', marginTop: 12 },
  link: { color: '#18683c', fontWeight: '700', marginTop: 18 },
});
