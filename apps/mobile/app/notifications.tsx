import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { apiRequest, getToken } from '../lib/api';

type LoyaltyData = {
  balance: number;
  transactions: Array<{ id: string; points: number; reason: string; createdAt: string }>;
};

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};

type Ticket = {
  id: string;
  subject: string;
  message: string;
  status: string;
  staffNotes: string | null;
};

export default function NotificationsAndSupportScreen() {
  const router = useRouter();
  const [loyalty, setLoyalty] = useState<LoyaltyData | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    const token = await getToken();
    if (!token) {
      router.replace('/auth/login');
      return;
    }
    const [loyaltyRes, notifRes, ticketRes] = await Promise.all([
      apiRequest<LoyaltyData>('/v1/crm/loyalty', {}, true),
      apiRequest<NotificationItem[]>('/v1/notifications', {}, true),
      apiRequest<Ticket[]>('/v1/crm/tickets', {}, true),
    ]);
    setLoyalty(loyaltyRes);
    setNotifications(notifRes);
    setTickets(ticketRes);
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load activity.'))
      .finally(() => setLoading(false));
  }, []);

  async function submitTicket() {
    setError('');
    setNotice('');
    try {
      await apiRequest(
        '/v1/crm/tickets',
        { method: 'POST', body: JSON.stringify({ subject, message }) },
        true,
      );
      setSubject('');
      setMessage('');
      await load();
      setNotice('Support ticket submitted.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit ticket.');
    }
  }

  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <Text style={s.title}>Loyalty &amp; notifications</Text>
      {error ? <Text style={s.error}>{error}</Text> : null}
      {notice ? <Text style={s.notice}>{notice}</Text> : null}
      {loading ? (
        <ActivityIndicator color="#18683c" />
      ) : (
        <>
          <View style={s.card}>
            <Text style={s.heading}>Loyalty balance: {loyalty?.balance ?? 0} points</Text>
            {loyalty?.transactions.map((t) => (
              <Text key={t.id} style={s.meta}>
                {t.points > 0 ? `+${t.points}` : t.points} pts · {t.reason}
              </Text>
            ))}
          </View>

          <View style={s.card}>
            <Text style={s.heading}>Notifications</Text>
            {notifications.length === 0 ? (
              <Text style={s.meta}>No notifications yet.</Text>
            ) : (
              notifications.map((n) => (
                <View key={n.id} style={s.item}>
                  <Text style={s.itemTitle}>{n.title}</Text>
                  <Text style={s.meta}>{n.body}</Text>
                </View>
              ))
            )}
          </View>

          <View style={s.card}>
            <Text style={s.heading}>Support</Text>
            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder="Subject"
              style={s.input}
            />
            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder="Describe your question"
              multiline
              style={s.input}
            />
            <Pressable style={s.button} onPress={() => void submitTicket()}>
              <Text style={s.buttonText}>Submit ticket</Text>
            </Pressable>
            {tickets.map((t) => (
              <View key={t.id} style={s.item}>
                <Text style={s.itemTitle}>
                  {t.subject} · {t.status}
                </Text>
                <Text style={s.meta}>{t.message}</Text>
                {t.staffNotes ? <Text style={s.notice}>Reply: {t.staffNotes}</Text> : null}
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f8f3' },
  content: { padding: 20, gap: 14 },
  title: { fontSize: 24, fontWeight: '800', color: '#15271d' },
  heading: { fontSize: 17, fontWeight: '700', color: '#15271d', marginBottom: 4 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, gap: 8 },
  item: { borderTopWidth: 1, borderTopColor: '#eee', paddingTop: 8, marginTop: 4 },
  itemTitle: { fontWeight: '700', color: '#15271d' },
  meta: { color: '#68766d', fontSize: 14 },
  error: { color: '#9c261c', fontWeight: '600' },
  notice: { color: '#18683c', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#d7ded7',
    borderRadius: 8,
    padding: 10,
    backgroundColor: '#fff',
  },
  button: { backgroundColor: '#18683c', borderRadius: 8, padding: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700' },
});
