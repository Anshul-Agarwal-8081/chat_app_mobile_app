import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import Avatar from '../components/Avatar';
import MessageBubble from '../components/MessageBubble';
import { deleteMessage as deleteMessageRequest, fetchMessages, markConversationRead, sendMessage as sendMessageRequest, uploadChatMedia } from '../api/messages';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../theme';
import { setActiveConversation } from '../api/notifications';

function formatMessageTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
function initialsFor(name) { return (name || 'ConnectX User').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(); }
function mergeMessages(current, incoming) {
  const byId = new Map(current.map((message) => [message.id, message]));
  byId.set(incoming.id, { ...byId.get(incoming.id), ...incoming });
  return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

const documentMimeTypes = [
  'application/pdf', 'text/plain', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];
const imageMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const mimeFromName = (name = '') => ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf', txt: 'text/plain', doc: 'application/msword', docx: documentMimeTypes[3], xls: 'application/vnd.ms-excel', xlsx: documentMimeTypes[5], ppt: 'application/vnd.ms-powerpoint', pptx: documentMimeTypes[7] }[name.split('.').pop()?.toLowerCase()]);
const maxMediaBytes = 10 * 1024 * 1024;

export default function IndividualChatScreen({ route, navigation }) {
  const { colors } = useAppTheme();
  const { token, user, socket } = useAuth();
  const conversationId = route.params?.chatId;
  const displayName = route.params?.name || 'Chat';
  const avatarUrl = route.params?.avatarUrl || '';
  const peerId = route.params?.userId;
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [sending, setSending] = useState(false);
  const [failedSend, setFailedSend] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerLastSeen, setPeerLastSeen] = useState(route.params?.lastSeenAt || null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const scrollRef = useRef(null);
  const messagesRef = useRef([]);
  const pendingIdRef = useRef(null);
  const retryMediaRef = useRef(null);
  const readIdsRef = useRef(new Set());
  const typingTimerRef = useRef(null);

  useEffect(() => {
    setActiveConversation(conversationId);
    return () => setActiveConversation(null);
  }, [conversationId]);

  const updateMessages = useCallback((updater) => {
    const next = typeof updater === 'function' ? updater(messagesRef.current) : updater;
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const markRead = useCallback((items) => {
    if (!socket?.connected || !conversationId || !user?.id) return;
    const unread = items.filter((item) => item.senderId !== user.id && !readIdsRef.current.has(item.id));
    if (!unread.length) return;
    unread.forEach((item) => readIdsRef.current.add(item.id));
    socket.emit('message:delivered', { conversationId, messageId: unread[0].id });
    socket.emit('messages:read', { conversationId, messageIds: unread.map((item) => item.id) });
  }, [socket, conversationId, user?.id]);

  const loadMessages = useCallback(async () => {
    if (!conversationId || !token) { setLoadError('This conversation could not be opened. Return to Chats and try again.'); setLoading(false); return; }
    setLoading(true); setLoadError('');
    try {
      const page = await fetchMessages(token, conversationId);
      updateMessages(page.messages);
      setNextCursor(page.nextCursor); setHasMore(page.hasMore);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
      if (socket?.connected) socket.emit('conversation:read', { conversationId });
      else await markConversationRead(token, conversationId).catch(() => {});
      markRead(page.messages);
    } catch (error) { setLoadError(error.response?.data?.error || 'Could not load messages. Check your connection and try again.'); }
    finally { setLoading(false); }
  }, [conversationId, token, socket, updateMessages, markRead]);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  useEffect(() => {
    if (!socket || !conversationId) return undefined;
    const onConnect = () => socket.emit('conversation:join', { conversationId }, (result) => {
      if (result?.ok) {
        setPeerOnline(Boolean(peerId && result.onlineUserIds?.includes(peerId)));
        fetchMessages(token, conversationId).then((page) => {
          updateMessages((current) => page.messages.reduce(mergeMessages, current));
          setNextCursor(page.nextCursor); setHasMore(page.hasMore);
          socket.emit('conversation:read', { conversationId });
          markRead(page.messages);
        }).catch(() => {});
      }
    });
    const onNewMessage = (message) => {
      if (message.conversationId !== conversationId) return;
      updateMessages((current) => mergeMessages(current, message));
      if (message.senderId !== user?.id) {
        socket.emit('message:delivered', { conversationId, messageId: message.id });
        socket.emit('messages:read', { conversationId, messageIds: [message.id] });
        readIdsRef.current.add(message.id);
      } else if (pendingIdRef.current?.id === message.clientMessageId) pendingIdRef.current = null;
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    };
    const onStatus = (status) => {
      if (status.conversationId === conversationId) updateMessages((current) => current.map((item) => item.id === status.messageId ? { ...item, deliveredTo: status.deliveredTo, readBy: status.readBy } : item));
    };
    const onDeleted = (event) => { if (event.conversationId === conversationId) updateMessages((current) => current.filter((item) => item.id !== event.messageId)); };
    const onReaction = (event) => { if (event.conversationId === conversationId) updateMessages((current) => current.map((item) => item.id === event.messageId ? { ...item, reactions: event.reactions } : item)); };
    const onGroupUpdated = (group) => { if (group.id === conversationId) navigation.setParams({ name: group.title }); };
    const onGroupRemoved = (event) => { if (event.conversationId === conversationId) navigation.goBack(); };
    const onPresence = (presence) => { if (presence.conversationId === conversationId && presence.userId === peerId) { setPeerOnline(presence.online); if (presence.lastSeenAt) setPeerLastSeen(presence.lastSeenAt); } };
    const onTyping = (event) => { if (event.conversationId === conversationId && event.userId === peerId) setPeerTyping(event.typing); };
    socket.on('connect', onConnect); socket.on('message:new', onNewMessage); socket.on('message:status', onStatus);
    socket.on('message:deleted', onDeleted); socket.on('message:reaction', onReaction);
    socket.on('group:updated', onGroupUpdated); socket.on('group:removed', onGroupRemoved);
    socket.on('presence:update', onPresence); socket.on('typing:update', onTyping);
    if (socket.connected) onConnect();
    return () => {
      clearTimeout(typingTimerRef.current);
      socket.emit('typing:stop', { conversationId });
      socket.emit('conversation:leave', { conversationId });
      socket.off('connect', onConnect); socket.off('message:new', onNewMessage); socket.off('message:status', onStatus);
      socket.off('message:deleted', onDeleted); socket.off('message:reaction', onReaction);
      socket.off('group:updated', onGroupUpdated); socket.off('group:removed', onGroupRemoved);
      socket.off('presence:update', onPresence); socket.off('typing:update', onTyping);
    };
  }, [socket, conversationId, peerId, user?.id, token, updateMessages, markRead, route.params, navigation]);

  const loadEarlier = async () => {
    if (!nextCursor || loadingEarlier) return;
    setLoadingEarlier(true); setActionError('');
    try {
      const page = await fetchMessages(token, conversationId, { cursor: nextCursor });
      updateMessages((current) => [...page.messages, ...current.filter((item) => !page.messages.some((loaded) => loaded.id === item.id))]);
      setNextCursor(page.nextCursor); setHasMore(page.hasMore); markRead(page.messages);
    } catch (error) { setActionError(error.response?.data?.error || 'Could not load earlier messages.'); }
    finally { setLoadingEarlier(false); }
  };

  const sendMessage = async (media = null) => {
    const text = draft.trim();
    const mediaToSend = media || retryMediaRef.current;
    if ((!text && !mediaToSend) || sending || !conversationId) return;
    const pending = pendingIdRef.current;
    const clientMessageId = pending?.text === text && pending?.replyToId === replyTo?.id ? pending.id : `m_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    pendingIdRef.current = { id: clientMessageId, text, replyToId: replyTo?.id };
    setSending(true); setActionError('');
    try {
      let message;
      if (socket?.connected) {
        const result = await new Promise((resolve, reject) => socket.timeout(15000).emit('message:send', { conversationId, text, clientMessageId, replyToId: replyTo?.id, media: mediaToSend }, (error, response) => error ? reject(new Error('Message server did not respond.')) : response?.ok ? resolve(response.message) : reject(new Error(response?.error || 'Message could not be sent.'))));
        message = result;
      } else message = await sendMessageRequest(token, conversationId, text, clientMessageId, replyTo?.id, mediaToSend);
      updateMessages((current) => mergeMessages(current, message));
      pendingIdRef.current = null; retryMediaRef.current = null; setDraft(''); setReplyTo(null); setFailedSend(false);
      socket?.emit('typing:stop', { conversationId });
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    } catch (error) {
      if (messagesRef.current.some((item) => item.clientMessageId === clientMessageId)) { pendingIdRef.current = null; retryMediaRef.current = null; setDraft(''); setReplyTo(null); setFailedSend(false); }
      else { retryMediaRef.current = mediaToSend; setFailedSend(true); setActionError(error.response?.data?.error || error.message || 'Message could not be sent. Please try again.'); }
    } finally { setSending(false); }
  };

  const changeDraft = (value) => {
    setDraft(value);
    setFailedSend(false);
    if (!socket?.connected || !conversationId) return;
    if (value.trim()) socket.emit('typing:start', { conversationId });
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => socket.emit('typing:stop', { conversationId }), 1200);
  };

  const confirmDelete = (message) => Alert.alert('Delete message?', 'This message will be removed from the conversation.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => {
      setActionError('');
      try { await deleteMessageRequest(token, conversationId, message.id); updateMessages((current) => current.filter((item) => item.id !== message.id)); }
      catch (error) { setActionError(error.response?.data?.error || 'Message could not be deleted.'); }
    } },
  ]);

  const reactToMessage = (message, emoji) => {
    if (!socket?.connected) { setActionError('Reactions need an active connection.'); return; }
    socket.emit('message:react', { conversationId, messageId: message.id, emoji }, (result) => {
      if (!result?.ok) setActionError(result?.error || 'Could not update reaction.');
    });
  };

  const uploadAndSend = async (asset, kind) => {
    const mimeType = asset.mimeType || mimeFromName(asset.name || asset.fileName);
    const accepted = kind === 'image' ? imageMimeTypes.has(mimeType) : documentMimeTypes.includes(mimeType);
    if (!accepted) { setActionError('Choose a supported image or document file.'); return; }
    if (asset.size > maxMediaBytes) { setActionError('Files must be 10 MB or smaller.'); return; }
    setActionError(''); setUploading(true); setUploadProgress(0);
    try {
      const media = await uploadChatMedia(token, conversationId, {
        uri: asset.uri, name: asset.name || asset.fileName || (kind === 'image' ? 'photo.jpg' : 'document'),
        mimeType, file: asset.file, size: asset.size ?? asset.fileSize,
      }, setUploadProgress);
      await sendMessage(media);
    } catch (error) {
      setActionError(error.response?.data?.error || error.message || 'The file could not be uploaded.');
    } finally { setUploading(false); setUploadProgress(0); }
  };

  const chooseImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Photo access is off', 'Allow ConnectX to access your photo library to share an image.', [
        { text: 'Cancel', style: 'cancel' }, ...(permission.canAskAgain ? [] : [{ text: 'Open settings', onPress: () => Linking.openSettings() }]),
      ]);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const mimeType = asset.mimeType || mimeFromName(asset.fileName || 'photo.jpg');
    if (!imageMimeTypes.has(mimeType)) { setActionError('Choose a JPG, PNG, WEBP, or GIF image.'); return; }
    if (asset.fileSize > maxMediaBytes) { setActionError('Files must be 10 MB or smaller.'); return; }
    setSelectedMedia({ ...asset, name: asset.fileName || 'photo.jpg', size: asset.fileSize, mimeType, kind: 'image' });
  };

  const chooseDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: documentMimeTypes, copyToCacheDirectory: true, multiple: false });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const mimeType = asset.mimeType || mimeFromName(asset.name);
    if (!documentMimeTypes.includes(mimeType)) { setActionError('Choose a PDF, TXT, DOC, DOCX, XLS, XLSX, PPT, or PPTX file.'); return; }
    if (asset.size > maxMediaBytes) { setActionError('Files must be 10 MB or smaller.'); return; }
    setSelectedMedia({ ...asset, mimeType, kind: 'document' });
  };

  const confirmMediaSend = () => {
    const selection = selectedMedia;
    setSelectedMedia(null);
    if (selection) uploadAndSend(selection, selection.kind);
  };

  const showAttachmentOptions = () => Alert.alert('Share a file', 'Choose an attachment type', [
    { text: 'Photo library', onPress: chooseImage },
    { text: 'Document', onPress: chooseDocument },
    { text: 'Cancel', style: 'cancel' },
  ]);

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={86}>
        <View style={[styles.conversationHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <Avatar initials={initialsFor(displayName)} uri={avatarUrl} color="#537FE8" size={39} />
          <View style={styles.person}><Text style={[styles.personName, { color: colors.text }]}>{displayName}</Text><Text style={[styles.personStatus, { color: colors.muted }]}>{peerTyping ? 'typing…' : peerOnline ? 'online' : peerLastSeen ? `last seen ${new Date(peerLastSeen).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : route.params?.isGroup ? 'Group conversation' : 'ConnectX chat'}</Text></View>
          <Pressable onPress={() => route.params?.isGroup ? navigation.navigate('GroupDetails', { groupId: conversationId }) : Alert.alert('Chat options', 'More chat options will be available later.')} style={styles.callButton}><Text style={{ color: colors.primary, fontSize: 20 }}>{route.params?.isGroup ? 'ⓘ' : '⋯'}</Text></Pressable>
        </View>
        {loadError ? <View style={styles.state}><Text style={[styles.stateText, { color: colors.muted }]}>{loadError}</Text><Pressable onPress={loadMessages} style={[styles.retry, { backgroundColor: colors.primary }]}><Text style={styles.retryText}>Try again</Text></Pressable></View> : loading ? <View style={styles.state}><ActivityIndicator color={colors.primary} /><Text style={[styles.stateText, { color: colors.muted }]}>Loading messages…</Text></View> : (
          <ScrollView ref={scrollRef} contentContainerStyle={styles.messages} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {hasMore ? <Pressable disabled={loadingEarlier} onPress={loadEarlier} style={styles.earlier}>{loadingEarlier ? <ActivityIndicator color={colors.primary} /> : <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Load earlier messages</Text>}</Pressable> : null}
            {messages.length === 0 ? <Text style={[styles.empty, { color: colors.muted }]}>No messages yet. Say hello!</Text> : null}
            {messages.map((message) => {
              const mine = message.senderId === user?.id;
              const seen = peerId && (message.readBy || []).includes(peerId);
              const delivered = peerId && (message.deliveredTo || []).includes(peerId);
              return <MessageBubble key={message.id} message={{ ...message, time: formatMessageTime(message.createdAt), replyToText: message.replyToText || messages.find((item) => item.id === message.replyToId)?.text }} mine={mine} seen={seen} delivered={delivered} onReply={setReplyTo} onDelete={confirmDelete} onReact={reactToMessage} onOpenMedia={(item) => Linking.openURL(item.url)} />;
            })}
          </ScrollView>
        )}
        {actionError ? <Text accessibilityRole="alert" style={styles.actionError}>{actionError}</Text> : null}
        {replyTo ? <View style={[styles.replying, { backgroundColor: colors.surface, borderTopColor: colors.border }]}><Text numberOfLines={1} style={{ color: colors.muted, flex: 1 }}>Replying to: {replyTo.text}</Text><Pressable onPress={() => setReplyTo(null)}><Text style={{ color: colors.primary, fontWeight: '700' }}>Cancel</Text></Pressable></View> : null}
        {uploading ? <View style={styles.uploadProgress}><ActivityIndicator size="small" color={colors.primary} /><Text style={{ color: colors.muted, fontSize: 12 }}>Uploading… {uploadProgress}%</Text></View> : null}
        <View style={[styles.composer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <Pressable disabled={uploading || sending} onPress={showAttachmentOptions} style={[styles.attach, { backgroundColor: colors.input, opacity: uploading || sending ? 0.55 : 1 }]}><Text style={{ color: colors.muted, fontSize: 21 }}>＋</Text></Pressable>
          <TextInput value={draft} onChangeText={changeDraft} placeholder="Write a message..." placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, backgroundColor: colors.input }]} onSubmitEditing={() => sendMessage()} returnKeyType="send" editable={!loading && !loadError && !sending && !uploading} maxLength={5000} />
          <Pressable accessibilityRole="button" accessibilityLabel={failedSend ? 'Retry message' : 'Send message'} disabled={(!draft.trim() && !retryMediaRef.current) || sending || Boolean(loadError)} onPress={() => sendMessage()} style={[styles.send, { backgroundColor: colors.primary, opacity: (!draft.trim() && !retryMediaRef.current) || sending || loadError ? 0.55 : 1 }]}>{sending ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.sendText}>{failedSend ? '↻' : '➤'}</Text>}</Pressable>
        </View>
      </KeyboardAvoidingView>
      <Modal visible={Boolean(selectedMedia)} transparent animationType="fade" onRequestClose={() => setSelectedMedia(null)}>
        <View style={styles.previewBackdrop}><View style={[styles.previewModal, { backgroundColor: colors.surface }]}><Text style={[styles.previewTitle, { color: colors.text }]}>Preview attachment</Text>{selectedMedia?.kind === 'image' ? <Image source={{ uri: selectedMedia.uri }} resizeMode="contain" style={styles.previewImage} /> : <View style={[styles.documentPreview, { backgroundColor: colors.input }]}><Text style={{ fontSize: 34, color: colors.primary }}>▤</Text><Text numberOfLines={2} style={{ color: colors.text, textAlign: 'center' }}>{selectedMedia?.name}</Text></View>}<Text style={[styles.previewMeta, { color: colors.muted }]}>{selectedMedia?.name} · {selectedMedia?.size ? `${(selectedMedia.size / (1024 * 1024)).toFixed(1)} MB` : 'File size checked during upload'} · Max 10 MB</Text><View style={styles.previewActions}><Pressable onPress={() => setSelectedMedia(null)} style={[styles.previewButton, { borderColor: colors.border }]}><Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text></Pressable><Pressable onPress={confirmMediaSend} style={[styles.previewButton, { backgroundColor: colors.primary, borderColor: colors.primary }]}><Text style={{ color: '#fff', fontWeight: '700' }}>Upload & send</Text></Pressable></View></View></View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 }, flex: { flex: 1 }, conversationHeader: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 17, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  person: { flex: 1 }, personName: { fontSize: 14, fontWeight: '700' }, personStatus: { fontSize: 11, marginTop: 3 }, callButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  messages: { paddingHorizontal: 17, paddingTop: 19, paddingBottom: 22, gap: 12, flexGrow: 1 }, earlier: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, minHeight: 34, justifyContent: 'center' }, empty: { textAlign: 'center', marginTop: 24, fontSize: 13 },
  messageRow: { alignItems: 'flex-start' }, myMessageRow: { alignItems: 'flex-end' }, bubble: { maxWidth: '83%', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 7, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: 5 }, myBubble: { borderTopLeftRadius: 18, borderTopRightRadius: 5 },
  messageText: { fontSize: 14, lineHeight: 20 }, messageTime: { fontSize: 10, alignSelf: 'flex-end', marginTop: 5 }, state: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }, stateText: { fontSize: 13, textAlign: 'center' }, retry: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 }, retryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  actionError: { color: '#B42335', textAlign: 'center', paddingHorizontal: 16, paddingVertical: 7, fontSize: 12 }, composer: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderTopWidth: StyleSheet.hairlineWidth }, attach: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, input: { flex: 1, height: 43, borderRadius: 15, paddingHorizontal: 14, fontSize: 14 }, send: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, sendText: { color: '#FFFFFF', fontSize: 18, marginLeft: 2 },
  replying: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
  uploadProgress: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  previewBackdrop: { flex: 1, justifyContent: 'center', padding: 22, backgroundColor: 'rgba(0,0,0,0.4)' }, previewModal: { padding: 18, borderRadius: 20, alignItems: 'center' }, previewTitle: { fontSize: 17, fontWeight: '800', marginBottom: 12 }, previewImage: { width: '100%', height: 280, borderRadius: 12 }, documentPreview: { width: '100%', minHeight: 150, borderRadius: 13, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 }, previewMeta: { fontSize: 11, marginTop: 10, textAlign: 'center' }, previewActions: { flexDirection: 'row', gap: 10, marginTop: 16 }, previewButton: { minHeight: 42, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
});
