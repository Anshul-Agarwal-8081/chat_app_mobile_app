import { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../components/Avatar';
import { chats, contacts, groups, sampleMessages } from '../data/mockData';
import { useAppTheme } from '../theme';

export default function IndividualChatScreen({ route }) {
  const { colors } = useAppTheme();
  const chat = chats.find((item) => item.id === route.params?.chatId)
    || contacts.find((item) => item.id === route.params?.chatId)
    || groups.find((item) => item.id === route.params?.chatId)
    || chats[0];
  const displayName = route.params?.name || chat.name;
  const [messages, setMessages] = useState(sampleMessages);
  const [draft, setDraft] = useState('');
  const scrollRef = useRef(null);

  const sendMessage = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages((current) => [...current, { id: `local-${Date.now()}`, text, time: 'Now', mine: true }]);
    setDraft('');
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={86}>
        <View style={[styles.conversationHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <Avatar initials={chat.initials} color={chat.color} size={39} online={chat.online} />
          <View style={styles.person}>
            <Text style={[styles.personName, { color: colors.text }]}>{displayName}</Text>
            <Text style={[styles.personStatus, { color: chat.online ? colors.success : colors.muted }]}>{chat.online ? 'Online now' : 'ConnectX chat'}</Text>
          </View>
          <Pressable onPress={() => Alert.alert('Chat options', 'Chat actions will be available in a later milestone.')} style={styles.callButton}><Text style={{ color: colors.primary, fontSize: 20 }}>⋯</Text></Pressable>
        </View>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.messages} showsVerticalScrollIndicator={false}>
          <Text style={[styles.dayLabel, { color: colors.muted }]}>TODAY</Text>
          {messages.map((message) => (
            <View key={message.id} style={[styles.messageRow, message.mine && styles.myMessageRow]}>
              <View style={[styles.bubble, { backgroundColor: message.mine ? colors.primary : colors.surface, borderColor: colors.border }, message.mine && styles.myBubble]}>
                <Text style={[styles.messageText, { color: message.mine ? '#FFFFFF' : colors.text }]}>{message.text}</Text>
                <Text style={[styles.messageTime, { color: message.mine ? 'rgba(255,255,255,0.75)' : colors.muted }]}>{message.time}{message.mine ? '  ✓✓' : ''}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
        <View style={[styles.composer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <Pressable onPress={() => Alert.alert('Attachments', 'Image and document sharing will be added in a later milestone.')} style={[styles.attach, { backgroundColor: colors.input }]}><Text style={{ color: colors.muted, fontSize: 21 }}>＋</Text></Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message..."
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, backgroundColor: colors.input }]}
            onSubmitEditing={sendMessage}
            returnKeyType="send"
          />
          <Pressable onPress={sendMessage} style={[styles.send, { backgroundColor: colors.primary }]}><Text style={styles.sendText}>➤</Text></Pressable>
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
  messages: { paddingHorizontal: 17, paddingTop: 19, paddingBottom: 22, gap: 12 },
  dayLabel: { alignSelf: 'center', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginBottom: 4 },
  messageRow: { alignItems: 'flex-start' }, myMessageRow: { alignItems: 'flex-end' },
  bubble: { maxWidth: '83%', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 7, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: 5 },
  myBubble: { borderTopLeftRadius: 18, borderTopRightRadius: 5 },
  messageText: { fontSize: 14, lineHeight: 20 }, messageTime: { fontSize: 10, alignSelf: 'flex-end', marginTop: 5 },
  composer: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderTopWidth: StyleSheet.hairlineWidth },
  attach: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, height: 43, borderRadius: 15, paddingHorizontal: 14, fontSize: 14 },
  send: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, sendText: { color: '#FFFFFF', fontSize: 18, marginLeft: 2 },
});
