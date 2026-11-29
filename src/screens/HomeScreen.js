import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ChatList from '../components/ChatList';
import ScreenHeader from '../components/ScreenHeader';
import { fetchConversations } from '../api/people';
import { getMutedConversationIds, getNotificationsEnabled } from '../api/preferences';
import { showMessageNotification } from '../api/notifications';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../theme';

const palette = ['#9B8AFB', '#53B89A', '#EA8297', '#5D9DE8', '#F19A70'];

function shortTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function HomeScreen({ navigation }) {
  const { colors } = useAppTheme();
  const { token, user, socket } = useAuth();
  const [query, setQuery] = useState('');
  const [conversations, setConversations] = useState([]);
  const [mutedIds, setMutedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const conversationsRef = useRef([]);
  const mutedRef = useRef(new Set());

  useEffect(() => { conversationsRef.current = conversations; }, [conversations]);
  useEffect(() => { mutedRef.current = new Set(mutedIds); }, [mutedIds]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    Promise.all([fetchConversations(token), getMutedConversationIds(user?.id)]).then(([items, muted]) => {
      if (active) { setConversations(items); setMutedIds(muted); setLoadError(''); }
    }).catch((error) => {
      if (active) setLoadError(error.response?.data?.error || 'Could not load conversations.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, user?.id]));

  useEffect(() => {
    if (!socket) return undefined;
    const onNewMessage = (message) => {
      setConversations((current) => current.map((conversation) => conversation.id === message.conversationId
        ? { ...conversation, updatedAt: message.createdAt, lastMessage: { text: message.text, media: message.media, senderId: message.senderId, createdAt: message.createdAt }, unreadCount: message.senderId === user?.id ? conversation.unreadCount : (conversation.unreadCount || 0) + 1 }
        : conversation).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)));
      if (message.senderId === user?.id || mutedRef.current.has(message.conversationId)) return;
      const rootState = navigation.getParent()?.getState();
      const activeRoute = rootState?.routes?.[rootState.index];
      if (activeRoute?.name === 'IndividualChat' && activeRoute.params?.chatId === message.conversationId) return;
      const conversation = conversationsRef.current.find((item) => item.id === message.conversationId);
      const peer = conversation?.participants?.find((person) => person.id !== user?.id);
      const title = conversation?.type === 'group' ? conversation.title : peer?.name || 'New message';
      const body = message.text || (message.media?.kind === 'image' ? '🖼️ Photo' : message.media?.filename ? `📎 ${message.media.filename}` : 'Sent an attachment');
      getNotificationsEnabled(user?.id).then((enabled) => {
        if (enabled) showMessageNotification({ messageId: message.id, conversationId: message.conversationId, title, body, isGroup: conversation?.type === 'group', userId: peer?.id, avatarUrl: peer?.avatarUrl }).catch(() => {});
      }).catch(() => {});
    };
    const onUnread = ({ conversationId, unreadCount }) => setConversations((current) => current.map((conversation) => conversation.id === conversationId ? { ...conversation, unreadCount } : conversation));
    const onCreated = (conversation) => setConversations((current) => current.some((item) => item.id === conversation.id) ? current : [conversation, ...current]);
    const onGroupUpdated = (group) => setConversations((current) => current.map((item) => item.id === group.id ? { ...item, title: group.title, participants: group.participants } : item));
    const onRemoved = ({ conversationId }) => setConversations((current) => current.filter((item) => item.id !== conversationId));
    socket.on('message:new', onNewMessage); socket.on('conversation:unread', onUnread);
    socket.on('conversation:created', onCreated); socket.on('group:updated', onGroupUpdated); socket.on('group:removed', onRemoved);
    return () => { socket.off('message:new', onNewMessage); socket.off('conversation:unread', onUnread); socket.off('conversation:created', onCreated); socket.off('group:updated', onGroupUpdated); socket.off('group:removed', onRemoved); };
  }, [socket, user?.id]);

  const chats = useMemo(() => conversations.map((conversation, index) => {
    const otherUsers = conversation.participants.filter((person) => person.id !== user?.id);
    const name = conversation.type === 'group'
      ? conversation.title || 'Group chat'
      : otherUsers[0]?.name || 'ConnectX user';
    const lastMessage = conversation.lastMessage;
    const senderPrefix = lastMessage?.senderId === user?.id ? 'You: ' : '';
    const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
    return {
      id: conversation.id,
      name,
      userId: otherUsers[0]?.id,
      avatarUrl: otherUsers[0]?.avatarUrl || '',
      initials,
      uri: conversation.type === 'private' ? otherUsers[0]?.avatarUrl : '',
      color: palette[index % palette.length],
      message: lastMessage ? `${senderPrefix}${lastMessage.text || (lastMessage.media?.kind === 'image' ? '🖼️ Image' : lastMessage.media?.filename ? `📎 ${lastMessage.media.filename}` : '')}` : 'Start a conversation',
      time: shortTime(lastMessage?.createdAt || conversation.updatedAt),
      unread: conversation.unreadCount || 0,
      muted: mutedIds.includes(conversation.id),
      group: conversation.type === 'group',
    };
  }), [conversations, mutedIds, user?.id]);

  const filteredChats = useMemo(() => chats.filter((chat) => `${chat.name} ${chat.message}`.toLowerCase().includes(query.toLowerCase())), [chats, query]);
  const openChat = (chat) => navigation.navigate('IndividualChat', {
    chatId: chat.id, name: chat.name, isGroup: chat.group,
    userId: chat.group ? undefined : chat.userId,
    avatarUrl: chat.group ? '' : chat.avatarUrl,
    initials: chat.initials,
    lastSeenAt: chat.group ? null : conversations.find((item) => item.id === chat.id)?.participants.find((person) => person.id === chat.userId)?.lastSeenAt,
  });

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.headerWrap}>
        <ScreenHeader
          title="Chats"
          subtitle="Your campus conversations"
          action={<Pressable onPress={() => navigation.navigate('Contacts')} style={[styles.addButton, { backgroundColor: colors.primarySoft }]}><Text style={{ color: colors.primary, fontSize: 24, lineHeight: 27 }}>＋</Text></Pressable>}
        />
        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ color: colors.muted, fontSize: 17, marginRight: 9 }}>⌕</Text>
          <TextInput value={query} onChangeText={setQuery} placeholder="Search chats" placeholderTextColor={colors.muted} style={[styles.searchInput, { color: colors.text }]} returnKeyType="search" />
        </View>
        <Text style={[styles.sectionTitle, { color: colors.muted }]}>RECENT</Text>
      </View>
      {loading && chats.length === 0 ? <View style={styles.messageState}><ActivityIndicator color={colors.primary} /></View> : null}
      {!loading && loadError ? <Pressable onPress={() => navigation.navigate('Contacts')} style={styles.messageState}><Text style={{ color: colors.muted, textAlign: 'center' }}>{loadError}{'\n'}Tap + to start a chat.</Text></Pressable> : null}
      {!loading && !loadError && filteredChats.length === 0 ? <View style={styles.messageState}><Text style={{ color: colors.muted }}>{query ? 'No matching chats.' : 'Your conversations will appear here.'}</Text></View> : null}
      <ChatList data={filteredChats} onChatPress={openChat} contentContainerStyle={styles.list} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, headerWrap: { paddingHorizontal: 20, paddingTop: 9 },
  addButton: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  search: { height: 48, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  searchInput: { flex: 1, height: '100%', fontSize: 14 }, sectionTitle: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 22, marginBottom: 5 },
  list: { paddingBottom: 16 }, messageState: { padding: 24, alignItems: 'center', justifyContent: 'center' },
});
