import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { apiRequest, clearToken, getToken } from '../../lib/api';
type Account = { id: string; name: string; email: string; phone: string; role: string };
type DeviceSession = { id: string; userAgent: string | null; current: boolean; lastUsedAt: string };
export default function ProfileScreen() {
  const [signedIn, setSignedIn] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profilePassword, setProfilePassword] = useState('');
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getToken().then(async (token) => {
        if (!active) return;
        setSignedIn(Boolean(token));
        if (!token) return;
        try {
          const [me, devices] = await Promise.all([
            apiRequest<Account>('/v1/auth/me', {}, true),
            apiRequest<DeviceSession[]>('/v1/auth/sessions', {}, true),
          ]);
          if (active) {
            setAccount(me);
            setSessions(devices);
          }
        } catch (e) {
          if (active) setError(e instanceof Error ? e.message : 'Account could not load.');
        }
      });
      return () => {
        active = false;
      };
    }, []),
  );
  async function signOut() {
    try {
      await apiRequest('/v1/auth/logout', { method: 'POST' }, true);
    } catch {
      /* clear local credentials even when offline */
    }
    await clearToken();
    setSignedIn(false);
    router.replace('/(tabs)/profile');
  }
  async function saveProfile() {
    if (!account) return;
    setError('');
    setMessage('');
    try {
      const updated = await apiRequest<Account>(
        '/v1/auth/profile',
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: account.name,
            email: account.email,
            phone: account.phone,
            ...(profilePassword ? { currentPassword: profilePassword } : {}),
          }),
        },
        true,
      );
      setAccount(updated);
      setProfilePassword('');
      setMessage('Account details saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Account details could not be saved.');
    }
  }
  async function revokeDevice(device: DeviceSession) {
    try {
      await apiRequest(`/v1/auth/sessions/${device.id}`, { method: 'DELETE' }, true);
      setSessions((current) => current.filter((item) => item.id !== device.id));
      if (device.current) {
        await clearToken();
        setSignedIn(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign out this device.');
    }
  }
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>Your account</Text>
      {signedIn ? (
        <>
          <Text style={s.body}>Your account and orders are connected to PK Groceries.</Text>
          {account && (
            <View style={s.form}>
              <TextInput
                accessibilityLabel="Full name"
                value={account.name}
                onChangeText={(name) => setAccount({ ...account, name })}
                style={s.input}
              />
              <TextInput
                accessibilityLabel="Current password for contact changes"
                placeholder="Current password if changing email or phone"
                value={profilePassword}
                onChangeText={setProfilePassword}
                secureTextEntry
                style={s.input}
              />
              <TextInput
                accessibilityLabel="Email"
                value={account.email}
                onChangeText={(email) => setAccount({ ...account, email })}
                autoCapitalize="none"
                keyboardType="email-address"
                style={s.input}
              />
              <TextInput
                accessibilityLabel="Phone"
                value={account.phone}
                onChangeText={(phone) => setAccount({ ...account, phone })}
                keyboardType="phone-pad"
                style={s.input}
              />
              <Pressable onPress={() => void saveProfile()} style={s.secondary}>
                <Text style={s.secondaryText}>Save account details</Text>
              </Pressable>
            </View>
          )}
          {!!message && (
            <Text accessibilityRole="alert" style={s.body}>
              {message}
            </Text>
          )}
          {!!error && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          <Link href="/addresses" style={s.link}>
            Saved delivery addresses →
          </Link>
          <Link href="/orders" style={s.link}>
            Order history and tracking →
          </Link>
          <Link href="/wishlist" style={s.link}>
            Saved wishlist →
          </Link>
          <Link href="/notifications" style={s.link}>
            Loyalty &amp; notifications →
          </Link>
          <Text style={s.section}>Change password</Text>
          <TextInput
            accessibilityLabel="Current password"
            placeholder="Current password"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            style={s.input}
          />
          <TextInput
            accessibilityLabel="New password"
            placeholder="New password (10+ characters)"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            style={s.input}
          />
          <Pressable
            style={s.secondary}
            onPress={async () => {
              setError('');
              setMessage('');
              try {
                await apiRequest(
                  '/v1/auth/password',
                  { method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }) },
                  true,
                );
                setCurrentPassword('');
                setNewPassword('');
                setMessage('Password changed. Other devices signed out.');
                setSessions((items) => items.filter((item) => item.current));
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Password could not be changed.');
              }
            }}
          >
            <Text style={s.secondaryText}>Change password</Text>
          </Pressable>
          <Text style={s.section}>Signed-in devices</Text>
          {sessions.map((device) => (
            <View key={device.id} style={s.device}>
              <Text style={s.body}>
                {device.current ? 'This device' : device.userAgent || 'Other device'} · last
                refreshed {new Date(device.lastUsedAt).toLocaleString()}
              </Text>
              <Pressable onPress={() => void revokeDevice(device)}>
                <Text style={s.link}>Sign out device</Text>
              </Pressable>
            </View>
          ))}
          <Pressable
            onPress={async () => {
              try {
                await apiRequest('/v1/auth/logout-all', { method: 'POST' }, true);
                await clearToken();
                setSignedIn(false);
                setSessions([]);
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Could not sign out devices.');
              }
            }}
            style={s.secondary}
          >
            <Text style={s.secondaryText}>Sign out all devices</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/lists')} style={s.secondary}>
            <Text style={s.secondaryText}>Saved shopping lists</Text>
          </Pressable>
          <Pressable onPress={() => void signOut()} style={s.button}>
            <Text style={s.buttonText}>Sign out</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={s.body}>Sign in to save your cart and view orders.</Text>
          <Pressable onPress={() => router.push('/auth/login')} style={s.button}>
            <Text style={s.buttonText}>Sign in</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/auth/register')} style={s.secondary}>
            <Text style={s.secondaryText}>Create account</Text>
          </Pressable>
        </>
      )}
      <Text style={s.info}>PK Groceries · Musafirkhana, Amethi</Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3', padding: 22, paddingTop: 34 },
  title: { fontSize: 26, fontWeight: '800', color: '#15271d' },
  body: { marginTop: 12, fontSize: 15, lineHeight: 22, color: '#68766d' },
  info: { marginTop: 20, color: '#18683c', fontWeight: '600' },
  button: {
    backgroundColor: '#18683c',
    borderRadius: 10,
    padding: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonText: { color: 'white', fontWeight: '700' },
  secondary: {
    borderWidth: 1,
    borderColor: '#18683c',
    borderRadius: 10,
    padding: 13,
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryText: { color: '#18683c', fontWeight: '700' },
  link: { color: '#18683c', fontWeight: '700', marginTop: 16 },
  input: {
    padding: 11,
    borderWidth: 1,
    borderColor: '#dce4dc',
    borderRadius: 9,
    marginTop: 9,
    backgroundColor: '#fff',
  },
  form: { marginTop: 12 },
  section: { marginTop: 22, color: '#15271d', fontWeight: '800' },
  device: { paddingVertical: 9, borderBottomWidth: 1, borderColor: '#e8ece6' },
  error: { color: '#994b27', marginTop: 10 },
  content: { paddingBottom: 35 },
});
