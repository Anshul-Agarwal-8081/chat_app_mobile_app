import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme';

const emojis = ['❤️', '😂', '👍', '😮', '😢', '🔥'];

export default function MessageBubble({ message, mine, seen, delivered, onReply, onDelete, onReact }) {
  const { colors } = useAppTheme();
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const actions = [
    { text: 'Reply', onPress: () => onReply(message) },
    { text: 'React', onPress: () => setShowEmojiPicker(true) },
  ];
  if (mine) actions.push({ text: 'Delete', style: 'destructive', onPress: () => onDelete(message) });

  const counts = (message.reactions || []).reduce((result, reaction) => {
    result[reaction.emoji] = (result[reaction.emoji] || 0) + 1;
    return result;
  }, {});

  return (
    <View style={[styles.row, mine && styles.mineRow]}>
      <Pressable onLongPress={() => Alert.alert('Message options', '', actions)} delayLongPress={350}
        style={[styles.bubble, { backgroundColor: mine ? colors.primary : colors.surface, borderColor: colors.border }, mine && styles.mineBubble]}>
        {message.replyToId ? <View style={styles.replyQuote}><Text numberOfLines={1} style={[styles.replyText, { color: mine ? '#FFFFFF' : colors.primary }]}>{message.replyToText || 'Replied message'}</Text></View> : null}
        <Text style={[styles.text, { color: mine ? '#FFFFFF' : colors.text }]}>{message.text}</Text>
        <Text style={[styles.meta, { color: mine ? 'rgba(255,255,255,0.75)' : colors.muted }]}>{message.time}{mine ? `  ${seen ? '✓✓' : delivered ? '✓✓' : '✓'}` : ''}</Text>
      </Pressable>
      {Object.keys(counts).length ? <View style={[styles.reactions, { backgroundColor: colors.surface, borderColor: colors.border }]}>{Object.entries(counts).map(([emoji, count]) => <Text key={emoji} style={styles.reaction}>{emoji} {count}</Text>)}</View> : null}
      {showEmojiPicker ? <View style={[styles.picker, { backgroundColor: colors.surface, borderColor: colors.border }]}>{emojis.map((emoji) => <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`React ${emoji}`} onPress={() => { onReact(message, emoji); setShowEmojiPicker(false); }}><Text style={styles.pickerEmoji}>{emoji}</Text></Pressable>)}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'flex-start', maxWidth: '100%' }, mineRow: { alignItems: 'flex-end' },
  bubble: { maxWidth: '83%', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 7, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: 5 },
  mineBubble: { borderTopLeftRadius: 18, borderTopRightRadius: 5 }, text: { fontSize: 14, lineHeight: 20 },
  meta: { fontSize: 10, alignSelf: 'flex-end', marginTop: 5 },
  replyQuote: { borderLeftWidth: 2, borderLeftColor: '#B8CCFF', paddingLeft: 7, marginBottom: 5 }, replyText: { fontSize: 11, maxWidth: 210 },
  reactions: { flexDirection: 'row', borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 7, paddingVertical: 3, marginTop: -5, marginLeft: 7, gap: 6 }, reaction: { fontSize: 11 },
  picker: { flexDirection: 'row', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 9, paddingVertical: 6, marginTop: 5, gap: 7 }, pickerEmoji: { fontSize: 19 },
});
