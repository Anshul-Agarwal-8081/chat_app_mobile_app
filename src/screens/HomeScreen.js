import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ChatList from '../components/ChatList';
import ScreenHeader from '../components/ScreenHeader';
import { chats } from '../data/mockData';
import { useAppTheme } from '../theme';

export default function HomeScreen({ navigation }) {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState('');
  const filteredChats = useMemo(() => chats.filter((chat) => `${chat.name} ${chat.message}`.toLowerCase().includes(query.toLowerCase())), [query]);
  const openChat = (chat) => navigation.navigate('IndividualChat', { chatId: chat.id, name: chat.name });

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.headerWrap}>
        <ScreenHeader
          title="Chats"
          subtitle="Your campus conversations"
          action={<Pressable onPress={() => Alert.alert('New chat', 'Choose someone from Contacts to start a conversation.')} style={[styles.addButton, { backgroundColor: colors.primarySoft }]}><Text style={{ color: colors.primary, fontSize: 24, lineHeight: 27 }}>＋</Text></Pressable>}
        />
        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ color: colors.muted, fontSize: 17, marginRight: 9 }}>⌕</Text>
          <TextInput value={query} onChangeText={setQuery} placeholder="Search chats" placeholderTextColor={colors.muted} style={[styles.searchInput, { color: colors.text }]} returnKeyType="search" />
        </View>
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>RECENT</Text>
      </View>
      <ChatList data={filteredChats} onChatPress={openChat} contentContainerStyle={styles.list} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, headerWrap: { paddingHorizontal: 20, paddingTop: 9 },
  addButton: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  search: { height: 48, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  searchInput: { flex: 1, height: '100%', fontSize: 14 }, sectionTitle: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 22, marginBottom: 5 },
  list: { paddingBottom: 16 },
});
