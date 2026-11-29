import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Avatar from './Avatar';
import { useAppTheme } from '../theme';

export default function ChatItem({ chat, onPress }) {
  const { colors } = useAppTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.input : colors.surface }]}>
      <Avatar initials={chat.initials} color={chat.color} uri={chat.uri} online={chat.online} size={54} />
      <View style={[styles.details, { borderBottomColor: colors.border }]}>
        <View style={styles.topLine}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>{chat.name}</Text>
          {chat.muted ? <Ionicons name="notifications-off-outline" size={13} color={colors.muted} /> : null}
          <Text style={[styles.time, { color: chat.unread ? colors.primary : colors.muted }]}>{chat.time}</Text>
        </View>
        <View style={styles.bottomLine}>
          <Text numberOfLines={1} style={[styles.message, { color: colors.muted }]}>{chat.message}</Text>
          {chat.unread ? <View style={[styles.badge, { backgroundColor: colors.primary }]}><Text style={styles.badgeText}>{chat.unread}</Text></View> : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 78, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18 },
  details: { flex: 1, minHeight: 78, justifyContent: 'center', marginLeft: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bottomLine: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 },
  name: { flex: 1, fontSize: 15, fontWeight: '700' },
  time: { fontSize: 11, fontWeight: '500' },
  message: { flex: 1, fontSize: 13 },
  badge: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
});
