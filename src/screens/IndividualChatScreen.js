import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../components/Avatar';
import { deleteMessage as deleteMessageRequest, fetchMessages, sendMessage as sendMessageRequest } from '../api/messages';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../theme';

function formatMessageTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function initialsFor(name) {
  return (name || 'ConnectX User').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

export default function IndividualChatScreen({ route }) {
  const { colors } = useAppTheme();
  const { token, user } = useAuth();
  const conversationId = route.params?.chatId;
  const displayName = route.params?.name || 'Chat';
  const avatarUrl = route.params?.avatarUrl || '';
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const scrollRef = useRef(null);

  const loadMessages = useCallback(async () => {
    if (!conversationId || !token) {
      setLoadError('This conversation could not be opened. Return to Chats and try again.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const page = await fetchMessages(token, conversationId);
      setMessages(page.messages);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
    } catch (error) {
      setLoadError(error.response?.data?.error || 'Could not load messages. Check your connection and try again.');
    } finally { setLoading(false); }
  }, [conversationId, token]);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  const loadEarlier = async () => {
    if (!nextCursor || loadingEarlier) return;
    setLoadingEarlier(true);
    setActionError('');
    try {
      const page = await fetchMessages(token, conversationId, { cursor: nextCursor });
      setMessages((current) => [...page.messages, ...current]);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch (error) {
      setActionError(error.response?.data?.error || 'Could not load earlier messages.');
    } finally { setLoadingEarlier(false); }
  };

  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || sending || !conversationId) return;
    setSending(true);
    setActionError('');
    try {
      const message = await sendMessageRequest(token, conversationId, text);
      setMessages((current) => [...current, message]);
      setDraft('');
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    } catch (error) {
      setActionError(error.response?.data?.error || 'Message could not be sent. Please try again.');
    } finally { setSending(false); }
  };

  const confirmDelete = (message) => {
    Alert.alert('Delete message?', 'This message will be removed from the conversation.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        setActionError('');
        try {
          await deleteMessageRequest(token, conversationId, message.id);
          setMessages((current) => current.filter((item) => item.id !== message.id));
        } catch (error) {
          setActionError(error.response?.data?.error || 'Message could not be deleted.');
        }
      } },
    ]);
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={86}>
        <View style={[styles.conversationHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <Avatar initials={initialsFor(displayName)} uri={avatarUrl} color="#537FE8" size={39} />
          <View style={styles.person}>
            <Text style={[styles.personName, { color: colors.text }]}>{displayName}</Text>
            <Text style={[styles.personStatus, { color: colors.muted }]}>ConnectX chat</Text>
          </View>
          <Pressable onPress={() => Alert.alert('Chat options', 'More chat options will be available later.')} style={styles.callButton}><Text style={{ color: colors.primary, fontSize: 20 }}>⋯</Text></Pressable>
        </View>

        {loadError ? (
          <View style={styles.state}>
            <Text style={[styles.stateText, { color: colors.muted }]}>{loadError}</Text>
            <Pressable onPress={loadMessages} style={[styles.retry, { backgroundColor: colors.primary }]}><Text style={styles.retryText}>Try again</Text></Pressable>
          </View>
        ) : loading ? (
          <View style={styles.state}><ActivityIndicator color={colors.primary} /><Text style={[styles.stateText, { color: colors.muted }]}>Loading messages…</Text></View>
        ) : (
          <ScrollView ref={scrollRef} contentContainerStyle={styles.messages} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {hasMore ? <Pressable disabled={loadingEarlier} onPress={loadEarlier} style={styles.earlier}>
              {loadingEarlier ? <ActivityIndicator color={colors.primary} /> : <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Load earlier messages</Text>}
            </Pressable> : null}
            {messages.length === 0 ? <Text style={[styles.empty, { color: colors.muted }]}>No messages yet. Say hello!</Text> : null}
            {messages.map((message) => {
              const mine = message.senderId === user?.id;
              return (
                <View key={message.id} style={[styles.messageRow, mine && styles.myMessageRow]}>
                  <Pressable onLongPress={() => { if (mine) confirmDelete(message); }} delayLongPress={450}
                    style={[styles.bubble, { backgroundColor: mine ? colors.primary : colors.surface, borderColor: colors.border }, mine && styles.myBubble]}>
                    <Text style={[styles.messageText, { color: mine ? '#FFFFFF' : colors.text }]}>{message.text}</Text>
                    <Text style={[styles.messageTime, { color: mine ? 'rgba(255,255,255,0.75)' : colors.muted }]}>{formatMessageTime(message.createdAt)}{mine ? '  ✓' : ''}</Text>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
        )}

        {actionError ? <Text accessibilityRole="alert" style={styles.actionError}>{actionError}</Text> : null}
        <View style={[styles.composer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <Pressable onPress={() => Alert.alert('Attachments', 'Image and document sharing will be added later.')} style={[styles.attach, { backgroundColor: colors.input }]}><Text style={{ color: colors.muted, fontSize: 21 }}>＋</Text></Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message..."
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, backgroundColor: colors.input }]}
            onSubmitEditing={sendMessage}
            returnKeyType="send"
            editable={!loading && !loadError && !sending}
            maxLength={5000}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!draft.trim() || sending || Boolean(loadError)} onPress={sendMessage} style={[styles.send, { backgroundColor: colors.primary, opacity: !draft.trim() || sending || loadError ? 0.55 : 1 }]}>
            {sending ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.sendText}>➤</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, flex: { flex: 1 },
  conversationHeader: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 17, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  person: { flex: 1 }, personName: { fontSize: 14, fontWeight: '700' }, personStatus: { fontSize: 11, marginTop: 3 },
  callButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  messages: { paddingHorizontal: 17, paddingTop: 19, paddingBottom: 22, gap: 12, flexGrow: 1 },
  earlier: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, minHeight: 34, justifyContent: 'center' },
  empty: { textAlign: 'center', marginTop: 24, fontSize: 13 },
  messageRow: { alignItems: 'flex-start' }, myMessageRow: { alignItems: 'flex-end' },
  bubble: { maxWidth: '83%', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 7, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: 5 },
  myBubble: { borderTopLeftRadius: 18, borderTopRightRadius: 5 },
  messageText: { fontSize: 14, lineHeight: 20 }, messageTime: { fontSize: 10, alignSelf: 'flex-end', marginTop: 5 },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }, stateText: { fontSize: 13, textAlign: 'center' },
  retry: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 }, retryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  actionError: { color: '#B42335', textAlign: 'center', paddingHorizontal: 16, paddingVertical: 7, fontSize: 12 },
  composer: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderTopWidth: StyleSheet.hairlineWidth },
  attach: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, height: 43, borderRadius: 15, paddingHorizontal: 14, fontSize: 14 },
  send: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, sendText: { color: '#FFFFFF', fontSize: 18, marginLeft: 2 },
});
