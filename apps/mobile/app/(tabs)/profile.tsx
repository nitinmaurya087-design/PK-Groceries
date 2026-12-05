import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { clearToken, getToken } from '../../lib/api';
export default function ProfileScreen() {
  const [signedIn, setSignedIn] = useState(false);
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      getToken().then((token) => setSignedIn(Boolean(token)));
    }, []),
  );
  async function signOut() {
    await clearToken();
    setSignedIn(false);
    router.replace('/(tabs)/profile');
  }
  return (
    <View style={s.page}>
      <Text style={s.title}>Your account</Text>
      {signedIn ? (
        <>
          <Text style={s.body}>Your account and orders are connected to PK Groceries.</Text>
          <Link href="/orders" style={s.link}>
            Order history and tracking →
          </Link>
          <Pressable onPress={signOut} style={s.button}>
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
    </View>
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
});
