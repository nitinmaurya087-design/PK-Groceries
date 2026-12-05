import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { loginSchema } from '@pk-groceries/shared';
import { apiRequest, setToken } from '../../lib/api';
export default function LoginScreen() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    setError('');
    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your details.');
      return;
    }
    setBusy(true);
    try {
      const result = await apiRequest<{ accessToken: string; refreshToken: string }>(
        '/v1/auth/login',
        {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        },
      );
      await setToken(result.accessToken, result.refreshToken);
      router.replace('/(tabs)/profile');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.card}>
        <Text style={s.brand}>PK Groceries</Text>
        <Text style={s.title}>Welcome back</Text>
        <Text style={s.body}>Sign in to shop and track your orders.</Text>
        <Text style={s.label}>Email or mobile number</Text>
        <TextInput
          style={s.input}
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoComplete="username"
          placeholder="e.g. john@example.com"
        />
        <Text style={s.label}>Password</Text>
        <TextInput
          style={s.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          placeholder="Your password"
        />
        <Pressable style={s.button} onPress={submit} disabled={busy}>
          <Text style={s.buttonText}>{busy ? 'Checking…' : 'Sign in'}</Text>
        </Pressable>
        {error !== '' && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        <Pressable onPress={() => router.push('/auth/register')}>
          <Text style={s.link}>Create a customer account</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3', justifyContent: 'center', padding: 20 },
  card: {
    backgroundColor: 'white',
    borderRadius: 18,
    padding: 22,
    borderColor: '#e8ece6',
    borderWidth: 1,
  },
  brand: { color: '#18683c', fontWeight: '800', fontSize: 15 },
  title: { fontSize: 25, fontWeight: '800', color: '#15271d', marginTop: 18 },
  body: { fontSize: 14, color: '#68766d', marginTop: 6 },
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
