import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../components/Avatar';
import ScreenHeader from '../components/ScreenHeader';
import { blockUser, searchUsers, startPrivateConversation } from '../api/people';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../theme';

const avatarColors = ['#9B8AFB', '#53B89A', '#EA8297', '#5D9DE8', '#F19A70'];

export default function ContactsScreen({ navigation }) {
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [openingId, setOpeningId] = useState(null);
  const [error, setError] = useState('');
  const searchSequence = useRef(0);

  useEffect(() => {
    const term = query.trim();
    const sequence = ++searchSequence.current;
    if (term.length < 2) {
      setResults([]); setLoading(false); setError('');
      return undefined;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      searchUsers(token, term).then((users) => {
        if (sequence === searchSequence.current) { setResults(users); setError(''); }
      }).catch((requestError) => {
        if (sequence === searchSequence.current) setError(requestError.response?.data?.error || 'Could not search users. Check your connection and try again.');
      }).finally(() => {
        if (sequence === searchSequence.current) setLoading(false);
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [query, token]);

  const openChat = async (person) => {
    if (openingId) return;
    setOpeningId(person.id);
    try {
      const conversation = await startPrivateConversation(token, person.id);
      navigation.navigate('IndividualChat', { chatId: conversation.id, name: person.name, userId: person.id, avatarUrl: person.avatarUrl, lastSeenAt: person.lastSeenAt });
    } catch (requestError) {
      Alert.alert('Could not start chat', requestError.response?.data?.error || 'Please try again.');
    } finally { setOpeningId(null); }
  };

  const confirmBlock = (person) => Alert.alert('Block user?', `This stops new private chats between you and ${person.name}. Existing history stays available.`, [
    { text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: async () => {
      try { await blockUser(token, person.id); setResults((current) => current.filter((item) => item.id !== person.id)); }
      catch (requestError) { Alert.alert('Could not block user', requestError.response?.data?.error || 'Please try again.'); }
    } },
  ]);

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <ScreenHeader title="Contacts" subtitle="Find your people" />
        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ color: colors.muted, fontSize: 17, marginRight: 9 }}>⌕</Text>
          <TextInput value={query} onChangeText={setQuery} placeholder="Search by username or email" placeholderTextColor={colors.muted} style={[styles.searchInput, { color: colors.text }]} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
        </View>
        <Text style={[styles.section, { color: colors.muted }]}>{query.trim().length < 2 ? 'SEARCH CONNECTX USERS' : `${results.length} USERS FOUND`}</Text>
      </View>
      {loading ? <ActivityIndicator style={styles.state} color={colors.primary} /> : null}
      {!loading && error ? <Text style={[styles.stateText, { color: colors.muted }]}>{error}</Text> : null}
      {!loading && !error && query.trim().length >= 2 && results.length === 0 ? <Text style={[styles.stateText, { color: colors.muted }]}>No users found. Check the spelling and try again.</Text> : null}
      {query.trim().length < 2 ? <Text style={[styles.stateText, { color: colors.muted }]}>Search for at least 2 characters to find ConnectX users.</Text> : null}
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {results.map((person, index) => {
          const initials = (person.name || person.email).split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
          return (
            <View key={person.id} style={[styles.row, { backgroundColor: colors.surface }]}>
              <Pressable onPress={() => openChat(person)} disabled={Boolean(openingId)} style={styles.openPerson}>
                <Avatar initials={initials} uri={person.avatarUrl} color={avatarColors[index % avatarColors.length]} size={50} />
                <View style={[styles.rowCopy, { borderBottomColor: colors.border }]}>
                  <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>{person.name}</Text>
                  <Text numberOfLines={1} style={[styles.subtitle, { color: colors.muted }]}>{person.email}</Text>
                </View>
                {openingId === person.id ? <ActivityIndicator color={colors.primary} /> : <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Message</Text>}
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Block ${person.name}`} onPress={() => confirmBlock(person)} style={styles.blockButton}><Text style={{ color: colors.muted, fontSize: 11 }}>Block</Text></Pressable>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, content: { paddingHorizontal: 20, paddingTop: 9 },
  search: { height: 47, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  searchInput: { flex: 1, height: '100%', fontSize: 14 }, section: { fontSize: 10, letterSpacing: 0.9, fontWeight: '800', marginTop: 22, marginBottom: 7 },
  state: { marginTop: 24 }, stateText: { textAlign: 'center', paddingHorizontal: 28, paddingVertical: 22, fontSize: 13 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }, openPerson: { flex: 1, minHeight: 72, flexDirection: 'row', alignItems: 'center' }, blockButton: { padding: 9 },
  rowCopy: { flex: 1, minHeight: 72, justifyContent: 'center', marginLeft: 13, marginRight: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 14, fontWeight: '700' }, subtitle: { fontSize: 12, marginTop: 4 },
});
