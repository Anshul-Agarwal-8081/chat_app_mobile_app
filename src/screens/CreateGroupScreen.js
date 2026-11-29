import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../components/Avatar';
import ActionButton from '../components/ActionButton';
import { addGroupMember, createGroup, searchUsers } from '../api/people';
import { authErrorMessage } from '../api/errorMessage';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../theme';

export default function CreateGroupScreen({ navigation, route }) {
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const conversationId = route.params?.conversationId;
  const isAdding = Boolean(conversationId);
  const [title, setTitle] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (query.trim().length < 2) { setResults([]); setLoading(false); return undefined; }
    const timer = setTimeout(() => {
      setLoading(true);
      searchUsers(token, query.trim()).then((users) => { if (active) { setResults(users); setError(''); } })
        .catch((requestError) => { if (active) setError(authErrorMessage(requestError)); })
        .finally(() => { if (active) setLoading(false); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [query, token]);

  const toggle = (person) => setSelected((current) => current.some((item) => item.id === person.id)
    ? current.filter((item) => item.id !== person.id) : [...current, person]);

  const submit = async () => {
    if (!selected.length || (!isAdding && !title.trim()) || saving) return;
    setSaving(true); setError('');
    try {
      if (isAdding) {
        for (const person of selected) await addGroupMember(token, conversationId, person.id);
        navigation.goBack();
      } else {
        const group = await createGroup(token, title.trim(), selected.map((person) => person.id));
        navigation.replace('IndividualChat', { chatId: group.id, name: group.title, isGroup: true });
      }
    } catch (requestError) { setError(authErrorMessage(requestError)); }
    finally { setSaving(false); }
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {!isAdding ? <>
          <Text style={[styles.label, { color: colors.muted }]}>GROUP NAME</Text>
          <TextInput value={title} onChangeText={setTitle} placeholder="e.g. Biology study group" placeholderTextColor={colors.muted} maxLength={100} style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]} />
        </> : null}
        <Text style={[styles.label, { color: colors.muted }]}>ADD MEMBERS</Text>
        <TextInput value={query} onChangeText={setQuery} placeholder="Search by name or email" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]} />
        {selected.length ? <View style={styles.selected}>{selected.map((person) => <Pressable key={person.id} onPress={() => toggle(person)} style={[styles.chip, { backgroundColor: colors.primarySoft }]}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>{person.name} ×</Text></Pressable>)}</View> : null}
        {loading ? <ActivityIndicator style={styles.state} color={colors.primary} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!loading && query.trim().length >= 2 && results.length === 0 ? <Text style={[styles.empty, { color: colors.muted }]}>No users found.</Text> : null}
        {results.map((person) => {
          const isSelected = selected.some((item) => item.id === person.id);
          const initials = person.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
          return <Pressable key={person.id} onPress={() => toggle(person)} style={[styles.person, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Avatar initials={initials} uri={person.avatarUrl} size={42} />
            <View style={styles.personCopy}><Text style={[styles.personName, { color: colors.text }]}>{person.name}</Text><Text style={[styles.email, { color: colors.muted }]}>{person.email}</Text></View>
            <Text style={{ color: colors.primary, fontWeight: '800' }}>{isSelected ? '✓' : '＋'}</Text>
          </Pressable>;
        })}
        {!query.trim() ? <Text style={[styles.empty, { color: colors.muted }]}>Search for people to add.</Text> : null}
        <ActionButton label={saving ? 'Saving…' : isAdding ? `Add ${selected.length || ''} member${selected.length === 1 ? '' : 's'}` : 'Create group'} onPress={submit} disabled={saving || selected.length === 0 || (!isAdding && !title.trim())} style={styles.submit} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, content: { padding: 20, paddingBottom: 30 }, label: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginBottom: 8, marginTop: 8 },
  input: { height: 48, borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, fontSize: 14, marginBottom: 14 }, selected: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 10 }, chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 15 },
  person: { minHeight: 62, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 11 }, personCopy: { flex: 1 }, personName: { fontSize: 13, fontWeight: '700' }, email: { fontSize: 11, marginTop: 3 }, state: { margin: 18 }, empty: { padding: 16, textAlign: 'center', fontSize: 13 }, error: { color: '#B42335', paddingVertical: 8 }, submit: { marginTop: 12 },
});
