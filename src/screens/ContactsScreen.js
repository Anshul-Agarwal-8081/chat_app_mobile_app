import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../components/Avatar';
import ScreenHeader from '../components/ScreenHeader';
import { contacts } from '../data/mockData';
import { useAppTheme } from '../theme';

export default function ContactsScreen({ navigation }) {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState('');
  const visibleContacts = useMemo(() => contacts.filter((contact) => contact.name.toLowerCase().includes(query.toLowerCase())), [query]);
  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <ScreenHeader title="Contacts" subtitle="Find your people" action={<Pressable onPress={() => Alert.alert('Invite friends', 'Contact invites will be available in a later milestone.')} style={[styles.invite, { backgroundColor: colors.primarySoft }]}><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Invite</Text></Pressable>} />
        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={{ color: colors.muted, fontSize: 17, marginRight: 9 }}>⌕</Text><TextInput value={query} onChangeText={setQuery} placeholder="Search contacts" placeholderTextColor={colors.muted} style={[styles.searchInput, { color: colors.text }]} /></View>
        <Text style={[styles.section, { color: colors.muted }]}>{visibleContacts.length} CONNECTX FRIENDS</Text>
      </View>
      <ScrollView showsVerticalScrollIndicator={false}>
        {visibleContacts.map((contact) => (
          <Pressable key={contact.id} onPress={() => navigation.navigate('IndividualChat', { chatId: contact.id, name: contact.name })} style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.input : colors.surface }]}>
            <Avatar initials={contact.initials} color={contact.color} size={50} />
            <View style={[styles.rowCopy, { borderBottomColor: colors.border }]}>
              <Text style={[styles.name, { color: colors.text }]}>{contact.name}</Text>
              <Text style={[styles.subtitle, { color: colors.muted }]}>{contact.subtitle}</Text>
            </View>
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Message</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, content: { paddingHorizontal: 20, paddingTop: 9 },
  invite: { height: 35, borderRadius: 12, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
  search: { height: 47, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  searchInput: { flex: 1, height: '100%', fontSize: 14 }, section: { fontSize: 10, letterSpacing: 0.9, fontWeight: '800', marginTop: 22, marginBottom: 7 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 }, rowCopy: { flex: 1, minHeight: 72, justifyContent: 'center', marginLeft: 13, marginRight: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  name: { fontSize: 14, fontWeight: '700' }, subtitle: { fontSize: 12, marginTop: 4 },
});
