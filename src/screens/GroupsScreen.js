import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ChatList from '../components/ChatList';
import ScreenHeader from '../components/ScreenHeader';
import { fetchConversations } from '../api/people';
import { getMutedConversationIds } from '../api/preferences';
import { authErrorMessage } from '../api/errorMessage';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../theme';

const palette = ['#9B8AFB', '#53B89A', '#EA8297', '#5D9DE8', '#F19A70'];
const shortTime = (value) => value ? new Date(value).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';

export default function GroupsScreen({ navigation }) {
  const { colors } = useAppTheme();
  const { token, user, socket } = useAuth();
  const [groups, setGroups] = useState([]);
  const [mutedIds, setMutedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const [items, muted] = await Promise.all([fetchConversations(token), getMutedConversationIds(user?.id)]);
      setGroups(items.filter((conversation) => conversation.type === 'group')); setMutedIds(muted); setError('');
    }
    catch (requestError) { setError(authErrorMessage(requestError)); }
    finally { setLoading(false); }
  }, [token, user?.id]);

  useFocusEffect(useCallback(() => { loadGroups(); }, [loadGroups]));

  useEffect(() => {
    if (!socket) return undefined;
    const onCreated = (group) => setGroups((current) => current.some((item) => item.id === group.id) ? current : [group, ...current]);
    const onUpdated = (group) => setGroups((current) => current.map((item) => item.id === group.id ? { ...item, ...group } : item));
    const onRemoved = ({ conversationId }) => setGroups((current) => current.filter((group) => group.id !== conversationId));
    const onNewMessage = (message) => setGroups((current) => current.map((group) => group.id === message.conversationId
      ? { ...group, updatedAt: message.createdAt, lastMessage: { text: message.text, media: message.media, senderId: message.senderId, createdAt: message.createdAt }, unreadCount: message.senderId === user?.id ? group.unreadCount : (group.unreadCount || 0) + 1 }
      : group).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)));
    const onUnread = ({ conversationId, unreadCount }) => setGroups((current) => current.map((group) => group.id === conversationId ? { ...group, unreadCount } : group));
    socket.on('conversation:created', onCreated); socket.on('group:updated', onUpdated); socket.on('group:removed', onRemoved);
    socket.on('message:new', onNewMessage); socket.on('conversation:unread', onUnread);
    return () => { socket.off('conversation:created', onCreated); socket.off('group:updated', onUpdated); socket.off('group:removed', onRemoved); socket.off('message:new', onNewMessage); socket.off('conversation:unread', onUnread); };
  }, [socket, user?.id]);

  const data = groups.map((group, index) => ({
    id: group.id, name: group.title || 'Group chat', initials: (group.title || 'Group').split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase(),
    color: palette[index % palette.length], message: group.lastMessage?.text || (group.lastMessage?.media?.kind === 'image' ? '🖼️ Image' : group.lastMessage?.media?.filename ? `📎 ${group.lastMessage.media.filename}` : 'Start a conversation'),
    time: shortTime(group.lastMessage?.createdAt || group.updatedAt), unread: group.unreadCount || 0, muted: mutedIds.includes(group.id), isGroup: true,
  }));

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.heading}><ScreenHeader title="Groups" subtitle="Classes, clubs, and your crew" action={<Pressable accessibilityRole="button" accessibilityLabel="Create group" onPress={() => navigation.navigate('CreateGroup')} style={[styles.add, { backgroundColor: colors.primarySoft }]}><Text style={{ color: colors.primary, fontSize: 24 }}>＋</Text></Pressable>} /></View>
      {loading && !groups.length ? <ActivityIndicator style={styles.state} color={colors.primary} /> : null}
      {error ? <Pressable onPress={loadGroups} style={styles.state}><Text style={[styles.stateText, { color: colors.muted }]}>{error}{'\n'}Tap to retry.</Text></Pressable> : null}
      {!loading && !error && !groups.length ? <View style={styles.empty}><Text style={[styles.emptyTitle, { color: colors.text }]}>Your groups start here</Text><Text style={[styles.stateText, { color: colors.muted }]}>Bring classmates and friends into one conversation.</Text><Pressable onPress={() => navigation.navigate('CreateGroup')} style={[styles.create, { backgroundColor: colors.primary }]}><Text style={styles.createText}>Create a group</Text></Pressable></View> : null}
      <ChatList data={data} onChatPress={(group) => navigation.navigate('IndividualChat', { chatId: group.id, name: group.name, isGroup: true })} contentContainerStyle={styles.list} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ safe: { flex: 1 }, heading: { paddingHorizontal: 20, paddingTop: 9 }, add: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  list: { paddingBottom: 18 }, state: { padding: 24, alignItems: 'center' }, stateText: { textAlign: 'center', fontSize: 13, lineHeight: 19 }, empty: { alignItems: 'center', padding: 28, gap: 10 }, emptyTitle: { fontSize: 18, fontWeight: '800' }, create: { paddingVertical: 11, paddingHorizontal: 18, borderRadius: 13, marginTop: 5 }, createText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
